// PDF del historial clínico: la ficha de un niño (para el doctor) y el mes de deposiciones (para imprimir)
import { estadoAlergias, fechaCorta, isoDe } from './clinica.js';
import { claveDe, diasDelMes, resumenDetalle, textoMes, tieneDetalle } from './deposiciones.js';
import { paraArchivo } from './exportar.js';
import { alergiasDe, juntar } from './partesFicha.js';
import { nombreCompleto, nombreCorto } from './roperia.js';
import logo from '../assets/logo.png';

const verde = [31, 127, 95];
const gris = [107, 122, 117];
const rojo = [184, 56, 61];
const margen = 14;

// la letra del PDF solo tiene los signos del español
const iguales = { '–': '-', '—': '-', '…': '...', '“': '"', '”': '"', '‘': "'", '’': "'", '≤': '<=', '≥': '>=', '→': '->' };
export const paraPdf = texto => String(texto ?? '').normalize('NFC').replace(/[^\n\x20-\x7e\xa0-\xff]/g, c => iguales[c] ?? '');

// ---------- dibujo ----------
async function nuevoPdf(orientacion) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  return { pdf: new jsPDF({ orientation: orientacion, unit: 'mm', format: 'a4', compress: true }), autoTable };
}

function escribir(pdf, texto, x, y, { tamano = 10, color = [23, 33, 31], negrita = false, ...resto } = {}) {
  pdf.setFont('helvetica', negrita ? 'bold' : 'normal').setFontSize(tamano).setTextColor(...color);
  pdf.text(Array.isArray(texto) ? texto : paraPdf(texto), x, y, resto);
}

async function encabezado(pdf, titulo, subtitulo) {
  const ancho = pdf.internal.pageSize.getWidth();
  try {
    const imagen = new Image();
    imagen.src = logo;
    await imagen.decode();
    const alto = 18;
    pdf.addImage(imagen, 'PNG', margen, 9, (alto * imagen.width) / imagen.height, alto, undefined, 'FAST');
  } catch (err) {
    console.error('El PDF sale sin el logo:', err);
  }
  escribir(pdf, titulo, margen + 24, 17, { tamano: 16, negrita: true });
  escribir(pdf, subtitulo, margen + 24, 23, { color: gris });
  pdf.setDrawColor(...verde).setLineWidth(0.6).line(margen, 30, ancho - margen, 30);
}

function pie(pdf, texto) {
  const [ancho, alto] = [pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight()];
  const paginas = pdf.getNumberOfPages();
  for (let n = 1; n <= paginas; n++) {
    pdf.setPage(n);
    escribir(pdf, texto, margen, alto - 8, { tamano: 8, color: gris });
    escribir(pdf, `Página ${n} de ${paginas}`, ancho - margen, alto - 8, { tamano: 8, color: gris, align: 'right' });
  }
}

// las fechas van en una sola linea
const sinPartir = columnas => Object.fromEntries(columnas.flatMap((c, i) => (['Fecha', 'Desde'].includes(c) ? [[i, { cellWidth: 'wrap' }]] : [])));

const estilo = { theme: 'grid', margin: { left: margen, right: margen, top: 16, bottom: 16 }, styles: { font: 'helvetica', fontSize: 9, cellPadding: 1.8, textColor: [23, 33, 31], lineColor: [213, 221, 217], lineWidth: 0.2 }, headStyles: { fillColor: verde, textColor: 255, fontStyle: 'bold' } };

