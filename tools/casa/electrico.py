"""El mapa eléctrico de la casa (variante oculta `electricidad` de public/casa/plano.json).

Cada circuito tiene su troncal (por el cielorraso abajo; por el contrapiso o el techo arriba) y sus puntos; este script
une cada punto con el lugar más cercano de la troncal, en ángulos rectos, y baja (o sube) por la pared.
Cambiar un punto: editarlo acá y correr `python3 tools/casa/electrico.py` (rehace la variante entera, no toca el resto).
"""
import json, re, sys
P = 'public/casa/plano.json'
ABAJO, PISO2, TECHO2 = 3.32, 3.56, 6.05  # alturas de los recorridos
T, L, B = 'toma', 'llave', 'boca'
TAB = [3.72, 1.5, 5.03]; TAB2 = [4.07, 5.2, 6.08]  # tablero principal (al pie de la escalera) y el de arriba

# (tipo, x, y, z, mira, nombre)
CIRCUITOS = [
 ('luces', '#ffe27a', 'abajo', [[3.72, 5.15], [4.42, 5.15], [4.42, 1.2]], [[4.42, 5.15], [4.42, 14.4]], [
  (B, 2.075, 2.95, 2.025, 0, 'dormitorio del fondo'), (L, 4.075, 1.1, 1.36, 'x-', 'dormitorio del fondo'), (L, .15, .95, 1.0, 'x+', 'luz desde la cama'),
  (B, 2.1, 1.95, 4.55, 0, 'adentro del placard de la escalera'),
  (B, 3.745, 2.95, 5.65, 0, 'pie de la escalera'), (B, .16, 3.0, 5.2, 0, 'descanso de la escalera'), (L, 3.75, 1.1, 6.275, 'z-', 'escalera, combinada con la de arriba'),
  (B, 2.075, 2.95, 9.16, 0, 'habitación 3'), (L, 4.075, 1.1, 10.85, 'x-', 'habitación 3'),
  (B, 5.775, 2.95, 10.1, 0, 'living'), (B, 3.225, 2.95, 13.74, 0, 'rincón de la tele'), (L, 7.325, 1.1, 9.0, 'x-', 'living y patio, al entrar'), (L, 3.9, 1.1, 12.05, 'z+', 'rincón de la tele'),
  (B, 5.775, 2.95, 3.975, 0, 'corredor'), (B, 5.775, 3.3, 1.6, 0, 'bajo el traslúcido'), (B, 7.4, 3.06, 2.05, 0, 'colgante de la mesa grande (caja prevista)'), (B, 9.5125, 2.95, 2.35, 0, 'cocina'), (L, 4.25, 1.15, 4.72, 'x+', 'corredor, mesa y cocina'),
  (B, 1.15, 2.95, 12.49, 0, 'pasito'), (L, 2.1, 1.1, 12.05, 'z+', 'pasito'), (B, 1.15, 2.95, 14.25, 0, 'baño'), (B, .16, 2.0, 13.45, 0, 'espejo del baño'), (L, 1.2, 1.1, 13.075, 'z+', 'baño')]),
 ('enchufes', '#ff9a3d', 'abajo', [[3.72, 5.22], [4.5, 5.22], [4.5, .5]], [[4.5, 5.22], [4.5, 14.2]], [
  (T, .15, .65, .95, 'x+', 'cama'), (T, .15, .65, 3.05, 'x+', 'cama'), (T, 3.0, .3, .15, 'z+', 'dormitorio del fondo'), (T, 4.075, .3, 3.3, 'x-', 'dormitorio del fondo'),
  (T, .15, .3, 8.2, 'x+', 'habitación 3'), (T, .15, .3, 10.6, 'x+', 'habitación 3'), (T, 2.0, .3, 11.9, 'z-', 'habitación 3'), (T, 4.075, .3, 9.4, 'x-', 'habitación 3'),
  (T, 7.325, .3, .45, 'x-', 'corredor'), (T, 7.325, .3, 5.05, 'x-', 'diván'), (T, 7.325, .3, 9.16, 'x-', 'mueble de las plantas'), (T, 4.25, .3, 9.52, 'x+', 'aspiradora'),
  (T, 7.325, .3, 12.0, 'x-', 'lámpara de pie'), (T, 4.6, .3, 15.35, 'z-', 'sofá'), (T, 2.375, .5, 13.95, 'x+', 'tele y sonido'), (T, 2.375, .5, 14.5, 'x+', 'tele y sonido'),
  (T, .15, 1.15, 13.95, 'x+', 'baño, al lado del espejo'),
  (T, 7.325, 3.25, 5.0, 'x-', 'motor de cortina (previsto)'), (T, 7.325, 3.25, 8.95, 'x-', 'motor de cortina (previsto)'), (T, 7.325, 3.25, 12.0, 'x-', 'motor de cortina (previsto)')]),
 ('cocina', '#ff5a5a', 'abajo', [[3.72, 5.08], [4.58, 5.08], [4.58, 4.5], [11.3, 4.5]], [[11.3, 4.5], [11.3, .4]], [
  (T, 8.5, 1.1, 4.625, 'z-', 'mesada'), (T, 11.475, 1.1, 1.15, 'x-', 'mesada'), (T, 11.475, 1.1, 3.4, 'x-', 'mesada'), (T, 10.36, .5, .15, 'z+', 'heladera'),
  (T, 11.475, .5, 1.2, 'x-', 'freezer'), (T, 11.475, .5, 2.32, 'x-', 'chispa y luz de la cocina a gas'), (T, 11.475, 2.3, 2.1, 'x-', 'campana'), (T, 10.75, 1.9, 4.625, 'z-', 'caldera')]),
 ('afuera', '#7fe06a', 'abajo', [[3.72, 5.29], [4.66, 5.29], [4.66, 8.96], [7.55, 8.96], [7.55, 15.2], [10.825, 15.2]], [[10.825, 15.2], [10.825, 30.2], [9.75, 30.2]], [
  (B, 7.52, 2.35, 9.05, 0, 'aplique del patio'), (B, 11.44, 2.3, 15.0, 0, 'aplique del mueble de jardín'), (T, 7.475, .5, 11.75, 'x+', 'patio, con tapa'), (T, 11.475, .95, 14.8, 'x-', 'mueble de jardín, con tapa'),
  (B, 10.825, 3.1, 16.5, 0, 'pasillo'), (B, 10.825, 3.3, 20.9, 0, 'pasillo'), (B, 10.825, 3.3, 23.7, 0, 'pasillo'), (B, 10.825, 3.3, 26.5, 0, 'pasillo'), (B, 10.825, 3.3, 29.3, 0, 'pasillo'), (B, 8.975, 2.95, 30.2, 0, 'entrada'),
  (L, 9.75, .9, 31.35, 'z-', 'pasillo, al entrar de la calle'), (L, 11.475, .9, 16.4, 'x-', 'pasillo, del lado del patio')]),
 ('luces', '#ffe27a', 'techo2', [[4.0, 6.08], [3.85, 6.08], [3.85, .6]], [[3.85, 6.08], [3.85, 14.5]], [
  (B, 2.075, 5.65, 2.025, 0, 'estar de arriba'), (B, .2, 5.95, 2.1, 0, 'luces de la biblioteca'), (B, 3.745, 5.65, 5.2, 0, 'llegada de la escalera'), (L, 4.075, 4.75, 5.1, 'x-', 'escalera (combinada), estar y terraza'),
  (B, 2.075, 5.65, 8.725, 0, 'dormitorio de arriba'), (L, 3.72, 4.7, 6.425, 'z+', 'dormitorio de arriba'), (L, .15, 4.55, 7.25, 'x+', 'luz desde la cama'), (B, 1.3, 5.9, 10.7, 0, 'adentro del placard'),
  (B, 3.225, 5.65, 12.3, 0, 'paso'), (L, 3.55, 4.7, 11.175, 'z+', 'paso'), (B, 1.15, 5.65, 12.3, 0, 'baño de arriba'), (B, .16, 5.6, 11.65, 0, 'espejo'), (L, 2.375, 4.7, 12.15, 'x+', 'baño de arriba, del lado de afuera: adentro quedaría pegada a la ducha'),
  (B, 3.075, 5.65, 14.5, 0, 'lavadero'), (L, 3.85, 4.7, 13.575, 'z+', 'lavadero')]),
 ('enchufes', '#ff9a3d', 'piso2', [[4.0, 6.15], [3.92, 6.15], [3.92, .4]], [[3.92, 6.15], [3.92, 11.8]], [
  (T, 1.5, 4.7, .15, 'z+', 'barra de tragos'), (T, 2.65, 3.95, .15, 'z+', 'heladerita'), (T, 4.075, 3.9, 3.2, 'x-', 'sofá'), (T, 4.075, 3.9, .6, 'x-', 'estar'),
  (T, .15, 4.25, 7.25, 'x+', 'cama'), (T, .15, 4.25, 9.35, 'x+', 'cama'), (T, 4.075, 3.9, 10.45, 'x-', 'dormitorio'), (T, .15, 4.75, 12.05, 'x+', 'baño de arriba, al lado del espejo')]),
 ('lavadero y bomba', '#c98bff', 'piso2', [[4.0, 6.02], [3.99, 6.02], [3.99, 15.1]], [[3.99, 15.1], [.6, 15.1]], [
  (T, 1.3, 4.7, 15.35, 'z-', 'lavarropas'), (T, .8, 4.2, 13.575, 'z+', 'bomba de agua')]),
 ('cocina de arriba', '#c98a5a', 'piso2', [[4.0, 5.96], [3.955, 5.96], [3.955, 15.17]], [[3.955, 15.17], [2.4, 15.17]], [
  (T, 3.7, 4.2, 15.35, 'z-', 'anafe de inducción y extractor'), (T, 3.38, 4.75, 15.35, 'z-', 'pava, tostadora o plancha'), (T, 2.42, 3.95, 15.35, 'z-', 'heladera chica')]),
 ('aire acondicionado', '#7aa7ff', 'techo2', [[4.0, 6.14], [3.78, 6.14], [3.78, 10.1]], [[3.78, 10.1], [3.78, 10.12]], [(T, 4.075, 5.75, 10.09, 'x-', 'aire del dormitorio de arriba')]),
 ('afuera', '#7fe06a', 'techo2', [[4.0, 6.2], [4.3, 6.2], [4.3, 3.4], [7.45, 3.4]], [[4.3, 6.2], [4.3, 10.9]], [
  (B, 4.27, 5.55, 6.45, 0, 'aplique de la terraza'), (B, 4.27, 5.55, 10.75, 0, 'aplique de la terraza'), (T, 4.225, 4.1, 10.5, 'x+', 'terraza, con tapa'), (L, 4.075, 4.7, 10.2, 'x-', 'terraza, desde el dormitorio')]),
]
# lo que no sale de una troncal: la acometida, el tablero de arriba, la terraza de la cocina, el pino y la línea finita del portero e internet
SUELTOS = [
 ('del medidor al tablero (a confirmar)', '#f4f1ea', True, [[[9.0, 1.2, 31.42], [9.0, 3.42, 31.42], [9.0, 3.42, 30.05], [10.7, 3.42, 30.05], [10.7, 3.42, 15.35], [7.65, 3.42, 15.35], [7.65, 3.42, 8.85], [4.74, 3.42, 8.85], [4.74, 3.42, 5.36], [3.65, 3.42, 5.36], [3.65, 3.42, 5.05], [3.65, 1.7, 5.05]]], []),
 ('entre los dos tableros', '#ff9ad5', False, [[[3.8, 1.7, 5.05], [3.8, 3.56, 5.05], [3.8, 3.56, 6.08], [4.05, 3.56, 6.08], [4.05, 5.0, 6.08]]], [('tablero', *TAB, 'z+', 'tablero principal'), ('tablero', *TAB2, 'x-', 'tablero de arriba')]),
 ('afuera', '#7fe06a', False, [[[7.45, 6.05, 3.4], [7.45, 3.56, 3.4], [7.45, 3.56, .25], [9.6, 3.56, .25], [9.6, 4.3, .16]], [[9.0, 3.56, .25], [9.0, 5.2, .2]], [[7.45, 3.56, 3.4], [8.65, 3.56, 4.5], [8.65, 4.8, 4.5]],
   [[7.55, 3.32, 8.96], [7.55, -.12, 8.96], [8.4, -.12, 8.96], [8.4, .2, 9.05]]],
   [(T, 9.6, 4.3, .15, 'z+', 'parrilla, con tapa'), (B, 9.0, 5.2, .2, 0, 'aplique de la parrilla'), (L, 8.65, 4.95, 4.5, 0, 'motor de la lona'), (B, 8.4, .2, 9.05, 0, 'luz del pino')]),
 ('portero e internet', '#54d6cf', False, [[[9.75, 1.25, 31.6], [9.75, 3.24, 31.45], [9.75, 3.24, 30.4], [10.95, 3.24, 30.4], [10.95, 3.24, 15.05], [7.62, 3.24, 15.05], [7.62, 3.24, 9.12], [4.3, 3.24, 9.12], [4.3, 3.24, 9.6], [4.3, 1.45, 9.6]],
   [[4.3, 3.24, 9.6], [4.3, 3.24, 14.22], [2.4, 3.24, 14.22], [2.4, .5, 14.22]], [[4.3, 3.24, 9.6], [4.3, 3.24, 6.5], [4.0, 3.6, 6.5], [4.0, 3.62, 3.6], [4.06, 5.9, 3.6]]],
   [(L, 9.75, 1.25, 31.65, 'z+', 'portero, en la calle'), (L, 4.25, 1.45, 9.55, 'x+', 'portero, adentro'), (T, 2.375, .5, 14.22, 'x+', 'internet, en la tele'), (B, 4.06, 5.9, 3.6, 0, 'antena de wifi de arriba')]),
]
NOTA = ('Electricidad (Eze, 2026-12-28; primer trazado, para hablar con un electricista matriculado, que calcula los cables y las protecciones). Tablero principal al pie de la escalera, seco y en el centro de la casa, y otro chico arriba, '
 'para cortar un piso sin apagar el otro. Los circuitos van separados: luces, enchufes, cocina, lavadero con la bomba, cocina de arriba (el anafe de inducción pide su propio cable), y todo lo de afuera con su propio disyuntor, así una luz mojada no deja la casa a oscuras. '
 'Abajo todo corre por el cielorraso y baja por las paredes: no se rompe ningún piso viejo; arriba, los enchufes por el contrapiso nuevo. La escalera se prende y se apaga desde los dos pisos, y el pasillo desde las dos puntas. '
 'Previsto, sólo la caja y el caño: colgante sobre la mesa grande, motor en las tres cortinas. Aire acondicionado sólo en el dormitorio de arriba, con su línea propia: la parte de afuera va en la terraza, justo del otro lado de la pared, y su agua al desagüe de la terraza. Portero en la puerta de calle e internet a la tele y arriba, por un caño aparte. '
 'Obligatorio: puesta a tierra con jabalina y disyuntor diferencial. A CONFIRMAR, en punteado: dónde está el medidor y por dónde viene el cable; son más de 35 m, así que tiene que ser grueso para que no caiga la tensión.')

