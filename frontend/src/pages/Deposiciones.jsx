// Deposiciones: si cada niño hizo o no cada día; se pasa de la hoja que llenan los cuidadores
import { useCallback, useEffect, useRef, useState } from 'react';
import { useEstado } from '../estado.js';
import { irA, motivoDelServidor, mostrarToast } from '../acciones.js';
import { abrirClinico, descargar, verFicha } from '../accionesClinica.js';
import { getDeposicionesAPI, guardarDeposicionesAPI } from '../servicios/api.js';
import { fechaCorta, isoDe } from '../logica/clinica.js';
import { claveDe, diasDelMes, gruposControl, mesDe, nuevaMarca, otroMes, resumenDetalle, semanaDe, semanasDe, textoMes, tieneDetalle } from '../logica/deposiciones.js';
import { descargarMes } from '../logica/exportarDeposiciones.js';
import { nombreCompleto, nombreCorto, ordenResidentes } from '../logica/roperia.js';
import { Encabezado } from '../components/Comunes.jsx';
import { BotonDescargar } from '../components/BotonDescargar.jsx';

const esperaGuardar = 600;

// las marcas se ven al tocar y se mandan juntas un momento despues
function useMarcas(mes) {
  const [marcas, setMarcas] = useState(new Map());
  const [ultimas, setUltimas] = useState({});
  const [cargado, setCargado] = useState(null);
  // 'guardando', 'guardado', 'fallo' o null
  const [situacion, setSituacion] = useState(null);
  const porMandar = useRef(new Map());
  const mandando = useRef(false);
  const reloj = useRef(null);

  const mandar = useCallback(async function mandar() {
    clearTimeout(reloj.current);
    if (mandando.current || !porMandar.current.size) return;
    const lote = porMandar.current;
    porMandar.current = new Map();
    mandando.current = true;
    setSituacion('guardando');
    let bien = false;
    try {
      const res = await guardarDeposicionesAPI([...lote].map(([clave, marca]) => {
        const [residente_id, fecha] = clave.split('|');
        return { residente_id, fecha, ...marca };
      }));
      setUltimas(antes => ({ ...antes, ...res.ultimas }));
      bien = true;
    } catch (err) {
      mostrarToast(motivoDelServidor(err) || 'No se pudo guardar');
      // no se pierde lo marcado; si se volvio a tocar, vale lo ultimo
      porMandar.current = new Map([...lote, ...porMandar.current]);
    }
    mandando.current = false;
    setSituacion(bien ? 'guardado' : 'fallo');
    if (bien && porMandar.current.size) mandar();
  }, []);

  const cargar = useCallback(async () => {
    const libre = () => !mandando.current && !porMandar.current.size;
    if (!libre()) return true;
    const datos = await getDeposicionesAPI(mes);
    // se marco algo mientras llegaba: esto ya es viejo
    if (!libre()) return true;
    return datos;
  }, [mes]);

  useEffect(() => {
    let sigue = true;
    const traer = async inicio => {
      if (!inicio && document.visibilityState !== 'visible') return;
      try {
        // al cambiar de mes primero se guarda lo que falta
        if (inicio) await mandar();
        const datos = await cargar();
        if (!sigue) return;
        if (datos !== true) {
          setMarcas(new Map(datos.marcas.map(m => [claveDe(m.residente_id, m.fecha), m])));
          setUltimas(datos.ultimas);
          setCargado(mes);
        } else if (inicio) setTimeout(() => sigue && traer(true), 500);
      } catch (err) {
        console.error('No se pudieron cargar las deposiciones:', err);
        if (sigue && inicio) setCargado('fallo');
      }
    };
    traer(true);
    const alDia = setInterval(traer, 15 * 1000);
    // al salir o cambiar de pestaña no se espera
    const alSalir = () => (document.visibilityState === 'hidden' ? mandar() : traer());
    document.addEventListener('visibilitychange', alSalir);
    return () => {
      sigue = false;
      clearInterval(alDia);
      document.removeEventListener('visibilitychange', alSalir);
      mandar();
    };
  }, [mes, cargar, mandar]);

  // marca: { hizo } o con su detalle; hizo null la borra
  const marcar = (clave, marca) => {
    setMarcas(antes => new Map(antes).set(clave, marca));
    porMandar.current.set(clave, marca);
    setSituacion('guardando');
    clearTimeout(reloj.current);
    reloj.current = setTimeout(mandar, esperaGuardar);
  };
  return { marcas, ultimas, cargado, situacion, marcar, mandar };
}

