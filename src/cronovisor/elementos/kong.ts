/*
 * El samurái reversible de KONG en neón (Eze, 2026-12-14: "son neón, que se vayan dibujando"). El personaje de marca es
 * un dibujo con dos caras: girado 180°, es otra ("una casa con dos caras"). Aquí es un cartel: el tubo se va soplando
 * trazo a trazo, con una chispa en cada punta; al cerrarse titubea como un neón que arranca y queda encendido con
 * «DRINK SAKE». Entonces el dragón de Leo (`kongDragon.ts`, el mismo dragón plano hecho tubo) entra trazándose y
 * cruza por detrás del cartel, y a su paso el samurái gira dentro del aro: aparece la otra cara y se escribe «STAY
 * KONG», y se corta la luz. (Tuvo un guiño; a Eze no le gustó y se sacó.) Un ciclo de `CICLO` s, sin estado: todo sale del reloj.
 * Los trazos (líneas centrales, en vectores) los saca `tools/kong/preparar.py` del libro de marca (los dibujos son de
 * SoléStudio) → /leo/kong/kong.json, detrás de la contraseña del proyecto. Las dos propuestas de logo, cada una con su
 * samurái: `kong-1` (sombrero y moño) y `kong-2` (los dos moños).
 */
import { hash } from '../dragon/estilo';
import type { Elemento } from './index';
import { DragonPlano } from '../dragon/dragon2d';
import { aplicarForma } from '../dragon/diseno';
import { dragonNeon } from './kongDragon';

interface Trazo { l: number; p: number[]; camino?: Path2D; ini?: number }
interface Pieza { w: number; h: number; t: Trazo[] }
type Datos = Record<'samurai1' | 'samurai2' | 'logo1' | 'logo2' | 'logo3' | 'drink' | 'stay', Pieza>;
let datos: Datos | null = null, fallo = false, pidiendo = false;
function preparar(){
  if(datos || fallo || pidiendo) return;
  pidiendo = true;
  fetch('/leo/kong/kong.json').then(r => r.ok ? r.json() : Promise.reject(r.status)).then((d: Datos) => {
    for(const [k, pz] of Object.entries(d)) ordenar(pz, k.startsWith('samurai'));
    datos = d;
  }, () => { fallo = true; });
}

// los colores de la marca: AKA #D11D1E en el resplandor, y el tubo hacia el naranja, como los carteles de su libro
export const PARED = '#140504', HALO = '#d11d1e', TUBO = '#ff4a26', NUCLEO = '#ffe0b8', VIDRIO = 'rgba(96,34,26,.55)';
export const CICLO = 27;
// el guion, en segundos
const DIBUJA = 1, DURA = 5.2, PRENDE = DIBUJA + DURA, LEMA = PRENDE - .6, VUELO = 9, CRUCE = 11,
  GIRA = 13.6, VUELTA = 2.6, STAY = GIRA + VUELTA - .5, CORTE = 25;

const lim = (x: number) => Math.min(1, Math.max(0, x));
const suave = (x: number) => { x = lim(x); return x*x*x*(x*(6*x - 15) + 10); };

// el orden del dibujo: los trazos largos primero (la silueta), de abajo hacia arriba; los rasgos después, del centro
// hacia afuera; `ini` es cuándo empieza cada uno (0–1 del tiempo de dibujo). En los textos, de izquierda a derecha
function ordenar(pz: Pieza, cara: boolean){
  for(const t of pz.t){
    const c = new Path2D(); c.moveTo(t.p[0], t.p[1]);
    for(let i = 2; i < t.p.length; i += 2) c.lineTo(t.p[i], t.p[i + 1]);
    t.camino = c;
    let x = 0, y = 0; const n = t.p.length/2;
    for(let i = 0; i < t.p.length; i += 2){ x += t.p[i]/n; y += t.p[i + 1]/n; }
    if(!cara) t.ini = .72*(x/pz.w + .5);
    else if(t.l > pz.h*.2) t.ini = .3*(.5 - y/pz.h);
    else t.ini = .3 + .5*(Math.hypot(x/pz.w, y/pz.h)/.6) + .06*hash(t.l);
  }
}
// cuánto lleva dibujado un trazo cuando la pieza va por `u` (0–1): los largos tardan más
function avance(t: Trazo, u: number, pz: Pieza){
  const d = Math.min(.96 - t.ini!, .1 + .62*t.l/(pz.h*1.6));
  return lim((u - t.ini!)/Math.max(.05, d));
}
function enPunta(t: Trazo, q: number): [number, number] {
  let r = q*t.l;
  for(let i = 2; i < t.p.length; i += 2){
    const dx = t.p[i] - t.p[i - 2], dy = t.p[i + 1] - t.p[i - 1], l = Math.hypot(dx, dy);
    if(r <= l) return [t.p[i - 2] + dx*(l ? r/l : 0), t.p[i - 1] + dy*(l ? r/l : 0)];
    r -= l;
  }
  return [t.p[t.p.length - 2], t.p[t.p.length - 1]];
}