export async function descargarPdfFicha({ r, ficha, partes }) {
  const { pdf, autoTable } = await nuevoPdf('portrait');
  const [ancho, alto] = [pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight()];
  const nombre = nombreCompleto(r);
  await encabezado(pdf, nombre, `Historial clínico · Hogar San Aníbal Di Francia · ${fechaCorta(isoDe(new Date()))}`);
  // lo primero que tiene que ver el doctor
  const color = estadoAlergias(ficha) === 'ninguna' ? verde : rojo;
  autoTable(pdf, {
    ...estilo, theme: 'plain', startY: 35,
    styles: { ...estilo.styles, fillColor: color === verde ? [230, 245, 238] : [251, 234, 234], textColor: color, lineWidth: 0, fontSize: 10 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 52 } },
    body: [['Alergia a medicamentos', alergiasDe(ficha, ficha?.alergias)], ['Otras alergias', alergiasDe(ficha, ficha?.otrasAlergias)]].map(f => f.map(paraPdf)),
  });
  for (const s of partes) {
    let y = pdf.lastAutoTable.finalY + 9;
    // el titulo no queda solo al final de la hoja
    if (y > alto - 40) {
      pdf.addPage();
      y = 18;
    }
    escribir(pdf, s.titulo, margen, y, { tamano: 12, negrita: true, color: verde });
    if (s.nota) escribir(pdf, s.nota, ancho - margen, y, { tamano: 8, color: gris, align: 'right' });
    autoTable(pdf, {
      ...estilo, startY: y + 2.5, rowPageBreak: 'avoid',
      ...(s.columnas ? { head: [s.columnas.map(paraPdf)], columnStyles: sinPartir(s.columnas) } : { columnStyles: { 0: { fontStyle: 'bold', cellWidth: 52 } } }),
      body: s.filas.length ? s.filas.map(f => f.map(paraPdf)) : [[{ content: s.nada, colSpan: s.columnas.length, styles: { textColor: gris } }]],
    });
  }
  pie(pdf, `${nombre} · Documento confidencial`);
  pdf.save(`${paraArchivo(nombre)}_${isoDe(new Date())}.pdf`);
}

// la letra no tiene ✓ ni ✕: se dibujan
function dibujarMarca(pdf, hizo, x, y) {
  pdf.setDrawColor(...(hizo ? verde : rojo)).setLineWidth(0.5);
  if (hizo) pdf.line(x - 1.5, y, x - 0.4, y + 1.2).line(x - 0.4, y + 1.2, x + 1.6, y - 1.4);
  else pdf.line(x - 1.2, y - 1.2, x + 1.2, y + 1.2).line(x - 1.2, y + 1.2, x + 1.2, y - 1.2);
}

// lo que no se registro sale vacio: el mes que viene sirve de hoja para los cuidadores
export async function descargarPdfMes({ grupo, mes, ninos, marcas }) {
  const { pdf, autoTable } = await nuevoPdf('landscape');
  const dias = diasDelMes(mes);
  await encabezado(pdf, 'Control de deposiciones', `${grupo} · ${textoMes(mes)} · Hogar San Aníbal Di Francia`);
  const ancho = pdf.internal.pageSize.getWidth();
  [[true, 'Sí hizo'], [false, 'No hizo']].forEach(([hizo, texto], i) => {
    dibujarMarca(pdf, hizo, ancho - margen - 40 + i * 21, 22);
    escribir(pdf, texto, ancho - margen - 37 + i * 21, 23, { tamano: 9, color: gris });
  });
  autoTable(pdf, {
    ...estilo, startY: 35, rowPageBreak: 'avoid',
    styles: { ...estilo.styles, halign: 'center', valign: 'middle', cellPadding: 1, minCellHeight: 8, lineColor: [154, 168, 163] },
    columnStyles: { ...Object.fromEntries(dias.map((d, i) => [i + 1, { cellWidth: (ancho - margen * 2 - 40) / dias.length }])), 0: { halign: 'left', cellWidth: 40, fontStyle: 'bold' } },
    head: [['Niño', ...dias.map(d => `${d.dia[0]}\n${d.numero}`)]],
    body: ninos.map(r => [paraPdf(nombreCorto(r.nombre, r.apellidos)), ...dias.map(() => '')]),
    didDrawCell: ({ section, row, column, cell }) => {
      const m = section === 'body' && column.index > 0 && marcas.get(claveDe(ninos[row.index].id, dias[column.index - 1].iso));
      if (typeof m?.hizo === 'boolean') dibujarMarca(pdf, m.hizo, cell.x + cell.width / 2, cell.y + cell.height / 2);
    },
  });
  const detalles = ninos.flatMap(r => dias.flatMap(d => {
    const m = marcas.get(claveDe(r.id, d.iso));
    return tieneDetalle(m) ? [[fechaCorta(d.iso), nombreCorto(r.nombre, r.apellidos), juntar(...resumenDetalle({ ...m, nota: '' })).replace(/^./, l => l.toUpperCase()), m.nota].map(paraPdf)] : [];
  }));
  if (detalles.length) autoTable(pdf, { ...estilo, startY: pdf.lastAutoTable.finalY + 8, rowPageBreak: 'avoid', columnStyles: { 0: { cellWidth: 26 }, 1: { cellWidth: 50 }, 2: { cellWidth: 50 } }, head: [['Fecha', 'Niño', 'Detalle', 'Nota']], body: detalles });
  pie(pdf, 'Documento confidencial');
  pdf.save(`deposiciones-${paraArchivo(grupo)}_${mes}.pdf`);
}