const enPdf = datos => descargar(async () => {
  const { descargarPdfMes } = await import('../logica/pdfClinico.js');
  await descargarPdfMes(datos);
}, 'PDF');

const opciones = [[true, 'si', '✓', 'sí hizo'], [false, 'no', '✕', 'no hizo']];

export function Deposiciones() {
  const estado = useEstado();
  const hoy = isoDe(new Date());
  const [grupo, setGrupo] = useState(gruposControl[0]);
  const [mes, setMes] = useState(mesDe(hoy));
  const { marcas, ultimas, cargado, situacion, marcar, mandar } = useMarcas(mes);
  const [semana, setSemana] = useState(semanaDe(hoy));
  const ninos = estado.residentes.filter(r => r.casa === grupo).sort(ordenResidentes);
  const semanas = semanasDe(diasDelMes(mes));
  const dias = semanas[semana];
  // en el celular se ve un solo dia: el que se toca, o el de hoy
  const [tocado, setTocado] = useState(hoy);
  const elegido = (dias.find(d => d.iso === tocado) ?? dias.find(d => d.iso === hoy) ?? dias[0]).iso;
  // la ultima tiene menos dias: se completa para que las columnas no cambien de ancho
  const vacios = Array.from({ length: 7 - dias.length }, (_, i) => i);
  const listo = cargado === mes;
  const irAMes = n => {
    const nuevo = otroMes(mes, n);
    setMes(nuevo);
    // en el de hoy, la de hoy; hacia atras, la ultima; hacia adelante, la primera
    setSemana(nuevo === mesDe(hoy) ? semanaDe(hoy) : n > 0 ? 0 : semanasDe(diasDelMes(nuevo)).length - 1);
  };
  // con detalle no se cambia de un toque: se perderia lo escrito
  const tocar = (clave, valor, r, dia) => {
    const actual = marcas.get(clave);
    if (tieneDetalle(actual)) verDetalle(clave, { ...actual, hizo: valor }, r, dia);
    else marcar(clave, { hizo: nuevaMarca(actual?.hizo, valor) });
  };
  const verDetalle = (clave, marca, r, dia) => abrirClinico('deposicion', { residenteId: r.id, dia, marca, alGuardar: nueva => marcar(clave, nueva) });
  const ultimaDe = r => {
    const iso = ultimas[r.id];
    if (!iso) return '—';
    return iso.slice(0, 4) === hoy.slice(0, 4) ? fechaCorta(iso).slice(0, 6) : fechaCorta(iso);
  };

  return (
    <>
      <Encabezado titulo="Deposiciones" extra={<BotonDescargar hay={listo && ninos.length > 0} accion="descargar-deposiciones" formatos={[['PDF', 'Hoja del mes para imprimir', () => enPdf({ grupo, mes, ninos, marcas })], ['Excel', 'El mes en una tabla', () => descargar(() => descargarMes({ grupo, mes, ninos, marcas }))]]} />} />
      <div className="tabla">
        <div className="tabla-header barra-tabla control-barra">
          <div className="control-mes">
            <button type="button" className="paginacion-flecha" aria-label="Mes anterior" onClick={() => irAMes(-1)}>‹</button>
            <h2>{textoMes(mes)}</h2>
            <button type="button" className="paginacion-flecha" aria-label="Mes siguiente" onClick={() => irAMes(1)}>›</button>
          </div>
          <div className="control-semanas" role="group" aria-label="Días">
            {semanas.map((s, i) => <button key={s[0].iso} type="button" className={i === semana ? 'activo' : ''} aria-pressed={i === semana} onClick={() => setSemana(i)}>{s[0].numero}{s.length > 1 && ` – ${s.at(-1).numero}`}</button>)}
          </div>
          <span className="control-situacion" role="status">
            {situacion === 'guardando' ? 'Guardando…' : situacion === 'guardado' ? 'Guardado' : situacion === 'fallo' && <>Sin guardar. <button type="button" className="link" data-accion="reintentar" onClick={mandar}>Reintentar</button></>}
          </span>
          <div className="filtros" role="group" aria-label="Grupo">
            {gruposControl.map(g => <button key={g} type="button" className={g === grupo ? 'activo' : ''} aria-pressed={g === grupo} onClick={() => setGrupo(g)}>{g}</button>)}
          </div>
        </div>
        <div className="control-dias" role="group" aria-label="Día">
          {dias.map(d => <button key={d.iso} type="button" className={`${d.iso === elegido ? 'activo' : ''} ${d.iso === hoy ? 'hoy' : ''}`} aria-pressed={d.iso === elegido} disabled={d.iso > hoy} onClick={() => setTocado(d.iso)}><small>{d.dia}</small>{d.numero}</button>)}
          {vacios.map(i => <span key={i} />)}
        </div>
        {!ninos.length ? <div className="vacio">No hay niños en {grupo}</div> : cargado === 'fallo' ? <div className="vacio">No se pudo cargar. Se volverá a intentar en unos segundos.</div> : (
          <table className="control-tabla" aria-busy={!listo}>
            <thead>
              <tr>
                <th scope="col">NIÑO</th>
                {dias.map(d => <th key={d.iso} scope="col" className={d.iso === hoy ? 'hoy' : ''}><small>{d.dia}</small>{d.numero}</th>)}
                {vacios.map(i => <td key={i} />)}
                <th scope="col">ÚLTIMA VEZ</th>
              </tr>
            </thead>
            <tbody>
              {ninos.map(r => (
                <tr key={r.id}>
                  <th scope="row">
                    <button type="button" className="link" title={nombreCompleto(r)} onClick={() => { irA('Historial clínico'); verFicha(r.id); }}>{nombreCorto(r.nombre, r.apellidos)}</button>
                    <small className="en-celular">Última: {ultimaDe(r)}</small>
                  </th>
                  {dias.map(d => {
                    const clave = claveDe(r.id, d.iso);
                    const marca = (listo && marcas.get(clave)) || {};
                    const { hizo, quien } = marca;
                    return (
                      <td key={d.iso} className={d.iso === elegido ? 'elegido' : ''}>
                        <div className="control-marcas" role="group" title={quien && `Registrado por ${quien}`}>
                          {opciones.map(([valor, clase, signo, texto]) => (
                            <button key={clase} type="button" className={hizo === valor ? clase : ''} aria-pressed={hizo === valor} disabled={!listo || d.iso > hoy}
                              aria-label={`${nombreCorto(r.nombre, r.apellidos)}, ${fechaCorta(d.iso)}: ${texto}`} onClick={() => tocar(clave, valor, r, d.iso)}>{signo}</button>
                          ))}
                        </div>
                        {typeof hizo === 'boolean' && (
                          <button type="button" className={`control-detalle ${tieneDetalle(marca) ? 'con' : ''}`} data-accion="detalle" title={marca.nota || undefined} onClick={() => verDetalle(clave, marca, r, d.iso)}>
                            {tieneDetalle(marca) ? resumenDetalle(marca).join(' · ') : '+ Detalle'}
                          </button>
                        )}
                      </td>
                    );
                  })}
                  {vacios.map(i => <td key={i} />)}
                  <td>{ultimaDe(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {ninos.length > 0 && <p className="control-leyenda"><span><b className="si">✓</b> Sí hizo</span><span><b className="no">✕</b> No hizo</span><span>Para borrar una marca, tócala otra vez.</span></p>}
      </div>
    </>
  );
}
