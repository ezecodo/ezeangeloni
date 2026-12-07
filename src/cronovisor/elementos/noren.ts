/*
 * Noren, las cortinas de tela de la entrada (Eze, 2026-12-04: "el dueño ya más o menos tiene el elemento visual, serán
 * las cortinas noren"). Paños de tela teñida colgados de una vara de bambú, partidos en vertical (las rendijas por donde
 * se entra), con el emblema o el nombre del local teñido en claro y cruzando de un paño a otro. Detrás, la luz cálida
 * del local asoma por las rendijas y por debajo del dobladillo.
 *
 * Cómo se dibuja: el noren entero se pinta plano una vez por tamaño en su propio lienzo (`diseno`, cacheado); cada cuadro,
 * cada paño se copia en franjas horizontales corridas por la brisa (`sway`: más abajo, más se mueve; la ola baja por la
 * tela), así el dibujo se deforma con la tela; encima, unos pliegues de luz y sombra que se corren con el viento.
 * Del estilo del dragón: la sombra casi negra alrededor de cada paño, el filo de luz de un solo lado y cortado antes de la
 * punta. Excepción, como la cara del Daruma: el teñido del emblema es claro (crema), por tradición del noren.
 * Animados y sin estado (todo sale del reloj): sólo la brisa con ráfagas suaves (abrirse por el medio, "alguien entra",
 * se quitó el 2026-12-04: a Eze no le gustó).
 */
import { C, SOMBRA, TAU } from '../dragon/estilo';
import type { Elemento } from './index';

const GRUPO = 'Noren · cortinas de entrada';
const ANIMACION = 'Noren: los paños se mecen suavemente con la brisa (más abajo, más se mueven); sirve para la entrada, para dar la bienvenida, o como transición entre escenas.';
const JP = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "Hiragino Kaku Gothic ProN", serif';

export interface Tela { fondo: [string, string]; tinte: string; paños: number; emblema: (g: CanvasRenderingContext2D, W: number, H: number) => void;
  rendija?: number; tejido?: Tejido }

// La tela de verdad (Eze, 2026-12-06: "la tela del noren debe ser bien real, ¿alguna textura real de tela?"): fotos de
// tela de Poly Haven (CC0, servidas desde /leo/telas/): popelín de algodón ("Stretch Poplin") y lino ("Rough Linen"),
// pasadas a un mapa gris centrado en 128 (el grano de la foto más el relieve de su mapa de normales, con la luz arriba a
// la izquierda; tools: ver CLAUDE.md), que se aplica con 'soft-light' sobre la tela ya teñida: el gris medio no cambia
// nada, así sirve para cualquier color y el emblema queda metido en la trama, como un tinte. Una baldosa de la foto
// son ~29 cm de tela; un noren ~150 cm de ancho. Hasta que carga (o sin ella) queda la trama dibujada de antes.
export type Tejido = 'algodon' | 'lino' | 'ninguno';
// Además del soft-light (que en lo teñido claro casi no se nota: las letras parecían una pegatina), una pasada que
// oscurece los huecos de la trama (multiply con lo oscuro del mapa) y aclara los hilos (screen con lo claro), igual en
// cualquier color: así el hilo se ve también en las letras
const tejidos: Partial<Record<Tejido, { im: HTMLImageElement; huecos: HTMLCanvasElement; hilos: HTMLCanvasElement }>> = {}, listos = new Set<Tejido>();
const pedidos = new Set<Tejido>();
function tejido(t: Tejido){
  if(t === 'ninguno' || typeof Image === 'undefined' || pedidos.has(t)) return;
  pedidos.add(t);
  const im = new Image();
  im.onload = () => {
    const par = (f: (v: number) => number) => {
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext('2d')!; g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
      for(let i = 0; i < px.length; i += 4){ const v = f(px[i]); px[i] = px[i + 1] = px[i + 2] = v; }
      g.putImageData(d, 0, 0); return c;
    };
    tejidos[t] = { im, huecos: par(v => Math.min(255, v*2)), hilos: par(v => Math.max(0, v*2 - 255)) };
    listos.add(t);
  };
  im.src = `/leo/telas/${t}.jpg`;
}
export function tejer(g: CanvasRenderingContext2D, W: number, H: number, t: Tejido, metros = 1.5){
  tejido(t);
  const tj = listos.has(t) ? tejidos[t]! : null; if(!tj) return false;
  const lado = W*.29/metros/tj.im.naturalWidth;   // la escala: una baldosa son 29 cm
  const capa = (src: CanvasImageSource, modo: GlobalCompositeOperation, a: number) => {
    const pat = g.createPattern(src, 'repeat')!; pat.setTransform(new DOMMatrix().scale(lado));
    g.globalCompositeOperation = modo; g.globalAlpha = a; g.fillStyle = pat; g.fillRect(0, 0, W, H);
  };
  g.save();
  capa(tj.im, 'soft-light', 1);
  capa(tj.huecos, 'multiply', .55);
  capa(tj.hilos, 'screen', .35);
  g.restore();
  return true;
}

