"""
Las olambrillas de la casa de Eze (fotos suyas del 2026-12-28), vectorizadas para dibujarlas en el suelo de /casa/.

  python3 tools/casa/olambrillas.py <carpeta con 22.jpg 23.jpg 24.jpg 25.jpg> [carpeta para mirar los pasos]

Cada olambrilla se endereza por sus cuatro esquinas (medidas a mano sobre la foto a 1500 px de ancho), se separa en sus
tres tintas (negro, amarillo, rojo) y se traza con potrace → src/casa/olambrillas.ts, en un cuadrado de 100 × 100.
"""
import os, re, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

DIR = sys.argv[1]; VER = sys.argv[2] if len(sys.argv) > 2 else None
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/casa/olambrillas.ts')
N = 800
# foto y esquinas: arriba izq., arriba der., abajo der., abajo izq.
PIEZAS = {
  'corona':   ('22.jpg', [(275, 269), (416, 267), (419, 413), (279, 417)]),
  'leon':     ('25.jpg', [(525, 243), (1110, 193), (1148, 772), (553, 815)]),
  'lis':      ('24.jpg', [(645, 288), (1222, 375), (1115, 958), (537, 857)]),
  'castillo': ('23.jpg', [(728, 176), (1295, 285), (1180, 878), (585, 752)]),
}

def perspectiva(q):  # de la salida (cuadrado N) a la foto
    A, b = [], []
    for (u, v), (x, y) in zip([(0, 0), (N, 0), (N, N), (0, N)], q):
        A += [[u, v, 1, 0, 0, 0, -u*x, -v*x], [0, 0, 0, u, v, 1, -u*y, -v*y]]; b += [x, y]
    return np.linalg.solve(np.array(A, float), np.array(b, float))

def limpiar(m, r=7, chico=900):  # borde suave, sin motas ni agujeritos
    m = ndimage.gaussian_filter(m.astype(float), r) > .5
    for inv in (False, True):
        lab, n = ndimage.label(~m if inv else m)
        if n:
            t = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
            m = m ^ np.isin(lab, [i + 1 for i, a in enumerate(t) if a < chico])
    return m

def trazar(m):
    with tempfile.TemporaryDirectory() as d:
        Image.fromarray(np.where(m, 0, 255).astype(np.uint8)).convert('1').save(d + '/a.pbm')
        subprocess.run(['potrace', d + '/a.pbm', '-s', '--flat', '-a', '1.2', '-O', '1.5', '-o', d + '/a.svg'], check=True)
        ds = re.findall(r'\sd="([^"]+)"', open(d + '/a.svg').read())
    # potrace: décimas de punto, y hacia arriba → 0..100, y hacia abajo. Órdenes M/m/c/l/z (relativas salvo la primera)
    out, k = [], 100 / (N * 10)
    for t in re.findall(r'[a-zA-Z]|-?\d+(?:\.\d+)?', ' '.join(ds)):
        if t.isalpha(): out.append(t); par = 0; orden = t; continue
        v = float(t) * k; v = (100 - v if orden == 'M' else -v) if par % 2 else v
        out.append(f'{v:.2f}'.rstrip('0').rstrip('.')); par += 1
    return ' '.join(out).replace('-0 ', '0 ')

res = {}
for nombre, (foto, esq) in PIEZAS.items():
    im = Image.open(os.path.join(DIR, foto)).convert('RGB'); e = im.width / 1500
    plano = im.transform((N, N), Image.PERSPECTIVE, perspectiva([(x*e, y*e) for x, y in esq]), Image.BICUBIC)
    a = np.asarray(plano.filter(ImageFilter.GaussianBlur(5))).astype(float)
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    amarillo = (R - B > 70) & (G - B > 35)
    # rojo contra negro: cada foto tiene su luz, así que el corte sale de la foto misma (Otsu sobre lo rojizo, lejos del amarillo)
    f = ndimage.gaussian_filter(R - (G + B) / 2, 3); lejos = ~ndimage.binary_dilation(amarillo, iterations=14); lejos[:40] = lejos[-40:] = False; lejos[:, :40] = lejos[:, -40:] = False
    h, bordes = np.histogram(f[lejos], 128); c = (bordes[:-1] + bordes[1:]) / 2
    w0 = np.cumsum(h); w1 = w0[-1] - w0; s0 = np.cumsum(h * c); mu0 = s0 / np.maximum(w0, 1); mu1 = (s0[-1] - s0) / np.maximum(w1, 1)
    corte = c[np.argmax(w0 * w1 * (mu0 - mu1) ** 2)]
    if nombre == 'corona': corte = 8    # su único rojo es la barra, rodeada de amarillo
    print(nombre, 'corte', round(corte, 1))
    rojo = ~amarillo & (f > corte)
    borde = np.zeros((N, N), bool); borde[14:-14, 14:-14] = True   # el canto (junta) no cuenta
    am = limpiar(amarillo & borde)
    # entre amarillo y negro hay un filo mezclado que parece rojo: fuera lo que es más fino que ese filo
    ro = ndimage.binary_opening(rojo & borde & ~am, iterations=9)
    ro = limpiar(ro, 5) & ~am
    toca = ndimage.binary_dilation(am, iterations=8) & ndimage.binary_dilation(ro, iterations=8)
    res[nombre] = (trazar(am), trazar(ndimage.binary_dilation(ro, iterations=2) | (toca & ~am)))
    if VER:
        q = np.zeros((N, N, 3), np.uint8); q[:] = (24, 27, 29); q[ro] = (105, 52, 44); q[am] = (226, 164, 62)
        Image.fromarray(np.hstack([np.asarray(plano), q])).save(f'{VER}/{nombre}-ver.png')

with open(OUT, 'w') as f:
    f.write('// hecho por tools/casa/olambrillas.py desde las fotos de Eze: los dibujos de las olambrillas, en un cuadrado de 100 × 100\n')
    f.write('// (como se ven en la foto: la corona en diagonal, el león y el castillo acostados). No editar a mano.\n')
    f.write('export const OLAMBRILLAS: { nombre: string; amarillo: string; rojo: string }[] = [\n')
    for n, (am, ro) in res.items(): f.write(f"  {{ nombre: '{n}', amarillo: '{am}', rojo: '{ro}' }},\n")
    f.write('];\n')
