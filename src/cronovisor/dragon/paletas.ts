/*
 * El configurador de color del dragón plano (Eze, 2026-12-04: ver otras posibilidades de color para el cliente, que
 * eligió la variante 6). Cambia la paleta `C` de estilo.ts en vivo: el dibujo la lee en cada cuadro, así que no hace falta
 * rehacer nada. Lo que se elige se ve aquí, no cambia la guía de estilo ni los elementos (otra página, otra copia de C).
 *
 * Nueve colores se eligen a mano (`CLAVES`); el resto se deriva de ellos (`derivar`): el iris (del oro), la base de los
 * cuernos y el filo de la cabeza (de los oscuros), el halo de la perla, las garras, las franjas que asoman bajo el pelaje. La paleta "fuego" es la original
 * exacta, derivados incluidos, así que elegirla deja el dragón pixel por pixel como estaba.
 * Las propuestas salen de la regla del fuego a propósito: son para explorar con el cliente.
 */
import { C } from './estilo';

export type Paleta = Record<string, string>;

// lo que se elige a mano, en el orden del panel, con su papel en el dibujo
export const CLAVES: { k: string; nombre: string; papel: string }[] = [
  { k: 'rojo', nombre: 'llamas', papel: 'el pelaje, las escamas, las alas' },
  { k: 'rojoOsc', nombre: 'llamas oscuras', papel: 'escamas y llamas en sombra' },
  { k: 'naranja', nombre: 'llamas claras', papel: 'crestas, acentos del pelaje, cuernos' },
  { k: 'pata', nombre: 'piel', papel: 'cabeza, patas, cuerpo bajo el pelaje' },
  { k: 'claro', nombre: 'luz', papel: 'puntas de los cuernos, luces cálidas' },
  { k: 'oro', nombre: 'ojos y oro', papel: 'el iris, el aro de la perla' },
  { k: 'borde', nombre: 'filo de luz', papel: 'el filo de un lado de las llamas, las garras' },
  { k: 'perla', nombre: 'perla', papel: 'la perla que persigue' },
  { k: 'fondo', nombre: 'fondo', papel: 'detrás de todo (en la web, el de la página)' },
];

// la original, tal como estaba (con sus derivados exactos)
export const ORIGINAL: Paleta = {
  rojo: C.rojo, rojoOsc: C.rojoOsc, naranja: C.naranja, pata: C.pata, claro: C.claro, oro: C.oro, borde: C.borde,
  perla: C.perla, fondo: '#000000',
  irisLuz: C.irisLuz, irisOsc: C.irisOsc, cuernoBase: C.cuernoBase, filoCabeza: C.filoCabeza,
  haloLuz: C.haloLuz, haloFuego: C.haloFuego, placa: C.placa, vientre: C.vientre, luz: C.luz,
};

export const PRESETS: { id: string; nombre: string; p: Paleta }[] = [
  { id: 'fuego', nombre: 'Fuego (original)', p: ORIGINAL },
  { id: 'brasas', nombre: 'Brasas', p: { rojo: '#b8301c', rojoOsc: '#7a160c', naranja: '#f0661e', pata: '#420c06', claro: '#ffa040', oro: '#ffbe2a', borde: '#ffd8a8', perla: '#ffe2b0', fondo: '#000000' } },
  { id: 'bermellon', nombre: 'Bermellón y oro', p: { rojo: '#e2442a', rojoOsc: '#a82a1a', naranja: '#e8b04a', pata: '#6e1a10', claro: '#ffe39a', oro: '#ffd03a', borde: '#fff3dc', perla: '#fff6dc', fondo: '#000000' } },
  { id: 'oro', nombre: 'Oro imperial', p: { rojo: '#d9a23a', rojoOsc: '#9c6a1e', naranja: '#f2c25a', pata: '#4a2e12', claro: '#ffe39a', oro: '#ffe066', borde: '#fff6dc', perla: '#fffaf0', fondo: '#000000' } },
  { id: 'laca', nombre: 'Laca negra y oro', p: { rojo: '#3a2c26', rojoOsc: '#241a16', naranja: '#c8962e', pata: '#171110', claro: '#f0c860', oro: '#e8b04a', borde: '#f6e2b0', perla: '#fff0c8', fondo: '#000000' } },
  { id: 'sakura', nombre: 'Sakura', p: { rojo: '#ee7aa0', rojoOsc: '#c04a78', naranja: '#ffa8c2', pata: '#7a2048', claro: '#ffd6e2', oro: '#ffd03a', borde: '#fff3f6', perla: '#fff6fa', fondo: '#000000' } },
  { id: 'jade', nombre: 'Jade', p: { rojo: '#2e9e6e', rojoOsc: '#1d6b4a', naranja: '#6cc890', pata: '#123d2c', claro: '#c2ecb4', oro: '#ffd03a', borde: '#effff0', perla: '#f4fff0', fondo: '#000000' } },
  { id: 'porcelana', nombre: 'Porcelana azul', p: { rojo: '#2f6fd0', rojoOsc: '#1d4a9a', naranja: '#6aa4f2', pata: '#0f2a5c', claro: '#d4e6ff', oro: '#ffd03a', borde: '#ffffff', perla: '#ffffff', fondo: '#000000' } },
  { id: 'tinta', nombre: 'Tinta (sumi-e)', p: { rojo: '#8a8580', rojoOsc: '#57534f', naranja: '#bdb6ac', pata: '#2c2927', claro: '#ece6dc', oro: '#e8432e', borde: '#fff8ee', perla: '#e8432e', fondo: '#000000' } },
  { id: 'papel', nombre: 'Sobre papel', p: { rojo: '#d23a26', rojoOsc: '#9a2216', naranja: '#e8763a', pata: '#7a1a10', claro: '#f2a65a', oro: '#e0a020', borde: '#fff8ea', perla: '#fff0d0', fondo: '#efe6d6' } },
];

