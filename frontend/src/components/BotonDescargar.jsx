// "Descargar": al tocarlo se elige PDF o Excel. formatos: [[nombre, para que sirve, descargar]]
import { useEffect, useRef, useState } from 'react';
import { IconoDescargar } from '../assets/iconos.jsx';

export function BotonDescargar({ hay, accion, formatos }) {
  const [abierto, setAbierto] = useState(false);
  const [creando, setCreando] = useState(false);
  const caja = useRef(null);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = e => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !caja.current?.contains(e.target)) setAbierto(false);
    };
    document.addEventListener('pointerdown', cerrar);
    document.addEventListener('keydown', cerrar);
    return () => {
      document.removeEventListener('pointerdown', cerrar);
      document.removeEventListener('keydown', cerrar);
    };
  }, [abierto]);
  return (
    <div className="descargar" ref={caja}>
      <button type="button" className="btn-descargar" data-accion={accion} disabled={!hay || creando} aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <IconoDescargar /><span className="btn-descargar-texto">{creando ? 'Creando…' : 'Descargar'}</span>
      </button>
      {abierto && (
        <div className="descargar-menu" role="menu">
          {formatos.map(([nombre, detalle, descargar]) => (
            <button key={nombre} type="button" role="menuitem" data-formato={nombre} onClick={async () => {
              setAbierto(false);
              setCreando(true);
              await descargar();
              setCreando(false);
            }}><b>{nombre}</b><small>{detalle}</small></button>
          ))}
        </div>
      )}
    </div>
  );
}
