/* Prueba unitaria del indicador "Abierto ahora / Cerrado" (node tests/horarios.js) */
global.window = {}; global.document = { addEventListener() {} }; global.localStorage = {}; global.sessionStorage = {};
require('../js/util.js'); require('../js/store.js');
const S = window.MD.store; let bad = 0;
S.initConfig({ zonaHoraria: 'America/Mexico_City', idAlmacen: 't', modalidades: [{ id: 'mesa' }],
  horarios: { lun: [['12:00', '22:00']], mar: [], mie: [['18:00', '01:00']], jue: [['09:00', '13:00'], ['17:00', '21:00']], vie: [], sab: [], dom: [['12:00', '20:00']] }, categorias: [], productos: [] });
// CDMX = UTC-6 todo el año (sin horario de verano desde 2022)
const at = (iso) => S.openStatus(new Date(iso));
function t(label, iso, open, re) { const r = at(iso); const pass = r.open === open && (!re || re.test(r.text)); if (!pass) bad++; console.log(pass ? '  ✔' : '  ✘', label, '→', r.text); }
t('lunes 13:00 abierto', '2026-11-30T19:00:00Z', true, /cierra a las 10/);
t('lunes 23:00 cerrado, abre mañana? (martes cerrado → miércoles)', '2026-12-01T05:00:00Z', false, /miércoles a las 6/);
t('miércoles 00:30 (madrugada del turno de mar→mie no existe) cerrado', '2026-12-02T06:30:00Z', false);
t('miércoles 19:00 abierto turno nocturno', '2026-12-03T01:00:00Z', true, /cierra a las 1 /);
t('jueves 00:30 sigue abierto (cierra 01:00 del turno del miércoles)', '2026-12-03T06:30:00Z', true);
t('jueves 02:00 cerrado y abre hoy 9', '2026-12-03T08:00:00Z', false, /hoy a las 9/);
t('jueves 14:00 cerrado entre turnos, abre hoy 5 p.m.', '2026-12-03T20:00:00Z', false, /hoy a las 5/);
t('domingo 12:00 abierto', '2026-12-06T18:00:00Z', true);
console.log(bad ? bad + ' fallo(s)' : 'TODO OK'); process.exit(bad ? 1 : 0);
