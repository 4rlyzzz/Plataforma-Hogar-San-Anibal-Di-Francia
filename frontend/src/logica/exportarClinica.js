// Excel del historial clínico: la ficha de un niño o la lista de todos
import { fechaCorta, isoDe, textoEdad, textoReceta } from './clinica.js';
import { alergiasDe } from './partesFicha.js';
import { nombreCompleto } from './roperia.js';
import { negrita, paraArchivo, texto, verde } from './exportar.js';

const fecha = iso => (iso ? { value: new Date(iso + 'T00:00:00'), type: Date, format: 'dd/mm/yyyy', align: 'left' } : { value: null });
const hoja = 'Historial clínico';
const activos = medicamentos => medicamentos.filter(m => !m.hasta).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const documento = d => [d?.numero, d?.vence && `vence ${fechaCorta(d.vence)}`].filter(Boolean).join(' · ');

export const nombreArchivoClinico = (r, hoy = new Date()) => `${r ? paraArchivo(nombreCompleto(r)) : 'historial-clinico'}_${isoDe(hoy)}.xlsx`;

// para imprimir: todo el ancho en una hoja, numero de pagina y los titulos se repiten en cada hoja
export const alImprimir = repetir => ({
  files: {
    transform: {
      'xl/worksheets/sheet{id}.xml': {
        transform: xml => xml
          .replace(/<worksheet[^>]*>/, '$&<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>')
          .replace(/<pageMargins[^>]*\/>/, '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/>')
          .replace(/<pageSetup ([^>]*)\/>/, '<pageSetup $1 fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;CPágina &amp;P de &amp;N</oddFooter></headerFooter>'),
      },
      'xl/workbook.xml': {
        transform: xml => (repetir ? xml.replace('<definedNames/>', `<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'${hoja}'!${repetir}</definedName></definedNames>`) : xml),
      },
    },
  },
});

// ---------- un niño ----------
const ancho = 5;
const gris = '#6b7a75';
const enLinea = celda => ({ ...celda, wrap: true, alignVertical: 'top', bottomBorderStyle: 'thin', bottomBorderColor: '#d5ddd9' });
const completar = celdas => [...celdas, ...Array(ancho - celdas.length).fill(null)];
const deLado = (celda, desde = 0) => completar([...Array(desde).fill(null), { ...celda, columnSpan: ancho - desde }]);
const deSeccion = { fontWeight: 'bold', fontSize: 12, textColor: verde.backgroundColor };
const titulo = t => deLado({ value: t, ...deSeccion });
const dato = (nombre, celda) => [enLinea(negrita(nombre)), ...deLado(enLinea({ align: 'left', ...celda }), 1).slice(1)];
const cabecera = nombres => nombres.map(n => ({ value: n, ...verde, wrap: true, alignVertical: 'top' }));
const fila = celdas => celdas.map(c => enLinea(typeof c === 'string' ? texto(c) : c));

// partes: de seccionesFicha, las que se eligieron
export function filasFicha(r, ficha, partes, hoy = new Date()) {
  return [
    deLado({ ...texto(nombreCompleto(r)), fontWeight: 'bold', fontSize: 16 }),
    deLado({ value: `Historial clínico al ${fechaCorta(isoDe(hoy))}`, textColor: gris }),
    [],
    titulo('Alergias'),
    dato('A medicamentos', texto(alergiasDe(ficha, ficha?.alergias))),
    dato('Otras alergias', texto(alergiasDe(ficha, ficha?.otrasAlergias))),
    ...partes.flatMap(p => [
      [],
      titulo(p.titulo),
      ...(p.columnas && p.filas.length ? [completar(cabecera(p.columnas))] : []),
      ...p.filas.map(f => (p.columnas ? completar(fila(f.map(x => String(x ?? '')))) : dato(f[0], texto(f[1])))),
      ...(p.filas.length ? [] : [deLado({ value: p.nada, textColor: gris })]),
    ]),
  ];
}

