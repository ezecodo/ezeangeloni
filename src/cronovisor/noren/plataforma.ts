/*
 * El noren como plataforma (Eze, 2026-12-04). Página: /leo/noren/, un editor de composiciones.
 * Primero "que las cortinas sirvan de plataforma para mostrar los elementos animados", después una sección propia en
 * el menú de arriba y, por último, "combinar varios elementos… configurar el index de los elementos y armar
 * composiciones chulas". Una composición es una pila de capas (`Capa`: un elemento con su sitio, tamaño, opacidad,
 * reloj propio, con o sin su fondo, en espejo), dibujadas de atrás hacia adelante (la última, al frente), y una
 * manera de mostrarla:
 * - `tela`: teñida en la tela del noren. Cada cuadro se pinta la tela plana (`telaPlana`, del color elegido) y la
 *   composición encima, en la zona útil (bajo la manga, sobre el dobladillo: `zona`); ese lienzo es la tela que `noren`
 *   corta en paños y mece, así el dibujo se ondula con la brisa.
 * - `detras`: la composición a pantalla completa y un noren corto colgado arriba, delante, como en la puerta de un
 *   local (antes era un telón que se abría por el medio; a Eze no le gustó ese movimiento, así que no se abre).
 * Las capas no tocan los elementos: se dibujan a través de `sinFondo` (sin el fondo a pantalla completa de cada uno).
 */
import { C } from '../dragon/estilo';
import { noren, diseno, brisa, telaRyu, telaMon, type Tela } from '../elementos/noren';
import { E, sinFondo } from '../escenas/capas';

export type Manera = 'tela' | 'detras';
export interface Capa {
  id: string;            // el elemento
  x: number; y: number;  // el centro, en fracciones de la zona (0..1)
  s: number;             // tamaño: 1 = la zona entera
  a: number;             // opacidad
  v: number;             // velocidad de su reloj
  d: number;             // desfase de su reloj, en segundos
  fondo: boolean;        // con su propio fondo (un cuadro estampado) o sólo lo que tiene encima
  espejo: boolean;
  oculta?: boolean;
}
export interface Composicion { nombre: string; manera: Manera; tela: string; paños: number; frente: 'ryu' | 'mon'; capas: Capa[]; vista?: 'plano' | '3d' }

export const capaNueva = (id: string, o: Partial<Capa> = {}): Capa => ({ id, x: .5, y: .5, s: 1, a: 1, v: 1, d: 0, fondo: false, espejo: false, ...o });

// las telas: oscuras, para que lo que llevan se lea como en la pantalla
export const TELAS: { id: string; nombre: string; fondo: [string, string] }[] = [
  { id: 'noche', nombre: 'noche', fondo: ['#1e0e0b', '#0c0605'] },
  { id: 'rojo', nombre: 'rojo', fondo: ['#5a140c', '#2c0805'] },
  { id: 'indigo', nombre: 'índigo', fondo: ['#16223e', '#090f1e'] },
  { id: 'negro', nombre: 'negro', fondo: ['#0f0c0b', '#050404'] },
];
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const telas = new Map<string, Tela>();
function telaPlana(color: string, paños: number): Tela {
  const k = `${color}|${paños}`;
  let t = telas.get(k);
  if(!t){
    const f = (TELAS.find(x => x.id === color) ?? TELAS[0]).fondo;
    t = { fondo: f, tinte: C.borde, paños, emblema(g, W, H){ g.fillStyle = rgba(C.borde, .8); g.fillRect(0, H*.94, W, H*.01); } };
    telas.set(k, t);
  }
  return t;
}

// dónde va el noren y la zona de la composición, en píxeles del lienzo (también para el editor: elegir y arrastrar)
export function geometria(manera: Manera, w: number, h: number){
  if(manera === 'tela'){
    const W = w*.8, H = h*.86, X = (w - W)/2, Y = h*.06;
    return { noren: { X, Y, W, H }, zona: { x: X, y: Y + H*.09, w: W, h: H*.84 } };
  }
  const W = w*1.02, H = h*.36, X = (w - W)/2, Y = h*.015;
  return { noren: { X, Y, W, H }, zona: { x: 0, y: 0, w, h } };
}

