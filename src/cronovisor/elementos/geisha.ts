/*
 * La geisha (Eze, 2026-12-06, después de ver un noren con una mujer japonesa en estilo de grabado y tatuaje): una
 * ilustración hecha con Gemini a partir de un prompt nuestro (no es una persona real ni copia aquel diseño), en tinta
 * roja, crema y negra, convertida en vectores por partes con `tools/geisha/preparar.py` → `/leo/geisha/geisha.json`
 * (bajo /leo/, detrás de la contraseña del proyecto, como el resto).
 *
 * Partes: la figura (quieta), la rama de sakura (se mece desde el borde izquierdo, donde entra), los pétalos sueltos
 * (caen en bucle, cada uno a su ritmo, girando y dándose la vuelta; más copias de los mismos pétalos para que la
 * lluvia sea pareja) y los ojos, que parpadean (un párpado del color de la piel baja por la forma del ojo, medida a mano
 * en `OJOS` del script). La figura y la rama se pintan una vez por tamaño en su propio lienzo y luego sólo se copian;
 * los pétalos, un sprite por pétalo. Sin estado: todo sale del reloj. Mientras carga el JSON dibuja sólo el fondo.
 */
import type { Elemento } from './index';

const GRUPO = 'Geisha';
interface Capa { tinta: string; d: string }
interface Datos {
  ancho: number; alto: number; S: number; tintas: Record<string, string>;
  ojos: { arriba: number[][]; abajo: number[][] }[];
  figura: Capa[]; rama: Capa[]; ramaCaja: number[];
  petalos: { x: number; y: number; r: number; capas: Capa[] }[];
}
let datos: Datos | null = null, fallo = false, pidiendo = false;
function preparar(){
  if(datos || fallo || pidiendo) return;
  pidiendo = true;
  fetch('/leo/geisha/geisha.json').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => { datos = d; }, () => { fallo = true; });
}

// un juego de capas pintado a escala k (en coordenadas de la imagen original): potrace da x×10 e y hacia arriba
const trazos = new Map<Capa, Path2D>();
function pintar(g: CanvasRenderingContext2D, d: Datos, capas: Capa[]){
  g.save();
  g.scale(1/d.S, 1/d.S); g.translate(0, d.alto*d.S); g.scale(.1, -.1);
  for(const c of capas){
    let p = trazos.get(c); if(!p){ p = new Path2D(c.d); trazos.set(c, p); }
    g.fillStyle = d.tintas[c.tinta]; g.fill(p);
  }
  g.restore();
}