// la chispa, pintada una vez
let spr: HTMLCanvasElement | null = null;
function destello(){
  if(spr) return spr;
  spr = document.createElement('canvas'); spr.width = spr.height = 96;
  const g = spr.getContext('2d')!, f = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  f.addColorStop(0, 'rgba(255,240,210,1)'); f.addColorStop(.18, 'rgba(255,170,90,.8)'); f.addColorStop(1, 'rgba(209,29,30,0)');
  g.fillStyle = f; g.fillRect(0, 0, 96, 96);
  return spr;
}
// el resplandor se pinta chico y se desenfoca: barato a cualquier tamaño
let luz: HTMLCanvasElement | null = null, blur: HTMLCanvasElement | null = null;
const lienzo = (c: HTMLCanvasElement | null, w: number, h: number) => { c ??= document.createElement('canvas'); if(c.width !== w || c.height !== h){ c.width = w; c.height = h; } return c; };

// una pieza del cartel: dónde va, a qué escala, cuánto girada, cuánto dibujada (u) y cuánto encendida (k)
interface Parte { pz: Pieza; x: number; y: number; e: number; giro: number; u: number; k: number; gr: number }
function trazar(g: CanvasRenderingContext2D, a: Parte, color: string, ancho: number){
  g.save(); g.translate(a.x, a.y); g.rotate(a.giro); g.scale(a.e, a.e);
  g.strokeStyle = color; g.lineWidth = ancho/a.e; g.lineCap = 'round'; g.lineJoin = 'round';
  for(const t of a.pz.t){
    const q = avance(t, a.u, a.pz); if(q <= 0) continue;
    if(q < 1) g.setLineDash([t.l*q, t.l*2]); else g.setLineDash([]);
    g.stroke(t.camino!);
  }
  g.setLineDash([]);
  g.restore();
}

// la luz de una o varias piezas: el resplandor (tres desenfoques de una copia chica) y el tubo con su núcleo
const GLOW = [[.045, 1.7, true], [.016, .8, true], [.005, .75, false]] as const;
// en dos fases: la luz sobre la pared (que después se lleva la textura del muro) y los tubos, por delante, limpios
type Fase = 'luz' | 'tubo';
function encender(g: CanvasRenderingContext2D, w: number, h: number, M: number, partes: Parte[], fase: Fase, extra?: (g: CanvasRenderingContext2D, color: string, f: number) => void){
  if(fase === 'tubo'){
    for(const a of partes){ g.globalAlpha = Math.min(1, a.k); trazar(g, a, TUBO, a.gr); trazar(g, a, NUCLEO, a.gr*.42); }
    g.globalAlpha = 1; extra?.(g, TUBO, 1); extra?.(g, NUCLEO, .42);
    return;
  }
  const z = Math.max(.12, Math.min(1, 520/Math.max(w, h))), lw = Math.max(1, Math.round(w*z)), lh = Math.max(1, Math.round(h*z));
  luz = lienzo(luz, lw, lh); blur = lienzo(blur, lw, lh);
  const l = luz.getContext('2d')!;
  l.setTransform(1, 0, 0, 1, 0, 0); l.globalAlpha = 1; l.clearRect(0, 0, lw, lh); l.setTransform(lw/w, 0, 0, lh/h, 0, 0);
  for(const a of partes){ l.globalAlpha = Math.min(1, a.k); trazar(l, a, TUBO, a.gr*1.7); }
  l.globalAlpha = 1; extra?.(l, TUBO, 1.7);
  resplandor(g, luz, w, h, M*lw/w);
}
function resplandor(g: CanvasRenderingContext2D, de: HTMLCanvasElement, w: number, h: number, m: number, f = 1){
  const lw = de.width, lh = de.height; blur = lienzo(blur, lw, lh); const b = blur.getContext('2d')!;
  g.save(); g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high';
  for(const [r, alfa, rojo] of GLOW){
    b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, lw, lh);
    b.filter = `blur(${Math.max(.6, m*r)}px)`; b.drawImage(de, 0, 0); b.filter = 'none';
    if(rojo){ b.globalCompositeOperation = 'source-in'; b.fillStyle = HALO; b.fillRect(0, 0, lw, lh); }
    for(let a = alfa*f; a > 0; a -= 1){ g.globalAlpha = Math.min(1, a); g.drawImage(blur, 0, 0, w, h); }
  }
  g.restore();
}