r3 = lambda p: [round(v, 3) for v in p]
def cerca(p, segs):  # el punto de la troncal más cercano, en planta
    m = None
    for (ax, az), (bx, bz) in segs:
        L2 = (bx - ax) ** 2 + (bz - az) ** 2 or 1; t = max(0, min(1, ((p[0] - ax) * (bx - ax) + (p[1] - az) * (bz - az)) / L2))
        q = (ax + t * (bx - ax), az + t * (bz - az)); d = abs(q[0] - p[0]) + abs(q[1] - p[1])
        if m is None or d < m[0]: m = (d, q)
    return m[1]
def limpio(t):
    o = []
    for p in t:
        if not o or max(abs(a - b) for a, b in zip(o[-1], p)) > .004: o.append(p)
    return o
redes = []
for sis, col, por, t1, t2, pts in CIRCUITOS:
    y = {'abajo': ABAJO, 'piso2': PISO2, 'techo2': TECHO2}[por]; tab = TAB if por == 'abajo' else TAB2
    sube = [[t1[0][0], tab[1], tab[2] if por == 'abajo' else t1[0][1]]]
    tramos = [sube + [[a, y, b] for a, b in t1], [[a, y, b] for a, b in t2]]
    segs = [*zip(t1, t1[1:]), *zip(t2, t2[1:])]
    if sis == 'cocina': segs = [s for s in segs if s[0][0] > 4.57 and s[1][1] <= 4.5]
    marcas = []
    for tipo, x, yy, z, mira, nom in pts:
        qx, qz = cerca((x, z), segs); tramos.append(limpio([[qx, y, qz], [x, y, qz], [x, y, z], [x, yy, z]]))
        marcas.append((tipo, x, yy, z, mira, nom))
    redes.append((sis, col, False, tramos, marcas))
