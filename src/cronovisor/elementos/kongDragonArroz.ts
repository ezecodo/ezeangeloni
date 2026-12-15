/*
 * El dragón que se hace arroz (Eze, 2026-12-15, la idea de Leo: juntar el dragón y el arroz que forma el nombre). Todo
 * en neón: el dragón de Leo entra por la izquierda trazándose y se detiene en el medio; titubea, y se deshace de la cola
 * a la cabeza: de cada punto de luz de sus tubos nace un grano encendido (una brasa) que vuela, en arco y girando, a
 * desparramarse por la pantalla. Desde ahí, la coreografía del arroz en neón (kongArroz.ts): los granos corren a formar
 * el nombre, cae el último, la luz corre por los tubos y KONG se enciende; un golpe en la mesa corta la luz y se van.
 * Sin estado, bucle exacto de `CICLO_DA` s.
 */
import { hash } from '../dragon/estilo';
import type { Elemento } from './index';
import { PARED, capaDragon, pegarDragon } from './kong';
import { CICLO, cuantosGranos, dibujarDesdeDragon, arrozFallo, type Origen } from './kongArroz';

// el guion, en segundos del ciclo: el dragón llega al medio (`QUIETO`); los granos entran de afuera entre `LLEGAN` y
// `LLEGAN + 3.4` (cada vuelo 1.8–2.6 s) y se posan sobre él mientras su neón se apaga despacio (`APAGA`, `APAGA_D` s);
// el dragón de arroz queda un momento y en `FORMA` sus granos (y los de alrededor) corren directo a formar el nombre,
// la coreografía del arroz de siempre: su reloj es el ciclo menos `OFF`
const QUIETO = 5.2, LLEGAN = 4.4, APAGA = 6.6, APAGA_D = 3.6, FORMA = 11.6, OFF = FORMA - 5.1;
export const CICLO_DA = CICLO + OFF;
const lim = (x: number) => Math.min(1, Math.max(0, x));
const suave = (x: number) => { x = lim(x); return x*x*(3 - 2*x); };

function dragonEn(w: number, h: number, T: number){
  const L = Math.min(w*.4, h*.77), M = Math.min(h*.84, w*.5), s = lim((T - .2)/(QUIETO - .2)), u = .49*(1 - Math.pow(1 - s, 3));
  return capaDragon(w, h, L, u, T, M*.0058, x => lim(x/(w*.18) + .1));
}

// los granos se posan donde hay luz en el dragón ya quieto; cada uno entra desde fuera de la pantalla, por el lado de
// su punto (con algo de abanico)
const origenes = new Map<string, Origen[]>();
function origen(w: number, h: number, n: number, cual: number){
  const k = `${w}x${h}|${n}|${cual}`; let r = origenes.get(k);
  if(r) return r;
  if(origenes.size > 8) origenes.clear();
  const capa = dragonEn(w, h, QUIETO + 1.5), px = capa.getContext('2d')!.getImageData(0, 0, w, h).data, paso = Math.max(1, Math.round(w/900));
  const luz: number[] = [];
  for(let y = 0; y < h; y += paso) for(let x = 0; x < w; x += paso) if(px[(y*w + x)*4 + 3] > 150) luz.push(x, y);
  const m = luz.length/2, asp = w/h; r = [];
  for(let i = 0; i < n; i++){
    const j = m ? Math.floor(hash(i*3.17 + 1)*m) : 0, x = (m ? luz[j*2] : w/2)/w, y = (m ? luz[j*2 + 1] : h/2)/h;
    // algo más de la mitad no va al dragón: llena el espacio de alrededor, entrando desde cualquier lado
    const fuera = hash(i*6.1 + 5) < .58;
    const ang = fuera ? hash(i*5.1 + 2)*Math.PI*2 : Math.atan2((y - .5), (x - .5)*asp) + (hash(i*5.1 + 2) - .5)*1.6, R = .85 + .5*hash(i*2.3 + 8);
    r.push({ x, y, fuera, ex: .5 + Math.cos(ang)*R/asp*Math.max(1, asp), ey: .5 + Math.sin(ang)*R,
      ll: LLEGAN + 3.4*Math.pow(hash(i*1.9), .8) - OFF, lv: 1.8 + .8*hash(i*7.3 + 4) });
  }
  origenes.set(k, r); return r;
}

function dibujarDA(g: CanvasRenderingContext2D, w: number, h: number, t: number, cual: 1 | 2 | 3){
  w = Math.round(w); h = Math.round(h);
  const T = ((t % CICLO_DA) + CICLO_DA) % CICLO_DA, n = cuantosGranos(cual);
  if(!n){ g.fillStyle = PARED; g.fillRect(0, 0, w, h); return; }
  dibujarDesdeDragon(g, w, h, T - OFF, cual, origen(w, h, n, cual));
  // el dragón de neón por delante, apagándose despacio mientras el arroz lo cubre
  const k = (1 - suave((T - APAGA)/APAGA_D))*(.97 + .03*Math.sin(T*31));
  if(k <= .005 || T < .2) return;
  const capa = dragonEn(w, h, T), M = Math.min(h*.84, w*.5);
  pegarDragon(g, capa, w, h, M, k, 'luz'); pegarDragon(g, capa, w, h, M, k, 'tubo');
}

const ANIM = 'El dragón entra trazándose y se detiene en el medio; granos de arroz encendidos llegan desde fuera, llenan la pantalla y se posan sobre él mientras su neón se apaga despacio, hasta que queda dibujado en arroz; sus granos corren directo a formar el nombre, cae el último, la luz corre por los tubos y KONG se enciende; un golpe en la mesa corta la luz.';
const listo = (c: 1 | 2 | 3) => () => cuantosGranos(c) > 0 || arrozFallo();
const hacer = (c: 1 | 2 | 3, nombre: string): Elemento => ({ id: `kong-dragon-arroz-${c}`, grupo: 'Kong · neón', nombre, descripcion: 'El dragón de Leo en neón que se deshace en granos de arroz, y los granos forman el logo de SoléStudio y lo encienden.', animacion: ANIM, dibujar: (g, w, h, t) => dibujarDA(g, w, h, t, c), listo: listo(c) });
export const kongDragonArroz1 = hacer(1, 'Kong · el dragón se hace arroz, logo 1');
export const kongDragonArroz2 = hacer(2, 'Kong · el dragón se hace arroz, logo 2');
export const kongDragonArroz3 = hacer(3, 'Kong · el dragón se hace arroz, KO/NG');
