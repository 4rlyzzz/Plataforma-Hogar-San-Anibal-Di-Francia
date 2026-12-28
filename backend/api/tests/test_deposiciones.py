"""Control de deposiciones."""
from datetime import timedelta

from api.movimientos import _hoy

from .base import PruebaAPI

RUTA = '/api/clinica/deposiciones/'


class DeposicionesTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.ninos = [self.couch.poner('residente', {'_id': f'residente:angelitos:{n}', 'nombre': n, 'casa': 'Angelitos'})['_id'] for n in ('mateo', 'thiago')]
        self.entrar_como(self.admin)

    def marcar(self, *cambios):
        return self.client.put(RUTA, {'cambios': [{'residente_id': n, 'fecha': f, 'hizo': h} for n, f, h in cambios]}, format='json')

    def marcas(self, mes):
        return {(m['residente_id'], m['fecha']): m['hizo'] for m in self.client.get(RUTA, {'mes': mes}).data['marcas']}

    def test_marca_cambia_y_borra(self):
        a, b = self.ninos
        r = self.marcar((a, '2026-11-30', True), (a, '2026-12-01', False), (b, '2026-12-01', True))
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['ultimas'], {a: '2026-11-30', b: '2026-12-01'})
        self.assertEqual(self.marcas('2026-12'), {(a, '2026-12-01'): False, (b, '2026-12-01'): True})
        # solo cambia el día que llega
        self.marcar((a, '2026-12-02', True))
        self.assertEqual(self.marcar((a, '2026-12-01', None)).data['ultimas'], {a: '2026-12-02'})
        self.assertEqual(self.marcas('2026-12'), {(a, '2026-12-02'): True, (b, '2026-12-01'): True})
        self.assertEqual(len(self.couch.todos('deposicion')), 3)
        self.assertEqual(self.client.get(RUTA, {'mes': '2026-12'}).data['marcas'][0]['quien'], 'Dirección')

    def test_dos_personas_a_la_vez(self):
        a = self.ninos[0]
        self.marcar((a, '2026-12-01', True))
        self.couch.conflictos['casa_clinica'] = 2
        self.assertEqual(self.marcar((a, '2026-12-02', True)).status_code, 200)
        self.assertEqual(len(self.marcas('2026-12')), 2)

    def test_detalle_opcional(self):
        a = self.ninos[0]
        def detalle(**x):
            return self.client.put(RUTA, {'cambios': [{'residente_id': a, 'fecha': '2026-12-01', **x}]}, format='json').status_code
        def guardado():
            return {k: v for k, v in self.client.get(RUTA, {'mes': '2026-12'}).data['marcas'][0].items() if k in ('hizo', 'veces', 'forma', 'nota')}
        self.assertEqual(detalle(hizo=True, veces=3, forma='Líquida', nota='se le dio suero'), 200)
        completo = {'hizo': True, 'veces': 3, 'forma': 'Líquida', 'nota': 'Se le dio suero'}
        self.assertEqual(guardado(), completo)
        # volver a marcar lo mismo no borra el detalle; si no hizo, solo queda la nota
        self.marcar((a, '2026-12-01', True))
        self.assertEqual(guardado(), completo)
        detalle(hizo=False, veces=3, forma='Dura', nota='laxante')
        self.assertEqual(guardado(), {'hizo': False, 'veces': None, 'forma': '', 'nota': 'Laxante'})
        for malo in ({'veces': 0}, {'veces': 5}, {'veces': '2'}, {'veces': True}, {'forma': 'Rara'}, {'nota': 'x' * 121}, {'nota': 5}):
            self.assertEqual(detalle(hizo=True, **malo), 400, malo)

    def test_datos_malos(self):
        a = self.ninos[0]
        manana = (_hoy() + timedelta(days=1)).isoformat()
        for malo in ((a, manana, True), (a, 'ayer', True), (a, '2026-02-31', True), (a, '2026-12-01', 'si'), (a, '2026-12-01', 1), (5, '2026-12-01', True)):
            self.assertEqual(self.marcar(malo).status_code, 400, malo)
        self.assertEqual(self.marcar().status_code, 400)
        self.assertEqual(self.client.put(RUTA, [], format='json').status_code, 400)
        self.assertEqual(self.marcar(('residente:x', '2026-12-01', True)).status_code, 404)
        self.assertEqual(self.couch.todos('deposicion'), [])

    def test_permisos_y_quitar_al_nino(self):
        a = self.ninos[0]
        self.marcar((a, '2026-12-01', True))
        rev = self.couch.leer('residente', a)['_rev']
        self.assertEqual(self.client.delete(f'/api/residentes/{a}/?_rev={rev}').status_code, 409)
        self.entrar_como(self.usuario)
        self.assertEqual(self.client.get(RUTA).status_code, 403)
        self.assertEqual(self.marcar((a, '2026-12-01', False)).status_code, 403)

    def test_base_caida(self):
        self.couch.caida = True
        self.assertEqual(self.client.get(RUTA, {'mes': '2026-12'}).status_code, 503)
