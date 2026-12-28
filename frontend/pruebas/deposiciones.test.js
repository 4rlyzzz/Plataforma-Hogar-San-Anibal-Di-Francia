// control de deposiciones
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diasDelMes, otroMes, nuevaMarca, resumenDetalle, semanaDe, semanasDe, textoMes, tieneDetalle } from '../src/logica/deposiciones.js';
import { filasMes } from '../src/logica/exportarDeposiciones.js';

test('los dias de cada mes, con su nombre', () => {
  const dias = diasDelMes('2026-12');
  assert.equal(dias.length, 31);
  assert.deepEqual(dias[0], { iso: '2026-12-01', numero: 1, dia: 'MAR' });
  assert.equal(diasDelMes('2028-02').length, 29);
});

test('pasa de un año a otro', () => {
  assert.equal(otroMes('2026-12', 1), '2027-01');
  assert.equal(otroMes('2027-01', -1), '2026-12');
  assert.equal(textoMes('2027-01'), 'Enero 2027');
});

test('el mes se ve de 7 en 7 dias', () => {
  assert.deepEqual(semanasDe(diasDelMes('2026-12')).map(s => s.length), [7, 7, 7, 7, 3]);
  assert.equal(semanasDe(diasDelMes('2027-02')).length, 4);
  assert.deepEqual(['2026-12-01', '2026-12-07', '2026-12-08', '2026-12-31'].map(semanaDe), [0, 0, 1, 4]);
});

test('tocar la misma marca la borra; la otra la cambia', () => {
  assert.equal(nuevaMarca(undefined, true), true);
  assert.equal(nuevaMarca(true, false), false);
  assert.equal(nuevaMarca(false, false), null);
});

test('el detalle se resume debajo de la marca', () => {
  assert.deepEqual(resumenDetalle({ hizo: true, veces: 4, forma: 'Líquida', nota: 'Suero' }), ['4+ veces', 'líquida', 'nota']);
  assert.deepEqual(resumenDetalle({ hizo: true, veces: 1 }), ['1 vez']);
  assert.equal(tieneDetalle({ hizo: true, veces: null, forma: '', nota: '' }), false);
});

test('excel: el mes con sus marcas, vacio lo que falta y los detalles abajo', () => {
  const ninos = [{ id: 'a', nombre: 'Mateo', apellidos: 'Quispe' }, { id: 'b', nombre: 'Thiago', apellidos: 'Mamani' }];
  const marcas = new Map([['a|2026-12-01', { hizo: true, veces: 3, nota: 'Suero' }], ['b|2026-12-02', { hizo: false }]]);
  const filas = filasMes({ grupo: 'Angelitos', mes: '2026-12', ninos, marcas });
  assert.ok(filas.every(f => !f.length || f.length === 32));
  assert.deepEqual(filas[4].slice(1, 4).map(c => c.value), ['✓', null, null]);
  assert.deepEqual(filas[5].slice(1, 4).map(c => c.value), [null, '✕', null]);
  assert.equal(filas.at(-1)[0].value, '01 dic 2026 · Mateo Quispe: 3 veces · Suero');
  assert.equal(filasMes({ grupo: 'Angelitos', mes: '2027-01', ninos, marcas: new Map() }).length, 6);
});
