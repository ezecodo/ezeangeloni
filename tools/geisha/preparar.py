"""
La geisha del noren (Eze, 2026-12-06): una ilustración hecha con Gemini (no es una persona real) convertida en
vectores por partes, para animarla en el elemento `geisha` (src/cronovisor/elementos/geisha.ts).

  python3 tools/geisha/preparar.py [imagen.jpg]     (por defecto tools/geisha/geisha.jpg) → public/leo/geisha/geisha.json

1. La imagen se agranda ×2 y se reduce a sus tintas (`TINTAS`: el rojo del fondo, rojo oscuro, crema, negro, rojo).
2. Lo que no es fondo se parte en piezas sueltas (componentes conexos): la más grande es la figura; la rama es la segunda
   más las piezas que quedan cerca de ella (flores en ramitas finas que el umbral separa); lo demás, chico y suelto,
   son pétalos.
3. Cada parte, tinta por tinta, se vectoriza con potrace. Se guarda el `d` de cada trazo (en las coordenadas de
   potrace: x/10, y hacia arriba desde el alto ×2; el elemento lo deshace) y, por pétalo, su centro.
Los ojos (para el parpadeo) se miden a mano sobre la imagen original: `OJOS`, en el JSON.
"""
import json, os, re, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

AQUI = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, 'geisha.jpg')
OUT = os.path.join(AQUI, '../../public/leo/geisha/geisha.json')
S = 2
TINTAS = {'fondo': (150, 30, 26), 'oscuro': (95, 22, 20), 'crema': (240, 222, 200), 'negro': (28, 14, 12), 'rojo': (190, 45, 40)}
# los ojos en la imagen original (1456 × 720): borde de arriba (las pestañas) y de abajo, de la esquina de fuera a la de dentro
OJOS = [
  {'arriba': [[641, 261], [652, 256], [670, 255], [686, 262], [696, 279]], 'abajo': [[641, 261], [650, 272], [665, 279], [682, 281], [696, 279]]},
  {'arriba': [[740, 280], [750, 266], [765, 259], [782, 254], [799, 252]], 'abajo': [[740, 280], [755, 280], [771, 277], [787, 268], [799, 252]]},
]

im = Image.open(SRC).convert('RGB')
W, H = im.size
big = im.resize((W*S, H*S), Image.LANCZOS).filter(ImageFilter.MedianFilter(3))
pal = Image.new('P', (1, 1)); flat = []
for c in TINTAS.values(): flat += c
pal.putpalette(flat + [0]*(768 - len(flat)))
q = np.asarray(big.quantize(palette=pal, dither=Image.Dither.NONE))
nombres = list(TINTAS)

# las piezas
algo = ndimage.binary_opening(q != 0, iterations=1)
lab, n = ndimage.label(algo)
tam = ndimage.sum(algo, lab, range(1, n + 1))
orden = np.argsort(-tam) + 1
figura, rama = orden[0], orden[1]
cerca = ndimage.binary_dilation(lab == rama, iterations=26*S)
parte = np.zeros(q.shape, np.int32)          # 0 fondo, 1 figura, 2 rama, 3+ pétalos
parte[lab == figura] = 1
dentroFigura = ndimage.binary_fill_holes(lab == figura)
petalos = []
for k, sl in enumerate(ndimage.find_objects(lab)):
    i = k + 1
    if i in (figura,) or sl is None: continue
    m = lab == i
    if i == rama or cerca[m].mean() > .5: parte[m] = 2; continue
    if dentroFigura[m].mean() > .5: parte[m] = 1; continue
    if tam[k] < 30*S*S: continue                      # polvo
    petalos.append(i); parte[m] = 3 + len(petalos) - 1
# lo que el umbral dejó fuera de toda pieza (bordes finos) va con la figura si está dentro de ella
parte[(parte == 0) & dentroFigura & (q != 0)] = 1

# los colgantes del pelo (dos tiras de flores que cuelgan del peine, a la izquierda de la cara): se separan de la figura
# para mecerlos. Son lo claro (crema y rojo) dentro de su caja, con un poco de margen para llevarse su contorno; el hueco
# que dejan en la figura se rellena con la tinta más cercana de fuera (pelo o fondo), así al moverse no queda un agujero
COLGANTES = (560, 182, 617, 370)   # x0, y0, x1, y1 en la imagen original
EJE = (588, 180)                    # de donde cuelgan (bajo la flor del peine)
X0, Y0, X1, Y1 = (v*S for v in COLGANTES)
caja = np.zeros(q.shape, bool); caja[Y0:Y1, X0:X1] = True
claro = caja & ((q == nombres.index('crema')) | (q == nombres.index('rojo')))
colg = ndimage.binary_dilation(claro, iterations=2*S) & caja & (q != 0)
fuera = ~colg
_, (iy, ix) = ndimage.distance_transform_edt(colg, return_indices=True)
qc = q.copy()                                   # los colgantes, con sus tintas
q = q.copy(); q[colg] = q[iy[colg], ix[colg]]   # la figura, sin ellos
parte[colg] = parte[iy[colg], ix[colg]]
parte[(parte == 0) & dentroFigura & (q != 0)] = 1

def trazar(mascara):
    """vectoriza una máscara con potrace; devuelve el d (o None si está vacía)"""
    if not mascara.any(): return None
    with tempfile.TemporaryDirectory() as d:
        Image.fromarray(np.where(mascara, 0, 255).astype(np.uint8)).convert('1').save(f'{d}/m.pbm')
        subprocess.run(['potrace', f'{d}/m.pbm', '-s', '-o', f'{d}/m.svg', '-t', '4', '-a', '1.0', '-O', '0.4', '--flat'], check=True)
        svg = open(f'{d}/m.svg').read()
    ds = re.findall(r'<path d="([^"]+)"', svg)
    return ' '.join(x.replace('\n', ' ') for x in ds) or None

def capas(sel, tq=None):
    tq = q if tq is None else tq
    out = []
    for t in range(1, len(nombres)):
        d = trazar(sel & (tq == t))
        if d: out.append({'tinta': nombres[t], 'd': d})
    return out

datos = {
  'ancho': W, 'alto': H, 'S': S, 'tintas': {k: '#%02x%02x%02x' % v for k, v in TINTAS.items()}, 'ojos': OJOS,
  'figura': capas(parte == 1),
  'colgante': capas(colg, qc), 'colganteEje': list(EJE),
  'rama': capas(parte == 2),
  'petalos': [],
}
for j, i in enumerate(petalos):
    sel = parte == 3 + j
    ys, xs = np.nonzero(sel)
    datos['petalos'].append({'x': float(xs.mean())/S, 'y': float(ys.mean())/S, 'r': float(max(np.ptp(xs), np.ptp(ys)))/S/2 + 1, 'capas': capas(sel)})
# la caja de la rama, para su pivote
ys, xs = np.nonzero(parte == 2)
datos['ramaCaja'] = [float(xs.min())/S, float(ys.min())/S, float(xs.max())/S, float(ys.max())/S]
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(datos, open(OUT, 'w'), separators=(',', ':'))
print('pétalos', len(petalos), 'KB', os.path.getsize(OUT)//1024)
