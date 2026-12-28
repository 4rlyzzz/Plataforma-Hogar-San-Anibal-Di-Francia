// control de deposiciones: true hizo, false no hizo, sin valor nadie lo registró
import { diasSemana, isoDe, nombresMes } from './clinica.js';

// los que lo llevan
export const gruposControl = ['Angelitos', 'Franciscos'];

export const mesDe = iso => iso.slice(0, 7);
export const claveDe = (residenteId, fecha) => `${residenteId}|${fecha}`;

// '2026-12' -> [{ iso, numero, dia }]
export function diasDelMes(mes) {
  const [anio, m] = mes.split('-').map(Number);
  return Array.from({ length: new Date(anio, m, 0).getDate() }, (_, i) => {
    const d = new Date(anio, m - 1, i + 1);
    return { iso: isoDe(d), numero: i + 1, dia: diasSemana[(d.getDay() + 6) % 7] };
  });
}

export function otroMes(mes, n) {
  const [anio, m] = mes.split('-').map(Number);
  return mesDe(isoDe(new Date(anio, m - 1 + n, 1)));
}

export function textoMes(mes) {
  const [anio, m] = mes.split('-').map(Number);
  return `${nombresMes[m - 1]} ${anio}`;
}

// los dias del mes de 7 en 7: [[1..7], [8..14], ...]
export const semanasDe = dias => Array.from({ length: Math.ceil(dias.length / 7) }, (_, i) => dias.slice(i * 7, i * 7 + 7));
// la pestaña de un dia
export const semanaDe = iso => Math.floor((Number(iso.slice(8)) - 1) / 7);

// detalle opcional: [valor, texto]
export const vecesAlDia = [[1, '1'], [2, '2'], [3, '3'], [4, '4 o más']];
export const formas = ['Normal', 'Dura', 'Líquida'];
export const tieneDetalle = m => Boolean(m && (m.veces || m.forma || m.nota));
// lo que se lee debajo de la marca: ['3 veces', 'líquida', 'nota']
export const resumenDetalle = m => [m.veces && (m.veces === 1 ? '1 vez' : `${m.veces === 4 ? '4+' : m.veces} veces`), m.forma?.toLowerCase(), m.nota && 'nota'].filter(Boolean);

// tocar la que ya estaba la borra
export const nuevaMarca = (actual, tocada) => (actual === tocada ? null : tocada);
