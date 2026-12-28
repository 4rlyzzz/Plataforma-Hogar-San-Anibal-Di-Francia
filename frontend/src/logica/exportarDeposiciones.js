// Excel de un mes de deposiciones; lo que no se registró sale vacío, para llenarlo a mano
import { fechaCorta } from './clinica.js';
import { claveDe, diasDelMes, resumenDetalle, textoMes, tieneDetalle } from './deposiciones.js';
import { negrita, paraArchivo, texto, verde } from './exportar.js';
import { alImprimir } from './exportarClinica.js';
import { nombreCorto } from './roperia.js';

const borde = { borderStyle: 'thin', borderColor: '#9aa8a3' };
const centro = { align: 'center', alignVertical: 'center', height: 24, ...borde };

// marcas: Map de claveDe -> { hizo, veces, forma, nota }
export function filasMes({ grupo, mes, ninos, marcas }) {
  const dias = diasDelMes(mes);
  const ancho = dias.length + 1;
  const deLado = celda => [{ ...celda, columnSpan: ancho }, ...Array(ancho - 1).fill(null)];
  const marca = m => (m?.hizo === true ? '✓' : m?.hizo === false ? '✕' : null);
  const detalles = ninos.flatMap(r => dias.flatMap(d => {
    const m = marcas.get(claveDe(r.id, d.iso));
    if (!tieneDetalle(m)) return [];
    const partes = [...resumenDetalle({ ...m, nota: '' }), m.nota].filter(Boolean);
    return [deLado(texto(`${fechaCorta(d.iso)} · ${nombreCorto(r.nombre, r.apellidos)}: ${partes.join(' · ')}`))];
  }));
  return [
    deLado({ value: 'Control de deposiciones', fontWeight: 'bold', fontSize: 16 }),
    deLado({ value: `${grupo} · ${textoMes(mes)}`, textColor: '#6b7a75' }),
    deLado({ value: '✓ Sí hizo     ✕ No hizo', textColor: '#6b7a75' }),
    [{ value: 'Niño', ...verde, ...centro, align: 'left' }, ...dias.map(d => ({ value: `${d.dia[0]}\n${d.numero}`, ...verde, wrap: true, ...centro, height: 32 }))],
    ...ninos.map(r => [{ ...texto(nombreCorto(r.nombre, r.apellidos)), ...centro, align: 'left' }, ...dias.map(d => ({ value: marca(marcas.get(claveDe(r.id, d.iso))), ...centro }))]),
    ...(detalles.length ? [[], deLado(negrita('Detalles')), ...detalles] : []),
  ];
}

export async function descargarMes(datos) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const columnas = [{ width: 24 }, ...diasDelMes(datos.mes).map(() => ({ width: 4 }))];
  await writeExcelFile(filasMes(datos), { columns: columnas, sheet: 'Deposiciones', orientation: 'landscape' }, { features: [alImprimir()] }).toFile(`deposiciones-${paraArchivo(datos.grupo)}_${datos.mes}.xlsx`);
}
