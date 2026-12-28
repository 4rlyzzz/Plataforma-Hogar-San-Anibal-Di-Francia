from collections import Counter

from django.core.management.base import BaseCommand, CommandError

from api import categorias
from api.couchdb_service import get_documents_by_type, slug, update_document


class Command(BaseCommand):
    help = ('Pasa a nombre completo los niños guardados en "Para quién" de los movimientos ("Mateo Quispe" -> '
            '"Mateo Alejandro Quispe Mamani"). Los escritos a mano se unen con --igual "Como se escribio=Nombre completo" '
            '(sin tildes tambien vale). Ej: python manage.py nombres_completos --igual "Yeferson=Yeferson Reynel Velazco Ccama" '
            '(sin --si solo muestra lo que cambiaria)')

    def add_arguments(self, parser):
        parser.add_argument('--igual', nargs='+', default=[], help='"Como se escribio=Nombre completo del niño de Tallas"')
        parser.add_argument('--si', action='store_true', help='Guardar los cambios (sin esto solo los muestra)')

    def handle(self, *args, igual=(), si=False, **opciones):
        residentes, status = get_documents_by_type('residente')
        if status != 200:
            raise CommandError(f'No se pudieron leer los niños ({status})')
        movimientos, status = get_documents_by_type('movimiento')
        if status != 200:
            raise CommandError(f'No se pudieron leer los movimientos ({status})')
        completas = categorias.etiquetas_ninos(residentes)
        cortas = categorias.etiquetas_ninos(residentes, completo=False)

        equivale = {}
        for clave, quienes in self._agrupar(residentes).items():
            if len(quienes) == 1:
                equivale[clave] = completas[quienes[0]]
        for r in residentes:
            equivale[slug(cortas[r['_id']])] = completas[r['_id']]
            equivale[slug(completas[r['_id']])] = completas[r['_id']]
        por_completo = {slug(v): v for v in completas.values()}
        for par in igual:
            antes, _, despues = (p.strip() for p in par.partition('='))
            if not antes or not despues:
                raise CommandError(f'--igual "{par}": escribelo como "Como se escribio=Nombre completo"')
            if slug(despues) not in por_completo:
                raise CommandError(f'--igual "{par}": no hay un niño en Tallas que se llame "{despues}"')
            equivale[slug(antes)] = por_completo[slug(despues)]

        cambios, quedan, por_cambiar = Counter(), Counter(), []
        for m in movimientos:
            para = m.get('para')
            if not isinstance(para, list) or not para:
                continue
            nuevo = list(dict.fromkeys(equivale.get(slug(n), n) for n in para))
            for n in para:
                if slug(n) in equivale and equivale[slug(n)] != n:
                    cambios[(n, equivale[slug(n)])] += 1
                elif slug(n) not in equivale:
                    quedan[n] += 1
            if nuevo != para:
                por_cambiar.append((m, nuevo))

        for (antes, despues), n in sorted(cambios.items()):
            self.stdout.write(f'  {antes} -> {despues}  ({n})')
        for nombre, n in sorted(quedan.items()):
            self.stdout.write(f'  SIN NIÑO EN TALLAS: {nombre}  ({n})  (se queda asi; para unirlo: --igual "{nombre}=Nombre completo")')
        self.stdout.write(f'{len(por_cambiar)} movimientos por cambiar.')
        if not por_cambiar or not si:
            if por_cambiar:
                self.stdout.write('Nada guardado. Revisa la lista y repite el comando con --si')
            return

        errores = 0
        for m, nuevo in por_cambiar:
            _, status = update_document(m['_id'], {**{k: v for k, v in m.items() if not k.startswith('_')}, 'para': nuevo},
                                        m['_rev'], 'movimiento')
            if status not in (200, 201):
                errores += 1
                self.stderr.write(f'  ERROR {m["_id"]}: {status}')
        if errores:
            raise CommandError(f'{errores} no se pudieron cambiar: vuelve a correr el comando (los que ya estan no se repiten)')
        self.stdout.write(self.style.SUCCESS(f'Listo: {len(por_cambiar)} movimientos con el nombre completo.'))

    @staticmethod
    def _agrupar(residentes):
        grupos = {}
        for r in residentes:
            corto = categorias.nombre_corto(r.get('nombre'), r.get('apellidos'))
            primero = (str(r.get('nombre') or '').split() or [''])[0]
            claves = {slug(corto), slug(r.get('nombre')), slug(primero), slug(f"{r.get('nombre')} ({r.get('casa')})"), slug(f"{primero} ({r.get('casa')})")}
            for clave in claves - {''}:
                grupos.setdefault(clave, []).append(r['_id'])
        return grupos
