// detalle de un dia en Deposiciones: cuantas veces, como fue y una nota; todo es opcional
import { useState } from 'react';
import { estado } from '../estado.js';
import { cerrarModal, leer } from '../acciones.js';
import { largos, reglas } from '../validacion.js';
import { fechaCorta } from '../logica/clinica.js';
import { formas, vecesAlDia } from '../logica/deposiciones.js';
import { nombreCompleto } from '../logica/roperia.js';
import { IconoControl } from '../assets/iconos.jsx';
import { useFormulario, Fondo, Cabecera, Botones, MensajeError } from './Formulario.jsx';

// tocar la elegida la quita, si se puede quitar
function Grupo({ titulo, opciones, valor, alElegir, fijo = false }) {
  return (
    <div className="campo">
      <label>{titulo}</label>
      <div className="clases-atencion" role="group" aria-label={titulo}>
        {opciones.map(([v, texto]) => <button key={texto} type="button" className={v === valor ? 'activo' : ''} aria-pressed={v === valor} onClick={() => alElegir(v === valor && !fijo ? null : v)}>{texto}</button>)}
      </div>
    </div>
  );
}

export function ModalDeposicion({ modal }) {
  const f = useFormulario();
  const { marca, dia, alGuardar } = modal;
  const [hizo, setHizo] = useState(marca.hizo);
  const [veces, setVeces] = useState(marca.veces ?? null);
  const [forma, setForma] = useState(marca.forma || null);
  const r = estado.residentes.find(x => x.id === modal.residenteId);
  const guardar = nueva => {
    alGuardar(nueva);
    cerrarModal();
  };
  return (
    <Fondo>
      <form className="modal" id="form-deposicion" ref={f.formulario} noValidate
        onSubmit={e => f.enviar(e, v => guardar({ hizo, veces: hizo ? veces : null, forma: hizo ? forma ?? '' : '', nota: leer(v, 'nota', reglas.notaDeposicion) }))}>
        <Cabecera codigo={<IconoControl />} color="verde" titulo={`Detalle del ${fechaCorta(dia)}`} subtitulo={r && nombreCompleto(r)} />
        <div className="modal-cuerpo">
          <Grupo titulo="DEPOSICIÓN" opciones={[[true, '✓ Sí hizo'], [false, '✕ No hizo']]} valor={hizo} alElegir={setHizo} fijo />
          {hizo && <Grupo titulo="VECES EN EL DÍA (OPCIONAL)" opciones={vecesAlDia} valor={veces} alElegir={setVeces} />}
          {hizo && <Grupo titulo="CONSISTENCIA (OPCIONAL)" opciones={formas.map(x => [x, x])} valor={forma} alElegir={setForma} />}
          <div className="campo">
            <label htmlFor="nota">NOTA (OPCIONAL)</label>
            <input id="nota" name="nota" type="text" autoComplete="off" maxLength={largos.motivo} defaultValue={marca.nota} placeholder="Ej. Se le dio laxante" />
          </div>
          <button type="button" className="link link-rojo" data-accion="borrar-marca" onClick={() => guardar({ hizo: null })}>Borrar registro del día</button>
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Guardar" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}