// lo que ya está dibujado entero se pinta una sola vez, con su resplandor, y después sólo se copia (girado, más o menos
// encendido): el cartel encendido cuesta cuatro copias por cuadro
const sellos = new Map<string, { c: HTMLCanvasElement; r: number }>();
function sello(clave: string, medio: number, pinta: (g: CanvasRenderingContext2D, w: number, c: number) => void){
  let s = sellos.get(clave);
  if(!s){
    if(sellos.size > 24) sellos.clear();
    const c = document.createElement('canvas'), n = Math.ceil(medio*2); c.width = c.height = n;
    pinta(c.getContext('2d')!, n, n/2); s = { c, r: n/2 }; sellos.set(clave, s);
  }
  return s;
}

// la pared: revoque con manchas y grano, en oscuro sobre transparente; se ve donde le pega la luz
let muro: HTMLCanvasElement | null = null;
export function pared(g: CanvasRenderingContext2D, w: number, h: number){
  if(!muro){
    muro = document.createElement('canvas'); muro.width = muro.height = 512;
    const q = muro.getContext('2d')!, im = q.createImageData(512, 512);
    const ruido = (n: number, sem: number) => {
      const v = Array.from({ length: n*n }, (_, i) => hash(i*1.37 + sem));
      return (x: number, y: number) => { const fx = x/512*n, fy = y/512*n, i = Math.floor(fx), j = Math.floor(fy), a = suave(fx - i), b = suave(fy - j), V = (p: number, r: number) => v[(r % n)*n + p % n]; return (V(i, j)*(1 - a) + V(i + 1, j)*a)*(1 - b) + (V(i, j + 1)*(1 - a) + V(i + 1, j + 1)*a)*b; };
    };
    const A = ruido(5, 1), B = ruido(17, 40), D = ruido(64, 90), F = ruido(170, 7);
    for(let y = 0, i = 3; y < 512; y++) for(let x = 0; x < 512; x++, i += 4){
      const v = A(x, y)*.34 + B(x, y)*.26 + D(x, y)*.22 + F(x, y)*.3;
      im.data[i] = Math.max(0, Math.min(190, (v - .34)*330));
    }
    q.putImageData(im, 0, 0);
  }
  g.save(); g.globalCompositeOperation = 'source-atop';
  const p = g.createPattern(muro, 'repeat')!, e = Math.max(w, h)/1100; p.setTransform(new DOMMatrix([e, 0, 0, e, 0, 0]));
  g.fillStyle = p; g.fillRect(0, 0, w, h); g.restore();
}

// el dragón, en su capa: se traza al entrar por la izquierda y se destraza al salir
const dragones = new Map<string, DragonPlano>();
let capaD: HTMLCanvasElement | null = null, chicaD: HTMLCanvasElement | null = null;
// las alas del dragón de neón, si una página quiere fijarlas (la presentación para Leo: las de fuego, las que le gustan
// a Eze), en vez de las del diseño guardado en /dragon/
export const neonDragon: { alas: DragonPlano['alaForma'] | null } = { alas: null };
export function capaDragon(w: number, h: number, L: number, u: number, t: number, gr: number, q: (x: number, y: number) => number, despues?: (g: CanvasRenderingContext2D) => void){
  const k = `${w}x${h}|${Math.round(L)}`; let d = dragones.get(k);
  if(!d){ if(dragones.size > 6) dragones.clear(); d = new DragonPlano(w, h, L); dragones.set(k, d); }
  aplicarForma(d); if(neonDragon.alas) d.alaForma = neonDragon.alas;
  capaD = lienzo(capaD, w, h); const g = capaD.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
  const ch: [number, number][] = [];
  dragonNeon(g, d, u, t, gr, q, (x, y) => ch.push([x, y]));
  for(const [x, y] of ch){ const s = gr*5; g.drawImage(destello(), x - s, y - s, s*2, s*2); }
  despues?.(g); g.globalCompositeOperation = 'source-over';
  return capaD;
}
export function pegarDragon(g: CanvasRenderingContext2D, c: HTMLCanvasElement, w: number, h: number, M: number, k: number, fase: Fase){
  if(fase === 'tubo'){ g.save(); g.globalAlpha = k; g.drawImage(c, 0, 0); g.restore(); return; }
  const z = Math.min(1, 520/Math.max(w, h)); chicaD = lienzo(chicaD, Math.round(w*z), Math.round(h*z));
  const q = chicaD.getContext('2d')!; q.clearRect(0, 0, chicaD.width, chicaD.height); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, chicaD.width, chicaD.height);
  resplandor(g, chicaD, w, h, M*z, 1.15*k);
}

