// lo que se puede descargar del historial de un niño, por partes: lo usan el PDF y el Excel
import { citasPendientes, estadoAlergias, fechaCorta, fechaVisita, historialSignos, textoClases, textoDuracion, textoEdad, textoHora } from './clinica.js';

export const juntar = (...partes) => partes.filter(Boolean).join(' · ');
const documento = d => juntar(d?.numero, d?.vence && `vence ${fechaCorta(d.vence)}`);
export const alergiasDe = (ficha, lista) => (lista?.length ? lista.join(', ') : { tiene: 'Ninguna anotada', ninguna: 'Ninguna conocida', falta: 'Sin registrar' }[estadoAlergias(ficha)]);

// [{ titulo, columnas, filas, nada, nota }]; las que no tienen nada no salen, salvo las que llevan 'nada'
// maxEpisodios: en el PDF solo salen las ultimas
export function seccionesFicha({ r, ficha, registros, citas, hoy = new Date(), maxEpisodios = Infinity }) {
  const activos = registros.medicamentos.filter(m => !m.hasta);
  const { episodios } = registros;
  const referencia = registros.referencias[0];
  const datos = [
    ['Grupo', r.casa], ['Nacimiento', fechaCorta(ficha?.nacimiento)], ['Edad', textoEdad(ficha?.nacimiento, hoy)], ['Sexo', ficha?.sexo],
    ['DNI', ficha?.dni], ['Tipo de sangre', ficha?.sangre], ['Certificado de discapacidad', documento(ficha?.certificado)], ['Carnet CONADIS', documento(ficha?.conadis)],
    ['Hoja de referencia', referencia && juntar(referencia.especialidad, referencia.lugar, fechaCorta(referencia.fecha))],
  ];
  return [
    { titulo: 'Datos personales', filas: datos.map(([nombre, valor]) => [nombre, valor || 'Sin registrar']) },
    { titulo: 'Enfermedades', columnas: ['Enfermedad', 'Tipo', 'Estado', 'Inicio', 'Doctor/a'], nada: 'Sin registrar',
      filas: (ficha?.enfermedades ?? []).map(e => [e.nombre, e.tipo || 'Por confirmar', e.estado, e.desde, juntar(e.doctor, e.especialidad)]) },
    { titulo: 'Medicamentos activos', columnas: ['Medicamento', 'Dosis', 'Cada cuánto', 'Desde'], nada: 'Sin medicamentos activos',
      filas: activos.map(m => [m.nombre, m.dosis, m.frecuencia, fechaCorta(m.desde)]) },
    { titulo: 'Últimos signos vitales', columnas: ['Signo', 'Valor', 'Fecha'],
      filas: historialSignos(registros).filter(s => s.datos.length).map(s => [s.nombre, `${s.datos[0].valor} ${s.unidad}`, fechaCorta(s.datos[0].fecha)]) },
    { titulo: 'Próximas citas', columnas: ['Fecha', 'Motivo', 'Doctor/a'],
      filas: citasPendientes((citas ?? []).filter(c => c.residenteId === r.id), hoy).map(c => [juntar(fechaCorta(c.fecha), textoHora(c.hora)), c.motivo, juntar(c.doctor, c.especialidad)]) },
    { titulo: 'Atenciones médicas', columnas: ['Fecha', 'Tipo', 'Motivo', 'Diagnóstico', 'Doctor/a'],
      filas: registros.visitas.map(v => [fechaVisita(v), textoClases(v.clases), v.motivo, (v.diagnosticos ?? []).join(', '), juntar(v.doctor, v.especialidad)]) },
    { titulo: 'Convulsiones y espasmos', columnas: ['Fecha', 'Tipo', 'Duración', 'Descripción'],
      nota: episodios.length > maxEpisodios && `Se muestran los últimos ${maxEpisodios} de ${episodios.length}.`,
      filas: episodios.slice(0, maxEpisodios).map(e => [juntar(fechaCorta(e.fecha), textoHora(e.hora)), e.clase, e.minutos ? textoDuracion(e.minutos) : '', e.descripcion]) },
    { titulo: 'Terapias', columnas: ['Terapia', 'Cada cuánto'], filas: (ficha?.terapias ?? []).map(t => [t.nombre, t.frecuencia]) },
    { titulo: 'Vacunas', columnas: ['Vacuna', 'Dosis', 'Fecha'], filas: (ficha?.vacunas ?? []).map(v => [v.nombre, v.dosis, fechaCorta(v.fecha)]) },
    { titulo: 'Antecedentes familiares', columnas: ['Enfermedad o problema', 'Familiar', 'Detalle'], filas: (ficha?.familiares ?? []).map(f => [f.nombre, f.quien, f.detalle]) },
  ].filter(s => s.filas.length || s.nada);
}
