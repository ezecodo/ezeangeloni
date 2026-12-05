/*
 * El dragón plano como elemento (Eze, 2026-12-04: "incorporar el dragón como elemento para el noren"). Las variantes de
 * /dragon/ que comparten el motor 2D (DragonPlano, dragon2d.ts), cada una con su pasada en bucle, más el dragón entero,
 * quieto en su sitio pero vivo, para componerlo con el resto (sobre el noren, junto a otros elementos). Usa la paleta
 * El diseño (colores, cabeza, ojos, alas) es el que se dejó en /dragon/ (dragon/diseno.ts): los colores sólo mientras
 * se dibuja el dragón.
 * Una instancia por tamaño de lienzo y variante (armar el camino cuesta; dibujar, ~0,5 ms).
 */
import type { Elemento } from './index';
import { DragonPlano } from '../dragon/dragon2d';
import { diseno, conPaleta, aplicarForma } from '../dragon/diseno';

const GRUPO = 'Dragón';
const instancias = new Map<string, DragonPlano>();
type Var = 'plano' | 'hondo' | 'pez';
// la forma del diseño (cabeza, ojos, alas) cambia lo que ocupa: entra en las claves de lo medido
const forma = () => { const d = diseno(); return `${d.cabeza}|${d.ojos}|${d.alas}`; };
function dragon(v: Var | 'cruza', w: number, h: number){
  const k = `${v}|${Math.round(w)}x${Math.round(h)}${v === 'cruza' ? '|' + forma() : ''}`;
  let d = instancias.get(k);
  if(!d){
    if(v === 'cruza'){
      // de paso, pero del tamaño justo para que entre entero en el alto (alas y llamas): el cuerpo se acorta en la
      // proporción en que "entero" tuvo que achicarse (en un cuadro apaisado las alas de la mesa se salían)
      const base = dragon('plano', w, h), s = Math.min(1, pose(base, w, h).s);
      d = new DragonPlano(w, h, w*.8*s);
    } else d = v === 'hondo' ? new DragonPlano(w, h, undefined, true) : v === 'pez' ? new DragonPlano(w, h, w*.7, 'pez') : new DragonPlano(w, h);
    instancias.set(k, d);
  }
  aplicarForma(d);
  return d;
}
const PASADA: Record<Var, number> = { plano: 14, hondo: 26, pez: 20 };
function pasada(v: Var, cruza = false){
  return (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const d = dragon(cruza ? 'cruza' : v, w, h);
    conPaleta(() => d.draw(ctx, (t % PASADA[v])/PASADA[v], t));
  };
}

// entero: el momento de la pasada en que está más centrado, medido una vez por tamaño (dibujándolo chico fuera de
// pantalla y viendo lo que ocupa), y achicado para que entre todo con margen (como "ver entero" en /dragon/)
const poses = new Map<string, { u: number; s: number; x: number; y: number }>();
function pose(d: DragonPlano, w: number, h: number){
  const clave = `${Math.round(w)}x${Math.round(h)}|${forma()}`;
  let p = poses.get(clave); if(p) return p;
  const k = .2, ox = w, oy = h*1.5, cv = document.createElement('canvas');
  cv.width = Math.round(w*3*k); cv.height = Math.round(h*4*k);
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const medir = (u: number) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(k, 0, 0, k, ox*k, oy*k); d.draw(g, u, 3.3);
    const px = g.getImageData(0, 0, cv.width, cv.height).data, cw = cv.width;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for(let i = 3; i < px.length; i += 4) if(px[i] > 40){ const q = (i - 3)/4, x = q % cw, y = (q - x)/cw; if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; }
    return x0 === Infinity ? null : { x0: x0/k - ox, y0: y0/k - oy, x1: (x1 + 1)/k - ox, y1: (y1 + 1)/k - oy };
  };
  let mejor: { u: number; c: NonNullable<ReturnType<typeof medir>>; err: number } | null = null;
  for(let u = .2; u <= .8; u += .03){
    const c = medir(u); if(!c) continue;
    const err = Math.abs((c.x0 + c.x1)/2 - w/2) + Math.abs((c.y0 + c.y1)/2 - h/2)*.5;
    if(!mejor || err < mejor.err) mejor = { u, c, err };
  }
  if(!mejor) p = { u: .5, s: 1, x: 0, y: 0 };
  else { const { c } = mejor, bw = c.x1 - c.x0, bh = c.y1 - c.y0, s = Math.min(w*.86/bw, h*.8/bh); p = { u: mejor.u, s, x: w/2 - (c.x0 + bw/2)*s, y: h/2 - (c.y0 + bh/2)*s }; }
  poses.set(clave, p);
  return p;
}

export const dragonEntero: Elemento = {
  id: 'dragon-entero', grupo: GRUPO, nombre: 'Dragón · entero',
  descripcion: 'El dragón plano (la variante 6, la que eligió el cliente) entero y quieto en su sitio, con las alas y la cola dentro del cuadro; sigue vivo: las llamas, el aleteo, la onda del cuerpo.',
  animacion: 'Quieto en su sitio, respirando: las llamas se mecen, las alas laten, el cuerpo ondula.',
  dibujar(ctx, w, h, t){
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const d = dragon('plano', w, h), p = pose(d, w, h);
    ctx.save(); ctx.transform(p.s, 0, 0, p.s, p.x, p.y); conPaleta(() => d.draw(ctx, p.u, t)); ctx.restore();
  },
};
export const dragonPaso: Elemento = {
  id: 'dragon-paso', grupo: GRUPO, nombre: 'Dragón · de paso',
  descripcion: 'El dragón plano (6) cruzando de izquierda a derecha en una S perezosa, persiguiendo la perla, como en /dragon/; del tamaño justo para que se vea entero (alas y llamas) mientras cruza. Entra y sale del cuadro, en bucle de 14 s.',
  animacion: 'Cruza el cuadro de lado a lado y vuelve a entrar.',
  dibujar: pasada('plano', true),
};
export const dragonHondo: Elemento = {
  id: 'dragon-hondo', grupo: GRUPO, nombre: 'Dragón · desde el fondo',
  descripcion: 'El dragón (7) sube en espiral desde la oscuridad, roza la superficie y vuelve a hundirse; bucle de 26 s.',
  animacion: 'Espiral desde el fondo, roza la superficie y se hunde.',
  dibujar: pasada('hondo'),
};
export const dragonPez: Elemento = {
  id: 'dragon-pez', grupo: GRUPO, nombre: 'Dragón · el pez',
  descripcion: 'El dragón (8) sube desde el fondo por un extremo como un pez, recorre el cuadro rozando la superficie y se zambulle por el otro; bucle de 20 s.',
  animacion: 'Sube, recorre rozando la superficie y se zambulle.',
  dibujar: pasada('pez'),
};
