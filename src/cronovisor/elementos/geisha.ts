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
import { deformar } from './geishaMalla';
import { juban } from './geishaJuban';
import { noren, diseno, brisa } from './noren';
import { DEFECTO, telaDe, claveDe, type NorenCfg } from './norenGeisha';

// qué animaciones van (Eze, 2026-12-06: "¿puedes hacerlas todas? y que se puedan activar desde la derecha"): el panel
// de /leo/geisha/ las enciende y apaga (y lo recuerda); en el resto de sitios van todas. `ahora` dispara una al
// instante (el segundo del reloj del elemento en que empieza), para verla sin esperar su turno
export const opciones = {
  respira: true, cabeza: true, sonrisaGuino: true, sonrisa: true, parpadeo: true, guino: true,
  seda: true, tela: true, tatuaje: true, rama: true, colgantes: true, petalos: true, rafagas: true,
};
export type Opcion = keyof typeof opciones;
// cómo va vestida (Eze, 2026-12-14: "una versión sin tanto escote"): `original`, como se dibujó, o `discreta`, con la
// prenda interior cruzada (geishaJuban.ts). Lo que se elige en /leo/geisha/ se recuerda en este navegador y vale en
// todos los sitios donde sale ella (la página del proyecto, el editor del noren)
export type Vestido = 'original' | 'discreta';
const CLAVE_VESTIDO = 'geisha-vestido';
const leerVestido = (): Vestido => { try { return localStorage.getItem(CLAVE_VESTIDO) === 'discreta' ? 'discreta' : 'original'; } catch { return 'original'; } };
let vestido: Vestido = typeof window === 'undefined' ? 'original' : leerVestido();
if(typeof window !== 'undefined') addEventListener('storage', e => { if(e.key === CLAVE_VESTIDO) vestido = leerVestido(); });
export const vestidoActual = () => vestido;
export function vestir(v: Vestido){ vestido = v; try { localStorage.setItem(CLAVE_VESTIDO, v); } catch {} }
// un noren colgado detrás de ella (Eze, 2026-12-06: "a ver cómo queda", siempre activable; luego configurable, ver
// norenGeisha.ts). Va entre el fondo y ella; en el diorama a media distancia (z 1.3), así sus sombras caen sobre la tela
export const norenCfg: NorenCfg = { ...DEFECTO };
let telaCache: { clave: string; tela: ReturnType<typeof telaDe> } | null = null;
function telaActual(){
  const c = claveDe(norenCfg);
  if(telaCache?.clave !== c) telaCache = { clave: c, tela: telaDe({ ...norenCfg }) };
  return telaCache;
}
const ZNOREN = 1.3;
export const ahora: { guino?: number; sonrisa?: number; rafaga?: number; tatuaje?: number } = {};

