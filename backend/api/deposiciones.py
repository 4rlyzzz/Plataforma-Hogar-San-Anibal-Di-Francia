"""Control de deposiciones: un sí o no por niño y por día.

Un documento por niño y por mes ('deposicion:<niño>:2026-12'), en la base clínica.
dias: {'21': {'hizo': True, 'quien': 'Rosario', 'veces': 3, 'forma': 'Líquida', 'nota': '…'}}; el detalle es opcional
y el día que no está es que nadie lo registró.
"""
from datetime import date

from rest_framework.response import Response
from rest_framework.views import APIView

from .authentication import VeClinico
from .clinica import DatoInvalido, _linea
from .couchdb_service import actualizar_con_reintento, create_document, get_document_by_id, get_documents_by_type
from .movimientos import _hoy

# una hoja entera: 30 niños por 31 días
MAX_CAMBIOS = 1000
# igual que en frontend/src/logica/deposiciones.js; 4 es '4 o más'
MAX_VECES = 4
FORMAS = ('Normal', 'Dura', 'Líquida')
DETALLE = ('veces', 'forma', 'nota')


def _ultima(docs):
    """El último día que hizo, o '' si no hay ninguno."""
    return max((f"{d['mes']}-{dia}" for d in docs for dia, x in d['dias'].items() if x['hizo']), default='')


def _por_nino(docs):
    ninos = {}
    for d in docs:
        ninos.setdefault(d['residente_id'], []).append(d)
    return ninos


def _marca_desde(c):
    """{'hizo', y lo que tenga de detalle}; None si se borra. Sin detalle en lo que llega, no se toca el que hay."""
    hizo = c['hizo']
    if hizo is None:
        return None
    if not any(x in c for x in DETALLE):
        return {'hizo': hizo}
    veces, forma = c.get('veces'), c.get('forma')
    if veces is not None and (not isinstance(veces, int) or isinstance(veces, bool) or not 1 <= veces <= MAX_VECES) or forma and forma not in FORMAS:
        raise DatoInvalido('El detalle no es válido')
    # cuántas veces y cómo fue: solo si hizo
    return {'hizo': hizo, 'veces': veces if hizo else None, 'forma': (forma or '') if hizo else '', 'nota': _linea(c.get('nota'), 120, 'La nota')}


def _cambios_desde(datos):
    """{(niño, '2026-12'): {'21': la marca, o None si se borra}}; None si algo no es válido."""
    lista = datos.get('cambios') if isinstance(datos, dict) else None
    if not isinstance(lista, list) or not 0 < len(lista) <= MAX_CAMBIOS:
        return None
    juntos = {}
    for c in lista:
        if not isinstance(c, dict) or not isinstance(c.get('residente_id'), str) or 'hizo' not in c or not isinstance(c['hizo'], (bool, type(None))):
            return None
        try:
            fecha = date.fromisoformat(str(c.get('fecha')))
        except ValueError:
            return None
        if not date(2000, 1, 1) <= fecha <= _hoy():
            return None
        juntos.setdefault((c['residente_id'], fecha.isoformat()[:7]), {})[f'{fecha.day:02}'] = _marca_desde(c)
    return juntos


def _guardar(residente_id, mes, marcas, quien):
    """Solo toca los días que llegaron: otra persona puede estar llenando los demás. -> status"""
    def con_marcas(dias):
        nuevos = {dia: x for dia, x in dias.items() if dia not in marcas}
        for dia, marca in marcas.items():
            if marca:
                antes = dias.get(dia, {})
                nuevos[dia] = {**(antes if antes.get('hizo') == marca['hizo'] else {}), **marca, 'quien': quien}
        return nuevos

    doc_id = f'deposicion:{residente_id}:{mes}'

    def actualizar():
        return actualizar_con_reintento(doc_id, 'deposicion', lambda doc: {'dias': con_marcas(doc.get('dias', {}))})[1]

    status = actualizar()
    if status == 404:
        status = create_document({'tipo': 'deposicion', 'residente_id': residente_id, 'mes': mes, 'dias': con_marcas({})}, doc_id)[1]
        # lo creó otra persona mientras tanto
        if status == 409:
            status = actualizar()
    return status


class DeposicionesView(APIView):
    permission_classes = [VeClinico]

    def get(self, request):
        """Las marcas de un mes (?mes=2026-12) y la última vez de cada niño."""
        docs, status = get_documents_by_type('deposicion')
        if status not in (200, 404):
            return Response({'error': 'Error al consultar la base de datos'}, status=503)
        docs = docs if status == 200 else []
        mes = request.query_params.get('mes')
        return Response({
            'marcas': [{'residente_id': d['residente_id'], 'fecha': f'{mes}-{dia}', **x} for d in docs if d['mes'] == mes for dia, x in d['dias'].items()],
            'ultimas': {nino: _ultima(suyos) for nino, suyos in _por_nino(docs).items()},
        })

    def put(self, request):
        """{'cambios': [{residente_id, fecha, hizo}]}; hizo None borra la marca."""
        try:
            cambios = _cambios_desde(request.data)
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        if cambios is None:
            return Response({'error': 'Datos no válidos'}, status=400)
        ninos = {nino for nino, _ in cambios}
        for nino in ninos:
            _, status = get_document_by_id(nino, 'residente')
            if status == 404:
                return Response({'error': 'Ese niño ya no está en la lista: recarga la página'}, status=404)
            if status != 200:
                return Response({'error': 'Error al consultar la base de datos'}, status=503)
        quien = getattr(request.user, 'nombre', '')
        # si una falla se avisa; volver a mandar todo no repite nada
        if any(_guardar(nino, mes, marcas, quien) not in (200, 201) for (nino, mes), marcas in cambios.items()):
            return Response({'error': 'No se pudo guardar: vuelve a intentarlo'}, status=503)
        docs, status = get_documents_by_type('deposicion')
        suyos = _por_nino(docs) if status == 200 else {}
        return Response({'ultimas': {nino: _ultima(suyos[nino]) for nino in ninos if nino in suyos}})