// lo que se pinta una vez por tamaño
let cacheK = -1, figuraCv: HTMLCanvasElement | null = null, ramaCv: HTMLCanvasElement | null = null, sprites: HTMLCanvasElement[] = [];
function lienzo(w: number, h: number){ const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function cachear(d: Datos, k: number){
  if(Math.abs(k - cacheK) < 1e-4) return;
  cacheK = k;
  figuraCv = lienzo(d.ancho*k, d.alto*k);
  let g = figuraCv.getContext('2d')!; g.scale(k, k); pintar(g, d, d.figura);
  ramaCv = lienzo(d.ancho*k, d.alto*k);
  g = ramaCv.getContext('2d')!; g.scale(k, k); pintar(g, d, d.rama);
  sprites = d.petalos.map(p => {
    const lado = (p.r*2 + 6)*k, c = lienzo(lado, lado), cg = c.getContext('2d')!;
    cg.translate(lado/2, lado/2); cg.scale(k, k); cg.translate(-p.x, -p.y); pintar(cg, d, p.capas);
    return c;
  });
}

const azar = (i: number) => { const x = Math.sin(i*127.1 + 311.7)*43758.5453; return x - Math.floor(x); };
const frac = (x: number) => x - Math.floor(x);

// el parpadeo: 0 abierto, 1 cerrado. Uno cada 6.1 s (cierra en .1 s, abre en .17) y, una vez de cada tres, dos seguidos
function parpado(t: number){
  const P = 6.1, u = frac(t/P + .37)*P, vez = Math.floor(t/P + .37);
  const un = (x: number) => x < 0 ? 0 : x < .1 ? x/.1 : x < .27 ? 1 - (x - .1)/.17 : 0;
  return Math.max(un(u), vez % 3 === 0 ? un(u - .42) : 0);
}

function dibujar(ctx: CanvasRenderingContext2D, w: number, h: number, t: number){
  preparar();
  ctx.fillStyle = datos?.tintas.fondo ?? '#961e1a'; ctx.fillRect(0, 0, w, h);
  const d = datos; if(!d) return;
  // (apoyada en el borde de abajo: la figura está cortada a la altura del pecho, y en un marco más alto que la imagen
  // quedaba flotando con ese corte en medio)
  const k = Math.min(w/d.ancho, h/d.alto), ox = (w - d.ancho*k)/2, oy = h - d.alto*k;
  cachear(d, k);
  ctx.save(); ctx.translate(ox, oy);
  // la rama, meciéndose desde donde entra por la izquierda
  const [x0, y0] = d.ramaCaja, px = x0*k, py = (y0 + 40)*k;
  const ang = .012*Math.sin(t*.7) + .006*Math.sin(t*1.83 + 1) + .003*Math.sin(t*3.1);
  ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.translate(-px, -py); ctx.drawImage(ramaCv!, 0, 0); ctx.restore();
  ctx.drawImage(figuraCv!, 0, 0);
  // los párpados
  const b = parpado(t);
  if(b > 0){
    ctx.save(); ctx.scale(k, k);
    for(const o of d.ojos){
      const borde = o.arriba.map((p, i) => [p[0], p[1] + (o.abajo[i][1] - p[1])*b]);
      ctx.beginPath();
      o.arriba.forEach(([x, y], i) => i ? ctx.lineTo(x, y - 2.5) : ctx.moveTo(x, y - 2.5));
      for(let i = borde.length - 1; i >= 0; i--) ctx.lineTo(borde[i][0], borde[i][1]);
      ctx.closePath(); ctx.fillStyle = d.tintas.crema; ctx.fill();
      ctx.beginPath(); borde.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.strokeStyle = d.tintas.negro; ctx.lineWidth = 1.2 + 1.6*b; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    }
    ctx.restore();
  }
  // los pétalos: los de la imagen (en su sitio en t = 0) y dos copias de cada uno que salen de la rama
  const n = d.petalos.length, alto = d.alto + 80, deriva = d.ancho*.22;
  for(let j = 0; j < n*3; j++){
    const p = d.petalos[j % n], copia = j >= n, s = azar(j + 1);
    const P = 15 + 9*azar(j + 40);
    let xa: number, u: number;
    if(!copia){ const u0 = (p.y + 40)/alto; u = frac(t/P + u0); xa = p.x - u0*deriva; }
    else { u = frac(t/P + azar(j + 7)); xa = 30 + azar(j + 13)*(d.ramaCaja[2] - 30); }
    const y = -40 + u*alto;
    const x = xa + u*deriva + 14*Math.sin(t*(.6 + .5*s) + j*2.1) + 6*Math.sin(t*1.7 + j);
    const sp = sprites[j % n], lado = sp.width;
    ctx.save(); ctx.translate(x*k, y*k);
    ctx.rotate(t*(.3 + .5*s)*(s > .5 ? 1 : -1) + j);
    ctx.scale(Math.cos(t*(.9 + .8*azar(j + 3)) + j*1.3)*.85 + (s > .5 ? .15 : -.15), 1);
    ctx.drawImage(sp, -lado/2, -lado/2);
    ctx.restore();
  }
  ctx.restore();
}

export const geisha: Elemento & { listo(): boolean } = {
  id: 'geisha', grupo: GRUPO, nombre: 'Geisha · sakura',
  descripcion: 'Una geisha en grabado de tinta roja, crema y negra, con kanzashi y un tatuaje de crisantemo, bajo una rama de cerezo (ilustración hecha con IA a partir de un prompt nuestro, no es una persona real; vectorizada por partes).',
  animacion: 'La rama se mece, los pétalos caen girando, ella parpadea. Pendiente: los colgantes del pelo meciéndose y una respiración sutil.',
  dibujar,
  listo: () => { preparar(); return !!datos || fallo; },
};