const GRUPO = 'Geisha';
interface Capa { tinta: string; d: string }
interface Datos {
  ancho: number; alto: number; S: number; tintas: Record<string, string>;
  ojos: { arriba: number[][]; abajo: number[][] }[];
  figura: Capa[]; rama: Capa[]; ramaCaja: number[]; colgante: Capa[]; colganteEje: number[];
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
let cacheK = -1, cacheVestido: Vestido = 'original', figuraCv: HTMLCanvasElement | null = null, ramaCv: HTMLCanvasElement | null = null, colganteCv: HTMLCanvasElement | null = null, sprites: HTMLCanvasElement[] = [];
let sombraFig: HTMLCanvasElement | null = null, sombraRama: HTMLCanvasElement | null = null, borrosos: HTMLCanvasElement[] = [];
function lienzo(w: number, h: number){ const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function cachear(d: Datos, k: number){
  if(Math.abs(k - cacheK) < 1e-4 && cacheVestido === vestido) return;
  cacheK = k; cacheVestido = vestido;
  figuraCv = lienzo(d.ancho*k, d.alto*k);
  let g = figuraCv.getContext('2d')!; g.scale(k, k); pintar(g, d, d.figura);
  if(vestido === 'discreta') juban(g, d.tintas);
  ramaCv = lienzo(d.ancho*k, d.alto*k);
  g = ramaCv.getContext('2d')!; g.scale(k, k); pintar(g, d, d.rama);
  colganteCv = lienzo(d.ancho*k, d.alto*k);
  g = colganteCv.getContext('2d')!; g.scale(k, k); pintar(g, d, d.colgante);
  sprites = d.petalos.map(p => {
    const lado = (p.r*2 + 6)*k, c = lienzo(lado, lado), cg = c.getContext('2d')!;
    cg.translate(lado/2, lado/2); cg.scale(k, k); cg.translate(-p.x, -p.y); pintar(cg, d, p.capas);
    return c;
  });
  // para la profundidad: las sombras (la silueta, oscura y difusa) y los pétalos desenfocados (los que pasan cerca)
  const sombra = (src: HTMLCanvasElement, r: number) => {
    const c = lienzo(src.width, src.height), cg = c.getContext('2d')!;
    cg.filter = `blur(${Math.max(1, r*k)}px)`; cg.drawImage(src, 0, 0); cg.filter = 'none';
    cg.globalCompositeOperation = 'source-in'; cg.fillStyle = 'rgba(30,4,3,.55)'; cg.fillRect(0, 0, c.width, c.height);
    return c;
  };
  { const f = lienzo(figuraCv.width, figuraCv.height), fg = f.getContext('2d')!; fg.drawImage(figuraCv, 0, 0); fg.drawImage(colganteCv, 0, 0); sombraFig = sombra(f, 9); }
  sombraRama = sombra(ramaCv, 6);
  borrosos = sprites.map(sp => { const m = Math.ceil(sp.width*.4), c = lienzo(sp.width + 2*m, sp.height + 2*m), cg = c.getContext('2d')!; cg.filter = `blur(${Math.max(1, sp.width*.07)}px)`; cg.drawImage(sp, m, m); return c; });
}

const azar = (i: number) => { const x = Math.sin(i*127.1 + 311.7)*43758.5453; return x - Math.floor(x); };
const frac = (x: number) => x - Math.floor(x);

// ── el ritmo de ella (Eze, 2026-12-06: el parpadeo solo se quedaba corto; eligió respiración, colgantes, parpadeo
// irregular, un guiño de vez en cuando y una ráfaga de pétalos cada tanto). Todo sale del reloj, sin estado.

// un párpado que cierra en `c` s, se queda `q` y abre en `a`: 0 abierto, 1 cerrado, a `x` s de su comienzo
const cierre = (x: number, c: number, q: number, a: number) => x < 0 ? 0 : x < c ? x/c : x < c + q ? 1 : x < c + q + a ? 1 - (x - c - q)/a : 0;

// el guiño: uno cada 37 s, con el ojo izquierdo de ella (el de la derecha en la imagen), más lento que un parpadeo
const GUINO = 37;
const guinoEn = (i: number) => i*GUINO + 21 + 6*azar(i + 900);
const guinos = (t: number) => { const i = Math.floor(t/GUINO); return [guinoEn(i - 1), guinoEn(i), ...(ahora.guino != null ? [ahora.guino] : [])]; };
function guino(t: number){
  if(!opciones.guino) return 0;
  return Math.max(0, ...guinos(t).map(en => cierre(t - en, .16, .38, .3)));
}
// lo que acompaña al guiño: la cabeza se ladea hacia ese lado y esa comisura sube (empiezan un poco antes del guiño)
const conGuino = (t: number, a: number, b: number, c: number, d: number) => opciones.guino ? Math.max(0, ...guinos(t).map(en => { const x = t - en; return smooth(a, b, x)*(1 - smooth(c, d, x)); })) : 0;
const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a)/(b - a))); return u*u*(3 - 2*u); };
// la sonrisa sola, de vez en cuando (cada 45 s, lejos del guiño): las dos comisuras, despacio
const sonrisaSola = (t: number) => { if(!opciones.sonrisa) return 0; const i = Math.floor(t/45); return Math.max(0, ...[ (i - 1)*45 + 8, i*45 + 8, ...(ahora.sonrisa != null ? [ahora.sonrisa] : []) ].map(en => { const x = t - en; return smooth(0, .9, x)*(1 - smooth(2.6, 3.8, x)); })); };
// el tatuaje que florece: cada 19 s un anillo de luz dorada se abre desde el centro del crisantemo (2.6 s)
const tatuajeEn = (t: number) => { const i = Math.floor(t/19); return [(i - 1)*19 + 13, i*19 + 13, ...(ahora.tatuaje != null ? [ahora.tatuaje] : [])]; };