// el noren plano, pintado una vez por tamaño
const cache = new Map<string, HTMLCanvasElement>();
export function diseno(clave: string, W: number, H: number, tela: Tela){
  const tj = tela.tejido ?? 'algodon';
  tejido(tj);
  const k = `${clave}|${Math.round(W)}|${Math.round(H)}|${tj}${listos.has(tj) ? '+' : ''}`;
  if(cache.size > 24) cache.clear();
  let cv = cache.get(k);
  if(cv) return cv;
  cv = document.createElement('canvas'); cv.width = Math.round(W); cv.height = Math.round(H);
  const g = cv.getContext('2d')!;
  // la tela teñida: más oscura arriba (bajo la vara) y en el dobladillo
  const fondo = g.createLinearGradient(0, 0, 0, H);
  fondo.addColorStop(0, tela.fondo[1]); fondo.addColorStop(.12, tela.fondo[0]); fondo.addColorStop(.85, tela.fondo[0]); fondo.addColorStop(1, tela.fondo[1]);
  g.fillStyle = fondo; g.fillRect(0, 0, W, H);
  // el teñido a mano no es parejo: manchas grandes y suaves, un poco más claras u oscuras
  const azar = (k: number) => { const x = Math.sin(k*127.1 + 311.7)*43758.5453; return x - Math.floor(x); };
  for(let j = 0; j < 26; j++){
    const x = azar(j)*W, y = azar(j + 50)*H, r = (.08 + azar(j + 99)*.22)*W, claro = azar(j + 7) > .5;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, claro ? 'rgba(255,225,190,.035)' : 'rgba(0,0,0,.09)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r*2, r*2);
  }
  // la manga de arriba, por donde pasa la vara: una banda doblada, con su costura
  g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, H*.072, W, H*.006);
  g.strokeStyle = 'rgba(255,230,200,.16)'; g.lineWidth = Math.max(1, W/800); g.setLineDash([W/200, W/300]);
  g.beginPath(); g.moveTo(0, H*.084); g.lineTo(W, H*.084); g.stroke(); g.setLineDash([]);
  // el emblema, apenas absorbido por la tela (el tinte se corre un poco en los bordes)
  g.save(); g.filter = `blur(${Math.max(.6, W/1400)}px)`; tela.emblema(g, W, H); g.restore();
  g.save(); g.globalAlpha = .85; tela.emblema(g, W, H); g.restore();
  // los dobladillos: abajo, una banda doblada con su costura; a los lados de cada paño, un borde vuelto
  const n = tela.paños, rendija = W*(tela.rendija ?? RENDIJA), pw = (W - rendija*(n - 1))/n, hilo = Math.max(1, W/900);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, H*.965, W, H*.035);
  g.strokeStyle = 'rgba(255,230,200,.13)'; g.lineWidth = hilo; g.setLineDash([W/220, W/320]);
  g.beginPath(); g.moveTo(0, H*.972); g.lineTo(W, H*.972); g.stroke();
  for(let i = 0; i < n; i++){
    const x0 = i*(pw + rendija);
    for(const [x, dx] of [[x0, 1], [x0 + pw, -1]] as const){
      const gr = g.createLinearGradient(x, 0, x + dx*pw*.035, 0);
      gr.addColorStop(0, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(Math.min(x, x + dx*pw*.035), 0, pw*.035, H);
      g.beginPath(); g.moveTo(x + dx*pw*.022, H*.09); g.lineTo(x + dx*pw*.022, H*.96); g.stroke();
    }
  }
  g.setLineDash([]);
  // el tejido: la foto de tela si está (y no se pidió ninguna); si no, la trama dibujada: hilos de trama y urdimbre (una
  // retícula fina) y algún hilo más grueso o más claro (el algodón tiene nudos)
  if(!tejer(g, W, H, tj)){
  const paso = Math.max(1, Math.round(W/900));
  g.fillStyle = 'rgba(0,0,0,.045)';
  for(let x = 0; x < W; x += paso*2) g.fillRect(x, 0, paso*.7, H);
  for(let y = 0; y < H; y += paso*2) g.fillRect(0, y, W, paso*.6);
  g.fillStyle = 'rgba(255,235,210,.015)';
  for(let x = paso; x < W; x += paso*2) g.fillRect(x, 0, paso*.5, H);
  for(let j = 0; j < 520; j++){
    const x = azar(j + 300)*W, y = azar(j + 900)*H, l = (.01 + azar(j + 40)*.05)*W;
    g.fillStyle = azar(j + 12) > .5 ? 'rgba(255,230,200,.035)' : 'rgba(0,0,0,.08)'; g.fillRect(x, y, l, Math.max(1, paso*.9));
  }
  }
  // un poco de desgaste en el tinte
  for(let i = 0; i < 900; i++){
    const x = (Math.sin(i*91.7)*.5 + .5)*W, y = (Math.sin(i*37.3 + 2)*.5 + .5)*H;
    g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(x, y, 2, 2);
  }
  cache.set(k, cv);
  return cv;
}