// cómo arranca: medio segundo de titubeo tras cerrarse el dibujo; luego el zumbido y, cada tanto, un tartamudeo
function brillo(c: number, sem: number){
  const paso = (x: number) => Math.floor(x/.05);
  if(c < PRENDE) return .62;                                   // mientras se sopla, a media luz
  const a = c - PRENDE;
  if(a < .75) return hash(paso(a)*1.3 + sem) < .3 + a ? 1 : .18;
  if(c > CORTE){ const b = c - CORTE; return b < .07 ? 1.2 : b < .6 && hash(paso(b) + sem) < .4 ? .45 : 0; }
  let k = .97 + .03*Math.sin(c*31 + sem);
  const s = Math.floor(c), f = c - s, i = hash(s*1.7 + sem)*.7;
  if(hash(s*2.9 + sem) < .1 && f > i && f < i + .2) k *= hash(paso(f) + s) < .5 ? .35 : .8;
  return k;
}
function dibujarKong(g: CanvasRenderingContext2D, w: number, h: number, t: number, cual: 1 | 2, conDragon = true){
  preparar();
  g.fillStyle = PARED; g.fillRect(0, 0, w, h);
  const d = datos; if(!d) return;
  w = Math.round(w); h = Math.round(h);
  const c = ((t % CICLO) + CICLO) % CICLO;
  const n1 = cual === 1 ? 'samurai1' : 'samurai2', n2 = cual === 1 ? 'logo1' : 'logo2', sam = d[n1], logo = d[n2];
  // la composición: el aro con el samurái y el lema a los lados (en un marco alto, todo apilado)
  const ancho = w/h > 1.15, M = Math.min(h*.84, ancho ? w*.5 : w*.86, ancho ? 1e9 : h*.6);
  const R = M/2, H = M*.8, gr = M*.0062, cx = w/2, cy = ancho ? h*.5 : h*.42;
  const k = brillo(c, cual), u = lim((c - DIBUJA)/DURA);
  const giro = Math.PI*suave((c - GIRA)/VUELTA), aro = lim((c - .3)/2.6);
  const partes: (Parte & { n: string })[] = [{ n: n1, pz: sam, x: cx, y: cy, e: H/1000, giro, u, k, gr }];
  const lado = ancho ? (w - M)/2 : 0, et = ancho ? Math.min(lado*.66/d.drink.w, M*.00075) : Math.min(w*.4/d.drink.w, M*.0007);
  const yl = ancho ? cy : cy + R + h*.075, xd = ancho ? lado/2 : w*.27, xs = ancho ? w - lado/2 : w*.73;
  const vu = (c - VUELO)/CRUCE, vuela = vu > 0 && vu < 1;
  partes.push({ n: 'drink', pz: d.drink, x: xd, y: yl, e: et, giro: 0, u: lim((c - LEMA)/1.5), k, gr: gr*.86 });
  partes.push({ n: 'stay', pz: d.stay, x: xs, y: yl, e: et, giro: 0, u: lim((c - STAY)/1.5), k, gr: gr*.86 });
  if(!ancho) partes.push({ n: n2, pz: logo, x: cx, y: h*.9, e: w*.26/logo.w, giro: 0, u: lim((c - STAY - 1)/1.6), k, gr: gr*.8 });
  // el aro, de abajo hacia los dos lados
  const arco = (q: CanvasRenderingContext2D, a: number, x = cx, y = cy) => { if(a <= 0) return; q.beginPath(); q.arc(x, y, R, Math.PI/2 - Math.PI*a, Math.PI/2 + Math.PI*a); q.stroke(); };

  // el dragón, detrás del cartel: el fondo del aro es un vidrio ahumado (se lo adivina pasar) y alrededor de las
  // palabras se aparta un poco
  let capa: HTMLCanvasElement | null = null;
  if(vuela && k > 0 && conDragon){
    capa = capaDragon(w, h, ancho ? w*.6 : w*.8, vu, t, gr*.85, x => Math.min(lim(x/(w*.2) + .12), lim((w - x)/(w*.14) + .12)), q => {
      q.globalCompositeOperation = 'destination-out';
      q.fillStyle = 'rgba(0,0,0,.86)'; q.beginPath(); q.arc(cx, cy, R, 0, Math.PI*2); q.fill();
      for(const a of partes){
        if(a.n === n1 || a.u <= 0) continue;
        const rx = a.pz.w*a.e*.62, ry = 100*a.e*1.5;
        q.save(); q.translate(a.x, a.y); q.scale(rx, ry);
        const f = q.createRadialGradient(0, 0, .55, 0, 0, 1); f.addColorStop(0, 'rgba(0,0,0,.9)'); f.addColorStop(1, 'rgba(0,0,0,0)');
        q.fillStyle = f; q.beginPath(); q.arc(0, 0, 1, 0, Math.PI*2); q.fill(); q.restore();
      }
    });
    pegarDragon(g, capa, w, h, M, 1, 'luz');
  }

  const vivas = k > 0 ? partes.filter(a => a.u > 0 && a.u < 1) : [], enteras = k > 0 ? partes.filter(a => a.u >= 1) : [];
  const pegar = (s: { c: HTMLCanvasElement; r: number }, x: number, y: number, a: number, rot = 0) => { g.save(); g.globalAlpha = Math.min(1, a); g.translate(x, y); if(rot) g.rotate(rot); g.drawImage(s.c, -s.r, -s.r); g.restore(); };
  const aroDe = (a: number, x: number, y: number, alfa: number) => (p: CanvasRenderingContext2D, col: string, f: number) => { p.globalAlpha = alfa; p.strokeStyle = col; p.lineWidth = gr*1.2*f; arco(p, a, x, y); p.globalAlpha = 1; };
  for(const fase of ['luz', 'tubo'] as const){
    if(fase === 'tubo'){
      pared(g, w, h);
      if(capa) pegarDragon(g, capa, w, h, M, 1, fase);
      if(k < .9 && c > PRENDE){                                    // el vidrio apagado, apenas visible
        for(const a of partes) trazar(g, a, VIDRIO, a.gr);
        g.save(); g.strokeStyle = VIDRIO; g.lineWidth = gr*1.2; arco(g, aro); g.restore();
      }
    }
    // lo que está entero: copias
    g.save(); if(fase === 'luz') g.globalCompositeOperation = 'lighter';
    for(const a of enteras) pegar(sello(`${fase}|${a.n}|${Math.round(M)}|${a.e.toFixed(4)}`, Math.hypot(a.pz.w, a.pz.h)/2*a.e + M*(fase === 'luz' ? .13 : .02),
      (q, n, o) => encender(q, n, n, M, [{ ...a, x: o, y: o, giro: 0, k: 1 }], fase)), a.x, a.y, a.k, a.giro);
    if(aro >= 1 && k > 0) pegar(sello(`${fase}|aro|${Math.round(M)}`, R + M*(fase === 'luz' ? .13 : .02), (q, n, o) => encender(q, n, n, M, [], fase, aroDe(1, o, o, 1))), cx, cy, k);
    g.restore();
    // lo que se está soplando
    if(vivas.length || (aro > 0 && aro < 1 && k > 0)) encender(g, w, h, M, vivas, fase, aro < 1 ? aroDe(aro, cx, cy, Math.min(1, k)) : undefined);
  }
  // las chispas: una en la punta de cada trazo que se está soplando (los muy cortos no: tapaban el dibujo)
  g.save(); g.globalCompositeOperation = 'lighter';
  const chispa = (x: number, y: number, s: number) => g.drawImage(destello(), x - s, y - s, s*2, s*2);
  for(const a of vivas) for(const tr of a.pz.t){
    const q = avance(tr, a.u, a.pz); if(q <= 0 || q >= 1 || tr.l < a.pz.h*.07) continue;
    const [px, py] = enPunta(tr, q), co = Math.cos(a.giro)*a.e, se = Math.sin(a.giro)*a.e;
    chispa(a.x + px*co - py*se, a.y + px*se + py*co, gr*(tr.l > a.pz.h*.2 ? 5 : 2.6)*(.8 + .4*hash(Math.floor(c*30) + tr.l)));
  }
  if(aro > 0 && aro < 1 && k > 0) for(const s of [-1, 1]){ const an = Math.PI/2 + s*Math.PI*aro; chispa(cx + R*Math.cos(an), cy + R*Math.sin(an), gr*6); }
  g.restore();
  g.globalAlpha = 1;
}