// el parpadeo, irregular como el de una persona: uno en cada tramo de 4.3 s, en un momento al azar del tramo; uno de
// cada tres o cuatro, doble; ninguno cerca del guiño
function parpado(t: number){
  if(!opciones.parpadeo) return 0;
  const T = 4.3, i = Math.floor(t/T);
  let b = 0;
  for(const j of [i - 1, i]){
    const en = j*T + T*.85*azar(j + 300);
    const cerca = Math.abs(en - guinoEn(Math.round((en - 21)/GUINO))) < 2;
    if(cerca) continue;
    b = Math.max(b, cierre(t - en, .09, .03, .16));
    if(azar(j + 31) < .28) b = Math.max(b, cierre(t - en - .38, .09, .03, .16));
  }
  return b;
}

// la respiración: 0 vacía, 1 llena; entra más despacio de lo que sale, ~4.7 s
function aliento(t: number){
  if(!opciones.respira) return 0;
  const u = frac(t/4.7);
  return u < .45 ? .5 - .5*Math.cos(Math.PI*u/.45) : .5 + .5*Math.cos(Math.PI*(u - .45)/.55);
}

// la ráfaga: cada ~28 s pasa un golpe de viento de unos 5 s (0 nada, 1 en lo más fuerte)
const RAFAGA = 28;
const rafagaEn = (g: number) => g*RAFAGA + 9 + 10*azar(g + 500);
const rafagas = (t: number) => { const g = Math.floor(t/RAFAGA); return [[g - 1, rafagaEn(g - 1)], [g, rafagaEn(g)], ...(ahora.rafaga != null ? [[-7, ahora.rafaga]] : [])]; };
function rafaga(t: number){
  if(!opciones.rafagas) return 0;
  let r = 0;
  for(const [, en] of rafagas(t)){ const x = (t - en)/5; if(x > 0 && x < 1) r = Math.max(r, Math.sin(Math.PI*x)**2); }
  return r;
}

// el párpado sobre los ojos (b: cuánto cierra cada ojo), en coordenadas de la imagen
function parpados(ctx: CanvasRenderingContext2D, d: Datos, b: number[]){
  d.ojos.forEach((o, n) => {
    const c = b[n]; if(c <= 0) return;
    const borde = o.arriba.map((p, i) => [p[0], p[1] + (o.abajo[i][1] - p[1])*c]);
    ctx.beginPath();
    o.arriba.forEach(([x, y], i) => i ? ctx.lineTo(x, y - 2.5) : ctx.moveTo(x, y - 2.5));
    for(let i = borde.length - 1; i >= 0; i--) ctx.lineTo(borde[i][0], borde[i][1]);
    ctx.closePath(); ctx.fillStyle = d.tintas.crema; ctx.fill();
    ctx.beginPath(); borde.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = d.tintas.negro; ctx.lineWidth = 1.2 + 1.6*c; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  });
}

