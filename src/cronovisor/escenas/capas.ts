/*
 * Herramientas para componer elementos en capas (sacadas de escenas/index.ts el 2026-12-04, para usarlas también en la
 * plataforma del noren). El truco: cada elemento pinta su propio fondo (negro, un cielo, agua) a pantalla completa;
 * `sinFondo` es un Proxy del contexto que ignora los fillRect/clearRect que cubren todo el lienzo, así queda sólo lo que
 * el elemento tiene encima y se puede poner sobre otra cosa. Los elementos no se tocan.
 */
import { ELEMENTOS, type Elemento } from '../elementos';

export const E = (id: string) => { const e = ELEMENTOS.find(e => e.id === id); if(!e) throw new Error('sin elemento ' + id); return e; };

// el contexto sin los fondos a pantalla completa (ver arriba); todo lo demás pasa tal cual al contexto de verdad
export function sinFondo(ctx: CanvasRenderingContext2D, w: number, h: number): CanvasRenderingContext2D {
  const cubre = (x: number, y: number, a: number, b: number) => x <= 1 && y <= 1 && x + a >= w - 1 && y + b >= h - 1;
  return new Proxy(ctx, {
    get(t, k){
      if(k === 'fillRect') return (x: number, y: number, a: number, b: number) => { if(!cubre(x, y, a, b)) t.fillRect(x, y, a, b); };
      if(k === 'clearRect') return (x: number, y: number, a: number, b: number) => { if(!cubre(x, y, a, b)) t.clearRect(x, y, a, b); };
      const v = Reflect.get(t, k);
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v){ return Reflect.set(t, k, v); },
  });
}

type Opciones = { fondo?: boolean; x?: number; y?: number; s?: number; alfa?: number; t?: number };
// dibuja un elemento como capa: con o sin su fondo, corrido y escalado (en fracciones del lienzo), con su propio reloj
export function capa(g: CanvasRenderingContext2D, id: string, w: number, h: number, t: number, o: Opciones = {}){
  const e: Elemento = E(id);
  g.save();
  g.translate((o.x ?? 0)*w, (o.y ?? 0)*h); if(o.s) g.scale(o.s, o.s);
  if(o.alfa !== undefined) g.globalAlpha = o.alfa;
  g.lineJoin = 'round'; g.lineCap = 'round';
  e.dibujar(o.fondo === false ? sinFondo(g, w, h) : g, w, h, o.t ?? t);
  g.restore();
}
// un velo negro sobre lo ya dibujado (para que un fondo quede atrás)
export const velo = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => { g.save(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, 0, w, h); g.restore(); };