// el nombre solo, hecho cartel (la presentación para Leo, 2026-12-15: en vez de los logos quietos del libro de marca,
// que parecían trabajo del estudio de branding y no animación): el tubo se sopla letra a letra con su chispa, titubea al
// arrancar, zumba encendido con algún tartamudeo y se corta la luz. Un ciclo de `CICLO_L` s, sin estado.
export const CICLO_L = 12;
function dibujarNombre(g: CanvasRenderingContext2D, w: number, h: number, t: number, cual: 'logo1' | 'logo2' | 'logo3'){
  preparar();
  g.fillStyle = PARED; g.fillRect(0, 0, w, h);
  const d = datos; if(!d) return;
  w = Math.round(w); h = Math.round(h);
  const c = ((t % CICLO_L) + CICLO_L) % CICLO_L, pz = d[cual], sem = cual === 'logo1' ? 1 : cual === 'logo2' ? 2 : 3;
  const e = Math.min(w*.74/pz.w, h*.6/pz.h), M = Math.min(w, h*1.6)*.62, gr = M*.0105*(cual === 'logo2' ? .8 : 1);
  const DIB = .5, DUR = 3.4, ON = DIB + DUR, OFF = 10.6, paso = (x: number) => Math.floor(x/.05);
  let k: number;
  if(c < ON) k = .62;
  else if(c < ON + .75){ const a = c - ON; k = hash(paso(a)*1.3 + sem) < .3 + a ? 1 : .18; }
  else if(c > OFF){ const b = c - OFF; k = b < .07 ? 1.2 : b < .6 && hash(paso(b) + sem) < .4 ? .45 : 0; }
  else { k = .97 + .03*Math.sin(c*31 + sem); const s = Math.floor(c), f = c - s, i = hash(s*1.7 + sem)*.7; if(hash(s*2.9 + sem) < .12 && f > i && f < i + .2) k *= hash(paso(f) + s) < .5 ? .35 : .8; }
  const a: Parte = { pz, x: w/2, y: h/2, e, giro: 0, u: lim((c - DIB)/DUR), k, gr };
  if(k > 0){ encender(g, w, h, M, [a], 'luz'); }
  pared(g, w, h);
  if(k < .9 && c > ON){ trazar(g, a, VIDRIO, gr); }
  if(k > 0) encender(g, w, h, M, [a], 'tubo');
  else trazar(g, a, VIDRIO, gr);
  // las chispas en las puntas de lo que se está soplando
  if(a.u > 0 && a.u < 1){
    g.save(); g.globalCompositeOperation = 'lighter';
    for(const tr of pz.t){
      const q = avance(tr, a.u, pz); if(q <= 0 || q >= 1) continue;
      const [px, py] = enPunta(tr, q), s = gr*5*(.8 + .4*hash(Math.floor(c*30) + tr.l));
      g.drawImage(destello(), a.x + px*e - s, a.y + py*e - s, s*2, s*2);
    }
    g.restore();
  }
}
const ANIM_L = 'El tubo se sopla letra a letra con una chispa en la punta, titubea al arrancar, queda encendido zumbando y se corta la luz. Bucle de 12 s.';
export const kongNombre1: Elemento = { id: 'kong-nombre-1', grupo: 'Kong · neón', nombre: 'Kong · el nombre en neón, logo 1', descripcion: 'El logo grueso de la propuesta 1 (SoléStudio) hecho cartel de neón.', animacion: ANIM_L, dibujar: (g, w, h, t) => dibujarNombre(g, w, h, t, 'logo1'), listo: () => { preparar(); return !!datos || fallo; } };
export const kongNombre2: Elemento = { id: 'kong-nombre-2', grupo: 'Kong · neón', nombre: 'Kong · el nombre en neón, logo 2', descripcion: 'El logo fino de la propuesta 2 (SoléStudio), con su guion sobre la G, hecho cartel de neón.', animacion: ANIM_L, dibujar: (g, w, h, t) => dibujarNombre(g, w, h, t, 'logo2'), listo: () => { preparar(); return !!datos || fallo; } };
export const kongNombre3: Elemento = { id: 'kong-nombre-3', grupo: 'Kong · neón', nombre: 'Kong · el nombre en neón, KO/NG', descripcion: 'El logo grueso apilado en dos líneas (SoléStudio) hecho cartel de neón.', animacion: ANIM_L, dibujar: (g, w, h, t) => dibujarNombre(g, w, h, t, 'logo3'), listo: () => { preparar(); return !!datos || fallo; } };

