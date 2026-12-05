/*
 * El diseño del dragón plano, compartido entre módulos (Eze, 2026-12-04: "configuro el dragón en su simulador, le
 * cambio las alas, colores, etc., y luego voy al noren y que el dragón tome lo que se le ha atribuido"). /dragon/ lo
 * guarda en este navegador (localStorage `dragon-diseno`) cada vez que cambia y lo recupera al abrirse sin parámetros;
 * los elementos del dragón (elementos/dragon.ts, que usan el noren y /mesa/elementos/) lo leen y se actualizan en vivo
 * si /dragon/ está abierto en otra pestaña (evento `storage`). Un enlace puede traerlo (`?dragon=`), y manda sobre lo
 * guardado: así el enlace de una composición muestra al dueño ese mismo dragón.
 * Los colores se ponen en C sólo mientras se dibuja el dragón (`conPaleta`): el resto de los elementos sigue con la
 * paleta del estilo.
 */
import { C } from './estilo';
import { completa, deTexto as paletaDe, ORIGINAL, type Paleta } from './paletas';
import type { DragonPlano } from './dragon2d';

export type Alas = 'escamas' | 'dragon' | 'fuego' | 'sin';
export interface Diseno { paleta: string; cabeza: 'nueva' | 'antes'; ojos: number; alas: Alas }
export const DEFECTO: Diseno = { paleta: 'fuego', cabeza: 'nueva', ojos: 1.35, alas: 'escamas' };
const CLAVE = 'dragon-diseno';

// en texto: paleta~cabeza~ojos~alas (la paleta es un id o los nueve hex con guiones, como en ?paleta=)
export const aTexto = (d: Diseno) => [d.paleta, d.cabeza, d.ojos, d.alas].join('~');
export function deTexto(s: string | null | undefined): Diseno | null {
  if(!s) return null;
  const [paleta, cabeza, ojos, alas] = s.split('~');
  if(!paleta || !paletaDe(paleta)) return null;
  return { paleta, cabeza: cabeza === 'antes' ? 'antes' : 'nueva', ojos: Math.min(2.2, Math.max(.8, +ojos || (cabeza === 'antes' ? 1 : 1.35))),
    alas: (['escamas', 'dragon', 'fuego', 'sin'] as const).includes(alas as Alas) ? alas as Alas : 'escamas' };
}
export function guardado(): Diseno | null { try { return deTexto(localStorage.getItem(CLAVE)); } catch { return null; } }
export function guardar(d: Diseno){ try { localStorage.setItem(CLAVE, aTexto(d)); } catch {} }

// el diseño en uso en esta página: el del enlace, si no el guardado, si no el de siempre
let actual: Diseno | null = null, paleta: Paleta = ORIGINAL;
const oyentes: (() => void)[] = [];
function poner(d: Diseno){ actual = d; paleta = completa(paletaDe(d.paleta) ?? {}); oyentes.forEach(f => f()); }
export function diseno(): Diseno {
  if(!actual){
    const deEnlace = typeof location !== 'undefined' ? deTexto(new URLSearchParams(location.search).get('dragon')) : null;
    poner(deEnlace ?? guardado() ?? DEFECTO);
    if(typeof addEventListener !== 'undefined') addEventListener('storage', ev => { if(ev.key === CLAVE){ const d = deTexto(ev.newValue); if(d) poner(d); } });
  }
  return actual!;
}
export function usar(d: Diseno){ poner(d); }
export const alCambiar = (f: () => void) => { oyentes.push(f); };

// dibuja con los colores del dragón y deja C como estaba
export function conPaleta(f: () => void){
  diseno();
  const antes: Record<string, string> = {};
  for(const [k, v] of Object.entries(paleta)){ if(k === 'fondo') continue; antes[k] = (C as Record<string, string>)[k]; (C as Record<string, string>)[k] = v; }
  try { f(); } finally { Object.assign(C, antes); }
}
export function aplicarForma(dp: DragonPlano){ const d = diseno(); dp.cabezaForma = d.cabeza; dp.ojos = d.ojos; dp.alaForma = d.alas; }
