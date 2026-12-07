/*
 * El noren detrás de la geisha, configurable (Eze, 2026-12-06: "el noren lo debemos poder también configurar: colores,
 * formas, movimiento"; y "NOREN", que parece será el nombre del restaurante). Todo lo que se elige es un `NorenCfg`:
 * los colores de la tela y de lo teñido, lo teñido (el nombre, 龍, el mon o nada) y dónde, cuántos paños, el largo, la
 * rendija, la brisa, cuánto la agita la ráfaga y la tela (algodón, lino). `PRESETS` son combinaciones tradicionales.
 * En texto (para la dirección): JSON en base64url (`aTexto`/`deTexto`).
 * El nombre: en un noren de verdad va el nombre de la casa; 暖簾 (noren en kanji) o のれん (en hiragana) grande, y
 * «NOREN» en letras latinas debajo, más chico, para que se lea aquí.
 */
import { C } from '../dragon/estilo';
import { telaMon, type Tela, type Tejido } from './noren';

export type Emblema = 'nombre' | 'ryu' | 'mon' | 'nada';
export type Texto = 'kanji' | 'kana' | 'latino';
export type Lugar = 'centro' | 'arriba' | 'derecha' | 'izquierda';
export interface NorenCfg {
  on: boolean; tela: string; tinte: string; emblema: Emblema; texto: Texto; lugar: Lugar;
  paños: number; largo: number; rendija: number; brisa: number; rafaga: number; tejido: Tejido;
  tam: number; tamLat: number; x: number; y: number;   // x, y: lo teñido corrido desde su lugar, en fracción del noren   // el tamaño de lo teñido y el de «NOREN» (× el que llena el paño; Eze: "¿manejar el tamaño de las letras?")
}
export const DEFECTO: NorenCfg = {
  on: false, tela: '#7a1712', tinte: '#f0e4cc', emblema: 'nombre', texto: 'kanji', lugar: 'derecha',
  paños: 4, largo: .8, rendija: .007, brisa: 1, rafaga: 1, tejido: 'algodon', tam: 1, tamLat: 1, x: 0, y: 0,
};
// combinaciones: [nombre, tela, tinte] (los colores de los noren de siempre)
export const PRESETS: [string, string, string][] = [
  ['rojo y crema', '#7a1712', '#f0e4cc'],
  ['índigo (aizome)', '#1c2a48', '#ece6d8'],
  ['negro y oro', '#15100e', '#e0a93e'],
  ['crudo y bermellón', '#d8cbb2', '#a8261a'],
  ['ocre y negro', '#a8742c', '#1a1210'],
  ['granate y oro', '#4a0f12', '#d9a441'],
];

const JP = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const LAT = '"Cormorant Garamond", "Cormorant", Georgia, serif';
const oscurecer = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16), c = (v: number) => Math.round(v*(1 - f)).toString(16).padStart(2, '0');
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
};

