// descargar el historial de un niño: el formato y que partes lleva
import { useState } from 'react';
import { estado } from '../estado.js';
import { cerrarModal } from '../acciones.js';
import { descargarHistorialDe, partesDe } from '../accionesClinica.js';
import { nombreCompleto } from '../logica/roperia.js';
import { IconoClinica } from '../assets/iconos.jsx';
import { Botones, Cabecera, Fondo } from './Formulario.jsx';

export function ModalDescargarFicha({ modal }) {
  const r = estado.residentes.find(x => x.id === modal.residenteId);
  const [partes] = useState(() => (r && estado.clinica.registros ? partesDe(r).map(p => p.titulo) : []));
  const [formato, setFormato] = useState('PDF');
  const [elegidas, setElegidas] = useState(partes);
  const todas = elegidas.length === partes.length;
  if (!r) return null;
  return (
    <Fondo>
      <form className="modal" id="form-descargar" noValidate onSubmit={e => {
        e.preventDefault();
        cerrarModal();
        descargarHistorialDe(r, formato, elegidas);
      }}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo="Descargar historial" subtitulo={nombreCompleto(r)} />
        <div className="modal-cuerpo">
          <div className="campo">
            <label>FORMATO</label>
            <div className="clases-atencion" role="group" aria-label="Formato">
              {['PDF', 'Excel'].map(x => <button key={x} type="button" data-formato={x} className={x === formato ? 'activo' : ''} aria-pressed={x === formato} onClick={() => setFormato(x)}>{x}</button>)}
            </div>
          </div>
          <div className="campo">
            <label className="partes-titulo">CONTENIDO <button type="button" className="link" data-accion="todas-las-partes" onClick={() => setElegidas(todas ? [] : partes)}>{todas ? 'Quitar todo' : 'Marcar todo'}</button></label>
            <div className="partes-ficha">
              <label className="check-campo"><input type="checkbox" checked disabled /> Alergias (siempre)</label>
              {partes.map(p => (
                <label key={p} className="check-campo"><input type="checkbox" name={`parte-${p}`} checked={elegidas.includes(p)} onChange={e => setElegidas(e.target.checked ? [...elegidas, p] : elegidas.filter(x => x !== p))} /> {p}</label>
              ))}
            </div>
          </div>
        </div>
        <Botones textoGuardar="Descargar" />
      </form>
    </Fondo>
  );
}
