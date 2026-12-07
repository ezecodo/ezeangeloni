"""
Las telas reales del noren (Eze, 2026-12-06): de dos texturas de Poly Haven (CC0, https://polyhaven.com),
"Stretch Poplin" (algodón) y "Rough Linen" (lino), a 1K, sale un mapa gris centrado en 128 para public/leo/telas/:
el grano de la foto (su luminancia menos la media local, sin manchas grandes: el teñido ya las pone) más el relieve de
su mapa de normales (GL) con la luz arriba a la izquierda. El noren lo aplica con soft-light, multiply y screen sobre la
tela teñida (`tejer` en src/cronovisor/elementos/noren.ts).
python3 tools/telas/preparar.py <carpeta con stretch_poplin_diff.jpg, stretch_poplin_nor_gl.jpg, rough_linen_…>
(se bajan de https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<id>/<id>_{diff,nor_gl}_1k.jpg)
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src = sys.argv[1] if len(sys.argv) > 1 else '.'
for a, nombre in [('stretch_poplin', 'algodon'), ('rough_linen', 'lino')]:
    d = np.asarray(Image.open(f'{src}/{a}_diff.jpg').convert('L'), np.float32)/255
    n = np.asarray(Image.open(f'{src}/{a}_nor_gl.jpg').convert('RGB'), np.float32)/255*2 - 1
    baja = np.asarray(Image.fromarray((d*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(40)), np.float32)/255
    grano = d - baja
    L = np.array([-.5, .5, .7]); L /= np.linalg.norm(L)
    luz = n[..., 0]*L[0] + n[..., 1]*L[1] + n[..., 2]*L[2] - L[2]
    m = grano*1.6 + luz*.9
    m = m/np.percentile(np.abs(m), 99)*.5
    out = 128 + m*127
    out = np.clip(out - out.mean() + 128, 0, 255).astype(np.uint8)
    Image.fromarray(out).save(f'public/leo/telas/{nombre}.jpg', quality=86)
    print(nombre, out.shape, out.mean())