// lienzos reusados: el paño compuesto (tela + luz de los pliegues, en coordenadas de la tela) y la luz de los pliegues
// calculada chica (SX × SY) y estirada con suavizado
let lienzoPaño: HTMLCanvasElement | null = null, lienzoLuz: HTMLCanvasElement | null = null;
const SX = 48, SY = 40;
function paño(w: number, h: number){
  if(!lienzoPaño) lienzoPaño = document.createElement('canvas');
  if(lienzoPaño.width < w || lienzoPaño.height < h){ lienzoPaño.width = Math.max(w, lienzoPaño.width); lienzoPaño.height = Math.max(h, lienzoPaño.height); }
  return lienzoPaño;
}
function luzChica(){ if(!lienzoLuz){ lienzoLuz = document.createElement('canvas'); lienzoLuz.width = SX; lienzoLuz.height = SY; } return lienzoLuz; }

// la separación entre paños, en fracción del ancho del noren (era .012; Eze, 2026-12-04: "un pelín más pequeña")
export const RENDIJA = .007;

// Los pliegues de un paño: la tela no es plana, ondula en profundidad (z) a lo ancho. `z(s, q)` en px, s el ancho de tela
// desde el borde izquierdo (0..pw), q la altura (0 arriba, 1 abajo); arriba, la manga apenas fruncida; hacia abajo,
// pliegues más hondos. Se mueven despacio con el tiempo y se ahondan con las ráfagas. Devuelve z y su pendiente dz/ds.
function pliegue(i: number, s: number, q: number, t: number, pw: number, racha: number){
  const f1 = TAU/(pw/(2.3 + (i % 3)*.35)), f2 = TAU/(pw/(4.6 + (i % 2)*.7)), f3 = TAU/(pw/9);
  const p1 = i*2.1 + t*.17 + q*.9, p2 = i*1.3 - t*.12 - q*1.6, p3 = i*.7 + t*.3;   // (más lentos: Eze, 2026-12-04, "un pelín más sutil")
  const A = pw*(.006 + .028*Math.pow(q, 1.15))*(1 + .3*racha), a3 = pw*.004*Math.max(0, 1 - q*6);   // a3: el frunce de la manga
  const z = A*(Math.sin(s*f1 + p1) + .45*Math.sin(s*f2 + p2)) + a3*Math.sin(s*f3 + p3);
  const dz = A*(f1*Math.cos(s*f1 + p1) + .45*f2*Math.cos(s*f2 + p2)) + a3*f3*Math.cos(s*f3 + p3);
  return [z, dz, A*1.45 + a3];
}
const racha = (i: number, t: number) => Math.max(0, Math.sin(t*TAU/7.3 - i*.5))**3;

