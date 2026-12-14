"""
Los dibujos de la marca KONG hechos tubo de neón (Eze, 2026-12-14: "que se vayan dibujando"). Los SVG de esta carpeta
salieron del libro de marca (SoléStudio, Kong_IdentidadVisual.pdf: son vectores en el PDF; aquí sin el grano).

  <venv>/bin/python tools/kong/preparar.py → public/leo/kong/kong.json      (scikit-image, scipy, pillow; Chrome)

Un neón es un tubo de grosor parejo, así que de cada dibujo se saca la línea central: lo fino da un tubo por el medio
del trazo; lo macizo (el moño, las letras gruesas del logo 1) se vuelve contorno. El esqueleto se recorre como un grafo,
uniendo en cada cruce los tramos que siguen derecho, y queda una lista de trazos largos que se pueden dibujar de punta a
punta. Coordenadas: el alto del dibujo = 1000 (en los textos, el alto de la letra = 100), centradas en (0, 0).
"""
import json, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
from scipy import ndimage as N
from skimage.morphology import skeletonize
A = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(A, '../../public/leo/kong/kong.json')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

def foto(html, w, h):
    with tempfile.TemporaryDirectory() as d:
        open(f'{d}/a.html', 'w').write(f'<body style="margin:40px;background:#fff;width:{w-80}px">{html}')
        subprocess.run([CHROME, '--headless', '--allow-file-access-from-files', '--virtual-time-budget=6000', f'--screenshot={d}/a.png', f'--window-size={w},{h}', f'file://{d}/a.html'], capture_output=True)
        a = (255 - np.asarray(Image.open(f'{d}/a.png').convert('L')).astype(float))/255
    ys, xs = np.nonzero(a > .4); return np.pad(a[ys.min():ys.max()+1, xs.min():xs.max()+1], 30)

V = [(-1,0),(0,1),(1,0),(0,-1),(-1,-1),(-1,1),(1,1),(1,-1)]
def trazos(a, macizo, poda):
    a = N.gaussian_filter(a, 2.2); m = a > .5
    ag, n = N.label(~m); m = m | (np.bincount(ag.ravel())[ag] < 260)      # las motas que dejó el grano (hacían rulitos)
    if macizo: d = N.distance_transform_edt(m); m = m & (d <= macizo) | (m & (N.grey_dilation(d, size=3) <= macizo))
    P = set(map(tuple, np.argwhere(skeletonize(m))))
    def vec(p):
        v = [(p[0]+a, p[1]+b) for a, b in V if (p[0]+a, p[1]+b) in P]
        # sin las diagonales que ya se alcanzan por un vecino recto
        r = [q for q in v if abs(q[0]-p[0])+abs(q[1]-p[1]) == 1]
        return r + [q for q in v if q not in r and not any(abs(q[0]-s[0])+abs(q[1]-s[1]) == 1 for s in r)]
    G = {p: vec(p) for p in P}; nodo = {p for p in P if len(G[p]) != 2}; visto = set(); T = []
    for p in sorted(nodo):
        for q in G[p]:
            if (p, q) in visto: continue
            c = [p, q]; visto.add((p, q))
            while c[-1] not in nodo:
                s = [x for x in G[c[-1]] if x != c[-2]]
                if not s: break
                c.append(s[0])
            visto.add((c[-1], c[-2])); T.append(c)
    usados = {p for c in T for p in c}
    for p in sorted(P - usados):                  # las vueltas cerradas, sin cruces
        if p in usados: continue
        c = [p]; usados.add(p)
        while True:
            s = [x for x in G[c[-1]] if x not in usados]
            if not s: break
            c.append(s[0]); usados.add(s[0])
        if len(c) > 8: T.append(c + [p])
    punta = lambda p: len(G[p]) <= 1
    T = [c for c in T if not (len(c) < poda and punta(c[0]) != punta(c[-1]))]      # las rebabas del esqueleto
    # en cada cruce, unir los tramos que siguen derecho
    T = [np.array(c, float) for c in T]
    while True:
        E = [(i, e) for i in range(len(T)) for e in (0, 1)]
        def dirf(i, e):
            c = T[i] if e == 0 else T[i][::-1]; v = c[min(len(c)-1, 14)] - c[0]; return c[0], v/(np.hypot(*v)+1e-9)
        D = [dirf(*x) for x in E]; mejor = (-.6, None)
        C = np.array([x[0] for x in D]); U = np.array([x[1] for x in D])
        for x in range(len(E)):
            for y in np.nonzero(np.abs(C - C[x]).max(1) <= 3)[0]:
                if y > x and E[x][0] != E[y][0]:
                    k = float(U[x] @ U[y])
                    if k < mejor[0]: mejor = (k, (E[x], E[y]))
        if not mejor[1]: break
        (i, e), (j, f) = mejor[1]
        a1 = T[i] if e == 1 else T[i][::-1]; b1 = T[j] if f == 0 else T[j][::-1]
        T = [t for n, t in enumerate(T) if n not in (i, j)] + [np.vstack([a1, b1])]
    return T