// un pétalo en el instante t: posición en la imagen, giro, vuelta (escala en x) y, con profundidad, su distancia z
// (1 = el plano de la geisha; menos, más cerca). Los de la ráfaga (`extra`) sólo viven unos segundos tras su ráfaga
type Petalo = { j: number; x: number; y: number; z: number; giro: number; vuelta: number; alfa: number };
function petalo(d: Datos, j: number, t: number, hondo: boolean, viento: number): Petalo {
  const n = d.petalos.length, p = d.petalos[j % n], copia = j >= n, s = azar(j + 1);
  const alto = d.alto + 120, deriva = d.ancho*.22, P = 15 + 9*azar(j + 40);
  let xa: number, u: number;
  if(!copia){ const u0 = (p.y + 60)/alto; u = frac(t/P + u0); xa = p.x - u0*deriva; }
  else { u = frac(t/P + azar(j + 7)); xa = 30 + azar(j + 13)*(hondo ? d.ancho*.75 : d.ramaCaja[2] - 30); }
  const z = !hondo ? 1 : copia ? .38 + 1.5*azar(j + 77) : .8 + .5*azar(j + 77);
  return {
    j, z, alfa: 1,
    x: xa + u*deriva + 14*Math.sin(t*(.6 + .5*s) + j*2.1) + 6*Math.sin(t*1.7 + j) + 40*viento*(.6 + .8*s),
    y: -60 + u*alto,
    giro: t*(.3 + .5*s)*(s > .5 ? 1 : -1) + j + viento*2*s,
    vuelta: Math.cos(t*(.9 + .8*azar(j + 3)) + j*1.3)*.85 + (s > .5 ? .15 : -.15),
  };
}
// los pétalos que arranca una ráfaga: salen de la rama, vuelan rápido a la derecha y caen; ~7 s de vida
const EXTRA = 26;
function deRafaga(d: Datos, t: number, hondo: boolean): Petalo[] {
  const out: Petalo[] = [], [rx0, ry0, rx1, ry1] = d.ramaCaja;
  if(!opciones.rafagas) return out;
  for(const [h, en] of rafagas(t)) for(let i = 0; i < EXTRA; i++){
    const id = h*97 + i, edad = t - en - .3 - 2.2*azar(id + 11);
    if(edad < 0 || edad > 7) continue;
    const s = azar(id + 5);
    out.push({
      j: Math.floor(azar(id + 3)*d.petalos.length) + d.petalos.length*2,   // (el índice sólo elige su forma)
      x: rx0 + 40 + azar(id + 1)*(rx1 - rx0 - 40) + edad*(70 + 60*s) + 18*Math.sin(edad*2.3 + id),
      y: ry0 + 30 + azar(id + 2)*(ry1 - ry0 - 60) + edad*(28 + 20*s) + 6*edad*edad,
      z: hondo ? .42 + 1.3*azar(id + 8) : 1,
      giro: edad*(2 + 3*s)*(s > .5 ? 1 : -1) + id, vuelta: Math.cos(edad*(3 + 2*s) + id),
      alfa: Math.min(1, edad*3, (7 - edad)*.8),
    });
  }
  return out;
}

// El diorama (Eze, 2026-12-06: "¿se puede hacer 3D?"; eligió la profundidad por capas, que conserva el grabado): la
// cámara deriva despacio (un bucle de 24 s) y cada capa se corre según su distancia: el fondo y las sombras atrás
// (z 1.7), la geisha (1), la rama delante (.72), los pétalos repartidos entre .38 y 1.9 (los lejanos, más chicos y
// apagados; los cercanos, grandes y desenfocados). La cámara sólo se va a la derecha y abajo del reposo: la rama sale
// por el borde izquierdo y de arriba, y si se corriera hacia el otro lado dejaría a la vista dónde termina.
const ZFONDO = 1.7, ZRAMA = .72, VUELTA = 24;
function camara(t: number){
  const a = t*Math.PI*2/VUELTA;
  return { x: 34 + 30*Math.sin(a) + 4*Math.sin(3*a + 1), y: 16 + 14*Math.sin(2*a + .6) };
}