export async function descargarFicha(r, ficha, partes) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await writeExcelFile(filasFicha(r, ficha, partes), { columns: [30, 24, 26, 24, 28].map(width => ({ width })), sheet: hoja, orientation: 'portrait' }, { features: [alImprimir()] }).toFile(nombreArchivoClinico(r));
}

// ---------- todos: una fila por niño ----------
// 'grupo' es el nombre que va encima de sus columnas
export const columnasNinos = [
  { grupo: 'Niño', titulo: 'Nombre', width: 30, cell: x => texto(nombreCompleto(x.r)) },
  { grupo: 'Datos generales', titulo: 'Grupo', width: 11, cell: x => texto(x.r.casa) },
  { titulo: 'Nacimiento', width: 11, cell: x => fecha(x.ficha?.nacimiento) },
  { titulo: 'Edad', width: 9, cell: x => texto(textoEdad(x.ficha?.nacimiento) || '') },
  { titulo: 'Sexo', width: 10, cell: x => texto(x.ficha?.sexo || '') },
  { titulo: 'DNI', width: 10, cell: x => texto(x.ficha?.dni || '') },
  { titulo: 'Tipo de sangre', width: 9, cell: x => texto(x.ficha?.sangre || '') },
  { grupo: 'Alergias', titulo: 'A medicamentos', width: 19, cell: x => texto(alergiasDe(x.ficha, x.ficha?.alergias)) },
  { titulo: 'Otras alergias', width: 17, cell: x => texto(alergiasDe(x.ficha, x.ficha?.otrasAlergias)) },
  // lo que ya se curo no va aqui; sale en el Excel de cada niño
  { grupo: 'Diagnósticos', titulo: 'Actuales', width: 32, cell: x => texto((x.ficha?.enfermedades ?? []).filter(e => e.estado !== 'Resuelta').map(e => e.nombre).join(', ')) },
  { grupo: 'Medicación que recibe', titulo: 'Medicamento, dosis y cada cuánto', width: 46, cell: x => texto(activos(x.medicamentos).map(m => [m.nombre, textoReceta(m)].filter(Boolean).join(': ')).join('\n')) },
  { grupo: 'Documentos', titulo: 'Certificado de discapacidad', width: 17, cell: x => texto(documento(x.ficha?.certificado)) },
  { titulo: 'Carnet CONADIS', width: 17, cell: x => texto(documento(x.ficha?.conadis)) },
].map(c => ({ ...c, cell: x => enLinea(c.cell(x)) }));

// el nombre de cada grupo llega hasta donde empieza el siguiente
function franja() {
  const inicios = columnasNinos.flatMap((c, i) => (c.grupo ? [i] : []));
  return inicios.flatMap((desde, n) => {
    const largo = (inicios[n + 1] ?? columnasNinos.length) - desde;
    return [{ value: columnasNinos[desde].grupo, ...deSeccion, columnSpan: largo }, ...Array(largo - 1).fill(null)];
  });
}

export function filasNinos(filas, hoy = new Date()) {
  return [
    [{ value: 'Historial clínico', fontWeight: 'bold', fontSize: 16 }],
    [{ value: `${filas.length} ${filas.length === 1 ? 'niño' : 'niños'} al ${fechaCorta(isoDe(hoy))}`, textColor: gris }],
    [],
    franja(),
    cabecera(columnasNinos.map(c => c.titulo)),
    ...filas.map(x => columnasNinos.map(c => c.cell(x))),
  ];
}

export async function descargarNinos(filas) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await writeExcelFile(filasNinos(filas), { columns: columnasNinos.map(({ width }) => ({ width })), sheet: hoja, stickyRowsCount: 5, stickyColumnsCount: 1, orientation: 'landscape' }, { features: [alImprimir('$4:$5')] }).toFile(nombreArchivoClinico());
}