def suave(c, s):
    cerrado = np.hypot(*(c[0]-c[-1])) < 4 and len(c) > 20
    if len(c) < 6: return c
    k = min(s, len(c)/8)
    q = N.gaussian_filter1d(c, k, axis=0, mode='wrap' if cerrado else 'nearest')
    if cerrado: q = np.vstack([q, q[:1]])
    else: q[0], q[-1] = c[0], c[-1]
    return q
def simple(c, e):
    if len(c) < 3: return c
    a, b = c[0], c[-1]; v = b - a; L = np.hypot(*v)
    d = np.hypot(*(c-a).T) if L < 1e-6 else np.abs(v[0]*(c[:,1]-a[1]) - v[1]*(c[:,0]-a[0]))/L
    i = int(d.argmax())
    return np.vstack([a, b]) if d[i] < e else np.vstack([simple(c[:i+1], e)[:-1], simple(c[i:], e)])

def pieza(html, w, h, alto, macizo=0, poda=14, s=3.):
    a = foto(html, w, h); H, W = a.shape[0]-60, a.shape[1]-60; k = alto/H
    T = [simple(suave(c, s), .5) for c in trazos(a, macizo, poda)]
    out = []
    for c in T:
        p = [[round((x - 30 - W/2)*k, 1), round((y - 30 - H/2)*k, 1)] for y, x in c]
        l = sum(np.hypot(p[i+1][0]-p[i][0], p[i+1][1]-p[i][1]) for i in range(len(p)-1))
        if l > alto*.008: out.append({'l': round(float(l), 1), 'p': [v for q in p for v in q]})
    print(len(out), 'trazos', sum(len(t['p'])//2 for t in out), 'puntos'); return {'w': round(W*k, 1), 'h': alto, 't': out}

svg = lambda n, w: f'<img src="file://{A}/{n}.svg" style="width:{w}px;filter:brightness(0)">'
LETRA = '<link href="https://fonts.googleapis.com/css2?family=Special+Gothic:wght@400" rel="stylesheet"><div style="font:400 300px \'Special Gothic\';letter-spacing:.06em;white-space:nowrap">%s</div>'
datos = {
  'samurai1': pieza(svg('samurai-1', 1400), 1480, 2300, 1000, 14), 'samurai2': pieza(svg('samurai-2', 1200), 1280, 2400, 1000, 14),
  'logo1': pieza(svg('logo-1', 2000), 2080, 700, 100, 9, 10), 'logo2': pieza(svg('logo-2', 2000), 2080, 900, 100, 9, 10),
  'logo3': pieza(svg('logo-3', 1400), 1480, 1700, 100, 9, 10),      # el logo 1 apilado, KO/NG (también es del libro)
  'drink': pieza(LETRA % 'DRINK SAKE', 2400, 600, 100, 0, 26), 'stay': pieza(LETRA % 'STAY KONG', 2400, 600, 100, 0, 26),
}
json.dump(datos, open(OUT, 'w'), separators=(',', ':')); print(os.path.getsize(OUT)//1024, 'KB')