redes += SUELTOS
def fila(sis, col, pt, tramos, marcas):
    d = {'mapa': 'luz', 'sistema': sis, 'color': col, 'grosor': .011, 'puntos': [], 'tramos': [[r3(p) for p in t] for t in tramos if len(limpio(t)) > 1],
         'marcas': [{'tipo': m[0], 'en': r3(m[1:4]), **({'mira': m[4]} if m[4] else {}), 'nombre': m[5]} for m in marcas]}
    if pt: d['punteado'] = True
    return '        ' + json.dumps(d, ensure_ascii=False)
var = ('    {\n      "id": "electricidad",\n      "oculta": true,\n      "nombre": "Electricidad",\n      "requiere": ["planta-alta", "living-l", "bano-chico", "caldera-mural", "patio-canteros"],\n      "nota": %s,\n'
       '      "muebles": [\n        {"tipo": "aplique", "en": [0.155, 5.2], "mira": "x+", "y": 3.0},\n        {"tipo": "aire", "en": [4.075, 10.56], "mira": "x-", "y": 5.74},\n        {"tipo": "aire-afuera", "en": [4.225, 11.4], "mira": "x+"}\n      ],\n      "redes": [\n%s\n      ]\n    }') % (json.dumps(NOTA, ensure_ascii=False), ',\n'.join(fila(*r) for r in redes))
s = open(P).read()
s = re.sub(r',\n    \{\n      "id": "electricidad",.*?\n    \}(?=\n|,)', '', s, flags=re.S)
if '"electricidad"' not in s: s, n = re.subn(r'("id": "casa-nueva".*?"requiere": \[.*?)("agua-cloacas")', r'\1\2, "electricidad"', s, count=1, flags=re.S); assert n == 1
k = s.rindex('\n  ]'); s = s[:k] + ',\n' + var + s[k:]
o = json.loads(s); q = o['propuestas'][-1]; assert q['id'] == 'electricidad' and sum(p['id'] == 'electricidad' for p in o['propuestas']) == 1
open(P, 'w').write(s)
from collections import Counter
print(Counter(m['tipo'] for r in q['redes'] for m in r['marcas']))
for r in q['redes']: print(r['sistema'], round(sum(sum(((a - b) ** 2) for a, b in zip(u, v)) ** .5 for t in r['tramos'] for u, v in zip(t, t[1:]))), 'm')