// dibuja las capas (de atrás hacia adelante) en una zona de zw × zh con el origen ya puesto. Una capa con opacidad se
// dibuja aparte y se pega con esa opacidad: muchos elementos ponen su propio globalAlpha y la pisarían
const aparte = new Map<string, HTMLCanvasElement>();
function lienzoAparte(w: number, h: number){
  const k = `${Math.ceil(w)}x${Math.ceil(h)}`;
  let c = aparte.get(k); if(!c){ c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); aparte.set(k, c); }
  return c;
}
function unaCapa(g: CanvasRenderingContext2D, zw: number, zh: number, t: number, c: Capa){
  g.save();
  g.translate(c.x*zw, c.y*zh);
  g.scale(c.espejo ? -c.s : c.s, c.s);
  g.translate(-zw/2, -zh/2);
  g.lineJoin = 'round'; g.lineCap = 'round';
  E(c.id).dibujar(c.fondo ? g : sinFondo(g, zw, zh), zw, zh, Math.max(0, t*c.v + c.d));
  g.restore();
}
export function componer(g: CanvasRenderingContext2D, zw: number, zh: number, t: number, capas: Capa[]){
  for(const c of capas){
    if(c.oculta || c.a <= 0) continue;
    if(c.a >= .995){ unaCapa(g, zw, zh, t, c); continue; }
    const cv = lienzoAparte(zw, zh), cg = cv.getContext('2d')!;
    cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalAlpha = 1; cg.globalCompositeOperation = 'source-over'; cg.shadowBlur = 0; cg.filter = 'none';
    cg.clearRect(0, 0, cv.width, cv.height);
    unaCapa(cg, zw, zh, t, c);
    g.save(); g.globalAlpha = c.a; g.drawImage(cv, 0, 0, zw, zh, 0, 0, zw, zh); g.restore();
  }
}

// el lienzo de la tela viva, uno por tamaño
const lienzos = new Map<string, HTMLCanvasElement>();
function telaViva(W: number, H: number, tela: Tela, clave: string, t: number, capas: Capa[]){
  const k = `${Math.round(W)}x${Math.round(H)}`;
  let cv = lienzos.get(k); if(!cv){ cv = document.createElement('canvas'); cv.width = Math.round(W); cv.height = Math.round(H); lienzos.set(k, cv); }
  const g = cv.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0;
  g.drawImage(diseno('vivo-' + clave, W, H, tela), 0, 0);
  const y0 = H*.09, Hc = H*.84;
  g.save(); g.beginPath(); g.rect(0, y0, W, Hc); g.clip(); g.translate(0, y0);
  componer(g, W, Hc, t, capas);
  g.restore();
  // la trama de la tela otra vez encima, apenas, para que el dibujo se lea teñido y no pegado
  g.fillStyle = 'rgba(0,0,0,.05)'; for(let x = 0; x < W; x += 4) if((x/4) % 2) g.fillRect(x, y0, 2, Hc);
  return cv;
}

// la tela de una composición, plana y ya teñida con sus capas (para el noren en 3D, `noren3d.ts`): en la tela, la
// composición sobre la tela elegida; detrás, el noren corto (龍 o el emblema), sin capas
export function telaDe(c: Composicion, W: number, H: number, t: number): { lienzo: HTMLCanvasElement; tela: Tela } {
  if(c.manera === 'tela'){ const tela = telaPlana(c.tela, c.paños); return { lienzo: telaViva(W, H, tela, `${c.tela}|${c.paños}`, t, c.capas), tela }; }
  const tela = c.frente === 'mon' ? telaMon : telaRyu;
  return { lienzo: diseno(c.frente === 'mon' ? 'mon-corto' : 'ryu-corto', W, H, tela), tela };
}