// la brisa, en píxeles, del paño i, a la altura q (0 arriba, 1 abajo): una ola que baja por la tela, más ráfagas que
// pasan de un paño al siguiente
export function brisa(i: number, q: number, t: number, H: number){
  const racha = Math.max(0, Math.sin(t*TAU/7.3 - i*.5))**3 + .5*Math.max(0, Math.sin(t*TAU/3.1 + 1.7 - i*.4))**4;
  const ola = Math.sin(t*1.9 - q*2.2 - i*.65) + .35*Math.sin(t*3.7 - q*4.5 + i*1.3);
  // (Eze, 2026-12-04: "un pelín más sutil": un tercio menos que antes, .018 y .05)
  return Math.pow(q, 1.6)*H*(.012*ola + .032*racha) + q*H*.002*Math.sin(q*9 - t*3 + i);
}

// dibuja el noren con su vara, su luz de atrás y sus paños movidos por `mover(i, q)` (px de corrimiento). `d` es la
// tela plana (del tamaño W × H): `diseno` para un noren teñido, o un lienzo pintado cada cuadro (el noren vivo, que
// lleva un elemento animado en la tela: ver escenas). `luz`: la luz del local detrás (no, si detrás hay una escena)
export function noren(g: CanvasRenderingContext2D, w: number, h: number, t: number, d: CanvasImageSource, tela: Tela, X: number, Y: number, W: number, H: number, mover: (i: number, q: number) => number, luz = true){
  const lw = Math.max(1.5, w/600), n = tela.paños, rendija = W*(tela.rendija ?? RENDIJA), pw = (W - rendija*(n - 1))/n;
  // la luz del local, detrás: asoma por las rendijas y por debajo
  if(luz){ const gr = g.createRadialGradient(X + W/2, Y + H*1.05, H*.05, X + W/2, Y + H*.9, W*.75);
    gr.addColorStop(0, 'rgba(255,200,120,.55)'); gr.addColorStop(.35, 'rgba(255,140,60,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  // la vara va primero: la manga de cada paño la tapa, y se ve entre los paños y en las puntas
  vara(g, X, Y, W, H, lw);
  // la luz: una lámpara adelante, arriba a la izquierda (en el plano x-z de la tela)
  const LX = -.5, LZ = .87;
  const COLS = 18, FILAS = Math.max(60, Math.round(H/6)), fila = H/FILAS;
  const lc = luzChica(), lg = lc.getContext('2d')!, img = lg.createImageData(SX, SY), px = img.data;
  const xs = new Float32Array(COLS + 1);
  for(let i = 0; i < n; i++){
    const x0 = i*(pw + rendija), r = racha(i, t);
    // 1. la luz de los pliegues, en coordenadas de la tela: sombra donde la tela da la espalda a la lámpara y en los
    // valles (oclusión), un poco de luz donde la mira
    for(let yy = 0; yy < SY; yy++){
      const q = (yy + .5)/SY;
      for(let xx = 0; xx < SX; xx++){
        const [z, dz, zmax] = pliegue(i, (xx + .5)/SX*pw, q, t, pw, r);
        const nl = Math.hypot(dz, 1), dif = (-dz*LX + LZ)/nl - LZ;          // 0 en tela plana
        const valle = .5 - .5*z/(zmax || 1);
        let a = -dif*1.5 + valle*.26*Math.min(1, q*4), luzP = 0;
        if(a < 0){ luzP = Math.min(.15, -a*.7); a = 0; }
        const o = (yy*SX + xx)*4;
        if(luzP > 0){ px[o] = 255; px[o + 1] = 228; px[o + 2] = 196; px[o + 3] = luzP*255; }
        else { px[o] = 0; px[o + 1] = 0; px[o + 2] = 0; px[o + 3] = Math.min(.62, a)*255; }
      }
    }
    lg.putImageData(img, 0, 0);
    // 2. el paño compuesto: la tela, sus pliegues, la manga redonda sobre la vara y la sombra que deja debajo
    const pc = paño(Math.ceil(pw) + 2, Math.ceil(H) + 2), pg = pc.getContext('2d')!;
    pg.clearRect(0, 0, pc.width, pc.height); pg.imageSmoothingEnabled = true; pg.imageSmoothingQuality = 'high';
    pg.drawImage(d, x0, 0, pw, H, 0, 0, pw, H);
    pg.drawImage(lc, 0, 0, SX, SY, 0, 0, pw, H);
    { const m = H*.085, gr = pg.createLinearGradient(0, 0, 0, m*1.45);
      gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(.18, 'rgba(255,230,200,.10)'); gr.addColorStop(.42, 'rgba(255,230,200,.04)');
      gr.addColorStop(.7, 'rgba(0,0,0,.4)'); gr.addColorStop(.74, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      pg.fillStyle = gr; pg.fillRect(0, 0, pw, m*1.45); }
    // 3. la tela deformada: en celdas (filas × columnas); cada columna de tela ocupa en pantalla lo que deja su
    // inclinación (cos del ángulo), escalado para que el paño mida siempre pw; más la brisa de la fila
    const izq: [number, number][] = [], der: [number, number][] = [];
    for(let f = 0; f < FILAS; f++){
      const y = f*fila, q = (f + .5)/FILAS, dx = mover(i, q);
      xs[0] = 0;
      for(let c = 0; c < COLS; c++){
        const s0 = (c + .5)/COLS*pw, [, dz] = pliegue(i, s0, q, t, pw, r);
        xs[c + 1] = xs[c] + pw/COLS/Math.hypot(1, dz);
      }
      // el ancho del paño no cambia (Eze, 2026-12-04: abajo, con los pliegues más hondos y moviéndose, "perdía el
      // ancho real"): los pliegues sólo reparten la tela dentro del paño, más apretada donde se inclina
      const k = pw/xs[COLS]; for(let c = 1; c <= COLS; c++) xs[c] *= k;
      const off = X + x0 + dx;
      for(let c = 0; c < COLS; c++){
        g.drawImage(pc, c*pw/COLS, y, pw/COLS, fila, off + xs[c], Y + y, xs[c + 1] - xs[c] + .7, fila + .7);
      }
      izq.push([off, Y + y]); der.push([off + xs[COLS], Y + y]);
      if(f === FILAS - 1){ izq.push([off, Y + H]); der.push([off + xs[COLS], Y + H]); }
    }
    // la sombra alrededor del paño (lo despega de lo de atrás) y el filo de luz de un lado
    g.beginPath(); izq.forEach(([x, y], j) => j ? g.lineTo(x, y) : g.moveTo(x, y)); for(let j = der.length - 1; j >= 0; j--) g.lineTo(der[j][0], der[j][1]); g.closePath();
    g.strokeStyle = SOMBRA; g.lineWidth = lw*1.6; g.stroke();
    g.beginPath(); izq.slice(Math.round(izq.length*.1), Math.round(izq.length*.9)).forEach(([x, y], j) => j ? g.lineTo(x + lw*.8, y) : g.moveTo(x + lw*.8, y));
    g.strokeStyle = tela.tinte; g.globalAlpha = .28; g.lineWidth = lw*.7; g.stroke(); g.globalAlpha = 1;
  }
}

// la vara de bambú (un poco más ancha que el noren) con sus nudos, y los dos ganchos de hierro que la sostienen
function vara(g: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, lw: number){
  const vy = Y + H*.04, vr = H*.03, vx0 = X - W*.05, vx1 = X + W*1.05;
  // los ganchos primero (la vara cuelga de ellos): una varilla de hierro que baja y una argolla que la abraza
  for(const x of [X - W*.025, X + W*1.025]){
    const fe = g.createLinearGradient(x - lw*2, 0, x + lw*2, 0);
    fe.addColorStop(0, '#120c0a'); fe.addColorStop(.4, '#4a3a32'); fe.addColorStop(1, '#0e0908');
    g.beginPath(); g.moveTo(x, Y - H*.2); g.lineTo(x, vy - vr*.6); g.strokeStyle = fe; g.lineWidth = lw*2.4; g.stroke();
  }
  // la caña: un cilindro (luz arriba, un brillo estrecho, sombra abajo)
  const bambu = g.createLinearGradient(0, vy - vr, 0, vy + vr);
  bambu.addColorStop(0, '#8a6232'); bambu.addColorStop(.14, '#e9c887'); bambu.addColorStop(.24, '#fbe6b4'); bambu.addColorStop(.34, '#d8a95e');
  bambu.addColorStop(.7, '#9c6b34'); bambu.addColorStop(1, '#3e2612');
  g.beginPath(); g.rect(vx0, vy - vr, vx1 - vx0, vr*2); g.fillStyle = bambu; g.fill();
  // vetas finas a lo largo
  g.save(); g.beginPath(); g.rect(vx0, vy - vr, vx1 - vx0, vr*2); g.clip();
  for(let j = 0; j < 9; j++){
    const y = vy - vr + vr*2*(j + .5)/9, ondula = Math.sin(j*3.1)*vr*.08;
    g.beginPath(); g.moveTo(vx0, y); g.bezierCurveTo(vx0 + (vx1 - vx0)*.33, y + ondula, vx0 + (vx1 - vx0)*.66, y - ondula, vx1, y);
    g.strokeStyle = j % 2 ? 'rgba(80,45,15,.16)' : 'rgba(255,235,190,.08)'; g.lineWidth = Math.max(.6, lw*.4); g.stroke();
  }
  // los nudos: un anillo un poco más grueso, oscuro con un filo de luz, y la caña algo más clara justo después
  for(let x = vx0 + W*.07; x < vx1 - W*.03; x += W*.205){
    const an = g.createLinearGradient(x - vr*.35, 0, x + vr*.35, 0);
    an.addColorStop(0, 'rgba(70,38,12,0)'); an.addColorStop(.45, 'rgba(70,38,12,.75)'); an.addColorStop(.6, 'rgba(255,235,190,.45)'); an.addColorStop(1, 'rgba(255,235,190,0)');
    g.fillStyle = an; g.fillRect(x - vr*.35, vy - vr, vr*.7, vr*2);
  }
  g.restore();
  g.beginPath(); g.rect(vx0, vy - vr, vx1 - vx0, vr*2); g.strokeStyle = SOMBRA; g.lineWidth = lw*1.4; g.stroke();
  // las puntas cortadas: la cara del corte, una elipse clara con el hueco oscuro
  for(const x of [vx0, vx1]){
    g.beginPath(); g.ellipse(x, vy, vr*.32, vr, 0, 0, TAU); g.fillStyle = '#d9b27a'; g.fill(); g.strokeStyle = SOMBRA; g.lineWidth = lw; g.stroke();
    g.beginPath(); g.ellipse(x, vy, vr*.18, vr*.62, 0, 0, TAU); g.fillStyle = '#1c0f06'; g.fill();
  }
  // las argollas de hierro alrededor de la vara
  for(const x of [X - W*.025, X + W*1.025]){
    g.beginPath(); g.ellipse(x, vy, lw*2.6, vr*1.12, 0, 0, TAU); g.strokeStyle = '#1a120e'; g.lineWidth = lw*2.2; g.stroke();
    g.beginPath(); g.ellipse(x, vy, lw*2.6, vr*1.12, 0, -1.9, -1.1); g.strokeStyle = 'rgba(200,180,160,.35)'; g.lineWidth = lw*.8; g.stroke();
  }
}

// ── 龍 (ryū, dragón): rojo profundo, el kanji en crema cruzando las rendijas
export const telaRyu: Tela = {
  fondo: [C.rojoOsc, '#5a120c'], tinte: C.borde, paños: 4,
  emblema(g, W, H){
    g.font = `900 ${H*.56}px ${JP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = C.borde; g.fillText('龍', W/2, H*.53);
    // un filete fino en el dobladillo, como un ribete teñido
    g.fillStyle = C.borde; g.fillRect(0, H*.93, W, H*.012);
  },
};
export const norenRyu: Elemento = {
  id: 'noren-ryu', grupo: GRUPO, nombre: 'Noren · 龍',
  descripcion: 'Cuatro paños rojo profundo colgados de una vara de bambú, 龍 (ryū, dragón) teñido en crema cruzando las rendijas, y la luz cálida del local asomando por debajo. Se mecen suavemente con la brisa.',
  animacion: ANIMACION,
  dibujar(g, w, h, t){
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const W = Math.min(w*.7, h*1.05), H = W*.78, X = (w - W)/2, Y = h*.1;
    // sólo la brisa (Eze, 2026-12-04: no le gustó que se abrieran por el medio, "alguien entra"; quitado)
    noren(g, w, h, t, diseno('ryu', W, H, telaRyu), telaRyu, X, Y, W, H, (i, q) => brisa(i, q, t, H));
  },
};

// ── el emblema: dos paños negros, un mon dorado partido por la rendija: un mitsudomoe de fuego en un círculo
export const telaMon: Tela = {
  fondo: ['#1a1210', '#0c0807'], tinte: C.oro, paños: 2,
  emblema(g, W, H){
    const cx = W/2, cy = H*.5, R = H*.27, lw = Math.max(1.5, W/500);
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.strokeStyle = C.oro; g.lineWidth = R*.07; g.stroke();
    g.beginPath(); g.arc(cx, cy, R*.86, 0, TAU); g.strokeStyle = C.oro; g.lineWidth = R*.02; g.stroke();
    // el mitsudomoe de fuego: tres comas girando, la cabeza redonda y la cola afinándose en punta como una llama,
    // del oro al claro (con llamas sueltas parecía una hélice)
    for(let k = 0; k < 3; k++){
      const a = k/3*TAU - Math.PI/2, M = 28, iz: [number, number][] = [], de: [number, number][] = [];
      const c = (u: number) => { const rr = R*(.34 + .34*u), aa = a + u*2.2; return [cx + Math.cos(aa)*rr, cy + Math.sin(aa)*rr] as [number, number]; };
      for(let j = 0; j <= M; j++){
        const u = j/M, [x, y] = c(u), [x2, y2] = c(Math.min(1, u + .01)), [x1, y1] = c(Math.max(0, u - .01));
        let tx = x2 - x1, ty = y2 - y1; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const wd = R*.24*Math.pow(1 - u, 1.3)*(1 + .12*Math.sin(u*9));   // un leve ondular, como una llama
        iz.push([x - ty*wd, y + tx*wd]); de.push([x + ty*wd, y - tx*wd]);
      }
      const [hx, hy] = c(0), col = g.createLinearGradient(hx, hy, c(1)[0], c(1)[1]);
      col.addColorStop(0, C.oro); col.addColorStop(1, C.claro);
      g.beginPath(); iz.forEach(([x, y], j) => j ? g.lineTo(x, y) : g.moveTo(x, y)); for(let j = de.length - 1; j >= 0; j--) g.lineTo(de[j][0], de[j][1]); g.closePath();
      g.fillStyle = col; g.fill();
      g.beginPath(); g.arc(hx, hy, R*.24, 0, TAU); g.fillStyle = C.oro; g.fill();
      // el brillo de la cabeza
      g.beginPath(); g.arc(hx - R*.06, hy - R*.06, R*.08, 0, TAU); g.fillStyle = 'rgba(255,248,220,.35)'; g.fill();
    }
    // dos líneas cortas en el dobladillo, una en cada paño
    g.fillStyle = C.oro; g.fillRect(W*.08, H*.9, W*.34, H*.008); g.fillRect(W*.58, H*.9, W*.34, H*.008);
  },
};
export const norenMon: Elemento = {
  id: 'noren-mon', grupo: GRUPO, nombre: 'Noren · emblema',
  descripcion: 'Dos paños negros con un mon dorado partido por la rendija: un mitsudomoe de fuego (tres comas que giran, con colas en punta como llamas) dentro de un círculo. Para el emblema del local; se mece con la brisa.',
  animacion: ANIMACION,
  dibujar(g, w, h, t){
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const W = Math.min(w*.5, h*.85), H = W*1.05, X = (w - W)/2, Y = h*.08;
    noren(g, w, h, t, diseno('mon', W, H, telaMon), telaMon, X, Y, W, H, (i, q) => brisa(i, q, t, H)*1.2);
  },
};

// la tela del noren vivo (escenas: un elemento animado teñido en la tela): casi negra, cálida, para que lo que lleve
// encima se lea como en la pantalla; sólo el ribete del dobladillo
export const telaVivo: Tela = {
  fondo: ['#1e0e0b', '#0c0605'], tinte: C.borde, paños: 4,
  emblema(g, W, H){ g.fillStyle = rgbaBorde(.8); g.fillRect(0, H*.94, W, H*.01); },
};
const rgbaBorde = (a: number) => { const n = parseInt(C.borde.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

