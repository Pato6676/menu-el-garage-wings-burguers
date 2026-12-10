/* MenuDirecto QR · qr.js
   Generador de códigos QR 100 % local (sin dependencias ni CDN). Modo byte (UTF-8),
   versiones 1-40, niveles L/M/Q/H, selección automática de máscara. */
(function () {
  'use strict';
  const MD = (window.MD = window.MD || {});
  const Q = (MD.qr = {});

  const ECC_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  ];
  const NUM_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
  ];
  const LEVELS = { L: { ord: 0, bits: 1 }, M: { ord: 1, bits: 0 }, Q: { ord: 2, bits: 3 }, H: { ord: 3, bits: 2 } };

  function rawModules(ver) {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const na = Math.floor(ver / 7) + 2;
      r -= (25 * na - 10) * na - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  function dataCodewords(ver, ord) {
    return Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ord][ver] * NUM_BLOCKS[ord][ver];
  }

  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }
  function rsDivisor(degree) {
    const result = [];
    for (let i = 0; i < degree - 1; i++) result.push(0);
    result.push(1);
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < result.length; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < result.length) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 2);
    }
    return result;
  }
  function rsRemainder(data, divisor) {
    const result = divisor.map(function () { return 0; });
    data.forEach(function (b) {
      const factor = b ^ result.shift();
      result.push(0);
      divisor.forEach(function (coef, i) { result[i] ^= gfMul(coef, factor); });
    });
    return result;
  }

  function utf8(text) {
    if (typeof TextEncoder !== 'undefined') return Array.prototype.slice.call(new TextEncoder().encode(text));
    const s = unescape(encodeURIComponent(text)), out = [];
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function bit(x, i) { return ((x >>> i) & 1) !== 0; }

  /** Genera la matriz del QR. text: string; level: 'L'|'M'|'Q'|'H' */
  Q.encode = function (text, level) {
    const lv = LEVELS[level || 'M'] || LEVELS.M;
    const bytes = utf8(String(text));
    let ver = 0, capBits = 0;
    for (let v = 1; v <= 40; v++) {
      capBits = dataCodewords(v, lv.ord) * 8;
      const need = 4 + (v <= 9 ? 8 : 16) + bytes.length * 8;
      if (need <= capBits) { ver = v; break; }
    }
    if (!ver) throw new Error('El texto es demasiado largo para un código QR.');

    // --- bits de datos ---
    const bits = [];
    function put(val, len) { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4);
    put(bytes.length, ver <= 9 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, capBits - bits.length));
    while (bits.length % 8) bits.push(0);
    for (let pad = 0xec; bits.length < capBits; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }

    // --- Reed-Solomon + intercalado ---
    const nBlocks = NUM_BLOCKS[lv.ord][ver], eccLen = ECC_PER_BLOCK[lv.ord][ver];
    const rawCw = Math.floor(rawModules(ver) / 8);
    const nShort = nBlocks - (rawCw % nBlocks), shortLen = Math.floor(rawCw / nBlocks);
    const blocks = [], div = rsDivisor(eccLen);
    for (let i = 0, k = 0; i < nBlocks; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
      k += dat.length;
      const ecc = rsRemainder(dat, div);
      if (i < nShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const all = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach(function (blk, j) { if (i !== shortLen - eccLen || j >= nShort) all.push(blk[i]); });
    }

    // --- matriz ---
    const size = ver * 4 + 17;
    const mod = [], fn = [];
    for (let y = 0; y < size; y++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function setFn(x, y, v) { mod[y][x] = v; fn[y][x] = true; }

    function finder(cx, cy) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, d !== 2 && d !== 4);
      }
    }
    function alignment(cx, cy) {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    function formatBits(mask) {
      const d = (lv.bits << 3) | mask;
      let rem = d;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const b = ((d << 10) | rem) ^ 0x5412;
      for (let i = 0; i <= 5; i++) setFn(8, i, bit(b, i));
      setFn(8, 7, bit(b, 6)); setFn(8, 8, bit(b, 7)); setFn(7, 8, bit(b, 8));
      for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(b, i));
      for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(b, i));
      for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(b, i));
      setFn(8, size - 8, true);
    }

    for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    if (ver > 1) {
      const na = Math.floor(ver / 7) + 2;
      const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
      const pos = [6];
      for (let p = size - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
      for (let i = 0; i < na; i++) for (let j = 0; j < na; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
        alignment(pos[i], pos[j]);
      }
    }
    formatBits(0);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const vb = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const c = bit(vb, i), a = size - 11 + (i % 3), b = Math.floor(i / 3);
        setFn(a, b, c); setFn(b, a, c);
      }
    }

    // --- colocar datos en zigzag ---
    let idx = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
          if (!fn[y][x] && idx < all.length * 8) { mod[y][x] = bit(all[idx >>> 3], 7 - (idx & 7)); idx++; }
        }
      }
    }

    function applyMask(m) {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let inv;
        switch (m) {
          case 0: inv = (x + y) % 2 === 0; break;
          case 1: inv = y % 2 === 0; break;
          case 2: inv = x % 3 === 0; break;
          case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
        }
        if (!fn[y][x] && inv) mod[y][x] = !mod[y][x];
      }
    }

    function penalty() {
      let score = 0, dark = 0;
      const lines = [];
      for (let y = 0; y < size; y++) lines.push(mod[y].slice());
      for (let x = 0; x < size; x++) { const col = []; for (let y = 0; y < size; y++) col.push(mod[y][x]); lines.push(col); }
      lines.forEach(function (line) {
        let run = 1;
        for (let i = 1; i < size; i++) {
          if (line[i] === line[i - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score++; } else run = 1;
        }
        for (let i = 0; i + 11 <= size; i++) { // patrón tipo buscador 1:1:3:1:1 con 4 claros
          const s = line.slice(i, i + 11).map(function (v) { return v ? 1 : 0; }).join('');
          if (s === '10111010000' || s === '00001011101') score += 40;
        }
      });
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
        const c = mod[y][x];
        if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) score += 3;
      }
      mod.forEach(function (row) { row.forEach(function (v) { if (v) dark++; }); });
      const total = size * size;
      score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
      return score;
    }

    let best = 0, bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m); formatBits(m);
      const p = penalty();
      if (p < bestScore) { bestScore = p; best = m; }
      applyMask(m); // deshacer (XOR)
    }
    applyMask(best); formatBits(best);
    return { size: size, version: ver, modules: mod, level: level || 'M' };
  };

  /** Elemento <svg> (crea nodos, sin innerHTML) */
  Q.toSvg = function (qr, opts) {
    opts = opts || {};
    const margin = opts.margin == null ? 4 : opts.margin, n = qr.size + margin * 2;
    let d = '';
    for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) {
      if (qr.modules[y][x]) d += 'M' + (x + margin) + ',' + (y + margin) + 'h1v1h-1z';
    }
    const svg = MD.util.svgEl('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 ' + n + ' ' + n, role: 'img', 'aria-label': opts.label || 'Código QR', 'shape-rendering': 'crispEdges' });
    svg.appendChild(MD.util.svgEl('rect', { width: n, height: n, fill: opts.light || '#ffffff' }));
    svg.appendChild(MD.util.svgEl('path', { d: d, fill: opts.dark || '#000000' }));
    return svg;
  };

  Q.svgString = function (qr, opts) {
    const svg = Q.toSvg(qr, opts);
    const px = (opts && opts.px) || 1024;
    svg.setAttribute('width', px); svg.setAttribute('height', px);
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg);
  };

  /** Dibuja el QR en un contexto de canvas a partir de (x,y) con lado `px` */
  Q.drawOn = function (ctx, qr, x, y, px, opts) {
    opts = opts || {};
    const margin = opts.margin == null ? 4 : opts.margin, n = qr.size + margin * 2, cell = px / n;
    ctx.fillStyle = opts.light || '#ffffff';
    ctx.fillRect(x, y, px, px);
    ctx.fillStyle = opts.dark || '#000000';
    for (let r = 0; r < qr.size; r++) for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        const x0 = Math.round(x + (c + margin) * cell), y0 = Math.round(y + (r + margin) * cell);
        ctx.fillRect(x0, y0, Math.round(x + (c + margin + 1) * cell) - x0, Math.round(y + (r + margin + 1) * cell) - y0);
      }
    }
  };

  Q.toPngBlob = function (qr, px, opts) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    Q.drawOn(cv.getContext('2d'), qr, 0, 0, px, opts);
    return new Promise(function (resolve) { cv.toBlob(resolve, 'image/png'); });
  };
})();