export function dibujarComposicion(g: CanvasRenderingContext2D, w: number, h: number, t: number, c: Composicion){
  const { noren: N } = geometria(c.manera, w, h);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  if(c.manera === 'tela'){
    const tela = telaPlana(c.tela, c.paños);
    const d = telaViva(N.W, N.H, tela, `${c.tela}|${c.paños}`, t, c.capas);
    noren(g, w, h, t, d, tela, N.X, N.Y, N.W, N.H, (i, q) => brisa(i, q, t, N.H)*.8);
    return;
  }
  g.save(); componer(g, w, h, t, c.capas); g.restore();
  // un poco de sombra bajo el noren, para que se despegue de lo de atrás
  const sh = g.createLinearGradient(0, N.Y + N.H*.8, 0, N.Y + N.H*1.25);
  sh.addColorStop(0, 'rgba(0,0,0,.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.fillRect(0, N.Y, w, N.H*1.25);
  const tela = c.frente === 'mon' ? telaMon : telaRyu;
  noren(g, w, h, t, diseno(c.frente === 'mon' ? 'mon-corto' : 'ryu-corto', N.W, N.H, tela), tela, N.X, N.Y, N.W, N.H, (i, q) => brisa(i, q, t, N.H)*.7, false);
}

// para las escenas de /leo/escenas/ (los primeros prototipos)
export function norenVivo(g: CanvasRenderingContext2D, w: number, h: number, t: number, o: { ids: string[]; tela?: string; paños?: number }){
  dibujarComposicion(g, w, h, t, { nombre: '', manera: 'tela', tela: o.tela ?? 'noche', paños: o.paños ?? 4, frente: 'ryu', capas: o.ids.map(id => capaNueva(id)) });
}
export function norenDetras(g: CanvasRenderingContext2D, w: number, h: number, t: number, capas: Capa[], frente: 'ryu' | 'mon' = 'ryu'){
  dibujarComposicion(g, w, h, t, { nombre: '', manera: 'detras', tela: 'noche', paños: 4, frente, capas });
}

// en la dirección: la composición entera, compacta (JSON en base64url)
export function aTexto(c: Composicion){
  const corta = { n: c.nombre, m: c.manera, t: c.tela, p: c.paños, f: c.frente, ...(c.vista === '3d' ? { v: 3 } : {}),
    c: c.capas.map(k => [k.id, +k.x.toFixed(3), +k.y.toFixed(3), +k.s.toFixed(3), +k.a.toFixed(2), +k.v.toFixed(2), +k.d.toFixed(1), +k.fondo, +k.espejo, +!!k.oculta]) };
  return btoa(unescape(encodeURIComponent(JSON.stringify(corta)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function deTexto(s: string): Composicion | null {
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
    return { nombre: String(o.n ?? ''), manera: o.m === 'detras' ? 'detras' : 'tela', tela: String(o.t ?? 'noche'), paños: Math.min(5, Math.max(2, +o.p || 4)), frente: o.f === 'mon' ? 'mon' : 'ryu', vista: o.v === 3 ? '3d' : 'plano',
      capas: (o.c ?? []).map((k: any[]) => ({ id: String(k[0]), x: +k[1], y: +k[2], s: +k[3], a: +k[4], v: +k[5], d: +k[6], fondo: !!k[7], espejo: !!k[8], oculta: !!k[9] })) };
  } catch { return null; }
}

// composiciones para empezar
const K = capaNueva;
export const COMPOSICIONES: Composicion[] = [
  { nombre: 'El dragón en el noren', manera: 'tela', tela: 'negro', paños: 4, frente: 'ryu', capas: [
    K('seigaiha', { fondo: true, a: .16 }), K('dragon-paso') ] },
  { nombre: 'El dragón tras el noren', manera: 'detras', tela: 'noche', paños: 4, frente: 'ryu', capas: [
    K('seigaiha', { fondo: true, a: .22, y: .6 }), K('dragon-pez', { y: .62 }), K('sakura', { a: .6, v: .7 }) ] },
  // las caras de /caras/ (Eze, 2026-12-04): en la tela con 3 paños las rendijas caen entre los ojos y las mejillas (con
  // 2 cortaban la nariz); detrás, más chicas y bajas, para que el noren no tape los ojos
  { nombre: 'Rostros en la tela', manera: 'tela', tela: 'negro', paños: 3, frente: 'ryu', capas: [ K('caras') ] },
  { nombre: 'Rostros tras el noren', manera: 'detras', tela: 'noche', paños: 4, frente: 'ryu', capas: [
    K('caras', { s: .7, y: .64 }) ] },
  // la geisha (Eze, 2026-12-06): con 3 paños las rendijas caen a los lados de la cara (con 2 o 4, una le partía la nariz)
  { nombre: 'La geisha', manera: 'tela', tela: 'rojo', paños: 3, frente: 'ryu', capas: [ K('geisha', { fondo: true }) ] },
  { nombre: 'La geisha en profundidad', manera: 'tela', tela: 'rojo', paños: 3, frente: 'ryu', capas: [ K('geisha-honda', { fondo: true }) ] },
  { nombre: 'Estanque en flor', manera: 'tela', tela: 'noche', paños: 4, frente: 'ryu', capas: [
    K('koi-estanque', { s: 1.05 }), K('sakura', { a: .9 }) ] },
  { nombre: 'Fuego y tinta', manera: 'tela', tela: 'negro', paños: 3, frente: 'ryu', capas: [
    K('enso', { s: 1.15 }), K('kanji-fuego', { s: .42, y: .52, d: 2 }), K('momiji', { a: .55, v: .7 }) ] },
  { nombre: 'Noche de festival', manera: 'tela', tela: 'indigo', paños: 4, frente: 'ryu', capas: [
    K('hanabi-kiku', { s: .75, x: .3, y: .38 }), K('hanabi-kiku', { s: .55, x: .74, y: .3, d: 3.2, espejo: true }), K('chochin-hilera', { s: .8, y: .62 }) ] },
  { nombre: 'Grullas al amanecer', manera: 'tela', tela: 'rojo', paños: 4, frente: 'ryu', capas: [
    K('tsuru-sol', { s: 1 }), K('sakura', { a: .5, v: .6 }) ] },
  { nombre: 'Daruma de la suerte', manera: 'tela', tela: 'noche', paños: 2, frente: 'ryu', capas: [
    K('seigaiha', { fondo: true, a: .28 }), K('daruma-deseo', { s: .72, y: .54 }) ] },
  { nombre: 'El templo tras el noren', manera: 'detras', tela: 'noche', paños: 4, frente: 'ryu', capas: [
    K('torii-agua', { fondo: true, y: .66, s: 1.08 }), K('tsuru-nubes', { s: .4, x: .74, y: .56 }), K('momiji', { a: .7 }) ] },
  { nombre: 'Fuji tras el noren', manera: 'detras', tela: 'noche', paños: 4, frente: 'mon', capas: [
    K('fuji-amanecer', { fondo: true, d: 3, y: .68, s: 1.05 }), K('tsuru-nubes', { s: .4, x: .24, y: .6 }) ] },
];