// el dragón solo: se traza entero de la cabeza a la cola, vive un rato (aletea, ondula) y se corta la luz
export const CICLO_D = 18;
function dibujarDragon(g: CanvasRenderingContext2D, w: number, h: number, t: number){
  g.fillStyle = PARED; g.fillRect(0, 0, w, h); w = Math.round(w); h = Math.round(h);
  const c = ((t % CICLO_D) + CICLO_D) % CICLO_D, M = Math.min(h*.84, w*.5), L = Math.min(w*.56, h*1.08);
  const a = c - 6.4, corte = c - 16.4, paso = (x: number) => Math.floor(x/.05);
  const k = a < 0 ? .75 : a < .6 ? (hash(paso(a)*1.3) < .35 + a ? 1 : .25) : corte > 0 ? (corte < .5 && hash(paso(corte)) < .4 ? .5 : 0) : .97 + .03*Math.sin(c*31);
  if(k > 0 && c > .4){
    const ola = (c - .4)/5.6*1.45, x0 = w/2 + L*.72, x1 = w/2 - L*.62;
    const capa = capaDragon(w, h, L, .475 + .014*Math.sin(c/CICLO_D*Math.PI*4), t, M*.0058, x => lim((ola - (x0 - x)/(x0 - x1))/.42));
    pegarDragon(g, capa, w, h, M, k, 'luz'); pared(g, w, h); pegarDragon(g, capa, w, h, M, k, 'tubo');
  } else pared(g, w, h);
}

