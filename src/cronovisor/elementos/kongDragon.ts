/*
 * El dragón plano (el que le gusta a Leo) hecho tubo de neón (Eze, 2026-12-14). No es otro dibujo: es el mismo
 * DragonPlano, dibujado a través de un Proxy del contexto que convierte cada relleno en vidrio. Al rellenar una pieza
 * borra lo que tiene debajo (así las llamas se siguen tapando unas a otras) y traza su contorno como un tubo, con el
 * color según su papel en la paleta; las sombras, los filos de luz y los degradés de ambiente no se dibujan.
 * `q(x, y)`: cuánto lleva soplado lo que nace en ese punto (0 nada, 1 entero): cada contorno se traza de punta a punta.
 */
import { C } from '../dragon/estilo';
import type { DragonPlano } from '../dragon/dragon2d';

type Tubo = { color: string; nucleo: string; w: number };
type Falso = { paradas: string[]; radial: boolean; addColorStop(p: number, c: string): void };
const falso = (radial: boolean): Falso => ({ paradas: [], radial, addColorStop(_p, c){ this.paradas.push(c); } });

// los papeles: alas, bigotes y melena al frente (anaranjados, plenos); las escamas del lomo detrás (rojas, finas)
const FUEGO: Tubo = { color: '#ff7a2e', nucleo: '#fff0d0', w: 1 };
const ROJO: Tubo = { color: '#f02c20', nucleo: '#ffb08c', w: .8 };
const HONDO: Tubo = { color: '#a81a18', nucleo: '#e8583c', w: .62 };
const ORO: Tubo = { color: '#ffab3a', nucleo: '#fff6dc', w: 1 };
function relleno(s: string | Falso): Tubo | null {
  if(typeof s !== 'string'){
    if(!s.radial) return FUEGO;                                        // cuernos, cráneo
    return s.paradas[s.paradas.length - 1].startsWith('rgba') ? null : ORO;   // el iris sí; los halos no
  }
  if(s === C.naranja) return FUEGO;
  if(s === C.claro || s === C.oro || s === C.perla || s === C.borde || s === '#140504') return ORO;
  if(s === C.rojo) return ROJO;
  if(s === C.rojoOsc || s === C.pata) return HONDO;
  return null;
}

export function dragonNeon(g: CanvasRenderingContext2D, d: DragonPlano, u: number, t: number, gr: number, q: (x: number, y: number) => number, chispa?: (x: number, y: number) => void){
  const st: Record<string, unknown> = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1 };
  let pts: number[] = [], largo = 0, ox = 0, oy = 0, pila: [number, number][] = [], cuenta = 0;
  const punto = (x: number, y: number, mueve = false) => {
    const n = pts.length; if(n && !mueve) largo += Math.hypot(x - pts[n - 2], y - pts[n - 1]);
    pts.push(x, y);
  };
  const tubo = (T: Tubo, tapa: boolean) => {
    if(!pts.length) return;
    const k = q(pts[0] + ox, pts[1] + oy); if(k <= 0) return;
    if(tapa){ g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${Math.min(1, k*1.6)})`; g.fill(); g.globalCompositeOperation = 'source-over'; }
    const w = gr*T.w;
    if(k < 1) g.setLineDash([largo*k, largo*2 + 1]);
    g.strokeStyle = T.color; g.lineWidth = w; g.stroke();
    g.strokeStyle = T.nucleo; g.lineWidth = w*.4; g.stroke();
    if(k < 1){
      g.setLineDash([]);
      if(chispa && largo > gr*30 && cuenta++ % 4 === 0){
        let r = largo*k; for(let i = 2; i < pts.length; i += 2){ const l = Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]); if(r <= l){ chispa(pts[i] + ox, pts[i + 1] + oy); break; } r -= l; }
      }
    }
  };
  const propios: Record<string, (...a: any[]) => unknown> = {
    beginPath(){ g.beginPath(); pts = []; largo = 0; },
    moveTo(x, y){ g.moveTo(x, y); punto(x, y, true); },
    lineTo(x, y){ g.lineTo(x, y); punto(x, y); },
    quadraticCurveTo(a, b, x, y){ g.quadraticCurveTo(a, b, x, y); punto(a, b); punto(x, y); },
    bezierCurveTo(a, b, c, e, x, y){ g.bezierCurveTo(a, b, c, e, x, y); punto(a, b); punto(c, e); punto(x, y); },
    arc(x, y, r, a, b, s){ g.arc(x, y, r, a, b, s); punto(x, y, true); largo += r*Math.abs(b - a); },
    ellipse(x, y, rx, ry, ro, a, b, s){ g.ellipse(x, y, rx, ry, ro, a, b, s); punto(x, y, true); largo += Math.max(rx, ry)*Math.abs(b - a); },
    save(){ g.save(); pila.push([ox, oy]); },
    restore(){ g.restore(); [ox, oy] = pila.pop() ?? [0, 0]; },
    translate(x, y){ g.translate(x, y); ox += x; oy += y; },
    createLinearGradient: () => falso(false), createRadialGradient: () => falso(true),
    fill(){ const T = relleno(st.fillStyle as string | Falso); if(T) tubo(T, true); },
    // de los trazos sólo quedan los que son dibujo por sí mismos: bigotes, espirales de la nariz, el aro de la perla
    stroke(){ if(st.strokeStyle === C.naranja) tubo(FUEGO, false); else if(st.strokeStyle === C.oro) tubo(ORO, false); },
    fillRect(){}, clearRect(){},
  };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  const p = new Proxy(g, {
    get(o, k){ if(typeof k === 'string'){ if(k in propios) return propios[k]; if(k in st) return st[k]; } const v = Reflect.get(o, k, o); return typeof v === 'function' ? v.bind(o) : v; },
    set(_o, k, v){ st[k as string] = v; return true; },
  });
  d.draw(p, u, t);
  g.restore();
}