const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const aHex = (c: number[]) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mezcla = (a: string, b: string, f: number) => { const x = hex(a), y = hex(b); return aHex(x.map((v, i) => v + (y[i] - v)*f)); };

// lo que no se elige a mano sale de lo elegido (si la paleta no lo trae ya)
export function derivar(p: Paleta): Paleta {
  const d: Paleta = {
    irisLuz: mezcla(p.oro, '#ffffff', .45),
    irisOsc: mezcla(p.oro, p.rojoOsc, .6),
    cuernoBase: mezcla(p.rojoOsc, '#000000', .6),
    filoCabeza: mezcla(p.pata, '#000000', .42),
    haloLuz: mezcla(p.perla, p.claro, .3),
    haloFuego: p.naranja,
    placa: mezcla(p.oro, p.rojoOsc, .45),
    // las franjas y la luz del lomo, bajo el pelaje (asoman poco)
    vientre: mezcla(p.claro, p.oro, .5), luz: p.claro,
  };
  return { ...ORIGINAL, ...d, ...p };
}

let actual: Paleta = { ...ORIGINAL };
export const paletaActual = () => actual;

// la paleta completa (los nueve más los derivados) a partir de lo elegido, sin tocar C
export function completa(p: Paleta, desde: Paleta = ORIGINAL): Paleta {
  const base: Paleta = {};
  for(const { k } of CLAVES) base[k] = p[k] ?? desde[k] ?? ORIGINAL[k];
  const esOriginal = CLAVES.every(({ k }) => base[k].toLowerCase() === ORIGINAL[k].toLowerCase());
  return esOriginal ? { ...ORIGINAL } : derivar(base);
}

// aplica una paleta (completa o sólo los nueve) a C; devuelve el fondo
export function aplicar(p: Paleta): Paleta {
  actual = completa(p, actual);
  for(const [k, v] of Object.entries(actual)) if(k !== 'fondo') (C as Record<string, string>)[k] = v;
  return actual;
}

// en la dirección: ?paleta=jade, o los nueve colores sin # separados por guiones (para mandar una a medida)
export function aTexto(p: Paleta){
  const pre = PRESETS.find(x => CLAVES.every(({ k }) => (x.p[k] ?? '').toLowerCase() === (p[k] ?? '').toLowerCase()));
  return pre ? pre.id : CLAVES.map(({ k }) => p[k].slice(1)).join('-');
}
export function deTexto(s: string | null): Paleta | null {
  if(!s) return null;
  const pre = PRESETS.find(x => x.id === s); if(pre) return pre.p;
  const partes = s.split('-');
  if(partes.length !== CLAVES.length || !partes.every(h => /^[0-9a-f]{6}$/i.test(h))) return null;
  return Object.fromEntries(CLAVES.map(({ k }, i) => [k, '#' + partes[i]]));
}