function dibujarGeisha(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, hondo: boolean){
  preparar();
  ctx.fillStyle = datos?.tintas.fondo ?? '#961e1a'; ctx.fillRect(0, 0, w, h);
  const d = datos; if(!d) return;
  // (apoyada en el borde de abajo: la figura está cortada a la altura del pecho, y en un marco más alto que la imagen
  // quedaba flotando con ese corte en medio)
  const k = Math.min(w/d.ancho, h/d.alto), ox = (w - d.ancho*k)/2, oy = h - d.alto*k;
  cachear(d, k);
  ctx.save(); ctx.translate(ox, oy);
  const cam = hondo ? camara(t) : { x: 0, y: 0 };
  const corre = (z: number) => [-cam.x*(1/z - 1)*k, -cam.y*(1/z - 1)*k];   // el corrimiento de una capa a la distancia z
  const viento = rafaga(t);
  // la rama se mece siempre un poco, y con la ráfaga se agita y se dobla hacia la derecha
  const [x0, y0] = d.ramaCaja, px = x0*k, py = (y0 + 40)*k;
  const ang = !opciones.rama ? 0 : .012*Math.sin(t*.7) + .006*Math.sin(t*1.83 + 1) + .003*Math.sin(t*3.1)
    + viento*(.02 + .018*Math.sin(t*4.3) + .01*Math.sin(t*7.1 + 1));
  const rama = (img: HTMLCanvasElement, dx: number, dy: number) => { ctx.save(); ctx.translate(px + dx, py + dy); ctx.rotate(ang); ctx.translate(-px, -py); ctx.drawImage(img, 0, 0); ctx.restore(); };
  // ella: la respiración la ensancha y la alza apenas desde el borde de abajo (el pecho; la cabeza sube con él); los
  // colgantes cuelgan del peine y se mecen, más con la ráfaga; y los párpados
  const a = aliento(t), cx = d.colganteEje[0]*k, bot = d.alto*k;
  const conAliento = (f: () => void) => { ctx.save(); ctx.translate(735*k, bot); ctx.scale(1 + .0025*a, 1 + .0055*a); ctx.translate(-735*k, -bot); f(); ctx.restore(); };
  // (como mucho ~.065 rad: con .13 se veía detrás el relleno del hueco que dejan en la figura)
  const angC = !opciones.colgantes ? 0 : .022*Math.sin(t*1.05 + .4) + .01*Math.sin(t*2.3) + viento*(.02*Math.sin(t*5.2) + .013);
  // la cabeza se ladea (un vaivén lento y, con el guiño, hacia ese lado); la sonrisa; la tela; la seda; el tatuaje
  const inclina = (opciones.cabeza ? .006*Math.sin(t*.21) + .004*Math.sin(t*.53 + 1) + .024*conGuino(t, -.35, .1, .95, 1.7) : 0);
  const conGuinoSonrisa = opciones.sonrisaGuino ? conGuino(t, -.1, .3, 1.1, 2) : 0, sola = sonrisaSola(t);
  const sedaU = frac((t + 3)/11)*11, tatX = Math.max(-1, ...tatuajeEn(t).map(en => { const x = t - en; return x >= 0 && x <= 2.6 ? x : -1; }));
  const fig = deformar(figuraCv!, d.ancho, d.alto, {
    inclina, sonrisaI: .8*sola, sonrisaD: Math.max(.8*sola, conGuinoSonrisa), t,
    tela: opciones.tela ? .35 + 3*viento : 0,
    seda: 250 + sedaU/6*1400, sedaI: opciones.seda && sedaU < 6 ? 1 : 0,
    tatuaje: tatX < 0 ? 0 : tatX/2.2*80, tatuajeI: opciones.tatuaje && tatX >= 0 ? Math.sin(Math.PI*tatX/2.6) : 0,
  }) ?? figuraCv!;
  const px0 = 720*k, py0 = 450*k;
  const ella = () => conAliento(() => {
    ctx.drawImage(fig, 0, 0);
    // los colgantes y los párpados van con la cabeza: el mismo giro sobre el cuello
    ctx.save(); ctx.translate(px0, py0); ctx.rotate(inclina); ctx.translate(-px0, -py0);
    const ey = d.colganteEje[1]*k;
    ctx.save(); ctx.translate(cx, ey); ctx.rotate(angC); ctx.translate(-cx, -ey); ctx.drawImage(colganteCv!, 0, 0); ctx.restore();
    ctx.save(); ctx.scale(k, k); parpados(ctx, d, [parpado(t), Math.max(parpado(t), guino(t))]); ctx.restore();
    ctx.restore();
  });
  const n = d.petalos.length;
  const todos = [...(opciones.petalos ? Array.from({ length: n*3 }, (_, j) => petalo(d, j, t, hondo, viento)) : []), ...deRafaga(d, t, hondo)];
  const unPetalo = (q: Petalo) => {
    const [dx, dy] = corre(q.z), cerca = q.z < .62, sp = (cerca ? borrosos : sprites)[q.j % n], e = 1/q.z;
    ctx.save(); ctx.translate(q.x*k + dx, q.y*k + dy); ctx.rotate(q.giro); ctx.scale(q.vuelta*e, e);
    ctx.globalAlpha = q.alfa*(q.z > 1.15 ? Math.max(.35, 1.45 - q.z*.55) : 1);     // los lejanos se apagan en el rojo
    ctx.drawImage(sp, -sp.width/2, -sp.height/2);
    ctx.restore();
  };
  // el noren, en el marco (no en la imagen: en un marco más alto que ella dejaba una franja vacía arriba): de lado a
  // lado con margen (para que la deriva de la cámara no muestre sus puntas), la vara arriba del todo y el dobladillo a
  // la altura de sus hombros
  const tela = norenCfg.on;
  if(tela){
    const { clave, tela: tl } = telaActual();
    const NX = -ox - w*.03, NY = -oy + h*.035, NW = w*1.06, NH = d.alto*norenCfg.largo*k - NY;   // (hasta el dobladillo)
    const [nx, ny] = hondo ? corre(ZNOREN) : [0, 0];
    noren(ctx, w, h, t, diseno('geisha|' + clave, NW, NH, tl), tl, NX + nx, NY + ny, NW, NH,
      (i, q) => brisa(i, q, t, NH)*norenCfg.brisa*(1 + 1.5*norenCfg.rafaga*viento));
  }
  if(hondo){
    // las sombras sobre el fondo: la luz viene de arriba a la izquierda
    const [fx, fy] = corre(tela ? ZNOREN : ZFONDO);
    conAliento(() => ctx.drawImage(sombraFig!, fx + 20*k, fy + 12*k));
    rama(sombraRama!, fx + 34*k, fy + 22*k);
    for(const q of todos) if(q.z > 1) unPetalo(q);
    ella();
    for(const q of todos) if(q.z <= 1 && q.z >= ZRAMA) unPetalo(q);
    const [rx, ry] = corre(ZRAMA); rama(ramaCv!, rx, ry);
    for(const q of todos) if(q.z < ZRAMA) unPetalo(q);
  } else {
    rama(ramaCv!, 0, 0);
    ella();
    for(const q of todos) unPetalo(q);
  }
  ctx.restore();
}