// lo teñido: el nombre. Grande, en el centro o arriba (en horizontal), o en vertical en un lado, como en muchos noren
function nombre(g: CanvasRenderingContext2D, W: number, H: number, cfg: NorenCfg){
  g.fillStyle = cfg.tinte; g.textAlign = 'center'; g.textBaseline = 'middle';
  const jp = cfg.texto === 'kanji' ? '暖簾' : cfg.texto === 'kana' ? 'のれん' : '';
  const latino = (s: number, x: number, y: number) => {
    if(s < .5) return;   // (a 0: nada; un tamaño de letra 0 no vale y quedaba el anterior)
    g.font = `500 ${s}px ${LAT}`;
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${s*.38}px`;
    g.fillText('NOREN', x + s*.19, y);
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  };
  if(cfg.lugar === 'derecha' || cfg.lugar === 'izquierda'){
    // en vertical sobre el paño de ese lado
    const pw = W/cfg.paños, x = cfg.lugar === 'derecha' ? W - pw/2 : pw/2;
    if(jp){
      const chars = [...jp], s = Math.min(pw*.62, H*.62/chars.length)*cfg.tam, sl = Math.min(pw*.13, H*.055)*cfg.tamLat;
      g.font = `900 ${s}px ${JP}`;
      chars.forEach((ch, i) => g.fillText(ch, x, H*.17 + s*.55 + i*s*1.02));
      latino(sl, x, H*.17 + s*1.02*chars.length + sl*.6 + H*.03);
    } else {
      g.save(); g.translate(x, H*.5); g.rotate(Math.PI/2); latino(Math.min(pw*.5, H*.12)*cfg.tam, 0, 0); g.restore();
    }
    return;
  }
  const cy = cfg.lugar === 'arriba' ? H*.3 : H*.5;
  if(jp){
    const s0 = Math.min(W*.6/[...jp].length, H*(cfg.lugar === 'arriba' ? .3 : .46)), s = s0*cfg.tam, sl = s0*.2*cfg.tamLat;
    g.font = `900 ${s}px ${JP}`; g.fillText(jp, W/2, cy - s*.12);
    latino(sl, W/2, cy + s*.5 + sl*.6);
  } else latino(Math.min(W*.1, H*.2)*cfg.tam, W/2, cy);   // (sólo NOREN: lo lleva el deslizador de las letras)
}
function ryu(g: CanvasRenderingContext2D, W: number, H: number, cfg: NorenCfg){
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = cfg.tinte;
  const x = cfg.lugar === 'derecha' ? W - W/cfg.paños/2 : cfg.lugar === 'izquierda' ? W/cfg.paños/2 : W/2;
  const lateral = cfg.lugar === 'derecha' || cfg.lugar === 'izquierda';
  g.font = `900 ${(lateral ? Math.min(W/cfg.paños*.8, H*.56) : H*.56)*cfg.tam}px ${JP}`;
  g.fillText('龍', x, cfg.lugar === 'arriba' ? H*.32 : H*.53);
}
function mon(g: CanvasRenderingContext2D, W: number, H: number, cfg: NorenCfg){
  // el mon del emblema, en el color de lo teñido: se dibuja con su oro y se recolorea
  const c = document.createElement('canvas'); c.width = Math.ceil(W); c.height = Math.ceil(H);
  const cg = c.getContext('2d')!; telaMon.emblema(cg, W, H);
  cg.globalCompositeOperation = 'source-in'; cg.fillStyle = cfg.tinte; cg.fillRect(0, 0, W, H);
  const x = cfg.lugar === 'derecha' ? W/2 - W/cfg.paños/2 : cfg.lugar === 'izquierda' ? -(W/2 - W/cfg.paños/2) : 0;
  const lateral = cfg.lugar === 'derecha' || cfg.lugar === 'izquierda', e = (lateral ? Math.min(1, W/cfg.paños*.95/(H*.6)) : 1)*cfg.tam;
  g.save(); g.translate(W/2 + x, H*(cfg.lugar === 'arriba' ? .32 : .5)); g.scale(e, e); g.translate(-W/2, -H*.5);
  g.drawImage(c, 0, 0); g.restore();
}

// la Tela del motor del noren a partir de la configuración (una por configuración, para que el caché la reconozca)
export function telaDe(cfg: NorenCfg): Tela {
  return {
    fondo: [cfg.tela, oscurecer(cfg.tela, .42)], tinte: cfg.tinte, paños: cfg.paños, rendija: cfg.rendija, tejido: cfg.tejido,
    emblema(g, W, H){
      g.save(); g.translate(cfg.x*W, cfg.y*H);
      if(cfg.emblema === 'nombre') nombre(g, W, H, cfg);
      else if(cfg.emblema === 'ryu') ryu(g, W, H, cfg);
      else if(cfg.emblema === 'mon') mon(g, W, H, cfg);
      g.restore();
      // el ribete teñido del dobladillo, siempre
      g.fillStyle = cfg.tinte; g.globalAlpha = .85; g.fillRect(0, H*.93, W, H*.01); g.globalAlpha = 1;
    },
  };
}
export const claveDe = (cfg: NorenCfg) => [cfg.tela, cfg.tinte, cfg.emblema, cfg.texto, cfg.lugar, cfg.paños, cfg.rendija, cfg.tejido, cfg.tam, cfg.tamLat, cfg.x, cfg.y].join('|');

export const aTexto = (cfg: NorenCfg) => btoa(JSON.stringify(cfg)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function deTexto(s: string | null): Partial<NorenCfg> | null {
  if(!s) return null;
  // (las direcciones viejas: ?noren=ryu, mon, liso)
  if(s === 'ryu') return { on: true, tela: C.rojoOsc, tinte: C.borde, emblema: 'ryu', lugar: 'centro', paños: 4 };
  if(s === 'mon') return { on: true, tela: '#1a1210', tinte: C.oro, emblema: 'mon', lugar: 'centro', paños: 2 };
  if(s === 'liso') return { on: true, tela: '#1e0e0b', tinte: C.borde, emblema: 'nada', paños: 4 };
  try { return JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; }
}
