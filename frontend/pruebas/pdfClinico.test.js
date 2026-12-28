// lo que lleva el PDF de la ficha
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fichaDesdeDoc, registrosDesdeDocs } from '../src/logica/clinica.js';

// node no sabe leer el logo
registerHooks({ load: (url, contexto, sigue) => (url.endsWith('.png') ? { format: 'module', source: 'export default ""', shortCircuit: true } : sigue(url, contexto)) });
const { paraPdf } = await import('../src/logica/pdfClinico.js');
const { seccionesFicha } = await import('../src/logica/partesFicha.js');

const r = { id: 'a', nombre: 'Mateo', apellidos: 'Quispe', casa: 'Angelitos' };
const hoy = new Date(2026, 11, 27);

test('la ficha en pdf: solo lo que tiene, y nunca las notas internas', () => {
  const ficha = fichaDesdeDoc({ residente_id: 'a', nacimiento: '2014-09-16', notas: 'secreto', enfermedades: [{ nombre: 'Epilepsia', estado: 'Activa' }] });
  const registros = registrosDesdeDocs({
    medicamento: [{ _id: '1', tipo: 'medicamento', nombre: 'Clonazepam', dosis: '1/4', desde: '2026-12-16' }, { _id: '2', tipo: 'medicamento', nombre: 'Fenobarbital', hasta: '2026-01-01' }],
    episodio: Array.from({ length: 25 }, (_, i) => ({ _id: `e${i}`, tipo: 'episodio', fecha: `2026-11-${String(i + 1).padStart(2, '0')}`, clase: 'Espasmo', minutos: 1 })),
  });
  const secciones = seccionesFicha({ r, ficha, registros, citas: [{ residenteId: 'b', estado: 'pendiente', fecha: '2027-01-01', motivo: 'De otro niño' }], hoy, maxEpisodios: 20 });
  const escrito = JSON.stringify(secciones);
  assert.deepEqual(secciones.map(s => s.titulo), ['Datos personales', 'Enfermedades', 'Medicamentos activos', 'Convulsiones y espasmos']);
  for (const no of ['secreto', 'Fenobarbital', 'De otro niño']) assert.ok(!escrito.includes(no), no);
  assert.equal(secciones.at(-1).filas.length, 20);
  assert.equal(secciones.at(-1).filas[0][0], '25 nov 2026');
  assert.match(secciones.at(-1).nota, /20 de 25/);
});

test('la letra del pdf: tildes si, signos raros no', () => {
  assert.equal(paraPdf('Niño · 1.ª dosis “ok” – 36 °C 😀'), 'Niño · 1.ª dosis "ok" - 36 °C ');
  assert.equal(paraPdf(undefined), '');
});