const GRUPO = 'Kong · neón';
const ANIMACION = 'El tubo se sopla trazo a trazo con chispas, titubea y queda encendido; «Drink sake»; el dragón cruza por detrás y a su paso gira 180°: es la otra cara; «Stay kong»; se corta la luz. Bucle de 27 s.';
const listo = () => { preparar(); return !!datos || fallo; };
export const kong1: Elemento = {
  id: 'kong-1', grupo: GRUPO, nombre: 'Kong · samurái del sombrero',
  descripcion: 'El samurái reversible de la propuesta 1 (dibujo de SoléStudio, del libro de marca) hecho cartel de neón: con el moño arriba es una cara, girado es la otra, con sombrero.',
  animacion: ANIMACION, dibujar: (g, w, h, t) => dibujarKong(g, w, h, t, 1), listo,
};
export const kong2: Elemento = {
  id: 'kong-2', grupo: GRUPO, nombre: 'Kong · samurái de dos moños',
  descripcion: 'El samurái reversible de la propuesta 2 (dibujo de SoléStudio, del libro de marca) hecho cartel de neón: melancólico de un lado, sereno del otro.',
  animacion: ANIMACION, dibujar: (g, w, h, t) => dibujarKong(g, w, h, t, 2), listo,
};
// los samuráis solos, sin el dragón que cruza por detrás (la presentación para Leo, /leo/presentacion/: el dragón va
// en su propia sección). No están en ELEMENTOS.
export const kong1Solo: Elemento = { ...kong1, id: 'kong-1-solo', dibujar: (g, w, h, t) => dibujarKong(g, w, h, t, 1, false) };
export const kong2Solo: Elemento = { ...kong2, id: 'kong-2-solo', dibujar: (g, w, h, t) => dibujarKong(g, w, h, t, 2, false) };
export const kongDragon: Elemento = {
  id: 'kong-dragon', grupo: GRUPO, nombre: 'Kong · el dragón en neón',
  descripcion: 'El dragón plano que eligió Leo, con las mismas llamas, alas y cabeza, hecho tubo de neón: cada llama es un vidrio que se sopla de punta a punta.',
  animacion: 'Se traza de la cabeza a la cola, titubea, queda encendido aleteando y se corta la luz. Bucle de 18 s.', dibujar: dibujarDragon,
};