// (para probar: los momentos de cada cosa)
export const momentos = { guinoEn, rafagaEn, parpado, guino, rafaga, aliento, tatuajeEn };

export const geisha: Elemento & { listo(): boolean } = {
  id: 'geisha', grupo: GRUPO, nombre: 'Geisha · sakura',
  descripcion: 'Una geisha en grabado de tinta roja, crema y negra, con kanzashi y un tatuaje de crisantemo, bajo una rama de cerezo (ilustración hecha con IA a partir de un prompt nuestro, no es una persona real; vectorizada por partes).',
  animacion: 'Respira; los colgantes del pelo y la rama se mecen; parpadea de forma irregular y guiña un ojo cada tanto (37 s); cada ~28 s una ráfaga agita la rama y arranca una lluvia de pétalos.',
  dibujar: (ctx, w, h, t) => dibujarGeisha(ctx, w, h, t, false),
  listo: () => { preparar(); return !!datos || fallo; },
};

export const geishaHonda: Elemento & { listo(): boolean } = {
  id: 'geisha-honda', grupo: GRUPO, nombre: 'Geisha · en profundidad',
  descripcion: 'La misma geisha como un diorama: la rama delante, ella en medio y el fondo atrás, con sus sombras; los pétalos caen a distintas distancias (los lejanos, chicos y apagados; los cercanos, grandes y desenfocados).',
  animacion: 'La cámara deriva despacio (un bucle de 24 s) y cada capa se corre según su distancia; ella respira, parpadea y guiña, los colgantes y la rama se mecen, y cada ~28 s una ráfaga de pétalos.',
  dibujar: (ctx, w, h, t) => dibujarGeisha(ctx, w, h, t, true),
  listo: () => { preparar(); return !!datos || fallo; },
};
