// Agenda médica: calendario con las citas de todos los niños
import { useState } from 'react';
import { useEstado } from '../estado.js';
import { cambiar, cargarDatosDesdeDB, irA } from '../acciones.js';
import { abrirClinico, useAlDia, verFicha } from '../accionesClinica.js';
import { citaPasada, citasPendientes, diasSemana, fechaCorta, isoDe, masProxima, nombresMes, semanasDelMes, textoHora } from '../logica/clinica.js';
import { nombreCorto } from '../logica/roperia.js';
import { Encabezado } from '../components/Comunes.jsx';
import { Clase } from '../components/Clinica.jsx';

// las pendientes no lo dicen: ya se sabe por el cuadro en que estan
function Estado({ cita }) {
  if (cita.estado === 'pendiente') return <span />;
  const [texto, color] = { atendida: ['Atendida', 'verde'], cancelada: ['Cancelada', 'gris'] }[cita.estado];
  return <span className={`pastilla ${color}`}>{texto}</span>;
}

function Cita({ c, r, conFecha }) {
  const paso = citaPasada(c);
  return (
    <div className={`agenda-cita ${c.estado}`}>
      <span className="agenda-hora">{conFecha && <b>{fechaCorta(c.fecha)}</b>}{textoHora(c.hora) || 'Sin hora'}</span>
      <div>
        <button type="button" className="link" data-accion="ver-expediente" onClick={() => { irA('Historial clínico'); verFicha(c.residenteId); }}>{r ? nombreCorto(r.nombre, r.apellidos) : 'Niño retirado'}</button>
        <span className="clases-de"><Clase clase={c.clase} />{c.motivo}</span>
        <small>{[c.doctor, c.especialidad, r?.casa].filter(Boolean).join(' · ')}</small>
        {c.porque && <small>Motivo de cancelación: {c.porque}</small>}
      </div>
      <Estado cita={c} />
      <div className="agenda-acciones">
        {c.estado === 'pendiente' && c.fecha <= isoDe(new Date()) && r && (
          <button type="button" className="btn btn-verde" data-accion="registrar-cita" onClick={() => abrirClinico('visita', { residenteId: c.residenteId, cita: c, citaId: c.id })}>Asistió</button>
        )}
        {paso ? <button type="button" className="btn btn-blanco" data-accion="no-fue" onClick={() => abrirClinico('no-fue', { registro: c })}>No asistió</button>
          : <button type="button" className="btn btn-blanco" data-accion="editar-cita" onClick={() => abrirClinico('cita', { registro: c })}>Editar</button>}
      </div>
    </div>
  );
}

export function Agenda() {
  const estado = useEstado();
  const [verCerradas, setVerCerradas] = useState(false);
  useAlDia();
  const hoy = isoDe(new Date());
  const dia = estado.clinica.dia ?? hoy;
  const [mes, setMes] = useState(() => dia.slice(0, 7).split('-').map((n, i) => Number(n) - i));
  if (!estado.citas) {
    return <><Encabezado titulo="Agenda médica" /><div className="vacio">No se pudieron cargar las citas. <button type="button" className="link" onClick={() => cargarDatosDesdeDB()}>Volver a cargar</button></div></>;
  }
  const [anio, numeroMes] = mes;
  const mover = n => {
    const d = new Date(anio, numeroMes + n, 1);
    setMes([d.getFullYear(), d.getMonth()]);
  };
  const elegir = iso => {
    setMes(iso.slice(0, 7).split('-').map((n, i) => Number(n) - i));
    cambiar(e => (e.clinica.dia = iso));
  };
  const ninos = new Map(estado.residentes.map(r => [r.id, r]));
  // lo atendido o cancelado ya no cuenta: se ve aparte
  const pendientes = estado.citas.filter(c => c.estado === 'pendiente');
  const porDia = Map.groupBy(pendientes, c => c.fecha);
  const delDia = pendientes.filter(c => c.fecha === dia).sort(masProxima);
  const cerradas = estado.citas.filter(c => c.fecha === dia && c.estado !== 'pendiente').sort(masProxima);
  const atrasadas = estado.citas.filter(c => citaPasada(c) && c.fecha !== dia).sort(masProxima);
  const proximas = citasPendientes(estado.citas).filter(c => c.fecha !== dia);

  return (
    <>
      <Encabezado titulo="Agenda médica" extra={<button type="button" className="btn btn-verde" data-accion="nueva-cita" onClick={() => abrirClinico('cita', { fecha: dia })}>+ Nueva cita</button>} />
      <div className="expediente-marco"><div className="agenda">
        <section className="cuadro-clinico calendario">
          <header>
            <button type="button" className="paginacion-flecha" aria-label="Mes anterior" onClick={() => mover(-1)}>‹</button>
            <h2>{nombresMes[numeroMes]} {anio}</h2>
            <button type="button" className="paginacion-flecha" aria-label="Mes siguiente" onClick={() => mover(1)}>›</button>
          </header>
          <div className="calendario-dias">
            {diasSemana.map(d => <small key={d}>{d}</small>)}
            {semanasDelMes(anio, numeroMes).flat().map(({ iso, numero, delMes }) => {
              const citas = porDia.get(iso)?.length ?? 0;
              return (
                <button key={iso} type="button" className={`${delMes ? '' : 'otro-mes'} ${iso === dia ? 'elegido' : ''} ${iso === hoy ? 'hoy' : ''}`} data-dia={iso}
                  aria-pressed={iso === dia} aria-label={`${fechaCorta(iso)}${citas ? `, ${citas} ${citas === 1 ? 'cita' : 'citas'}` : ''}`} onClick={() => elegir(iso)}>
                  {numero}{citas > 0 && <span>{citas}</span>}
                </button>
              );
            })}
          </div>
          {dia !== hoy && <button type="button" className="link cuadro-pie" onClick={() => elegir(hoy)}>Ir a hoy</button>}
        </section>
        <div className="expediente-columna" tabIndex={0} role="region" aria-label="Citas">
          <section className="cuadro-clinico">
            <header><h2>{dia === hoy ? 'Hoy' : fechaCorta(dia)}</h2><small>{delDia.length} {delDia.length === 1 ? 'pendiente' : 'pendientes'}</small></header>
            {delDia.map(c => <Cita key={c.id} c={c} r={ninos.get(c.residenteId)} />)}
            {!delDia.length && <p className="sin-dato">No hay citas pendientes este día</p>}
            {cerradas.length > 0 && <button type="button" className="link cuadro-pie" data-accion="ver-cerradas" aria-expanded={verCerradas} onClick={() => setVerCerradas(!verCerradas)}>{verCerradas ? 'Ocultar' : 'Ver'} atendidas y canceladas ({cerradas.length})</button>}
            {verCerradas && cerradas.map(c => <Cita key={c.id} c={c} r={ninos.get(c.residenteId)} />)}
          </section>
          {atrasadas.length > 0 && <section className="cuadro-clinico"><header><h2>Citas por confirmar</h2></header>{atrasadas.map(c => <Cita key={c.id} c={c} r={ninos.get(c.residenteId)} conFecha />)}</section>}
          {proximas.length > 0 && (
            <section className="cuadro-clinico">
              <header><h2>Próximas citas</h2><small>{proximas.length} {proximas.length === 1 ? 'cita' : 'citas'}</small></header>
              <div className="agenda-lista">{proximas.map(c => <Cita key={c.id} c={c} r={ninos.get(c.residenteId)} conFecha />)}</div>
            </section>
          )}
        </div>
      </div></div>
    </>
  );
}
