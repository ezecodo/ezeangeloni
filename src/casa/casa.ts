// La casa de Eze en 3D (2026-12-07): un PH dibujado en Canva, llevado a three.js para caminarlo por dentro y pensar
// las reformas. Este archivo es el motor y no sabe nada de la casa: el plano (ambientes, muros, aberturas, en metros)
// llega de /casa/plano.json, que vive detrás de la puerta de /casa/ (apps/uploader/casa.js). El JS de /_astro/ es
// público, así que la dirección y las medidas no van aquí.
//
// Dos vistas: «caminar» (primera persona a 1,6 m, con choques contra los muros) y «plano» (desde arriba, sin techos,
// con nombre, medidas y m² de cada ambiente; un clic en el suelo te deja caminando ahí).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Rect = [number, number, number, number]; // x0, z0, x1, z1
export type Abertura = { tipo: 'puerta' | 'ventana' | 'ventanal' | 'paso'; en: number; ancho: number; alto?: number; antepecho?: number; nombre?: string; alero?: 'x+' | 'x-' | 'z+' | 'z-' }; // alero: un techito de tejas sobre ella, hacia ese lado
// `base`: a qué altura arranca (0, o el piso de una terraza); `alto`: cuánto mide desde ahí. Una baranda es de hierro.
export type Muro = { de: [number, number]; a: [number, number]; tipo?: 'medianera' | 'interior' | 'baranda'; base?: number; alto?: number; aberturas?: Abertura[]; enPlano?: boolean; hastaTecho?: boolean; ladrillo?: Ladrillo };
// un zócalo de ladrillo a la vista sobre una cara del muro: del piso hasta `hasta` (bajo una ventana, hasta su antepecho), del `de` al `a` del muro (distancias desde su `de`)
export type Ladrillo = { cara: 'x+' | 'x-' | 'z+' | 'z-'; hasta: number; de?: number; a?: number }; // hastaTecho: su borde de arriba sigue al techo que tiene encima
// `nivel`: la altura del piso (0 en planta baja; una terraza, encima de la losa)
// `pendiente`: el piso cae `caida` metros hacia un lado (`nivel` es la altura del lado bajo); `techoPendiente`, el techo
// `de`/`a`: el tramo (en ese eje) sobre el que cae, si es más que el rect: varios rects bajo un mismo plano
export type Pendiente = { hacia: 'x+' | 'x-' | 'z+' | 'z-'; caida: number; de?: number; a?: number };
export type Ambiente = { id: string; nombre: string; rects: Rect[]; piso: string; techo: 'losa' | 'tejas' | 'traslucido' | 'ninguno'; exterior?: boolean; nivel?: number; pendiente?: Pendiente; techoPendiente?: Pendiente; techoAlto?: number; enPlano?: boolean };
// `techoAlto`: a qué altura del piso está el techo (su lado bajo), si no es el `alto` de la casa
// `enPlano: false`: un techo caminable (o lo que está encima): se ve caminando, pero no tapa la planta en la vista plano
// El desagüe (Eze, 2026-12-07: «la canaleta entre el techo traslúcido y la cocina es un desastre, eso hay que hacerlo muy
// bien»). Puntos en [x, y, z]; una canaleta va de `de` a `a` por su fondo; un recorrido es el camino del agua (bajo el
// piso si y < 0), dibujado en el plano y seguido por las gotas cuando llueve.
type P3 = [number, number, number];
export type Desague = {
  canaletas?: { de: P3; a: P3; ancho: number; hondo: number; nombre?: string }[];
  babetas?: { de: P3; a: P3; alto: number; nombre?: string }[];
  rejillas?: { de: P3; a: P3; ancho: number; nombre?: string }[];
  embudos?: { en: P3; nombre?: string }[];
  'caños'?: { puntos: P3[]; diametro?: number; nombre?: string }[];
  bocas?: { en: [number, number]; nombre?: string; lado?: number }[]; // lado: de la rejilla, m (0,32 por defecto)
  gargolas?: { en: P3; dir: [number, number]; nombre?: string }[];
  recorridos?: { nombre?: string; puntos: P3[] }[];
};
// Escalera caracol: centro y radio en planta, sube `alto` en `peldanos` alzadas, cada peldaño gira `paso` grados y el
// último (el descanso, el doble de ancho) queda mirando a `llegada` (grados en planta: 0 = +x, -90 = hacia arriba del
// dibujo). `descanso`: una chapa que une el descanso con el borde de la terraza, [x0, z0, x1, z1].
export type Caracol = { centro: [number, number]; radio: number; base?: number; alto: number; // base: el piso donde arranca (si no es 0); alto: el de llegada
  peldanos: number; paso: number; llegada: number; descanso?: Rect | Rect[] }; // descanso: una chapa, o varias (p. ej. una frente a una puerta)
// Una propuesta de reforma: lo que agrega al plano tal como está
// una escalera recta de concreto en tramos (Eze, 2026-12-08: la que sube desde la habitación del medio): cada tramo
// sube de `desde` a `hasta` en `peldanos` contrahuellas por su eje (de → a, alineado con x o z), con su ancho; los
// descansos son placas a su altura; `baranda` el lado abierto del tramo (izq/der mirando hacia arriba)
export type Tramo = { de: [number, number]; a: [number, number]; ancho: number; desde: number; hasta: number; peldanos: number; baranda?: 'izq' | 'der' };
// una placa de forma libre (un polígono en planta) a una altura, que se camina: el chaflán entre las dos terrazas
export type Placa = { nombre: string; puntos: [number, number][]; nivel: number; piso: string; grosor?: number };
export type Escalera = { nombre?: string; tramos: Tramo[]; descansos?: { r: Rect; y: number }[] };
export type Propuesta = { id: string; nombre: string; nota?: string; ambientes?: Ambiente[]; muros?: Muro[]; caracoles?: Caracol[]; escaleras?: Escalera[]; excluye?: string[]; placas?: Placa[]; desague?: Desague; cajas?: { de: P3; a: P3; nombre?: string }[]; muebles?: Mueble[]; sanitarios?: Sanitario[]; canteros?: Cantero[]; quita?: { ambientes?: string[]; muros?: [[number, number], [number, number]][] }; requiere?: string[] };
// canteros: de ladrillo, separados `separa` de la pared del lado `contra` (la tierra mojada no toca la medianera); banco: un
// tramo [de, a] a lo largo, con tapa de madera en vez de tierra; cables: hasta qué altura sobre el piso suben los cables de
// acero de las trepadoras en esa pared; plantas: cada una en su punto (x, z)
export type Planta = { tipo: 'hortensia' | 'helecho' | 'clivia' | 'jazmin' | 'limonero' | 'romero' | 'lavanda' | 'platanera' | 'monstera'; en: [number, number]; alto?: number };
export type Cantero = { r: Rect; alto: number; nombre?: string; contra?: 'x+' | 'x-' | 'z+' | 'z-'; separa?: number; banco?: [number, number]; cables?: number; plantas?: Planta[]; maceta?: string }; // maceta: una maceta redonda de ese color (en vez del cantero de ladrillo), del diámetro del lado corto de r
// requiere: otras propuestas que ésta necesita (el studio, la terraza con su caracol); se combinan en el orden del plano
// quita: lo que la variante saca de la casa como está (ambientes por id, muros por sus dos puntas); lo que reemplaza va en sus propios ambientes y muros
// muebles: en el piso que haya en (x, z) (una terraza también); mira: hacia dónde da su frente (el fondo contra la pared, si tiene)
export type Mueble = { tipo: 'parrilla' | 'tumbona' | 'mesa-plegable' | 'mesita' | 'maceta' | 'sofa' | 'sofa-l' | 'sillon' | 'mesa-ratona' | 'alfombra' | 'cama' | 'cocineta' | 'mesa' | 'lavarropas' | 'pileta-lavar'; en: [number, number]; mira: 'x+' | 'x-' | 'z+' | 'z-'; ancho?: number; fondo?: number; largo?: number }; // sofa-l: en = la esquina de afuera (las dos paredes); el tramo largo va hacia +x local (ancho), la vuelta hacia el frente (largo), con el respaldo en x = 0 // cajas: piezas de hierro (vigas)
export type Plano = { nombre: string; nota?: string; alto: number; grosor: { medianera: number; interior: number }; inicio: { x: number; z: number; mira: number }; ambientes: Ambiente[]; muros: Muro[]; desague?: Desague; tanques?: Tanque[]; armarios?: Armario[]; sanitarios?: Sanitario[]; propuestas?: Propuesta[] };
// en: el punto de la pared donde se apoya (o la esquina de la ducha); mira: hacia dónde da, hacia el cuarto
export type Sanitario = { tipo: 'inodoro' | 'bide' | 'lavabo' | 'ducha'; en: [number, number]; mira: 'x+' | 'x-' | 'z+' | 'z-'; ancho?: number; fondo?: number };
// un armario empotrado: `r` su huella, `alto`, cuántas `puertas`, hacia dónde abre (`frente`), y una baulera arriba (su huella, de qué altura a cuál)
// empotrado: el macizo de pared en que está metido (de pared a pared y hasta el techo); el frente de sus puertas queda al ras
export type Armario = { empotrado?: Rect; r: Rect; alto: number; puertas: number; frente: 'z+' | 'z-' | 'x+' | 'x-'; baulera?: { r: Rect; de: number; a: number; puertas: number }; nombre?: string };
// un tanque de agua de mampostería sobre una base de concreto que apoya en las medianeras: `r` su huella, `base` la altura de la base, `alto` el del tanque
export type Tanque = { r: Rect; base: number; alto: number; nombre?: string };

const OJOS = 1.6, RADIO = 0.22, PASO = 1.4, CORRE = 3.2, ESCALON = 0.42; // lo más alto que se sube (o se baja) de un paso
// medidas por defecto de cada abertura
// los postigos, cuánto están abiertos (rad desde cerrados): 0 cerrados, π/2 perpendiculares al muro
const POSTIGO_ABRE = Math.PI * .6;
const POR_TIPO = { puerta: { alto: 2.1, antepecho: 0 }, ventana: { alto: 1.2, antepecho: 1.0 }, ventanal: { alto: 2.3, antepecho: 0.35 }, paso: { alto: 9, antepecho: 0 } };

// cuánto sube una superficie con pendiente en (x, z), sobre su lado bajo
const caidaEn = (p: Pendiente | undefined, rc: Rect, x: number, z: number) => {
  if (!p) return 0;
  const enX = p.hacia[0] === 'x', a0 = p.de ?? (enX ? rc[0] : rc[1]), a1 = p.a ?? (enX ? rc[2] : rc[3]);
  const fx = (x - a0) / (a1 - a0), fz = (z - a0) / (a1 - a0);
  const f = p.hacia === 'x+' ? 1 - fx : p.hacia === 'x-' ? fx : p.hacia === 'z+' ? 1 - fz : fz;
  return p.caida * Math.max(0, Math.min(1, f));
};
const inclinar = (g: THREE.BufferGeometry, ox: number, oz: number, p: Pendiente | undefined, rc: Rect) => {
  if (!p) return g;
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + caidaEn(p, rc, ox + pos.getX(i), oz + pos.getZ(i)));
  g.computeVertexNormals(); return g;
};
// un piso con desnivel en planta baja (un patio un escalón más arriba o más abajo), no una terraza
const enPlantaBaja = (a: Ambiente) => !!a.nivel && Math.abs(a.nivel) < 1;
const area = (r: Rect) => (r[2] - r[0]) * (r[3] - r[1]);
const m = (v: number) => v.toFixed(2).replace('.', ',');
const m2 = (v: number) => v.toFixed(1).replace('.', ',');

// ---------- texturas del suelo, pintadas en canvas (cada una representa `lado` metros) ----------
type Tex = { tex: THREE.CanvasTexture; lado: number };
let enMaqueta = false; // la maqueta del universo: las texturas que se calculan píxel a píxel, a menos resolución (se ven chicas)
function dentro(pol: [number, number][], x: number, z: number) { // punto en polígono (par-impar)
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, zi] = pol[i], [xj, zj] = pol[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d;
  }
  return d;
}
function lienzo(n = 512) { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')!] as const; }
function rnd(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
function textura(c: HTMLCanvasElement, lado: number): Tex {
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { tex, lado };
}
const PISOS: Record<string, () => Tex> = {
  madera() { // tablas de pinotea de 10 cm, 1,2 m
    const [c, g] = lienzo(), r = rnd(7), n = 12, w = 512 / n;
    for (let i = 0; i < n; i++) {
      const base = 0.85 + r() * 0.3;
      for (let k = 0, y = -r() * 300; y < 512; k++) {
        const largo = 180 + r() * 250, t = base * (0.92 + r() * 0.16);
        g.fillStyle = `rgb(${150 * t | 0},${98 * t | 0},${58 * t | 0})`; g.fillRect(i * w, y, w, largo);
        g.strokeStyle = 'rgba(60,35,18,.18)'; g.lineWidth = 1;
        for (let v = 0; v < 6; v++) { const x = i * w + 3 + r() * (w - 6); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 3, y + largo * .3, x - 3, y + largo * .7, x + r() * 2, y + largo); g.stroke(); }
        g.fillStyle = 'rgba(40,22,10,.55)'; g.fillRect(i * w, y, w, 1.5);
        y += largo;
      }
      g.fillStyle = 'rgba(40,22,10,.5)'; g.fillRect(i * w, 0, 1.5, 512);
    }
    return textura(c, 1.2);
  },
  calcareo() { // baldosas calcáreas de 20 cm con su flor, en los tonos del ladrillo a la vista (las de Mar del Plata), 0,8 m
    const [c, g] = lienzo(), s = 128, r = rnd(17);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * s, y = j * s, t = .92 + r() * .14, k = (h: string) => { // el tono de cada baldosa varía un poco
        const n = parseInt(h.slice(1), 16); return `rgb(${((n >> 16) & 255) * t | 0},${((n >> 8) & 255) * t | 0},${(n & 255) * t | 0})`; };
      g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip();
      g.fillStyle = k('#a4553a'); g.fillRect(x, y, s, s);                               // el fondo, color ladrillo
      for (const [cx, cy] of [[0, 0], [s, 0], [0, s], [s, s]]) {                          // los cuartos de círculo que, juntos, hacen la flor grande
        g.fillStyle = k('#d6c3a0'); g.beginPath(); g.arc(x + cx, y + cy, s * .35, 0, Math.PI * 2); g.fill();
        g.fillStyle = k('#6a2618'); g.beginPath(); g.arc(x + cx, y + cy, s * .32, 0, Math.PI * 2); g.fill();
        g.fillStyle = k('#a4553a'); g.beginPath(); g.arc(x + cx, y + cy, s * .12, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = k('#2e2a24'); g.beginPath();                                          // la flor del centro, oscura
      for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + Math.PI / 4; g.ellipse(x + s / 2 + Math.cos(a) * s * .15, y + s / 2 + Math.sin(a) * s * .15, s * .14, s * .065, a, 0, Math.PI * 2); }
      g.fill();
      g.fillStyle = k('#c9974a'); g.beginPath(); g.arc(x + s / 2, y + s / 2, s * .06, 0, Math.PI * 2); g.fill();
      for (let n = 0; n < 220; n++) { g.fillStyle = `rgba(${r() < .5 ? '20,10,5' : '240,220,190'},${.03 + r() * .05})`; g.fillRect(x + r() * s, y + r() * s, 1 + r() * 3, 1 + r() * 3); } // el gastado
      g.restore();
      g.strokeStyle = 'rgba(40,25,18,.55)'; g.lineWidth = 2; g.strokeRect(x, y, s, s);
    }
    return textura(c, 0.8);
  },
  atigrado() { // mosaico «atigrado»: cemento jaspeado en vetas finas de dos tonos, 20 × 40 cm trabadas, cada baldosa con sus vetas en otra dirección; 0,8 m
    const N = enMaqueta ? 256 : 1024, [c, g] = lienzo(N), img = g.createImageData(N, N), r = rnd(23), F = N / 4; // en alta, que las vetas son finas
    const H = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
    const ruido = (x: number, y: number) => { // ruido de valores, suavizado
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      return (H(xi, yi) * (1 - u) + H(xi + 1, yi) * u) * (1 - v) + (H(xi, yi + 1) * (1 - u) + H(xi + 1, yi + 1) * u) * v;
    };
    const fbm = (x: number, y: number) => { let t = 0, a = .5; for (let o = 0; o < 5; o++) { t += a * ruido(x, y); x *= 2.03; y *= 2.03; a *= .5; } return t; };
    const claro = [190, 146, 100], medio = [148, 90, 58], oscuro = [84, 46, 30];
    // baldosas de 20 × 40 cm en hileras trabadas a media pieza: 4 hileras de 2 en el lienzo (0,8 m)
    const tiles = Array.from({ length: 8 }, () => ({ ang: (r() - .5) * .9 + (r() < .5 ? 0 : Math.PI / 2), ox: r() * 100, oy: r() * 100, t: .93 + r() * .12 }));
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const j = Math.floor(py / F), sx = (px + (j % 2) * F) % N, i = Math.floor(sx / (2 * F)), T = tiles[j * 2 + i];
      const lx = (sx - i * 2 * F) / F, ly = (py - j * F) / F; // en unidades de 20 cm
      const ca = Math.cos(T.ang), sa = Math.sin(T.ang), u = lx * 17, v = ly * 17, a = u * ca - v * sa, b = u * sa + v * ca;
      const w = fbm(a * 1.1 + T.ox, b * .35 + T.oy), veta = .5 + .5 * Math.sin((a * .9 + w * 2.4) * Math.PI);
      const m = Math.min(1, Math.max(0, (veta - .25) / .6)), d = Math.pow(1 - veta, 4) * .75;
      const kk = [0, 1, 2].map(q => (claro[q] * m + medio[q] * (1 - m)) * (1 - d) + oscuro[q] * d);
      const grano = (H(px, py) - .5) * 14, o = (py * N + px) * 4;
      img.data[o] = kk[0] * T.t + grano; img.data[o + 1] = kk[1] * T.t + grano; img.data[o + 2] = kk[2] * T.t + grano; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = 'rgba(40,25,18,.6)'; g.lineWidth = 2;
    g.lineWidth = 3;
    for (let j = 0; j <= 4; j++) { g.beginPath(); g.moveTo(0, j * F); g.lineTo(N, j * F); g.stroke(); }
    for (let j = 0; j < 4; j++) for (const x0 of [0, 2 * F]) { const x = (x0 - (j % 2) * F + N) % N; g.beginPath(); g.moveTo(x, j * F); g.lineTo(x, j * F + F); g.stroke(); }
    return textura(c, 0.8);
  },
  ceramica() { // cerámica clara de 30 cm, 0,6 m
    const [c, g] = lienzo(), r = rnd(3), s = 256;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const t = 0.96 + r() * 0.06; g.fillStyle = `rgb(${226 * t | 0},${222 * t | 0},${214 * t | 0})`; g.fillRect(i * s, j * s, s, s); }
    g.strokeStyle = '#9d968b'; g.lineWidth = 4; for (let k = 0; k <= 2; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, 512); g.moveTo(0, k * s); g.lineTo(512, k * s); g.stroke(); }
    return textura(c, 0.6);
  },
  terraza() { // baldosa colorada de 20 cm, la de las terrazas porteñas, 0,8 m
    const [c, g] = lienzo(), r = rnd(5), s = 128;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const t = 0.88 + r() * 0.18; g.fillStyle = `rgb(${168 * t | 0},${82 * t | 0},${58 * t | 0})`; g.fillRect(i * s, j * s, s, s); }
    g.strokeStyle = '#d8cfc2'; g.lineWidth = 4; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, 512); g.moveTo(0, k * s); g.lineTo(512, k * s); g.stroke(); }
    return textura(c, 0.8);
  },
  rejilla() { // rejilla metálica de pasarela (deja pasar la luz y el agua), 0,3 m; los huecos son transparentes
    const [c, g] = lienzo(256);
    g.clearRect(0, 0, 256, 256); g.fillStyle = '#9aa0a6';
    for (let k = 0; k < 256; k += 32) { g.fillRect(0, k, 256, 6); g.fillRect(k, 0, 4, 256); }
    return textura(c, 0.3);
  },
  tejuela() { // bovedilla de tejuelas de 25 × 12,5 vista desde abajo, trabadas, 1 m
    const [c, g] = lienzo(), r = rnd(11);
    g.fillStyle = '#d9cfc0'; g.fillRect(0, 0, 512, 512);
    for (let f = 0; f < 8; f++) for (let k = -1; k < 4; k++) {
      const t = .82 + r() * .3, x = k * 128 + (f % 2) * 64;
      g.fillStyle = `rgb(${178 * t | 0},${92 * t | 0},${60 * t | 0})`; g.fillRect(x + 3, f * 64 + 3, 122, 58);
    }
    return textura(c, 1);
  },
  machimbre() { // cielorraso de machimbre de pino, tablas de 10 cm que corren a lo largo de la casa (cruzan los tirantes), 1 m
    const [c, g] = lienzo(), r = rnd(17), n = 10, w = 512 / n;
    for (let i = 0; i < n; i++) {
      const t = .9 + r() * .2, x = i * w;
      g.fillStyle = `rgb(${196 * t | 0},${150 * t | 0},${100 * t | 0})`; g.fillRect(x, 0, w, 512);
      for (let k = 0; k < 14; k++) { // la veta, a lo largo de la tabla
        g.strokeStyle = `rgba(110,70,35,${.08 + r() * .12})`; g.lineWidth = 1 + r() * 1.5; g.beginPath();
        const vx = x + 4 + r() * (w - 8); g.moveTo(vx, 0); for (let y = 0; y <= 512; y += 32) g.lineTo(vx + Math.sin(y / 60 + k) * 2, y); g.stroke();
      }
      if (r() < .5) { g.fillStyle = 'rgba(90,55,25,.5)'; g.beginPath(); g.ellipse(x + w / 2, r() * 512, 4, 7, 0, 0, Math.PI * 2); g.fill(); } // un nudo
      g.fillStyle = 'rgba(60,35,15,.75)'; g.fillRect(x, 0, 3, 512); // la junta (el machihembrado)
      g.fillStyle = 'rgba(255,235,200,.18)'; g.fillRect(x + 3, 0, 2, 512);
    }
    return textura(c, 1);
  },
  ladrillo() { // ladrillo común a la vista, en traba: 25 × 5,5 cm con junta de 1 cm; 16 hiladas = 1,04 m
    const [c, g] = lienzo(), r = rnd(31), hil = 16, ah = 512 / hil, lw = 128, j = 4;
    g.fillStyle = '#b9b1a4'; g.fillRect(0, 0, 512, 512); // la junta
    for (let i = 0; i < hil; i++) for (let k = -1; k < 5; k++) {
      const x = k * lw + (i % 2) * lw / 2, y = i * ah, t = .82 + r() * .3, q = r();
      const [R0, G0, B0] = q < .08 ? [120, 52, 34] : q < .2 ? [186, 92, 58] : [172, 78, 48]; // alguno más quemado, alguno más claro
      g.fillStyle = `rgb(${R0 * t | 0},${G0 * t | 0},${B0 * t | 0})`; g.fillRect(x + j / 2, y + j / 2, lw - j, ah - j);
      for (let n = 0; n < 40; n++) { // la textura del ladrillo: granos y manchas
        g.fillStyle = `rgba(${r() < .5 ? '40,15,8' : '230,150,110'},${.06 + r() * .1})`;
        g.fillRect(x + j / 2 + r() * (lw - j - 6), y + j / 2 + r() * (ah - j - 4), 2 + r() * 8, 1 + r() * 4);
      }
    }
    return textura(c, 1.04);
  },
  teja() { // tejas a la vista, vistas desde arriba: hileras a lo ancho de la caída (la caída va hacia +u), 1,2 m
    const [c, g] = lienzo(), r = rnd(13), fil = 4, col = 6, tw = 512 / fil, th = 512 / col;
    g.fillStyle = '#5e2216'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < fil; i++) for (let j = -1; j <= col; j++) {
      const x = i * tw, y = j * th + (i % 2) * th / 2, t = .9 + r() * .2;
      // la teja: más clara arriba de la onda, con su canal; el borde de abajo (hacia +u) proyecta sombra sobre la hilera siguiente
      const gr = g.createLinearGradient(0, y, 0, y + th);
      gr.addColorStop(0, `rgb(${226 * t | 0},${110 * t | 0},${84 * t | 0})`); gr.addColorStop(.55, `rgb(${214 * t | 0},${98 * t | 0},${74 * t | 0})`);
      gr.addColorStop(.72, `rgb(${170 * t | 0},${70 * t | 0},${52 * t | 0})`); gr.addColorStop(.85, `rgb(${232 * t | 0},${120 * t | 0},${92 * t | 0})`); gr.addColorStop(1, `rgb(${150 * t | 0},${58 * t | 0},${44 * t | 0})`);
      g.fillStyle = gr; g.fillRect(x + 2, y + 2, tw - 16, th - 4);
      const lab = g.createLinearGradient(x + tw - 18, 0, x + tw, 0); lab.addColorStop(0, `rgb(${200 * t | 0},${90 * t | 0},${68 * t | 0})`); lab.addColorStop(1, 'rgba(60,20,12,1)');
      g.fillStyle = lab; g.fillRect(x + tw - 16, y + 2, 14, th - 4);
    }
    return textura(c, 1.2);
  },
  techo() { // membrana sobre la losa, en paños de 1 m solapados
    const [c, g] = lienzo(), r = rnd(9);
    g.fillStyle = '#b9b5ad'; g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${r() * .06})`; g.fillRect(r() * 512, r() * 512, 3, 3); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 250, 512, 4); g.fillRect(0, 506, 512, 4);
    return textura(c, 2);
  },
  patio() { // baldosones de cemento de 40 cm, 0,8 m
    const [c, g] = lienzo(), r = rnd(11), s = 256;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const t = 0.9 + r() * 0.12; g.fillStyle = `rgb(${150 * t | 0},${148 * t | 0},${142 * t | 0})`; g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${r() * .08})`; g.fillRect(i * s + r() * s, j * s + r() * s, 2, 2); }
    }
    g.strokeStyle = '#6b6862'; g.lineWidth = 5; for (let k = 0; k <= 2; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, 512); g.moveTo(0, k * s); g.lineTo(512, k * s); g.stroke(); }
    return textura(c, 0.8);
  },
};

// ---------- la escalera caracol: sus peldaños como sectores ----------
const norm = (a: number) => ((a % 360) + 360) % 360;
function peldanosDe(c: Caracol) { // [desde, hasta] en grados (desde > hasta: sube girando hacia ángulos menores), altura
  const b = c.base ?? 0, h = (c.alto - b) / c.peldanos, out: { a0: number; a1: number; y: number; descanso: boolean }[] = [];
  for (let k = 1; k < c.peldanos; k++) {
    const a1 = c.llegada + c.paso + (c.peldanos - 1 - k) * c.paso; // borde de arriba (hacia donde se sigue subiendo)
    out.push({ a0: a1 + c.paso, a1, y: b + k * h, descanso: false });
  }
  out.push({ a0: c.llegada + c.paso, a1: c.llegada - c.paso, y: c.alto, descanso: true });
  return out;
}
const enSector = (ang: number, a0: number, a1: number) => norm(ang - a1) <= a0 - a1;

// ---------- la escena ----------
export type Lugar = { id: string; nombre: string; exterior?: boolean; nivel?: number };
// La casa como maqueta para el universo (Eze, 2026-12-08: encontrarse la casa volando por su galaxia y entrar a
// caminarla): el mismo motor arma la escena desde plano.json, sin render, controles ni bucle propios, y la devuelve
// sin techos ni rótulos; quien la usa pone sus luces.
export type Maqueta = { grupo: THREE.Group; centro: THREE.Vector3; tam: number; largo: number };
export async function maquetaCasa(): Promise<Maqueta> {
  const o: { maqueta: true; salida?: Maqueta } = { maqueta: true };
  enMaqueta = true;
  try { await casa(null as unknown as HTMLCanvasElement, { etiquetas: document.createElement('div'), onAmbiente() {}, onVista() {}, onBloqueo() {} }, o); } finally { enMaqueta = false; }
  return o.salida!;
}
export async function casa(lienzoCanvas: HTMLCanvasElement, ui: { etiquetas: HTMLElement; onAmbiente: (a: Lugar | null) => void; onVista: (v: 'caminar' | 'plano') => void; onBloqueo: (b: boolean) => void }, opts?: { maqueta?: boolean; salida?: Maqueta }) {
  const r = await fetch('/casa/plano.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('No pude leer el plano');
  const plano = (await r.json()) as Plano;
  const H = plano.alto;

  const renderer = opts?.maqueta ? null as unknown as THREE.WebGLRenderer : new THREE.WebGLRenderer({ canvas: lienzoCanvas, antialias: true });
  if (!opts?.maqueta) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
  }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b9cfe2');
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 300);
  camera.rotation.order = 'YXZ';

  const etiquetas = new CSS2DRenderer({ element: ui.etiquetas });

  // límites de la casa
  const todos = plano.ambientes.flatMap(a => a.rects);
  const X0 = Math.min(...todos.map(r => r[0])), Z0 = Math.min(...todos.map(r => r[1])), X1 = Math.max(...todos.map(r => r[2])), Z1 = Math.max(...todos.map(r => r[3]));
  const centro = new THREE.Vector3((X0 + X1) / 2, 0, (Z0 + Z1) / 2), tam = Math.max(X1 - X0, Z1 - Z0);

  // luz: cielo + sol con sombras (entra por el patio y por el techo traslúcido); las lámparas van con cada ambiente
  const cielo = new THREE.HemisphereLight('#e4ecf6', '#8b7e6c', 1.1); scene.add(cielo);
  const sol = new THREE.DirectionalLight('#fff3df', 2.6);
  sol.position.set(centro.x + 6, 22, centro.z - 9); sol.target.position.copy(centro);
  sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0008; sol.shadow.normalBias = 0.06;
  const sc = sol.shadow.camera; sc.left = sc.bottom = -tam * .75; sc.right = sc.top = tam * .75; sc.near = 1; sc.far = 60;
  scene.add(sol, sol.target);

  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#7b766c', roughness: 1 }));
  suelo.rotation.x = -Math.PI / 2; suelo.position.y = -0.3; suelo.receiveShadow = true; scene.add(suelo);

  const texs: Record<string, Tex> = {};

  // lo que cambia con la propuesta se arma dentro de `mundo` y se rehace al cambiarla
  let mundo = new THREE.Group(); scene.add(mundo);
  let pisos: THREE.Mesh[] = [], techos: THREE.Object3D[] = [], marcas: CSS2DObject[] = [], soloPlano: THREE.Object3D[] = [];
  let gotas: { malla: THREE.InstancedMesh; puntos: THREE.Vector3[]; tiempos: number[]; total: number }[] = [];
  let choques: { r: Rect; y0: number; y1: number }[] = [];
  let ambientes: Ambiente[] = [], caracoles: Caracol[] = [], descansos: { r: Rect; y: number }[] = [];
  let placas: Placa[] = [];
  let escaleras: Escalera[] = [], pisadas: { r: Rect; y: number; nombre: string }[] = []; // pisadas: huellas y descansos de las escaleras rectas, donde se camina
  let propuesta: Propuesta | null = null, elegidas: string[] = [];

  function construir() {
    mundo.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); });
    for (const o of marcas) o.element.remove();
    scene.remove(mundo); mundo = new THREE.Group(); scene.add(mundo);
    pisos = []; techos = []; marcas = []; choques = []; descansos = []; soloPlano = []; gotas = []; pisadas = [];
    const q = propuesta?.quita, mismo = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) < .01 && Math.abs(a[1] - b[1]) < .01;
    ambientes = [...plano.ambientes.filter(a => !q?.ambientes?.includes(a.id)), ...(propuesta?.ambientes ?? [])];
    caracoles = propuesta?.caracoles ?? [];
    escaleras = propuesta?.escaleras ?? [];
    placas = propuesta?.placas ?? [];
    const muros = [...plano.muros.filter(m => !q?.muros?.some(([d, a]) => (mismo(m.de, d) && mismo(m.a, a)) || (mismo(m.de, a) && mismo(m.a, d)))), ...(propuesta?.muros ?? [])];

    // suelos
    for (const a of ambientes) for (const rc of a.rects) {
      const t = texs[a.piso] ??= (PISOS[a.piso] ?? PISOS.ceramica)();
      const w = rc[2] - rc[0], d = rc[3] - rc[1];
      const tex = t.tex.clone(); tex.needsUpdate = true; tex.repeat.set(w / t.lado, d / t.lado); tex.offset.set(rc[0] / t.lado, rc[1] / t.lado);
      const nada = a.piso === 'ninguno' || a.piso === 'hueco'; // se camina, pero lo que se ve es otra cosa (el techo de tejas); 'hueco': ni se ve ni se camina (el hueco de una escalera, bajo un techo)
      const geo = inclinar(new THREE.PlaneGeometry(w, d, 4, 4).rotateX(-Math.PI / 2), rc[0] + w / 2, rc[1] + d / 2, a.pendiente, rc);
      const enrejado = a.piso === 'rejilla';
      const p = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: a.piso === 'ceramica' ? .45 : enrejado ? .4 : .8, metalness: enrejado ? .6 : 0, alphaTest: enrejado ? .5 : 0, side: enrejado ? THREE.DoubleSide : THREE.FrontSide }));
      if (enrejado) p.castShadow = true;
      if (nada) (p.material as THREE.Material).visible = false;
      if (a.enPlano === false) techos.push(p);
      p.position.set(rc[0] + w / 2, (a.nivel ?? 0) + (a.nivel ? .01 : 0), rc[1] + d / 2); p.receiveShadow = true; p.userData.ambiente = a;
      mundo.add(p); pisos.push(p);
      if (enPlantaBaja(a)) { // el escalón: el canto entre este piso y el de alrededor
        const canto = new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: .9 }), hh = Math.abs(a.nivel!);
        for (const [cx, cz, sx, sz] of [[rc[0] + w / 2, rc[1], w, .04], [rc[0] + w / 2, rc[3], w, .04], [rc[0], rc[1] + d / 2, .04, d], [rc[2], rc[1] + d / 2, .04, d]]) {
          const e = new THREE.Mesh(new THREE.BoxGeometry(sx, hh, sz), canto); e.position.set(cx, a.nivel! / 2, cz); e.receiveShadow = true; mundo.add(e);
        }
      }
    }

    // techos: losa (se esconde en la vista plano), traslúcido (deja pasar el sol), lámpara en cada ambiente techado
    const losaMat = new THREE.MeshStandardMaterial({ color: '#efeae2', roughness: .95 });
    const trasMat = new THREE.MeshStandardMaterial({ color: '#dceeff', roughness: .3, transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide });
    for (const a of ambientes) {
      if (a.techo === 'ninguno') continue;
      for (const rc of a.rects) {
        const w = rc[2] - rc[0], d = rc[3] - rc[1], y = (a.nivel ?? 0) + (a.techoAlto ?? H);
        if (a.techo === 'tejas') { // machimbre sobre tirantes (visto desde adentro), tejas a la vista encima, con su caída
          const tej = texs.machimbre ??= PISOS.machimbre(), mem = texs.teja ??= PISOS.teja();
          const rep = (t: Tex) => { const x = t.tex.clone(); x.needsUpdate = true; x.repeat.set(w / t.lado, d / t.lado); x.offset.set(rc[0] / t.lado, rc[1] / t.lado); return x; };
          const lado = new THREE.MeshStandardMaterial({ color: '#9c8f80', roughness: .9 });
          const mats = [lado, lado, new THREE.MeshStandardMaterial({ map: rep(mem), bumpMap: rep(mem), bumpScale: 3, roughness: .75 }), new THREE.MeshStandardMaterial({ map: rep(tej), roughness: .7 }), lado, lado];
          const t = new THREE.Mesh(inclinar(new THREE.BoxGeometry(w, .2, d, 8, 1, 8), rc[0] + w / 2, rc[1] + d / 2, a.techoPendiente, rc), mats);
          t.position.set(rc[0] + w / 2, y + .1, rc[1] + d / 2); t.castShadow = t.receiveShadow = true; mundo.add(t); techos.push(t);
          const enX = a.techoPendiente?.hacia[0] !== 'z'; // los tirantes van a favor de la caída, cada 50 cm
          const madera = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: .8 });
          for (let k = (enX ? rc[1] : rc[0]) + .25; k < (enX ? rc[3] : rc[2]) - .1; k += .5) {
            const cx = enX ? rc[0] + w / 2 : k, cz = enX ? k : rc[1] + d / 2;
            const b = new THREE.Mesh(inclinar(new THREE.BoxGeometry(enX ? w : .07, .14, enX ? .07 : d, enX ? 6 : 1, 1, enX ? 1 : 6), cx, cz, a.techoPendiente, rc), madera);
            b.position.set(cx, y - .07, cz); b.castShadow = true; mundo.add(b); techos.push(b);
          }
          const l = new THREE.PointLight('#ffe6c4', 1.5 + area(rc) * .22, 9, 2); l.position.set(rc[0] + w / 2, y - .45, rc[1] + d / 2); mundo.add(l);
          const foco = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff1d6' })); foco.position.copy(l.position); mundo.add(foco); techos.push(foco);
          continue;
        }
        const losa = a.techo === 'losa';
        // una losa que es piso de una terraza no se esconde en el plano (se ve la terraza)
        const bajoTerraza = ambientes.some(b => (b.nivel ?? 0) > 0 && b.enPlano !== false && b.rects.some(q => q[0] <= rc[0] + .01 && q[2] >= rc[2] - .01 && q[1] <= rc[1] + .01 && q[3] >= rc[3] - .01));
        const t = new THREE.Mesh(inclinar(new THREE.BoxGeometry(w, losa ? .2 : .03, d, 4, 1, 4), rc[0] + w / 2, rc[1] + d / 2, a.techoPendiente, rc), losa ? losaMat : trasMat);
        t.position.set(rc[0] + w / 2, y + (losa ? .1 : a.techoPendiente ? .02 : 0), rc[1] + d / 2);
        t.castShadow = losa; t.receiveShadow = true; mundo.add(t); if (!bajoTerraza) techos.push(t);
        if (losa) {
          const l = new THREE.PointLight('#ffe6c4', 1.5 + area(rc) * .22, 9, 2); l.position.set(rc[0] + w / 2, y - .45, rc[1] + d / 2); mundo.add(l);
          const foco = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff1d6' })); foco.position.copy(l.position); mundo.add(foco); techos.push(foco);
        } else {
          for (let x = rc[0] + .6; x < rc[2] - .1; x += .6) { // el bastidor del techo traslúcido, correas cada 60 cm
            const c = new THREE.Mesh(new THREE.BoxGeometry(.05, .08, d), losaMat); c.position.set(x, y + (a.techoPendiente ? .02 : 0) + .04 + caidaEn(a.techoPendiente, rc, x, rc[1]), rc[1] + d / 2); c.castShadow = true; mundo.add(c); techos.push(c);
          }
        }
      }
    }

    // muros y barandas, con sus aberturas; lo que no se puede pasar por encima ni por debajo es un obstáculo
    const muroMat = new THREE.MeshStandardMaterial({ color: '#ece6dc', roughness: .95 });
    const mediMat = new THREE.MeshStandardMaterial({ color: '#d6ccbd', roughness: 1 });
    const marcoMat = new THREE.MeshStandardMaterial({ color: '#5b3b26', roughness: .6 });
    const vidrioMat = new THREE.MeshStandardMaterial({ color: '#cfe6f2', roughness: .05, metalness: .1, transparent: true, opacity: .22, depthWrite: false });
    const hierro = new THREE.MeshStandardMaterial({ color: '#2c2c30', roughness: .45, metalness: .6 });
    const bajoTecho = (x: number, z: number) => { // cuánto sube el techo inclinado sobre (x, z), en planta baja
      let h = 0;
      for (const a of ambientes) if (!a.nivel && a.techo !== 'ninguno' && (a.techoPendiente || a.techoAlto)) for (const rc of a.rects)
        if (x >= rc[0] - .01 && x <= rc[2] + .01 && z >= rc[1] - .01 && z <= rc[3] + .01) h = Math.max(h, (a.techoAlto ?? H) - H + caidaEn(a.techoPendiente, rc, x, z) + (a.techo === 'traslucido' ? .02 : 0));
      return h;
    };
    const techoArriba = (x: number, z: number) => { // a qué altura está el techo de un piso alto sobre (x, z), si lo hay
      let h: number | null = null;
      for (const a of ambientes) if (a.nivel && !enPlantaBaja(a) && a.techo !== 'ninguno') for (const rc of a.rects)
        if (x >= rc[0] - .2 && x <= rc[2] + .2 && z >= rc[1] - .2 && z <= rc[3] + .2) {
          const cx = Math.min(rc[2], Math.max(rc[0], x)), cz = Math.min(rc[3], Math.max(rc[1], z));
          h = Math.max(h ?? -1e9, a.nivel + (a.techoAlto ?? H) + caidaEn(a.techoPendiente, rc, cx, cz));
        }
      return h;
    };
    for (const mu of muros) {
      const baranda = mu.tipo === 'baranda';
      const t = baranda ? .05 : mu.tipo === 'medianera' ? plano.grosor.medianera : plano.grosor.interior;
      const base = mu.base ?? 0, alto = mu.alto ?? (mu.tipo === 'medianera' ? H + .6 : baranda ? 1 : H);
      const dx = mu.a[0] - mu.de[0], dz = mu.a[1] - mu.de[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, ang = -Math.atan2(dz, dx);
      const caja = (s0: number, s1: number, y0: number, y1: number, mat: THREE.Material, grosor: number) => {
        if (s1 - s0 < 1e-3 || y1 - y0 < 1e-3) return;
        if (base === 0 && y0 === 0 && !baranda) y0 = -.3;
        const g = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, y1 - y0, grosor, Math.max(1, Math.ceil((s1 - s0) / .5))), mat), sm = (s0 + s1) / 2;
        g.position.set(mu.de[0] + ux * sm, base + (y0 + y1) / 2, mu.de[1] + uz * sm); g.rotation.y = ang;
        if (mu.hastaTecho && base > 0) { // un muro de un piso alto: su borde de arriba sigue el techo de ese piso (lo de abajo, marcos y vidrios, quedan como están)
          if (y1 >= alto - 1e-3) { const pos = g.geometry.getAttribute('position'), c = Math.cos(ang), sn = Math.sin(ang);
          for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) {
            const lx = pos.getX(i) - Math.sign(pos.getX(i)) * (t / 2 + .03), r = techoArriba(g.position.x + lx * c, g.position.z - lx * sn);
            if (r !== null) pos.setY(i, r - g.position.y);
          }
          g.geometry.computeVertexNormals(); }
        } else if (!baranda && mu.tipo !== 'medianera' && ((base === 0 && mu.alto === undefined) || mu.hastaTecho) && base + y1 >= H - 1e-3) {
          const pos = g.geometry.getAttribute('position'), c = Math.cos(ang), sn = Math.sin(ang);
          for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) {
            const lx = pos.getX(i) - Math.sign(pos.getX(i)) * (t / 2 + .03), lz = 0; // sobre el eje, sin la punta que se mete en el muro vecino: sus dos caras a la misma altura
            pos.setY(i, pos.getY(i) + bajoTecho(g.position.x + lx * c + lz * sn, g.position.z - lx * sn + lz * c));
          }
          g.geometry.computeVertexNormals();
        }
        g.castShadow = mat !== vidrioMat; g.receiveShadow = true; mundo.add(g); if (mu.enPlano === false) techos.push(g);
      };
      const choca = (s0: number, s1: number, y0: number, y1: number) => { // su huella en planta, con su altura
        if (s1 - s0 < 1e-3) return;
        const g = Math.max(t, .08) / 2, nx = -uz * g, nz = ux * g;
        if (Math.abs(ux) > 1e-3 && Math.abs(uz) > 1e-3) { // en diagonal: tramitos de 10 cm (un solo rectángulo taparía todo el paso)
          for (let s = s0; s < s1 - 1e-6; s += .1) {
            const e = Math.min(s1, s + .1), px = [mu.de[0] + ux * s, mu.de[0] + ux * e], pz = [mu.de[1] + uz * s, mu.de[1] + uz * e];
            choques.push({ r: [Math.min(...px) - g, Math.min(...pz) - g, Math.max(...px) + g, Math.max(...pz) + g], y0: base + y0, y1: base + y1 });
          }
          return;
        }
        const ax = [mu.de[0] + ux * s0, mu.de[0] + ux * s1], az = [mu.de[1] + uz * s0, mu.de[1] + uz * s1];
        const xs = [ax[0] + nx, ax[0] - nx, ax[1] + nx, ax[1] - nx], zs = [az[0] + nz, az[0] - nz, az[1] + nz, az[1] - nz];
        choques.push({ r: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], y0: base + y0, y1: base + y1 });
      };
      const pieza = (s0: number, s1: number, y0: number, y1: number, mat: THREE.Material, grosor = t, solida = true) => {
        caja(s0, s1, y0, y1, mat, grosor); if (solida) choca(s0, s1, y0, y1);
      };
      const tramo = baranda
        ? (s0: number, s1: number) => { // pasamanos, travesaño de abajo y barrotes cada 11 cm
          if (s1 - s0 < .02) return;
          caja(s0, s1, alto - .05, alto, hierro, .05); caja(s0, s1, .08, .12, hierro, .03);
          for (let s = s0 + .02; s <= s1 - .01; s += .11) caja(s, s + .018, .12, alto - .05, hierro, .018);
          caja(s0, s0 + .04, 0, alto, hierro, .04); caja(s1 - .04, s1, 0, alto, hierro, .04);
          choca(s0, s1, 0, alto);
        }
        : (s0: number, s1: number) => pieza(s0, s1, 0, alto, mu.tipo === 'medianera' ? mediMat : muroMat);
      let s = baranda ? 0 : -t / 2;
      for (const ab of [...(mu.aberturas ?? [])].sort((p, q) => p.en - q.en)) {
        tramo(s, ab.en);
        s = ab.en + ab.ancho;
        if (baranda || ab.tipo === 'paso') continue;
        const mat = mu.tipo === 'medianera' ? mediMat : muroMat;
        const def = POR_TIPO[ab.tipo], a0 = ab.antepecho ?? def.antepecho, a1 = a0 + (ab.alto ?? def.alto);
        pieza(ab.en, ab.en + ab.ancho, 0, a0, mat);
        pieza(ab.en, ab.en + ab.ancho, a1, alto, mat);
        const f = .06; // marco
        pieza(ab.en, ab.en + f, a0, a1, marcoMat, t + .02, false); pieza(ab.en + ab.ancho - f, ab.en + ab.ancho, a0, a1, marcoMat, t + .02, false);
        pieza(ab.en, ab.en + ab.ancho, a1 - f, a1, marcoMat, t + .02, false);
        if (ab.alero) { // un alero de tejas a lo largo de la abertura: tejas arriba, machimbre abajo, dos ménsulas de madera
          const sg = ab.alero[1] === '+' ? 1 : -1, nx = ab.alero[0] === 'x' ? sg : 0, nz = ab.alero[0] === 'z' ? sg : 0;
          const largo = ab.ancho + .5, vuelo = .6, cae = .28, sm = ab.en + ab.ancho / 2;
          const al = new THREE.Group(); al.position.set(mu.de[0] + ux * sm + nx * t / 2, a1 + .32, mu.de[1] + uz * sm + nz * t / 2);
          al.rotation.y = -Math.atan2(-nx, nz) ; // local +z hacia afuera
          const inc = new THREE.Group(); inc.rotation.x = Math.atan2(cae, vuelo); al.add(inc); // cae hacia afuera
          const mem = texs.teja ??= PISOS.teja(), mach = texs.machimbre ??= PISOS.machimbre(), lv = Math.hypot(vuelo, cae);
          const rep = (tt: Tex, rot: number) => { const x = tt.tex.clone(); x.needsUpdate = true; x.center.set(.5, .5); x.rotation = rot; x.repeat.set(lv / tt.lado, largo / tt.lado); return x; };
          const lado = new THREE.MeshStandardMaterial({ color: '#9c8f80', roughness: .9 });
          const tm = rep(mem, Math.PI / 2);
          const caja2 = new THREE.Mesh(new THREE.BoxGeometry(largo, .09, lv), [lado, lado, new THREE.MeshStandardMaterial({ map: tm, bumpMap: tm, bumpScale: 3, roughness: .75 }), new THREE.MeshStandardMaterial({ map: rep(mach, Math.PI / 2), roughness: .7 }), lado, lado]);
          caja2.position.set(0, 0, lv / 2); caja2.castShadow = caja2.receiveShadow = true; inc.add(caja2);
          const mad = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: .8 });
          for (const xm of [-largo / 2 + .12, largo / 2 - .12]) { // las ménsulas: un brazo bajo el alero y un puntal a la pared
            const brazo = new THREE.Mesh(new THREE.BoxGeometry(.06, .08, lv - .05), mad); brazo.position.set(xm, -.085, lv / 2 - .02); inc.add(brazo);
            const pl = Math.hypot(vuelo * .7, .45), pu = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, pl), mad);
            pu.position.set(xm, -.12 - .45 / 2 - cae * .35, vuelo * .35); pu.rotation.x = -Math.atan2(.45, vuelo * .7); al.add(pu);
            brazo.castShadow = pu.castShadow = true;
          }
          mundo.add(al);
        }
        if (ab.tipo !== 'puerta') { // vidrio, con un travesaño al medio en los ventanales
          pieza(ab.en + f, ab.en + ab.ancho - f, a0, a1 - f, vidrioMat, .02);
          pieza(ab.en, ab.en + ab.ancho, a0, a0 + f, marcoMat, t + .02, false);
          if (ab.tipo === 'ventanal') pieza(ab.en + ab.ancho / 2 - f / 2, ab.en + ab.ancho / 2 + f / 2, a0, a1, marcoMat, t + .02, false);
        }
      }
      tramo(s, baranda ? L : L + t / 2);
      if (mu.ladrillo) { // el zócalo de ladrillo a la vista, cortado en las puertas y bajo las ventanas, con una hilada de sardinel arriba
        const lb = mu.ladrillo, eje = lb.cara[0], sg = lb.cara[1] === '+' ? 1 : -1, base0 = texs.ladrillo ??= PISOS.ladrillo();
        const nx = eje === 'x' ? sg : 0, nz = eje === 'z' ? sg : 0, off = t / 2 + .012;
        const sumBump = base0.tex;
        const placa = (s0: number, s1: number, y1: number) => {
          if (s1 - s0 < .02 || y1 < .02) return;
          const tx = sumBump.clone(); tx.needsUpdate = true; tx.repeat.set((s1 - s0) / base0.lado, y1 / base0.lado); tx.offset.set(s0 / base0.lado, 0);
          const m = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, y1, .024), new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: 2.5, roughness: .92 }));
          const sm = (s0 + s1) / 2; m.position.set(mu.de[0] + ux * sm + nx * off, y1 / 2, mu.de[1] + uz * sm + nz * off); m.rotation.y = ang;
          m.castShadow = m.receiveShadow = true; mundo.add(m);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, .065, .05), new THREE.MeshStandardMaterial({ color: '#9c4a2e', roughness: .9 })); // sardinel
          cap.position.set(mu.de[0] + ux * sm + nx * (t / 2 + .022), y1 + .0325, mu.de[1] + uz * sm + nz * (t / 2 + .022)); cap.rotation.y = ang; cap.castShadow = cap.receiveShadow = true; mundo.add(cap);
        };
        let c0 = lb.de ?? 0; const c1 = lb.a ?? L;
        for (const ab of [...(mu.aberturas ?? [])].sort((p, q) => p.en - q.en)) {
          if (ab.en + ab.ancho <= c0 || ab.en >= c1) continue;
          placa(c0, ab.en, lb.hasta);
          const a0 = ab.antepecho ?? POR_TIPO[ab.tipo].antepecho;
          if (a0 > .1) placa(ab.en, ab.en + ab.ancho, Math.min(lb.hasta, a0 - .065));
          if (ab.tipo === 'ventana') { // el alféizar: una baldosa fina color ladrillo, de lado a lado, con caída hacia afuera
            const w = ab.ancho + .08, fondo = .16, sm = ab.en + ab.ancho / 2;
            const al = new THREE.Mesh(new THREE.BoxGeometry(w, .022, fondo), new THREE.MeshStandardMaterial({ color: '#a24f30', roughness: .7 }));
            const g = new THREE.Group(); g.position.set(mu.de[0] + ux * sm + nx * (t / 2), a0 + .005, mu.de[1] + uz * sm + nz * (t / 2)); g.rotation.y = ang;
            const lado = (Math.abs(Math.cos(ang) * nz + Math.sin(ang) * nx) > .5 ? Math.sign(Math.cos(ang) * nz + Math.sin(ang) * nx) : 1); // hacia dónde sale, en el marco del muro
            const sub = new THREE.Group(); sub.rotation.x = lado * .2; g.add(sub); // ~11°: cae hacia afuera
            al.position.set(0, -.011, lado * fondo / 2); sub.add(al); al.castShadow = al.receiveShadow = true;
            mundo.add(g);
            // los postigos: dos hojas de madera con tablillas (librillo), abisagradas a los lados de la ventana, abiertas hacia afuera
            const a1 = a0 + (ab.alto ?? POR_TIPO.ventana.alto), alto = a1 - a0, pm = new THREE.MeshStandardMaterial({ color: '#6e4426', roughness: .6 });
            // una ventana ancha lleva postigos plegables: cada lado en dos hojas unidas por bisagras, que se pliegan en acordeón
            const partes = ab.ancho > 1.4 ? 2 : 1, hw = ab.ancho / 2 / partes;
            const hoja = (px: number, pz: number, th: number, lado2: number) => { // una hoja desde la bisagra (px, pz), girada th desde cerrada
              const dx = Math.cos(th) * ux * lado2 + Math.sin(th) * nx, dz = Math.cos(th) * uz * lado2 + Math.sin(th) * nz;
              const h = new THREE.Group(); h.position.set(px, a0 + alto / 2, pz); h.rotation.y = -Math.atan2(dz, dx);
              const pieza2 = (w: number, hh: number, d: number, x: number, y: number, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), pm); m.position.set(x, y, 0); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; h.add(m); };
              const bw = .05;
              pieza2(bw, alto, .035, bw / 2, 0); pieza2(bw, alto, .035, hw - bw / 2, 0);                    // los largueros
              pieza2(hw, .07, .035, hw / 2, alto / 2 - .035); pieza2(hw, .09, .035, hw / 2, -alto / 2 + .045); pieza2(hw, .06, .035, hw / 2, 0); // travesaños
              for (let y = -alto / 2 + .1; y < alto / 2 - .07; y += .045) if (Math.abs(y) > .035) pieza2(hw - 2 * bw, .045, .006, hw / 2, y, .7); // las tablillas, inclinadas
              mundo.add(h);
              return [px + dx * hw, pz + dz * hw] as const; // dónde queda su otro canto
            };
            for (const lado2 of [1, -1]) {
              const sh = lado2 > 0 ? ab.en : ab.en + ab.ancho;
              const px0 = mu.de[0] + ux * sh + nx * (t / 2 + .02), pz0 = mu.de[1] + uz * sh + nz * (t / 2 + .02);
              if (partes === 1) hoja(px0, pz0, POSTIGO_ABRE, lado2);
              else { // plegados contra la pared, a un lado de la ventana (Eze): la primera hoja abierta del todo, la segunda doblada encima
                const [ex, ez] = hoja(px0, pz0, Math.PI, lado2);
                hoja(ex + nx * .04, ez + nz * .04, 0, lado2);
              }
            }
          }
          c0 = ab.en + ab.ancho;
        }
        placa(c0, c1, lb.hasta);
      }
    }

    // escaleras caracol: peldaños de chapa en abanico, columna, pasamanos helicoidal con un barrote por peldaño
    for (const c of caracoles) {
      const [cx, cz] = c.centro, R = c.radio, nuc = .07;
      const cb = c.base ?? 0, col = new THREE.Mesh(new THREE.CylinderGeometry(nuc, nuc, c.alto + 1 - cb, 16), hierro);
      col.position.set(cx, cb + (c.alto + 1 - cb) / 2, cz); col.castShadow = true; mundo.add(col);
      const chapa = new THREE.MeshStandardMaterial({ color: '#3a3a3f', roughness: .6, metalness: .5 });
      const puntos: THREE.Vector3[] = [];
      const rad = (g: number) => g * Math.PI / 180;
      for (const p of peldanosDe(c)) {
        const sh = new THREE.Shape(), n = 10;
        for (let i = 0; i <= n; i++) { const a = rad(p.a1 + (p.a0 - p.a1) * i / n); if (i) sh.lineTo(Math.cos(a) * R, -Math.sin(a) * R); else sh.moveTo(Math.cos(a) * R, -Math.sin(a) * R); }
        for (let i = n; i >= 0; i--) { const a = rad(p.a1 + (p.a0 - p.a1) * i / n); sh.lineTo(Math.cos(a) * nuc, -Math.sin(a) * nuc); }
        const g = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .04, bevelEnabled: false }), chapa);
        g.rotation.x = -Math.PI / 2; g.position.set(cx, p.y - .04, cz); g.castShadow = g.receiveShadow = true; mundo.add(g);
        if (!p.descanso) { // barrote en el borde de afuera, y el punto del pasamanos encima
          const a = rad(p.a0), bx = cx + Math.cos(a) * (R - .03), bz = cz + Math.sin(a) * (R - .03);
          const b = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .9, 6), hierro); b.position.set(bx, p.y + .45, bz); mundo.add(b);
          puntos.push(new THREE.Vector3(bx, p.y + .9, bz));
          const am = rad((p.a0 + p.a1) / 2);
          puntos.push(new THREE.Vector3(cx + Math.cos(am) * (R - .03), p.y + .9 + (c.alto - (c.base ?? 0)) / c.peldanos / 2, cz + Math.sin(am) * (R - .03)));
        }
      }
      const fin = peldanosDe(c).at(-1)!, af = rad(fin.a0);
      puntos.push(new THREE.Vector3(cx + Math.cos(af) * (R - .03), c.alto + .9, cz + Math.sin(af) * (R - .03)));
      const pas = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos), puntos.length * 4, .022, 8), hierro);
      pas.castShadow = true; mundo.add(pas);
      for (const d of !c.descanso ? [] : typeof c.descanso[0] === 'number' ? [c.descanso as Rect] : c.descanso as Rect[]) {
        const w = d[2] - d[0], dd = d[3] - d[1];
        const g = new THREE.Mesh(new THREE.BoxGeometry(w, .04, dd), chapa); g.position.set(d[0] + w / 2, c.alto - .02, d[1] + dd / 2); g.castShadow = g.receiveShadow = true; mundo.add(g);
        descansos.push({ r: d, y: c.alto });
      }
    }

    // escaleras rectas de concreto: cada huella un bloque (la losa escalonada de abajo), el descanso una placa, una baranda
    // de caño inclinada en el lado abierto
    for (const e of escaleras) {
      const hormigon = new THREE.MeshStandardMaterial({ color: '#b3aea5', roughness: .9 });
      const nombre = e.nombre ?? 'Escalera';
      for (const tr of e.tramos) {
        const dx = tr.a[0] - tr.de[0], dz = tr.a[1] - tr.de[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
        const n = tr.peldanos, h = (tr.hasta - tr.desde) / n, t = L / (n - 1), w = tr.ancho;
        // el tramo es una pieza: el perfil escalonado arriba y la losa lisa e inclinada abajo, extruido a su ancho
        const perfil = new THREE.Shape(), e = .16, sube = (n - 1) * h;
        perfil.moveTo(0, tr.desde);
        for (let i = 1; i < n; i++) { perfil.lineTo((i - 1) * t, tr.desde + i * h); perfil.lineTo(i * t, tr.desde + i * h); }
        perfil.lineTo(L, tr.desde + sube - e - h); perfil.lineTo(0, Math.min(tr.desde, tr.desde - e)); perfil.closePath();
        const zz = new THREE.Vector3(-uz, 0, ux), bloque = new THREE.Mesh(new THREE.ExtrudeGeometry(perfil, { depth: w, bevelEnabled: false }), hormigon);
        bloque.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), zz));
        bloque.position.set(tr.de[0] - zz.x * w / 2, 0, tr.de[1] - zz.z * w / 2); bloque.castShadow = bloque.receiveShadow = true; mundo.add(bloque);
        for (let i = 1; i < n; i++) {
          const top = tr.desde + i * h, bot = Math.max(tr.desde, top - .36), s0 = (i - 1) * t, s1 = i * t;
          const cx = tr.de[0] + ux * (s0 + s1) / 2, cz = tr.de[1] + uz * (s0 + s1) / 2;
          const sx = Math.abs(ux) > .5 ? t : w, sz = Math.abs(ux) > .5 ? w : t;
          const r: Rect = [cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2];
          pisadas.push({ r, y: top, nombre });
          choques.push({ r, y0: bot, y1: top });
        }
        if (tr.baranda) { // del lado abierto: izquierda mirando hacia arriba es (uz, -ux)
          const sg = tr.baranda === 'izq' ? 1 : -1, ox = uz * sg * (w / 2 - .04), oz = -ux * sg * (w / 2 - .04);
          const p0 = new THREE.Vector3(tr.de[0] + ox, tr.desde + h + .9, tr.de[1] + oz), p1 = new THREE.Vector3(tr.a[0] + ox, tr.hasta + .9, tr.a[1] + oz);
          const pas = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 4, .022, 8), hierro); pas.castShadow = true; mundo.add(pas);
          for (let i = 1; i < n; i++) { // un barrote por huella, y la baranda no se cruza
            const s = (i - .5) * t, bx = tr.de[0] + ux * s + ox, bz = tr.de[1] + uz * s + oz, y = tr.desde + i * h;
            const b = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .9, 6), hierro); b.position.set(bx, y + .45, bz); mundo.add(b);
            const ex = Math.abs(ux) * t / 2 + .04, ez = Math.abs(uz) * t / 2 + .04;
            choques.push({ r: [bx - ex, bz - ez, bx + ex, bz + ez], y0: y, y1: y + .9 });
          }
        }
      }
      for (const d of e.descansos ?? []) {
        const w = d.r[2] - d.r[0], dd = d.r[3] - d.r[1];
        const g = new THREE.Mesh(new THREE.BoxGeometry(w, .36, dd), hormigon); g.position.set(d.r[0] + w / 2, d.y - .18, d.r[1] + dd / 2); g.castShadow = g.receiveShadow = true; mundo.add(g);
        pisadas.push({ r: d.r, y: d.y, nombre });
        choques.push({ r: d.r, y0: d.y - .36, y1: d.y });
      }
    }

    for (const tq of plano.tanques ?? []) { // el tanque de agua: base de concreto, tanque revocado, tapa, caños
      const [x0, z0, x1, z1] = tq.r, w = x1 - x0, d = z1 - z0, cx = x0 + w / 2, cz = z0 + d / 2;
      const hormigon = new THREE.MeshStandardMaterial({ color: '#a7a39b', roughness: .95 });
      const revoque = new THREE.MeshStandardMaterial({ color: '#cfc6b6', roughness: .9 });
      const techoArriba = (x: number, z: number) => { // la cara de arriba del techo que tiene debajo
        let h = H;
        for (const a of ambientes) if (!a.nivel && a.techo !== 'ninguno') for (const rc of a.rects)
          if (x >= rc[0] - .01 && x <= rc[2] + .01 && z >= rc[1] - .01 && z <= rc[3] + .01) h = Math.max(h, (a.techoAlto ?? H) + .2 + caidaEn(a.techoPendiente, rc, x, z));
        return h;
      };
      const bloque = (sx: number, sy: number, sz: number, x: number, y: number, z: number, mat: THREE.Material) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; mundo.add(m); techos.push(m); return m; // en la vista plano no tapa la planta
      };
      bloque(w + .1, .15, d + .1, cx + .05, tq.base + .075, cz - .05, hormigon); // la base, empotrada en las dos medianeras
      // sin apoyos sobre el techo: la losa está empotrada en las dos medianeras de la esquina, con un borde engrosado (viga) en sus lados libres
      bloque(.18, .25, d + .1, x1 + .01, tq.base - .1, cz - .05, hormigon); bloque(w + .1, .25, .18, cx + .05, tq.base - .1, z0 - .01, hormigon);
      const t0 = tq.base + .15;
      bloque(w - .1, tq.alto, d - .1, cx, t0 + tq.alto / 2, cz, revoque); // el tanque, de mampostería revocada
      bloque(w - .02, .08, d - .02, cx, t0 + tq.alto + .04, cz, hormigon); // la tapa
      bloque(.6, .05, .6, cx, t0 + tq.alto + .105, cz, hierro); // la boca de inspección
      const cano = (a: THREE.Vector3, b: THREE.Vector3, r: number) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, 10), hierro); m.castShadow = true; mundo.add(m); techos.push(m); };
      cano(new THREE.Vector3(x0 + .35, t0 + tq.alto + .08, z0 + .3), new THREE.Vector3(x0 + .35, t0 + tq.alto + .6, z0 + .3), .025); // ventilación
      cano(new THREE.Vector3(x1 - .25, t0 + .15, z1 - .02), new THREE.Vector3(x1 - .25, t0 + .15, z1 + .05), .02); // salida (bajada)
      cano(new THREE.Vector3(x1 - .25, t0 + .15, z1 - .02), new THREE.Vector3(x1 - .25, techoArriba(x1 - .25, z1 - .05), z1 - .02), .02);
      choques.push({ r: [x0, z0, x1, z1], y0: tq.base - .3, y1: t0 + tq.alto + .2 });
      rotulo(tq.nombre, new THREE.Vector3(cx, t0 + tq.alto + .9, cz));
    }

    const madera = new THREE.MeshStandardMaterial({ color: '#b48a5e', roughness: .65 }), cuerpo = new THREE.MeshStandardMaterial({ color: '#8a6744', roughness: .8 });
    const manija = new THREE.MeshStandardMaterial({ color: '#c9c2b4', roughness: .3, metalness: .8 });
    for (const ar of plano.armarios ?? []) { // armarios empotrados: el cuerpo, las puertas con su luz entre ellas y sus manijas
      const mueble = (r: Rect, y0: number, y1: number, n: number, abajo: boolean) => {
        const [x0, z0, x1, z1] = r, enZ = ar.frente[0] === 'z', s = ar.frente[1] === '+' ? 1 : -1;
        if (!ar.empotrado) { const cuerpoM = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), cuerpo); cuerpoM.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); cuerpoM.castShadow = cuerpoM.receiveShadow = true; mundo.add(cuerpoM); }
        const largo = enZ ? x1 - x0 : z1 - z0, cara = enZ ? (s > 0 ? z1 : z0) : (s > 0 ? x1 : x0), ancho = largo / n;
        for (let i = 0; i < n; i++) {
          const c = (enZ ? x0 : z0) + ancho * (i + .5), pw = ancho - .008, ph = y1 - y0 - .008;
          const pu = new THREE.Mesh(new THREE.BoxGeometry(enZ ? pw : .02, ph, enZ ? .02 : pw), madera);
          const sale = ar.empotrado ? .002 : .01; // empotrado: al ras de la pared
          pu.position.set(enZ ? c : cara + s * sale, (y0 + y1) / 2, enZ ? cara + s * sale : c); pu.castShadow = pu.receiveShadow = true; mundo.add(pu);
          const lado = i % 2 ? -1 : 1, hy = abajo ? y0 + 1.05 : y0 + .12; // manijas juntas en cada par de puertas
          const mj = new THREE.Mesh(new THREE.BoxGeometry(enZ ? .02 : .025, abajo ? .2 : .02, enZ ? .025 : .02), manija);
          const mc = c + lado * (ancho / 2 - .06);
          mj.position.set(enZ ? mc : cara + s * .035, Math.min(hy, y1 - .12), enZ ? cara + s * .035 : mc); mundo.add(mj);
        }
      };
      if (ar.empotrado) { // la pared gruesa que lo contiene, hasta el techo inclinado, y la sombra del hueco detrás de las luces de las puertas
        const [x0, z0, x1, z1] = ar.empotrado, enZ = ar.frente[0] === 'z', largo = enZ ? x1 - x0 : z1 - z0;
        const g = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, H, z1 - z0, enZ ? Math.ceil(largo / .25) : 1, 1, enZ ? 1 : Math.ceil(largo / .25)), muroMat);
        const pos = g.geometry.getAttribute('position'), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setY(i, pos.getY(i) + bajoTecho(Math.min(x1 - .01, Math.max(x0 + .01, cx + pos.getX(i))), Math.min(z1 - .01, Math.max(z0 + .01, cz + pos.getZ(i)))));
        g.geometry.computeVertexNormals(); g.position.set(cx, H / 2, cz); g.castShadow = g.receiveShadow = true; mundo.add(g);
        const s = ar.frente[1] === '+' ? 1 : -1, oscuro = new THREE.MeshStandardMaterial({ color: '#1e1813', roughness: 1 });
        for (const [r, y0, y1] of [[ar.r, 0, ar.alto], ...(ar.baulera ? [[ar.baulera.r, ar.baulera.de, ar.baulera.a]] : [])] as [Rect, number, number][]) {
          const cara = enZ ? (s > 0 ? r[3] : r[1]) : (s > 0 ? r[2] : r[0]), w = enZ ? r[2] - r[0] : r[3] - r[1];
          const h = new THREE.Mesh(new THREE.PlaneGeometry(w, y1 - y0), oscuro);
          h.position.set(enZ ? (r[0] + r[2]) / 2 : cara + s * .0008, (y0 + y1) / 2, enZ ? cara + s * .0008 : (r[1] + r[3]) / 2);
          h.rotation.y = enZ ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2); mundo.add(h);
        }
      }
      mueble(ar.r, 0, ar.alto, ar.puertas, true);
      if (ar.baulera) mueble(ar.baulera.r, ar.baulera.de, ar.baulera.a, ar.baulera.puertas, false);
      choques.push({ r: ar.empotrado ?? ar.r, y0: 0, y1: ar.alto });
      rotulo(ar.nombre, new THREE.Vector3((ar.r[0] + ar.r[2]) / 2, ar.alto + .2, (ar.r[1] + ar.r[3]) / 2));
    }

    // el piso donde se apoya un mueble: planta baja, o un piso alto de su propia variante (o de las que requiere), nunca
    // el de otra que se combine con ella (los muebles del living no suben al studio de arriba); lo de la casa como está,
    // siempre en planta baja (la ducha del baño no sube al lavadero de arriba)
    const pisoMueble = (x: number, z: number, de?: string[]) => { let h = sueloEn(x, z);
      for (const a of ambientes) if (a.nivel && !enPlantaBaja(a) && a.piso !== 'ninguno' && a.piso !== 'hueco' && de?.includes(a.id)) for (const rc of a.rects) if (x >= rc[0] && x <= rc[2] && z >= rc[1] && z <= rc[3]) h = Math.max(h, a.nivel + caidaEn(a.pendiente, rc, x, z));
      return h; }; // un techo que sólo se camina (piso «ninguno», la losa del living) no lleva muebles: quedan abajo
    { // sanitarios, a escala real: losa blanca, grifería cromada
      const loza = new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: .25 }), cromo = manija;
      const vidrio = new THREE.MeshStandardMaterial({ color: '#dcefff', roughness: .05, transparent: true, opacity: .25, depthWrite: false, side: THREE.DoubleSide });
      const ROT = { 'z+': 0, 'x+': Math.PI / 2, 'z-': Math.PI, 'x-': -Math.PI / 2 } as const;
      for (const sa of [...(plano.sanitarios ?? []), ...(propuesta?.sanitarios ?? [])]) {
        const ys = pisoMueble(sa.en[0], sa.en[1], (sa as any).pisos), g = new THREE.Group(); g.position.set(sa.en[0], ys, sa.en[1]); g.rotation.y = ROT[sa.mira];
        const pz = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
        let huella = [.4, .6]; // ancho, fondo (para chocar)
        if (sa.tipo === 'inodoro' || sa.tipo === 'bide') {
          pz(new THREE.BoxGeometry(.3, .38, .45), loza, 0, .19, .3);                                        // el pie
          const taza = pz(new THREE.CylinderGeometry(.19, .17, .1, 24), loza, 0, .38, .36); taza.scale.z = 1.35; // la taza, ovalada
          const hueco = pz(new THREE.CylinderGeometry(.13, .1, .02, 24), new THREE.MeshStandardMaterial({ color: '#b9c4c9', roughness: .2 }), 0, .425, .37); hueco.scale.z = 1.4;
          if (sa.tipo === 'inodoro') {
            pz(new THREE.BoxGeometry(.38, .36, .17), loza, 0, .6, .09);                                     // la mochila
            const tapa = pz(new THREE.CylinderGeometry(.19, .19, .025, 24), loza, 0, .45, .36); tapa.scale.z = 1.35;
            pz(new THREE.BoxGeometry(.06, .015, .03), cromo, 0, .79, .09);                                  // el pulsador
            huella = [.4, .7];
          } else pz(new THREE.CylinderGeometry(.012, .012, .1, 8), cromo, 0, .46, .1);                       // la grifería
        } else if (sa.tipo === 'lavabo') {
          const w = sa.ancho ?? .6;
          pz(new THREE.BoxGeometry(w, .62, .44), madera, 0, .5, .22);                                      // el mueble, colgado
          pz(new THREE.BoxGeometry(w + .02, .14, .47), loza, 0, .88, .235);                                 // la pileta
          pz(new THREE.BoxGeometry(w - .14, .02, .3), new THREE.MeshStandardMaterial({ color: '#d9dcdc', roughness: .15 }), 0, .945, .26);
          pz(new THREE.CylinderGeometry(.014, .014, .2, 8), cromo, 0, 1.05, .05); pz(new THREE.BoxGeometry(.03, .025, .14), cromo, 0, 1.14, .11);
          pz(new THREE.BoxGeometry(w, .8, .02), new THREE.MeshStandardMaterial({ color: '#c3d3da', roughness: .08, metalness: .1, emissive: '#2a3236' }), 0, 1.55, .012); // el espejo
          huella = [w, .48];
        } else { // ducha: plato al ras, mampara de vidrio, barral y flor
          const w = sa.ancho ?? .9, f = sa.fondo ?? .9;
          pz(new THREE.BoxGeometry(w, .03, f), loza, w / 2, .015, f / 2);
          pz(new THREE.BoxGeometry(.12, .005, .12), cromo, w / 2, .032, f / 2);                               // el sumidero
          pz(new THREE.BoxGeometry(.008, 1.95, f), vidrio, 0, 1.0, f / 2);                                    // la mampara fija, del lado de «en» (la esquina abierta)
          pz(new THREE.CylinderGeometry(.012, .012, 1.1, 8), cromo, w / 2, 1.5, .03);
          pz(new THREE.CylinderGeometry(.11, .11, .015, 24), cromo, w / 2, 2.05, .17);
          pz(new THREE.BoxGeometry(.012, .012, .16), cromo, w / 2, 2.06, .1);
          pz(new THREE.BoxGeometry(.08, .12, .04), cromo, w / 2, 1.1, .02);                                  // la grifería
          huella = [0, 0];
        }
        mundo.add(g); g.updateMatrixWorld();
        if (huella[0]) { // un rectángulo en planta para no atravesarlo
          const b = new THREE.Box3().setFromObject(g);
          choques.push({ r: [b.min.x, b.min.z, b.max.x, b.max.z], y0: ys, y1: ys + .8 });
        }
      }
    }

    { // muebles: parrilla, tumbonas, mesa plegable de pared, mesita, macetas
      const ROT = { 'z+': 0, 'x+': Math.PI / 2, 'z-': Math.PI, 'x-': -Math.PI / 2 } as const;
      const M = (color: string, rough = .8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
      const teca = M('#8a5a36', .7), lona = M('#e8e1d3', .95), negro = M('#1c1c1e', .5, .6), cemento = M('#a8a39a', .9), barro = M('#b5603b', .85), verde = M('#4f6b3a', .9), verde2 = M('#617f45', .9);
      const brick = (w: number, h: number) => { const b0 = texs.ladrillo ??= PISOS.ladrillo(), tx = b0.tex.clone(); tx.needsUpdate = true; tx.repeat.set(w / b0.lado, h / b0.lado); return new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: 2.5, roughness: .92 }); };
      for (const mb of propuesta?.muebles ?? []) {
        const y0 = pisoMueble(mb.en[0], mb.en[1], (mb as any).pisos), g = new THREE.Group(); g.position.set(mb.en[0], y0, mb.en[1]); g.rotation.y = ROT[mb.mira];
        const B = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material | THREE.Material[], rx = 0, ry = 0) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
        const C = (r0: number, r1: number, h: number, x: number, y: number, z: number, mat: THREE.Material, n = 20) => {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
        let choca = true;
        if (mb.tipo === 'parrilla') { // parrilla de ladrillo: base con leñero, mesada, el fogón con su parrilla, campana y chimenea
          const w = mb.ancho ?? 1.3;
          B(w, .85, .65, 0, .425, .325, brick(w, .85));
          B(w - .5, .45, .02, 0, .3, .652, M('#0e0b09', 1));                                      // la boca del leñero
          for (let k = 0; k < 5; k++) C(.05, .05, w - .6, -.0, .12 + (k % 2) * .09, .45 + (k % 3) * .06, M('#6b4a2e', .9), 8).rotation.z = Math.PI / 2; // leña
          B(w + .1, .05, .72, 0, .875, .36, cemento);                                               // la mesada
          for (const xs of [-1, 1]) B(.1, .25, .6, xs * (w / 2 - .05), 1.025, .32, brick(.1, .25)); // los laterales del fogón
          B(w, .25, .1, 0, 1.025, .05, brick(w, .25));
          B(w - .2, .02, .55, 0, .91, .33, new THREE.MeshStandardMaterial({ color: '#ff7a2e', emissive: '#c2410c', emissiveIntensity: .6, roughness: 1 })); // las brasas
          for (let x = -(w - .25) / 2; x <= (w - .25) / 2 + 1e-3; x += .045) B(.008, .008, .52, x, 1.02, .34, negro); // la parrilla
          B(w - .22, .01, .02, 0, 1.02, .08, negro); B(w - .22, .01, .02, 0, 1.02, .6, negro);
          const cam = B(w + .05, .5, .6, 0, 1.75, .3, brick(w, .5)); cam.scale.set(1, 1, 1);     // la campana
          B(w + .12, .06, .66, 0, 1.47, .33, cemento);
          B(.38, 1.2, .38, 0, 2.6, .22, brick(.38, 1.2));                                          // la chimenea
          B(.5, .05, .5, 0, 3.22, .22, cemento);
        } else if (mb.tipo === 'tumbona') { // tumbona de teca con almohadón, el respaldo levantado del lado del fondo
          const L = 1.95, w = mb.ancho ?? .68, ys = .32;
          for (const xs of [-1, 1]) { B(.04, .06, L, xs * (w / 2 - .02), ys, L / 2, teca); for (const zl of [.15, L - .1]) B(.05, ys, .05, xs * (w / 2 - .03), ys / 2, zl, teca); }
          for (let z = .7; z < L - .05; z += .09) B(w - .06, .02, .06, 0, ys + .01, z, teca);  // las tablillas
          B(w - .08, .07, L - .72, 0, ys + .055, .7 + (L - .72) / 2, lona);                     // el almohadón
          const resp = new THREE.Group(); resp.position.set(0, ys + .02, .68); resp.rotation.x = .75; g.add(resp); // el respaldo, a 43°
          const r1 = new THREE.Mesh(new THREE.BoxGeometry(w - .06, .04, .7), teca); r1.position.set(0, 0, -.35); r1.castShadow = true; resp.add(r1);
          const r2 = new THREE.Mesh(new THREE.BoxGeometry(w - .08, .07, .66), lona); r2.position.set(0, .055, -.35); r2.castShadow = true; resp.add(r2);
          const almo = new THREE.Mesh(new THREE.BoxGeometry(w - .18, .1, .25), lona); almo.position.set(0, .14, -.55); resp.add(almo);
          for (const xs of [-1, 1]) B(.04, .02, .4, xs * (w / 2 - .02), ys - .12, .5, teca, .6); // el apoyo del respaldo
        } else if (mb.tipo === 'mesa-plegable') { // mesa plegable de pared: listón fijo, tapa desplegada, dos escuadras que se rebaten, dos sillas plegables
          const w = mb.ancho ?? 1.2, d = .7, h = .75;
          B(w, .1, .03, 0, h - .06, .015, teca);                                                    // el listón atornillado a la pared
          B(w, .035, d, 0, h, .03 + d / 2, teca);                                                   // la tapa
          for (const xs of [-1, 1]) {                                                              // las escuadras
            B(.035, .45, .035, xs * (w / 2 - .12), h - .25, .035, teca);
            B(.035, .035, .55, xs * (w / 2 - .12), h - .25, .3, teca, -.72);
          }
          for (const xs of [-1, 1]) { // las sillas, frente a la mesa
            const sl = new THREE.Group(); sl.position.set(xs * .32, 0, d + .35); g.add(sl);
            const P = (ww: number, hh: number, dd: number, x: number, y: number, z: number, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), teca); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; sl.add(m); };
            P(.42, .03, .4, 0, .45, 0);
            for (const xx of [-.19, .19]) { P(.03, .95, .03, xx, .47, .02, .22); P(.03, .5, .03, xx, .25, -.02, -.42); }
            P(.42, .18, .02, 0, .85, .17);
          }
        } else if (mb.tipo === 'sofa-l') { // sofá esquinero en L (Eze, 2026-12-07): un tramo contra una pared y la vuelta contra la otra, la esquina también es asiento
          const w = mb.ancho ?? 2.45, L = mb.largo ?? 2.6, d = mb.fondo ?? .9, br = .14, rs = .2;
          const tela = M('#b7aa93', .95), pata = M('#3b2a1d', .6);
          B(w, .22, d, w / 2, .27, d / 2, tela);                                                      // la base del tramo largo (con la esquina)
          B(d, .22, L - d, d / 2, .27, d + (L - d) / 2, tela);                                        // la base de la vuelta
          B(w, .5, rs, w / 2, .61, rs / 2, tela);                                                     // respaldo del tramo largo
          B(rs, .5, L - rs, rs / 2, .61, rs + (L - rs) / 2, tela);                                    // respaldo de la vuelta
          B(br, .28, d, w - br / 2, .52, d / 2, tela);                                                // brazo en la punta del tramo largo
          B(d, .28, br, d / 2, .52, L - br / 2, tela);                                                // brazo en la punta de la vuelta
          const tramos = (a0: number, a1: number) => { const n = Math.max(1, Math.round((a1 - a0) / .7)), cw = (a1 - a0) / n; return Array.from({ length: n }, (_, k) => a0 + cw * (k + .5)).map(c => [c, cw] as const); };
          for (const [c, cw] of tramos(rs, w - br)) { B(cw - .02, .14, d - rs - .04, c, .45, rs + (d - rs) / 2, tela); B(cw - .06, .38, .14, c, .66, rs + .07, tela, -.18); } // almohadones del tramo largo
          for (const [c, cw] of tramos(d, L - br)) { B(d - rs - .04, .14, cw - .02, rs + (d - rs) / 2, .45, c, tela); B(.14, .38, cw - .06, rs + .07, .66, c, tela, 0, 0).rotation.z = .18; } // los de la vuelta
          for (const [x, z] of [[.06, .06], [w - .06, .06], [w - .06, d - .06], [.06, L - .06], [d - .06, L - .06], [d - .06, d - .06]]) B(.05, .16, .05, x, .08, z, pata);
        } else if (mb.tipo === 'sofa' || mb.tipo === 'sillon') { // sofá o sillón tapizado, el respaldo del lado del fondo (contra la pared)
          const sofa = mb.tipo === 'sofa', w = mb.ancho ?? (sofa ? 1.8 : .75), d = mb.fondo ?? (sofa ? .85 : .75), br = sofa ? .14 : .11;
          const tela = M(sofa ? '#b7aa93' : '#8b5636', sofa ? .95 : .7), pata = M('#3b2a1d', .6);
          B(w, .22, d, 0, .27, d / 2, tela);                                                          // la base
          B(w, .5, .2, 0, .61, .1, tela);                                                             // el respaldo
          for (const xs of [-1, 1]) B(br, .28, d, xs * (w / 2 - br / 2), .52, d / 2, tela);           // los brazos
          const n = sofa ? 2 : 1, cw = (w - 2 * br) / n;
          for (let k = 0; k < n; k++) { const cx = -w / 2 + br + cw * (k + .5); B(cw - .02, .14, d - .24, cx, .45, .2 + (d - .2) / 2, tela); B(cw - .06, .38, .14, cx, .66, .27, tela, -.18); } // almohadones
          for (const xs of [-1, 1]) for (const zs of [.06, d - .06]) B(.05, .16, .05, xs * (w / 2 - .06), .08, zs, pata);
        } else if (mb.tipo === 'mesa-ratona') {
          const w = mb.ancho ?? .9; B(w, .04, .5, 0, .4, 0, teca); for (const xs of [-1, 1]) for (const zs of [-1, 1]) B(.04, .38, .04, xs * (w / 2 - .05), .19, zs * .2, teca);
          B(w - .1, .02, .4, 0, .12, 0, teca); C(.08, .06, .12, .2, .48, 0, M('#d9cbb0', .5)); // un estante abajo y un cuenco
        } else if (mb.tipo === 'alfombra') {
          const w = mb.ancho ?? 2.2, cv = document.createElement('canvas'); cv.width = cv.height = 256; const cg = cv.getContext('2d')!;
          cg.fillStyle = '#8c4a32'; cg.fillRect(0, 0, 256, 256); cg.strokeStyle = '#e2cfa6'; cg.lineWidth = 10; cg.strokeRect(14, 14, 228, 228);
          cg.lineWidth = 4; cg.strokeRect(34, 34, 188, 188); cg.fillStyle = '#2f3b3a'; for (let k = 0; k < 4; k++) { cg.save(); cg.translate(128, 128); cg.rotate(k * Math.PI / 2); cg.beginPath(); cg.moveTo(0, -60); cg.lineTo(22, -22); cg.lineTo(0, 0); cg.lineTo(-22, -22); cg.fill(); cg.restore(); }
          const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, .012, w * .7), new THREE.MeshStandardMaterial({ map: tx, roughness: 1 })); m.position.set(0, .006, 0); m.receiveShadow = true; g.add(m);
          choca = false;
        } else if (mb.tipo === 'cama') { // cama de dos plazas: la cabecera contra la pared, el largo hacia el frente
          const w = mb.ancho ?? 1.4, L = 1.95, pino = M('#9a7650', .7);
          B(w + .06, .9, .06, 0, .45, .03, pino);                                                     // la cabecera
          B(w, .25, L, 0, .2, .06 + L / 2, pino);                                                     // el somier
          B(w - .04, .2, L - .04, 0, .42, .06 + L / 2, M('#f3efe8', .95));                            // el colchón
          B(w + .02, .06, L * .62, 0, .54, .06 + L - L * .31, M('#6f7f8c', .95));                     // el acolchado
          for (const xs of [-1, 1]) B(w / 2 - .1, .12, .38, xs * w / 4, .58, .3, M('#ece6da', .95));  // las almohadas
          for (const xs of [-1, 1]) { B(.42, .45, .38, xs * (w / 2 + .27), .225, .22, pino); C(.08, .1, .3, xs * (w / 2 + .27), .6, .22, M('#d8c7a4', .8), 14); } // mesas de luz y sus lámparas
        } else if (mb.tipo === 'lavarropas') { // lavarropas de carga frontal, 60 × 60 × 85, y un estante arriba
          const blanco = M('#eef0f0', .35), gris = M('#9aa1a5', .3, .4);
          B(.6, .85, .58, 0, .425, .3, blanco);
          B(.6, .1, .02, 0, .79, .6, M('#d4d8da', .3));                                              // el panel de mandos
          C(.03, .03, .02, .18, .79, .61, gris, 16); B(.16, .04, .01, -.12, .79, .615, M('#20272b', .2));
          const aro = new THREE.Mesh(new THREE.TorusGeometry(.2, .03, 10, 28), gris); aro.position.set(0, .42, .6); aro.castShadow = true; g.add(aro); // la puerta
          C(.18, .18, .01, 0, .42, .6, M('#2e3b44', .1, .2), 28).rotation.x = Math.PI / 2;
          B(.62, .025, .35, 0, 1.3, .175, madera); B(.62, .025, .35, 0, 1.6, .175, madera);            // estantes (bajo el tanque)
          B(.24, .2, .18, -.14, 1.41, .15, M('#d97a3a', .6)); B(.14, .24, .1, .14, 1.43, .12, M('#6fa3c7', .5)); // jabón y botellas
        } else if (mb.tipo === 'pileta-lavar') { // pileta de lavar: mesada con bacha honda de acero, bajo mesada, estante y canilla
          const w = mb.ancho ?? 1.2, frente = M('#e4ded2', .6), mesada = M('#4a4641', .35), acero = M('#b9bcbf', .3, .7);
          B(w, .86, .6, 0, .43, .3, frente);
          for (let x = -w / 2 + .3; x < w / 2; x += .6) B(.005, .7, .005, x, .45, .601, M('#8f877b', .6));
          B(w + .02, .04, .64, 0, .88, .32, mesada);
          B(.55, .02, .45, -w / 2 + .38, .9, .3, acero); B(.5, .25, .4, -w / 2 + .38, .77, .3, M('#55595c', .4, .5)); // la bacha honda
          C(.015, .015, .32, -w / 2 + .38, 1.06, .06, acero, 8); B(.03, .025, .2, -w / 2 + .38, 1.2, .14, acero);
          B(w, .025, .28, 0, 1.55, .14, madera);                                                       // un estante
          for (let k = 0; k < 4; k++) B(.09, .12 + (k % 2) * .05, .09, -w / 2 + .2 + k * .2, 1.63 + (k % 2) * .025, .14, M(['#f2efe8', '#7fb0a5', '#e8c36a', '#c9d2d6'][k], .5));
        } else if (mb.tipo === 'cocineta') { // cocina de un frente: bajo mesada con heladera chica, pileta, anafe; alacenas arriba
          const w = mb.ancho ?? 2.4, frente = M('#d9d2c4', .6), mesada = M('#3d3a37', .35), acero = M('#b9bcbf', .3, .7);
          B(w, .86, .6, 0, .43, .3, frente);
          for (let x = -w / 2 + .3; x < w / 2; x += .6) B(.005, .7, .005, x, .45, .601, M('#8f877b', .6)); // las juntas de las puertas
          B(w + .02, .04, .64, 0, .88, .32, mesada);
          B(.5, .01, .38, -w / 2 + .9, .9, .3, acero); B(.4, .02, .32, -w / 2 + .9, .89, .3, M('#55595c', .4, .5)); // la pileta
          C(.015, .015, .3, -w / 2 + .9, 1.05, .08, acero, 8);
          B(.6, .01, .5, w / 2 - .55, .905, .3, M('#111', .3));                                     // el anafe
          for (const xs of [-.14, .14]) C(.09, .09, .005, w / 2 - .55 + xs, .913, .3, M('#555', .5), 20);
          B(w, .7, .35, 0, 1.85, .175, frente);                                                     // las alacenas
          B(w, .02, .36, 0, 1.49, .18, M('#8f877b', .6));
        } else if (mb.tipo === 'mesa') { // mesa chica con dos sillas, una a cada lado
          const w = mb.ancho ?? .8, pino = M('#9a7650', .7);
          B(w, .04, w, 0, .74, 0, pino); for (const xs of [-1, 1]) for (const zs of [-1, 1]) B(.045, .72, .045, xs * (w / 2 - .06), .36, zs * (w / 2 - .06), pino);
          for (const zs of [-1, 1]) { const sl = new THREE.Group(); sl.position.set(0, 0, zs * (w / 2 + .18)); sl.rotation.y = zs > 0 ? Math.PI : 0; g.add(sl);
            const P = (ww: number, hh: number, dd: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), pino); m.position.set(x, y, z); m.castShadow = true; sl.add(m); };
            P(.42, .035, .42, 0, .45, 0); for (const xx of [-.18, .18]) for (const zz of [-.18, .18]) P(.035, .45, .035, xx, .225, zz);
            for (const xx of [-.18, .18]) P(.035, .42, .035, xx, .66, -.19); P(.42, .12, .025, 0, .8, -.19); }
        } else if (mb.tipo === 'mesita') {
          C(.24, .24, .03, 0, .45, 0, teca, 28); C(.025, .025, .44, 0, .22, 0, teca, 8); C(.16, .16, .02, 0, .01, 0, teca, 20);
          C(.04, .035, .1, .06, .52, .03, M('#c9e3ee', .1)); // un vaso
        } else { // maceta de barro con una planta
          C(.21, .16, .42, 0, .21, 0, barro, 22); C(.22, .22, .04, 0, .42, 0, barro, 22);
          const f = new THREE.Mesh(new THREE.IcosahedronGeometry(.34, 1), verde); f.position.set(0, .8, 0); f.scale.set(1, 1.25, 1); f.castShadow = true; g.add(f);
          const f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(.22, 1), verde2); f2.position.set(.12, 1.12, .05); f2.castShadow = true; g.add(f2);
          choca = true;
        }
        mundo.add(g); g.updateMatrixWorld();
        if (choca) { const b = new THREE.Box3().setFromObject(g); choques.push({ r: [b.min.x, b.min.z, b.max.x, b.max.z], y0: y0, y1: y0 + 1.2 }); }
      }

      { // canteros (Eze, 2026-12-07): ladrillo común con tapa, separados de la pared, su tierra, un tramo de banco de madera,
        // los cables de acero de las trepadoras y las plantas, hechas de hojas, flores y tallos instanciados (3 llamadas de dibujo)
        const tierra = M('#3b2a1e', 1), tapa = M('#a4553a', .85);
        const HOJA = new THREE.SphereGeometry(1, 7, 4), BOLA = new THREE.IcosahedronGeometry(1, 1), PALO = new THREE.CylinderGeometry(1, 1, 1, 6);
        const insts = new Map<THREE.BufferGeometry, { ms: THREE.Matrix4[]; cs: THREE.Color[] }>();
        const Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), ARR = new THREE.Vector3(0, 1, 0);
        const pon = (geo: THREE.BufferGeometry, color: string, q: THREE.Quaternion, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
          let h = insts.get(geo); if (!h) insts.set(geo, h = { ms: [], cs: [] });
          h.ms.push(new THREE.Matrix4().compose(V.set(x, y, z), q, S.set(sx, sy, sz))); h.cs.push(new THREE.Color(color));
        };
        const eul = (rx: number, ry: number, rz = 0) => Q.setFromEuler(E.set(rx, ry, rz, 'YXZ'));
        const rama = (color: string, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
          const d = b.clone().sub(a), L = d.length(); if (L < 1e-4) return;
          pon(PALO, color, Q.setFromUnitVectors(ARR, d.divideScalar(L)), (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, L, r);
        };
        const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
        const elige = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length) % xs.length];
        for (const ca of propuesta?.canteros ?? []) {
          const [x0, z0, x1, z1] = ca.r, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y0 = pisoMueble(cx, cz), h = ca.alto, e = .12, tc = .05;
          const largoZ = z1 - z0 >= x1 - x0, sep = ca.separa ?? .05, contra = ca.contra;
          const B = (w: number, hh: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
            const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; mundo.add(o); return o; };
          if (!ca.maceta) for (const [w, d, x, z] of [[x1 - x0, e, cx, z0 + e / 2], [x1 - x0, e, cx, z1 - e / 2], [e, z1 - z0 - 2 * e, x0 + e / 2, cz], [e, z1 - z0 - 2 * e, x1 - e / 2, cz]]) {
            B(w, h - tc, d, x, y0 + (h - tc) / 2, z, brick(Math.max(w, d), h - tc));
            B(w + .03, tc, d + .03, x, y0 + h - tc / 2, z, tapa);                                         // la tapa, un poco volada
          }
          // a lo largo (s) y a lo ancho (t), por dentro
          const [s0, s1] = largoZ ? [z0 + e, z1 - e] : [x0 + e, x1 - e], [t0, t1] = largoZ ? [x0 + e, x1 - e] : [z0 + e, z1 - e];
          const caja = (a: number, b: number, tA: number, tB: number, y: number, hh: number, mat: THREE.Material) =>
            largoZ ? B(tB - tA, hh, b - a, (tA + tB) / 2, y, (a + b) / 2, mat) : B(b - a, hh, tB - tA, (a + b) / 2, y, (tA + tB) / 2, mat);
          const tramos = ca.banco ? [[s0, ca.banco[0] - e / 2], [ca.banco[1] + e / 2, s1]] : [[s0, s1]];
          if (ca.maceta) { // la maceta: un tronco de cono de cerámica con su borde y la tierra adentro
            const rr = Math.min(x1 - x0, z1 - z0) / 2, mat = M(ca.maceta, .55), cil = (r0: number, r1: number, hh: number, y: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, hh, 32), m); o.position.set(cx, y, cz); o.castShadow = o.receiveShadow = true; mundo.add(o); };
            cil(rr, rr * .78, h - .04, y0 + (h - .04) / 2, mat); cil(rr + .02, rr + .02, .05, y0 + h - .025, mat); cil(rr - .03, rr - .03, .02, y0 + h - .06, tierra);
          } else for (const [a, b] of tramos) if (b - a > .01) caja(a, b, t0, t1, y0 + h - .1, .06, tierra);       // la tierra, 7 cm bajo el borde
          if (ca.banco) { // el banco: dos tabiques que lo cierran y listones de teca a lo largo, volados hacia el patio
            const [a, b] = ca.banco, [T0, T1] = largoZ ? [x0, x1] : [z0, z1], n = 5, ancho = (T1 - T0 + .04) / n;
            for (const s of [a, b]) caja(s - e / 2, s + e / 2, t0, t1, y0 + (h - tc) / 2, h - tc, brick(t1 - t0, h - tc));
            for (let k = 0; k < n; k++) { const tA = T0 - .02 + k * ancho + .006; caja(a - .05, b + .05, tA, tA + ancho - .012, y0 + h + .0175, .035, teca); }
          }
          choques.push({ r: [x0, z0, x1, z1], y0, y1: y0 + 1 });
          rotulo(ca.nombre, new THREE.Vector3(cx, y0 + h + .4, cz));
          // la pared de atrás: dónde está su cara, y que ninguna planta la atraviese
          const cara = contra === 'x+' ? x1 + sep : contra === 'x-' ? x0 - sep : contra === 'z+' ? z1 + sep : contra === 'z-' ? z0 - sep : 0;
          const haciaPatio = contra?.[1] === '+' ? -1 : 1, enX = contra?.[0] === 'x';
          const lim = (x: number, z: number): [number, number] => {
            if (contra === 'x+') x = Math.min(x, cara - .03); else if (contra === 'x-') x = Math.max(x, cara + .03);
            else if (contra === 'z+') z = Math.min(z, cara - .03); else if (contra === 'z-') z = Math.max(z, cara + .03);
            return [x, z]; };
          const enLim = (x: number, y: number, z: number) => { const [a, b] = lim(x, z); return P(a, y, b); };
          if (ca.cables && contra) { // cables de acero inoxidable en cuadrícula de 50 cm, a 2 cm de la pared
            const fc = cara + haciaPatio * .02, [L0, L1] = enX ? [z0, z1] : [x0, x1], ya = y0 + h + .1, yt = y0 + ca.cables, gris = '#cfd4d8';
            const en = (s: number, y: number) => enX ? P(fc, y, s) : P(s, y, fc);
            for (let s = L0 + .1; s <= L1 - .1 + 1e-6; s += .5) rama(gris, en(s, ya), en(s, yt), .0035);
            for (let y = ya + .2; y <= yt + 1e-6; y += .5) rama(gris, en(L0 + .1, y), en(L1 - .1, y), .0035);
          }
          const yb = y0 + h - .07; // la superficie de la tierra
          for (const pl of ca.plantas ?? []) {
            const [px, pz] = pl.en, r = rnd(Math.round(px * 1000) * 31 + Math.round(pz * 1000) + 7);
            const hoja = (color: string, bx: number, by: number, bz: number, az: number, caida: number, largo: number, ancho: number, giro = 0) => {
              const dx = Math.sin(az) * Math.cos(caida), dy = -Math.sin(caida), dz = Math.cos(az) * Math.cos(caida);
              const [hx, hz] = lim(bx + dx * largo / 2, bz + dz * largo / 2);
              pon(HOJA, color, eul(caida, az, giro), hx, by + dy * largo / 2, hz, ancho / 2, .006, largo / 2);
              return [bx + dx * largo, by + dy * largo, bz + dz * largo] as const;
            };
            const bola = (color: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx) => { const [qx, qz] = lim(x, z); pon(BOLA, color, eul(0, r() * 6.3), qx, y, qz, rx, ry, rz); };
            if (pl.tipo === 'hortensia') { // un arbusto redondo, hojas grandes y cabezas de flores azules y lilas (las de Mar del Plata, en suelo ácido)
              const R = .42, alto = pl.alto ?? .8;
              for (let i = 0; i < 150; i++) { const az = r() * 6.283, d = R * (.15 + .85 * Math.sqrt(r())), y = yb + .05 + (alto - .15) * (1 - (d / R) ** 2 * .8) * (.35 + .65 * r());
                hoja(elige(r, ['#2f5a2a', '#3b6b30', '#2a4f24', '#44733a']), px + Math.sin(az) * d * .75, y, pz + Math.cos(az) * d * .75, az, -.3 + r() * .8, .16 + r() * .07, .1 + r() * .04); }
              const tonos = elige(r, [['#8ea3e3', '#aabaf0', '#7d93da'], ['#a99ee2', '#c1b6ee', '#968ad6'], ['#97b2ea', '#b9cdf4', '#87a2e0']]);
              for (let i = 0; i < 10; i++) { const az = r() * 6.283, d = R * (.2 + .7 * r()), hx = px + Math.sin(az) * d, hz = pz + Math.cos(az) * d, hy = yb + alto - .26 + .14 * (1 - (d / R) ** 2) + r() * .05, rr = .085 + r() * .04;
                bola(tonos[0], hx, hy, hz, rr, rr * .85, rr);
                for (let k = 0; k < 12; k++) { const u = r() * 6.283, w = Math.acos(r() * 1.6 - .6); bola(elige(r, tonos), hx + Math.sin(w) * Math.cos(u) * rr, hy + Math.cos(w) * rr * .85, hz + Math.sin(w) * Math.sin(u) * rr, .028); } }
            } else if (pl.tipo === 'helecho') { // frondas que suben y se arquean hacia afuera
              for (let i = 0; i < 18; i++) { const az = i / 18 * 6.283 + r() * .3, c = elige(r, ['#4e7d2f', '#5d8c37', '#456f29']), L = .22 + r() * .12;
                const p1 = hoja(c, px, yb + .02, pz, az, -.75 - r() * .3, L, .09), p2 = hoja(c, p1[0], p1[1], p1[2], az, .15 + r() * .3, L, .085);
                hoja(c, p2[0], p2[1], p2[2], az, .7 + r() * .3, L * .7, .06); }
            } else if (pl.tipo === 'clivia') { // hojas en cinta, en abanico de dos lados, y una vara con su umbela naranja
              const a0 = r() * 3.14;
              for (let i = 0; i < 14; i++) { const az = a0 + (i % 2) * Math.PI + (r() - .5) * .9, c = elige(r, ['#24461f', '#2c5226']);
                const p1 = hoja(c, px, yb + .02, pz, az, -1.15 - r() * .2, .26, .05); hoja(c, p1[0], p1[1], p1[2], az, -.35 + r() * .5, .24, .048); }
              const top = yb + .5 + r() * .08; rama('#3f6b2a', P(px, yb, pz), P(px, top, pz), .009);
              for (let k = 0; k < 15; k++) { const u = r() * 6.283, d = .03 + r() * .06; bola(elige(r, ['#ff7b24', '#ff9a3c', '#f5651a']), px + Math.cos(u) * d, top + .02 + r() * .05, pz + Math.sin(u) * d, .028, .045, .028); }
            } else if (pl.tipo === 'jazmin' && contra) { // jazmín estrella: tallos que trepan por los cables, un abanico de hojas chicas y flores blancas sobre la pared
              const top = y0 + (ca.cables ?? 2.6), s = enX ? pz : px;
              const a = (pos: number, y: number, off: number) => { const f = cara + haciaPatio * (.025 + off); return enX ? P(f, y, pos) : P(pos, y, f); };
              for (let k = 0; k < 5; k++) { let prev = P(px, yb, pz);
                for (let j = 1; j <= 6; j++) { const t = j / 6, nx = a(s + (k - 2) * .14 * t + (r() - .5) * .1, yb + (top - yb) * t * (.75 + .25 * r()), .005); rama('#5a4330', prev, nx, .008 * (1.2 - t * .6)); prev = nx; } }
              for (let i = 0; i < 1300; i++) { const t = r() ** .7, y = yb + .05 + t * (top - yb), w = .3 + .75 * Math.sqrt(t), q = a(s + (r() * 2 - 1) * w, y, r() * .07), giro = r() * 6.283, L = .065 + r() * .025;
                pon(HOJA, elige(r, ['#23401f', '#2c4d25', '#1d3819']), enX ? eul(giro, 0) : eul(0, 0, giro), q.x, q.y, q.z, enX ? .006 : L / 4, L / 2, enX ? L / 4 : .006); }
              for (let i = 0; i < 260; i++) { const t = r() ** .7, y = yb + .3 + t * (top - yb - .2), w = .25 + .7 * Math.sqrt(t), q = a(s + (r() * 2 - 1) * w, y, .06 + r() * .04); pon(BOLA, '#fbfaf2', eul(0, 0), q.x, q.y, q.z, .014, .014, .014); }
            } else if (pl.tipo === 'limonero') { // tronco, cuatro ramas, una copa de hojas oscuras y limones (la copa se poda del lado de la pared)
              const alto = pl.alto ?? 2.1, cy = yb + alto - .6;
              rama('#6b5a48', P(px, yb, pz), P(px, yb + .9, pz), .045);
              for (let k = 0; k < 4; k++) { const u = k * 1.57 + r() * .4; rama('#6b5a48', P(px, yb + .8, pz), enLim(px + Math.cos(u) * .3, cy - .1, pz + Math.sin(u) * .3), .025); }
              for (let i = 0; i < 420; i++) { const u = r() * 6.283, w = Math.acos(r() * 2 - 1), d = Math.cbrt(r());
                hoja(elige(r, ['#1f3d1a', '#2a4d22', '#335a28']), px + Math.sin(w) * Math.cos(u) * .62 * d, cy + Math.cos(w) * .5 * d, pz + Math.sin(w) * Math.sin(u) * .62 * d, r() * 6.283, (r() - .5) * 1.6, .1 + r() * .03, .05); }
              for (let k = 0; k < 24; k++) { const u = r() * 6.283, w = Math.acos(r() * 1.5 - .7);
                bola(elige(r, ['#f2d22e', '#ead03a', '#f5dc4a']), px + Math.sin(w) * Math.cos(u) * .58, cy + Math.cos(w) * .46, pz + Math.sin(w) * Math.sin(u) * .58, .038, .048, .038); }
            } else if (pl.tipo === 'romero') { // varas leñosas con hojitas finas gris verdosas
              for (let i = 0; i < 40; i++) { const u = r() * 6.283, d = r() * .12, L = .32 + r() * .22, inc = r() * .35;
                const a = P(px + Math.cos(u) * d * .5, yb, pz + Math.sin(u) * d * .5), b = enLim(px + Math.cos(u) * (d + Math.sin(inc) * L), yb + Math.cos(inc) * L, pz + Math.sin(u) * (d + Math.sin(inc) * L));
                rama('#6d5a45', a, b, .005);
                for (let k = 1; k <= 6; k++) { const t = k / 7; hoja(elige(r, ['#5f7253', '#6c7f5f', '#536648']), a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, r() * 6.283, -1.1 + r() * .6, .05, .012); } }
            } else if (pl.tipo === 'platanera') { // platanera (Musa): un pseudotallo, dos hijuelos y grandes hojas en pala que se arquean y caen
              const alto = pl.alto ?? 1.35, verdes = ['#4f8a32', '#5c9a3a', '#477d2c', '#68a544'];
              const tallos: [number, number, number, number][] = [[px, pz, alto, .075], [px + .14, pz + .05, alto * .45, .04], [px - .1, pz + .12, alto * .3, .03]];
              for (const [tx, tz, ta, tr] of tallos) {
                rama('#7d8f4c', P(tx, yb, tz), P(tx, yb + ta, tz), tr);
                const n = ta > 1 ? 10 : 4, L = ta > 1 ? 2.3 : 1.0;
                for (let i = 0; i < n; i++) { const az = i * 2.4 + r() * .5, c = elige(r, verdes), w = L * .26, g = (r() - .5) * 1.2;
                  const p0 = hoja(c, tx, yb + ta - .05, tz, az, -1.0 + r() * .2, L * .12, .05);        // el pecíolo, casi vertical
                  const p1 = hoja(c, p0[0], p0[1], p0[2], az, -.4 + r() * .3, L * .3, w * .85, g);       // la pala, ancha, que sube, se arquea y cae
                  const p2 = hoja(c, p1[0], p1[1], p1[2], az, .1 + r() * .25, L * .3, w, g);
                  const p3 = hoja(c, p2[0], p2[1], p2[2], az, .55 + r() * .3, L * .25, w * .85, g);
                  hoja(c, p3[0], p3[1], p3[2], az, 1.0 + r() * .3, L * .14, w * .5, g); }
              }
            } else if (pl.tipo === 'monstera') { // costilla de Adán: pecíolos que salen de la maceta y hojas grandes, anchas y caídas
              for (let i = 0; i < 13; i++) { const az = r() * 6.283, L = .45 + r() * .4, inc = .25 + r() * .5;
                const tope = P(px + Math.sin(az) * Math.sin(inc) * L, yb + Math.cos(inc) * L, pz + Math.cos(az) * Math.sin(inc) * L);
                rama('#3f6b2a', P(px, yb, pz), tope, .009);
                hoja(elige(r, ['#2d5a2a', '#346531', '#25502a']), tope.x, tope.y, tope.z, az, .35 + r() * .35, .42 + r() * .12, .4 + r() * .1); }
            } else if (pl.tipo === 'lavanda') { // un montículo gris verdoso y espigas violetas
              for (let i = 0; i < 40; i++) { const az = r() * 6.283; hoja(elige(r, ['#8a9a7c', '#7d8e70']), px + Math.cos(az) * .05, yb + .04, pz + Math.sin(az) * .05, az, -.6 + r() * .5, .14, .02); }
              for (let i = 0; i < 46; i++) { const u = r() * 6.283, d = .03 + r() * .14, L = .42 + r() * .16, top = enLim(px + Math.cos(u) * d * 1.6, yb + L, pz + Math.sin(u) * d * 1.6);
                rama('#8a9a7c', P(px + Math.cos(u) * d * .4, yb, pz + Math.sin(u) * d * .4), top, .0035);
                pon(BOLA, elige(r, ['#8064b5', '#9476c8', '#6f58a6']), eul(0, 0), top.x, top.y + .03, top.z, .014, .045, .014); }
            }
          }
        }
        const hojasMat = new THREE.MeshStandardMaterial({ roughness: .75, side: THREE.DoubleSide });
        for (const [geo, { ms, cs }] of insts) {
          const im = new THREE.InstancedMesh(geo, hojasMat, ms.length);
          ms.forEach((mm, i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cs[i]); });
          im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); mundo.add(im);
        }
      }
    }

    for (const pl of placas) { // placas de forma libre: el piso arriba (la textura en coordenadas del mundo) y el canto de la losa
      const t = texs[pl.piso] ??= (PISOS[pl.piso] ?? PISOS.ceramica)();
      const forma = new THREE.Shape(pl.puntos.map(([x, z]) => new THREE.Vector2(x, -z)));
      const tex = t.tex.clone(); tex.needsUpdate = true; tex.repeat.set(1 / t.lado, 1 / t.lado);
      const piso = new THREE.Mesh(new THREE.ShapeGeometry(forma).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: .8 }));
      piso.position.y = pl.nivel + .002; piso.receiveShadow = true; mundo.add(piso); pisos.push(piso);
      const e = pl.grosor ?? .2, canto = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: e, bevelEnabled: false }).rotateX(-Math.PI / 2), losaMat);
      canto.position.y = pl.nivel - e; canto.castShadow = canto.receiveShadow = true; mundo.add(canto);
    }
    for (const c of propuesta?.cajas ?? []) { // vigas y piezas de hierro, de esquina a esquina
      const [x0, y0, z0] = c.de, [x1, y1, z1] = c.a;
      const g = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), hierro);
      g.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.castShadow = g.receiveShadow = true; mundo.add(g);
    }

    if (plano.desague) desague(plano.desague); // lo que ya existe
    if (propuesta?.desague) desague(propuesta.desague);

    // etiquetas de la vista plano: nombre, medidas y superficie
    for (const a of ambientes) {
      if (a.enPlano === false) continue;
      const sup = a.rects.reduce((s, rc) => s + area(rc), 0);
      const mayor = a.rects.reduce((p, q) => area(q) > area(p) ? q : p);
      const div = document.createElement('div'); div.className = 'amb' + (a.exterior ? ' ext' : '') + (a.nivel ? ' alto' : '');
      const medidas = a.rects.length === 1 ? `${m(mayor[2] - mayor[0])} × ${m(mayor[3] - mayor[1])}<br>` : '';
      div.innerHTML = `<b></b><span>${medidas}${m2(sup)} m²</span>`; div.querySelector('b')!.textContent = a.nombre;
      const o = new CSS2DObject(div); o.position.set((mayor[0] + mayor[2]) / 2, (a.nivel ?? 0) + .05, (mayor[1] + mayor[3]) / 2); mundo.add(o); marcas.push(o);
      o.visible = vista === 'plano';
    }
    for (const t of techos) t.visible = vista === 'caminar';
    for (const o of soloPlano) o.visible = vista === 'plano';
    for (const g of gotas) g.malla.visible = lloviendo;
  }

  // ---------- el desagüe: canaletas, babetas, rejillas, embudos, caños, bocas, gárgolas y el camino del agua ----------
  const v3 = (p: P3) => new THREE.Vector3(p[0], p[1], p[2]);
  function rotulo(texto: string | undefined, en: THREE.Vector3) {
    if (!texto) return;
    const div = document.createElement('div'); div.className = 'det'; div.textContent = texto;
    const o = new CSS2DObject(div); o.position.copy(en); o.visible = vista === 'plano'; mundo.add(o); marcas.push(o);
  }
  let rejillaTex: THREE.CanvasTexture | null = null;
  const rejilla = () => { // barrotes de una rejilla, para pintarlos en un plano
    if (rejillaTex) return rejillaTex;
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d')!;
    g.fillStyle = '#111214'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#8c9097'; for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 64, 7);
    rejillaTex = new THREE.CanvasTexture(c); rejillaTex.wrapS = rejillaTex.wrapT = THREE.RepeatWrapping; rejillaTex.colorSpace = THREE.SRGBColorSpace;
    return rejillaTex;
  };
  function desague(d: Desague) {
    const galva = new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: .35, metalness: .7, side: THREE.DoubleSide });
    const pvc = new THREE.MeshStandardMaterial({ color: '#9ba1a8', roughness: .5 });
    const oscuro = new THREE.MeshStandardMaterial({ color: '#1c1d20', roughness: .8 });
    const largo = (de: THREE.Vector3, a: THREE.Vector3, hechos: (g: THREE.Group, L: number) => void) => { // un grupo de `de` a `a`, su z a lo largo
      const g = new THREE.Group(); g.position.copy(de); g.lookAt(a); hechos(g, de.distanceTo(a)); mundo.add(g);
      g.traverse(o => { o.castShadow = o.receiveShadow = true; });
    };
    for (const c of d.canaletas ?? []) { // en U, de chapa: fondo, dos lados y las tapas de las puntas
      const de = v3(c.de), a = v3(c.a), w = c.ancho, h = c.hondo;
      largo(de, a, (g, L) => {
        const caja = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), galva); m.position.set(x, y, z); g.add(m); };
        caja(w, .004, L, 0, 0, L / 2); caja(.004, h, L, -w / 2, h / 2, L / 2); caja(.004, h, L, w / 2, h / 2, L / 2);
        caja(w, h, .004, 0, h / 2, 0); caja(w, h, .004, 0, h / 2, L);
        for (const x of [-w / 2, w / 2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, L, 6), galva); r.rotation.x = Math.PI / 2; r.position.set(x, h, L / 2); g.add(r); } // bordes enrollados
      });
      rotulo(c.nombre, de.clone().lerp(a, .5).add(new THREE.Vector3(0, .3, 0)));
    }
    for (const b of d.babetas ?? []) { // chapa que sube por la pared y tapa la unión
      const de = v3(b.de), a = v3(b.a);
      largo(de, new THREE.Vector3(a.x, de.y, a.z), (g, L) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.004, b.alto, L), galva); m.position.set(0, b.alto / 2, L / 2); g.add(m); });
      rotulo(b.nombre, de.clone().lerp(a, .3).add(new THREE.Vector3(0, b.alto + .2, 0)));
    }
    for (const r of d.rejillas ?? []) { // canal en el piso con su rejilla
      const de = v3(r.de), a = v3(r.a);
      largo(de, a, (g, L) => {
        const t = rejilla().clone(); t.needsUpdate = true; t.repeat.set(1, L / .06);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(r.ancho, L), new THREE.MeshStandardMaterial({ map: t, roughness: .5, metalness: .5 }));
        m.rotation.x = -Math.PI / 2; m.position.set(0, .002, L / 2); g.add(m);
      });
      rotulo(r.nombre, de.clone().lerp(a, .5).add(new THREE.Vector3(0, .25, 0)));
    }
    for (const e of d.embudos ?? []) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(.075, 20), oscuro); m.rotation.x = -Math.PI / 2; m.position.copy(v3(e.en)).add(new THREE.Vector3(0, .004, 0)); mundo.add(m);
      const r = new THREE.Mesh(new THREE.TorusGeometry(.08, .012, 6, 20), galva); r.rotation.x = -Math.PI / 2; r.position.copy(m.position); mundo.add(r);
      rotulo(e.nombre, v3(e.en).add(new THREE.Vector3(0, .45, 0)));
    }
    for (const c of d['caños'] ?? []) { // por tramos rectos, con un codo en cada quiebre
      const ps = c.puntos.map(v3), r = (c.diametro ?? .11) / 2, camino = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < ps.length; i++) camino.add(new THREE.LineCurve3(ps[i - 1], ps[i]));
      const tubo = new THREE.Mesh(new THREE.TubeGeometry(camino, ps.length * 12, r, 12, false), pvc); tubo.castShadow = tubo.receiveShadow = true; mundo.add(tubo);
      for (const q of ps.slice(1, -1)) { const k = new THREE.Mesh(new THREE.SphereGeometry(r * 1.12, 12, 8), pvc); k.position.copy(q); mundo.add(k); }
      for (let i = 1; i < ps.length; i++) { // los tramos que bajan hasta el cuerpo, no se atraviesan
        const p0 = ps[i - 1], p1 = ps[i];
        if (Math.min(p0.y, p1.y) < 1.8) choques.push({ r: [Math.min(p0.x, p1.x) - r, Math.min(p0.z, p1.z) - r, Math.max(p0.x, p1.x) + r, Math.max(p0.z, p1.z) + r], y0: Math.min(p0.y, p1.y), y1: Math.max(p0.y, p1.y) });
      }
      let k = 1; for (let i = 2; i < ps.length; i++) if (Math.abs(ps[i].y - ps[i - 1].y) > Math.abs(ps[k].y - ps[k - 1].y)) k = i; // la bajada
      rotulo(c.nombre, ps[k - 1].clone().lerp(ps[k], .5));
    }
    for (const b of d.bocas ?? []) {
      const t = rejilla().clone(); t.needsUpdate = true; t.repeat.set(1, 5 * (b.lado ?? .32) / .32);
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.lado ?? .32, .015, b.lado ?? .32), new THREE.MeshStandardMaterial({ map: t, roughness: .5, metalness: .5 })); let piso = 0; // en un patio hundido, la rejilla está en su piso
      for (const am of ambientes) if (enPlantaBaja(am) && am.rects.some(rc => b.en[0] >= rc[0] && b.en[0] <= rc[2] && b.en[1] >= rc[1] && b.en[1] <= rc[3])) piso = am.nivel!;
      m.position.set(b.en[0], piso + .008, b.en[1]); m.receiveShadow = true; mundo.add(m);
      rotulo(b.nombre, new THREE.Vector3(b.en[0], .3, b.en[1]));
    }
    for (const g of d.gargolas ?? []) {
      const de = v3(g.en), a = de.clone().add(new THREE.Vector3(g.dir[0] * .22, -.02, g.dir[1] * .22));
      largo(de.clone().sub(new THREE.Vector3(g.dir[0] * .1, 0, g.dir[1] * .1)), a, (gr, L) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, L, 10, 1, true), galva); m.rotation.x = Math.PI / 2; m.position.z = L / 2; gr.add(m); });
      rotulo(g.nombre, a.clone().add(new THREE.Vector3(0, .35, 0)));
    }
    // el camino del agua: flechas en el plano (punteadas bajo el piso) y gotas que lo recorren cuando llueve
    const azul = new THREE.LineBasicMaterial({ color: '#38bdf8', depthTest: false, transparent: true });
    const punteado = new THREE.LineDashedMaterial({ color: '#38bdf8', dashSize: .25, gapSize: .15, depthTest: false, transparent: true });
    const punta = new THREE.MeshBasicMaterial({ color: '#38bdf8', depthTest: false, transparent: true });
    for (const r of d.recorridos ?? []) {
      const ps = r.puntos.map(v3), enPlano = ps.map(q => new THREE.Vector3(q.x, Math.max(q.y, 0) + .06, q.z));
      for (let i = 1; i < ps.length; i++) {
        const bajo = ps[i - 1].y < 0 && ps[i].y < 0;
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([enPlano[i - 1], enPlano[i]]), bajo ? punteado : azul);
        if (bajo) l.computeLineDistances();
        l.renderOrder = 30; mundo.add(l); soloPlano.push(l);
        const dir = enPlano[i].clone().sub(enPlano[i - 1]);
        if (dir.length() > .5) {
          const c = new THREE.Mesh(new THREE.ConeGeometry(.09, .25, 10), punta);
          c.position.copy(enPlano[i - 1]).lerp(enPlano[i], .55); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
          c.renderOrder = 31; mundo.add(c); soloPlano.push(c);
        }
      }
      if (r.nombre) { const fin = enPlano.at(-1)!; rotulo(r.nombre, fin.clone().add(new THREE.Vector3(0, .1, 0))); }
      // gotas: más rápidas al caer por un caño que al correr por una superficie
      const tiempos = [0];
      for (let i = 1; i < ps.length; i++) { const dl = ps[i].distanceTo(ps[i - 1]), cae = Math.abs(ps[i].y - ps[i - 1].y) / (dl || 1) > .7; tiempos.push(tiempos[i - 1] + dl / (cae ? 3.2 : .9)); }
      const total = tiempos.at(-1)!, n = Math.max(6, Math.ceil(total * 7));
      const malla = new THREE.InstancedMesh(new THREE.SphereGeometry(.03, 8, 6), new THREE.MeshBasicMaterial({ color: '#8fd3ff' }), n);
      malla.frustumCulled = false; malla.visible = lloviendo; mundo.add(malla);
      gotas.push({ malla, puntos: ps, tiempos, total });
    }
  }

  // ---------- la lluvia: gotas que caen hasta el primer techo o piso, y el agua siguiendo los recorridos ----------
  let lloviendo = false;
  const N_LLUVIA = 2200, lluviaPos = new Float32Array(N_LLUVIA * 6), lluviaXYZ = new Float32Array(N_LLUVIA * 3);
  const lluvia = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#d6e4f0', transparent: true, opacity: .45 }));
  lluvia.geometry.setAttribute('position', new THREE.BufferAttribute(lluviaPos, 3)); lluvia.frustumCulled = false; lluvia.visible = false; scene.add(lluvia);
  const techoEn = (x: number, z: number) => { // la primera superficie que encuentra una gota
    let h = sueloEn(x, z);
    for (const a of ambientes) for (const rc of a.rects) {
      if (x < rc[0] || x > rc[2] || z < rc[1] || z > rc[3]) continue;
      if (a.nivel) h = Math.max(h, a.nivel + caidaEn(a.pendiente, rc, x, z));
      if (a.techo !== 'ninguno') h = Math.max(h, (a.nivel ?? 0) + (a.techoAlto ?? H) + (a.techo === 'losa' ? .2 : a.techo === 'tejas' ? .2 + caidaEn(a.techoPendiente, rc, x, z) : .03 + caidaEn(a.techoPendiente, rc, x, z)));
    }
    return h;
  };
  const nuevaGota = (i: number, arriba: boolean) => {
    lluviaXYZ[i * 3] = X0 - 1 + Math.random() * (X1 - X0 + 2); lluviaXYZ[i * 3 + 2] = Z0 - 1 + Math.random() * (Z1 - Z0 + 2);
    lluviaXYZ[i * 3 + 1] = arriba ? 9 + Math.random() * 3 : techoEn(lluviaXYZ[i * 3], lluviaXYZ[i * 3 + 2]) + Math.random() * 11;
  };
  for (let i = 0; i < N_LLUVIA; i++) nuevaGota(i, false);
  function llover(dt: number, t: number) {
    for (let i = 0; i < N_LLUVIA; i++) {
      lluviaXYZ[i * 3 + 1] -= 9 * dt;
      if (lluviaXYZ[i * 3 + 1] < techoEn(lluviaXYZ[i * 3], lluviaXYZ[i * 3 + 2])) nuevaGota(i, true);
      const x = lluviaXYZ[i * 3], y = lluviaXYZ[i * 3 + 1], z = lluviaXYZ[i * 3 + 2];
      lluviaPos.set([x, y + .32, z, x, y, z], i * 6);
    }
    lluvia.geometry.getAttribute('position').needsUpdate = true;
    const m = new THREE.Matrix4(), q = new THREE.Vector3();
    for (const g of gotas) {
      const n = g.malla.count;
      for (let k = 0; k < n; k++) {
        const tt = (t + k / n * g.total) % g.total;
        let i = 1; while (i < g.tiempos.length - 1 && g.tiempos[i] < tt) i++;
        const f = (tt - g.tiempos[i - 1]) / (g.tiempos[i] - g.tiempos[i - 1] || 1);
        q.copy(g.puntos[i - 1]).lerp(g.puntos[i], f); m.makeTranslation(q.x, q.y + .02, q.z); g.malla.setMatrixAt(k, m);
      }
      g.malla.instanceMatrix.needsUpdate = true;
    }
  }
  function ponerLluvia(si: boolean) {
    lloviendo = si; lluvia.visible = si;
    for (const g of gotas) g.malla.visible = si;
    (scene.background as THREE.Color).set(si ? '#8f9aa5' : '#b9cfe2');
    sol.intensity = si ? .55 : 2.6; cielo.intensity = si ? .8 : 1.1;
  }

  // ---------- caminar ----------
  const yo = { x: plano.inicio.x, z: plano.inicio.z, y: 0, ojo: 0, yaw: plano.inicio.mira * Math.PI / 180, pitch: 0 };
  const teclas = new Set<string>();
  const stick = { x: 0, y: 0 };
  let vista: 'caminar' | 'plano' = 'caminar';

  // a qué alturas se puede estar parado en un punto: el suelo, terrazas, peldaños, descansos
  function sueloEn(x: number, z: number) { // la altura del piso en planta baja: 0, o la de un patio con desnivel (un escalón arriba o abajo)
    for (const a of ambientes) if (enPlantaBaja(a)) for (const rc of a.rects) if (x >= rc[0] && x <= rc[2] && z >= rc[1] && z <= rc[3]) return a.nivel!;
    return 0;
  }
  const alturas = (x: number, z: number) => {
    const hs: number[] = [];
    let enEscalera = false;
    for (const c of caracoles) {
      const dx = x - c.centro[0], dz = z - c.centro[1], d = Math.hypot(dx, dz);
      if (d > c.radio) continue;
      enEscalera = true;
      if (d < .14) continue; // la columna
      const ang = Math.atan2(dz, dx) * 180 / Math.PI;
      for (const p of peldanosDe(c)) if (enSector(ang, p.a0, p.a1)) hs.push(p.y);
    }
    for (const pl of placas) if (dentro(pl.puntos, x, z)) hs.push(pl.nivel);
    for (const p of pisadas) if (x >= p.r[0] && x <= p.r[2] && z >= p.r[1] && z <= p.r[3]) { hs.push(p.y); enEscalera = true; } // sobre la escalera recta no hay suelo abajo
    if (!enEscalera && sueloEn(x, z) === 0) hs.push(0);
    for (const a of ambientes) if (a.nivel && a.piso !== 'hueco' && !(enEscalera && enPlantaBaja(a))) for (const rc of a.rects) if (x >= rc[0] && x <= rc[2] && z >= rc[1] && z <= rc[3]) hs.push(a.nivel + caidaEn(a.pendiente, rc, x, z)); // bajo la caracol no se camina
    for (const d of descansos) if (x >= d.r[0] && x <= d.r[2] && z >= d.r[1] && z <= d.r[3]) hs.push(d.y);
    return hs;
  };
  const pisoEn = (x: number, z: number, desde: number) => {
    let mejor: number | null = null;
    for (const h of alturas(x, z)) if (Math.abs(h - desde) <= ESCALON && (mejor === null || Math.abs(h - desde) < Math.abs(mejor - desde))) mejor = h;
    return mejor;
  };
  const lugarEn = (x: number, z: number, y: number): Lugar | null => {
    if (caracoles.some(c => Math.hypot(x - c.centro[0], z - c.centro[1]) <= c.radio) || descansos.some(d => x >= d.r[0] && x <= d.r[2] && z >= d.r[1] && z <= d.r[3]))
      return { id: 'caracol', nombre: 'Escalera caracol' };
    const pla = placas.find(pl => dentro(pl.puntos, x, z) && Math.abs(pl.nivel - y) < .5);
    if (pla) return { id: 'placa', nombre: pla.nombre };
    const pi = pisadas.find(p => x >= p.r[0] && x <= p.r[2] && z >= p.r[1] && z <= p.r[3] && Math.abs(p.y - y) < .5);
    if (pi) return { id: 'escalera', nombre: pi.nombre };
    return ambientes.filter(a => Math.abs((a.nivel ?? 0) - y) < 1.2 && a.rects.some(rc => x >= rc[0] && x <= rc[2] && z >= rc[1] && z <= rc[3]))[0] ?? null;
  };
  const empujar = () => { // círculo contra rectángulos, sólo lo que está a la altura del cuerpo
    for (let k = 0; k < 3; k++) for (const { r: rc, y0, y1 } of choques) {
      if (y1 <= yo.y + ESCALON || y0 >= yo.y + 1.8) continue;
      const cx = Math.max(rc[0], Math.min(yo.x, rc[2])), cz = Math.max(rc[1], Math.min(yo.z, rc[3]));
      const dx = yo.x - cx, dz = yo.z - cz, d = Math.hypot(dx, dz);
      if (d < RADIO) {
        if (d > 1e-6) { yo.x = cx + dx / d * RADIO; yo.z = cz + dz / d * RADIO; }
        else {
          const op = [yo.x - rc[0], rc[2] - yo.x, yo.z - rc[1], rc[3] - yo.z], i = op.indexOf(Math.min(...op));
          if (i === 0) yo.x = rc[0] - RADIO; else if (i === 1) yo.x = rc[2] + RADIO; else if (i === 2) yo.z = rc[1] - RADIO; else yo.z = rc[3] + RADIO;
        }
      }
    }
  };
  // En la caracol se camina como en un juego (Eze, 2026-12-07: caminando derecho no subía): sobre los escalones lo que
  // empujás se vuelve avance por la espiral (adelante sube, atrás baja, la vista gira con ella); y al pie, empujar
  // contra la escalera te lleva rodeándola hasta el primer escalón.
  const caracolEn = (x: number, z: number, holgura = 0) => caracoles.find(c => Math.hypot(x - c.centro[0], z - c.centro[1]) <= c.radio + holgura);
  const enEspiral = (dx: number, dz: number, desdeDescanso = false) => {
    const c = caracolEn(yo.x, yo.z), b = c?.base ?? 0, h = c ? (c.alto - b) / c.peldanos : 0;
    if (!c || yo.y < b + h - .01 || (yo.y > c.alto - .01 && !desdeDescanso)) return false; // del primer escalón al último
    const ox = yo.x - c.centro[0], oz = yo.z - c.centro[1], r = Math.max(.3, Math.hypot(ox, oz)), th = Math.atan2(oz, ox);
    const n = Math.hypot(dx, dz);
    const s = dx * Math.sin(th) - dz * Math.cos(th); // la parte que va hacia arriba por la espiral (ángulo decreciente)
    const adelante = -Math.sin(yo.yaw) * dx - Math.cos(yo.yaw) * dz > 0; // empuja hacia donde mira
    // en el descanso sólo se puede bajar; si no, manda el sentido de lo que empuja (de frente a la columna, subir)
    const prefiere = desdeDescanso ? false : Math.abs(s) > n * .3 ? s > 0 : adelante;
    // con «adelante» se avanza hacia donde se pueda (llegando en diagonal al primer escalón, por ejemplo); con «atrás»,
    // si no hay escalón, se sale caminando normal
    const primero = yo.y < b + h + .01;
    if (primero && !prefiere) { // en el primer escalón, bajando: bajarse hacia afuera, al patio
      const nx = c.centro[0] + Math.cos(th) * (r + n * 1.5), nz = c.centro[1] + Math.sin(th) * (r + n * 1.5), hh = pisoEn(nx, nz, yo.y);
      if (hh !== null) { yo.x = nx; yo.z = nz; yo.y = hh; return true; }
      return false;
    }
    for (const sube of adelante ? [prefiere, !prefiere] : [prefiere]) {
      const r2 = r + (.5 - r) * .15, th2 = th - (sube ? n : -n) / r2;
      const nx = c.centro[0] + Math.cos(th2) * r2, nz = c.centro[1] + Math.sin(th2) * r2;
      const hh = pisoEn(nx, nz, yo.y);
      if (hh === null || Math.hypot(nx - c.centro[0], nz - c.centro[1]) > c.radio) continue;
      yo.x = nx; yo.z = nz; yo.y = hh;
      if (adelante) { // la vista se va poniendo de frente al camino
        const meta = sube ? -th2 : Math.PI - th2, d = Math.atan2(Math.sin(meta - yo.yaw), Math.cos(meta - yo.yaw));
        yo.yaw += d * .08;
      } else yo.yaw += (sube ? n : -n) / r2; // marcha atrás: la vista gira con la escalera
      return true;
    }
    return false;
  };
  const alPie = (dx: number, dz: number) => { // en el suelo, empujando contra una caracol: rodearla hacia su primer escalón
    const c = caracolEn(yo.x, yo.z, RADIO + .25);
    if (!c || yo.y > (c.base ?? 0) + .01) return false;
    const ox = yo.x - c.centro[0], oz = yo.z - c.centro[1], d = Math.hypot(ox, oz), n = Math.hypot(dx, dz);
    if (-(dx * ox + dz * oz) / (d * n) < .3) return false; // no va hacia la escalera: caminar normal
    const p0 = peldanosDe(c)[0], entrada = (p0.a0 + p0.a1) / 2 * Math.PI / 180, th = Math.atan2(oz, ox);
    const dif = Math.atan2(Math.sin(entrada - th), Math.cos(entrada - th));
    let nx: number, nz: number;
    if (Math.abs(dif) < .15) { nx = yo.x - ox / d * n; nz = yo.z - oz / d * n; } // frente a la entrada: hacia la columna
    else {
      const r = Math.max(c.radio + RADIO * .5, d), gira = Math.sign(dif) * Math.min(Math.abs(dif), n / r), th2 = th + gira;
      nx = c.centro[0] + Math.cos(th2) * r; nz = c.centro[1] + Math.sin(th2) * r;
      yo.yaw -= gira; // la vista gira con vos, sin dejar de mirar la escalera
    }
    const h = pisoEn(nx, nz, yo.y);
    if (h === null) return true;
    const px = yo.x, pz = yo.z, py = yo.y;
    yo.x = nx; yo.z = nz; yo.y = h; empujar();
    if (Math.hypot(yo.x - nx, yo.z - nz) > .05 || pisoEn(yo.x, yo.z, yo.y) === null) { yo.x = px; yo.z = pz; yo.y = py; } // una pared en el camino
    return true;
  };
  const mover = (dx: number, dz: number) => { // sólo a donde haya piso a un paso de altura; si no, desliza por un eje
    if (enEspiral(dx, dz)) { empujar(); return; }
    if (alPie(dx, dz)) return;
    let movido = false;
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      if (Math.hypot(mx, mz) < 1e-5) continue;
      const h = pisoEn(yo.x + mx, yo.z + mz, yo.y);
      if (h !== null) { yo.x += mx; yo.z += mz; yo.y = h; movido = true; break; }
    }
    if (!movido && enEspiral(dx, dz, true)) { empujar(); return; } // en el descanso, contra la columna: bajar
    const px = yo.x, pz = yo.z;
    empujar();
    if (pisoEn(yo.x, yo.z, yo.y) === null) { yo.x = px; yo.z = pz; }
  };

  if (opts?.maqueta) { // la maqueta: la casa como está, sin techos (como la vista plano), sin rótulos ni líneas del plano
    construir();
    for (const t of techos) t.visible = false;
    for (const o of soloPlano) o.visible = false;
    for (const o of marcas) o.removeFromParent();
    // fundida: una malla por material (y por juego de atributos) con todo lo visible, para que en el universo cueste
    // pocas llamadas de dibujo (eran ~450 piezas); las instanciadas quedan como están
    mundo.updateMatrixWorld(true);
    const grupos = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>(), fundida = new THREE.Group(), sueltas: THREE.Object3D[] = [];
    const visible = (o: THREE.Object3D) => { for (let p: THREE.Object3D | null = o; p && p !== mundo; p = p.parent) if (!p.visible) return false; return true; };
    mundo.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !visible(m)) return;
      if ((m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) { sueltas.push(m); return; }
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
      const clave = m.material.uuid + '|' + Object.keys(g.attributes).sort().join(',');
      let e = grupos.get(clave); if (!e) grupos.set(clave, e = { mat: m.material, geos: [] });
      e.geos.push(g);
    });
    for (const { mat, geos } of grupos.values()) { const g = mergeGeometries(geos, false); if (g) fundida.add(new THREE.Mesh(g, mat)); geos.forEach(x => x.dispose()); }
    for (const m of sueltas) { m.matrixWorld.decompose(m.position, m.quaternion, m.scale); fundida.add(m); }
    opts.salida = { grupo: fundida, centro: centro.clone(), tam, largo: Math.max(X1 - X0, Z1 - Z0) };
    return null as never;
  }
  const orbita = new OrbitControls(camera, renderer.domElement);
  orbita.enabled = false; orbita.maxPolarAngle = Math.PI * .47; orbita.enableDamping = true;

  let ultimo = '';
  const avisar = () => { const a = lugarEn(yo.x, yo.z, yo.y); if ((a?.id ?? '') !== ultimo) { ultimo = a?.id ?? ''; ui.onAmbiente(a); } };

  function ponerVista(v: 'caminar' | 'plano') {
    vista = v;
    for (const t of techos) t.visible = v === 'caminar';
    for (const o of marcas) o.visible = v === 'plano';
    for (const o of soloPlano) o.visible = v === 'plano';
    ui.etiquetas.style.display = v === 'plano' ? '' : 'none';
    if (v === 'plano') {
      if (document.pointerLockElement) document.exitPointerLock();
      // casi cenital, con lo de arriba del dibujo arriba, encuadrando la casa entera
      const fy = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), d = Math.max((Z1 - Z0) / 2, (X1 - X0) / 2 / camera.aspect) / fy * 1.12;
      orbita.target.copy(centro);
      camera.position.set(centro.x, d, centro.z + d * .12);
      orbita.enabled = true; orbita.update();
    } else {
      orbita.enabled = false;
    }
    ui.onVista(v);
  }

  // mirar: con el ratón bloqueado, o arrastrando; en táctil la mitad izquierda es el stick y la derecha mira
  const el = renderer.domElement;
  let arrastre: { id: number; x: number; y: number; stick: boolean; movido: number } | null = null;
  const mirar = (dx: number, dy: number, k: number) => { yo.yaw -= dx * k; yo.pitch = Math.max(-1.3, Math.min(1.3, yo.pitch - dy * k)); };
  el.addEventListener('pointerdown', e => {
    if (vista === 'plano') { arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY, stick: false, movido: 0 }; return; }
    if (e.pointerType === 'mouse' && !document.pointerLockElement) { el.requestPointerLock?.(); }
    arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY, stick: e.pointerType === 'touch' && e.clientX < innerWidth / 2, movido: 0 };
  });
  addEventListener('pointermove', e => {
    if (document.pointerLockElement === el) { mirar(e.movementX, e.movementY, .0022); return; }
    if (!arrastre || arrastre.id !== e.pointerId) return;
    const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
    arrastre.movido = Math.max(arrastre.movido, Math.hypot(dx, dy));
    if (vista === 'plano') return;
    if (arrastre.stick) { const d = Math.hypot(dx, dy), k = Math.min(1, d / 60) / (d || 1); stick.x = dx * k; stick.y = dy * k; }
    else { mirar(dx, dy, .005); arrastre.x = e.clientX; arrastre.y = e.clientY; }
  });
  const soltar = (e: PointerEvent) => {
    if (!arrastre || arrastre.id !== e.pointerId) return;
    if (vista === 'plano' && arrastre.movido < 5) { // clic en el suelo: caminar desde ahí
      const ray = new THREE.Raycaster(), p = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(p, camera);
      const hit = ray.intersectObjects(pisos).find(h => h.object.visible);
      if (hit) { yo.x = hit.point.x; yo.z = hit.point.z; yo.y = yo.ojo = Math.max(0, Math.round(hit.point.y * 100) / 100); empujar(); avisar(); ponerVista('caminar'); }
    }
    if (arrastre.stick) { stick.x = stick.y = 0; }
    arrastre = null;
  };
  addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
  document.addEventListener('pointerlockchange', () => ui.onBloqueo(document.pointerLockElement === el));

  addEventListener('keydown', e => {
    if ((e.target as HTMLElement).closest?.('input, textarea, select')) return;
    if (e.code === 'KeyV') { ponerVista(vista === 'caminar' ? 'plano' : 'caminar'); return; }
    teclas.add(e.code);
  });
  addEventListener('keyup', e => teclas.delete(e.code));
  addEventListener('blur', () => teclas.clear());

  const tamaño = () => {
    renderer.setSize(innerWidth, innerHeight, false); etiquetas.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  };
  addEventListener('resize', tamaño); tamaño();

  let antes = performance.now();
  renderer.setAnimationLoop(ahora => {
    const dt = Math.min(.05, (ahora - antes) / 1000); antes = ahora;
    if (vista === 'caminar') {
      let f = 0, l = 0;
      if (teclas.has('KeyW') || teclas.has('ArrowUp')) f++;
      if (teclas.has('KeyS') || teclas.has('ArrowDown')) f--;
      if (teclas.has('KeyD')) l++;
      if (teclas.has('KeyA')) l--;
      if (teclas.has('ArrowLeft')) yo.yaw += 1.8 * dt;
      if (teclas.has('ArrowRight')) yo.yaw -= 1.8 * dt;
      f -= stick.y; l += stick.x;
      const n = Math.hypot(f, l);
      if (n > 1) { f /= n; l /= n; }
      if (n > .01) {
        const v = (teclas.has('ShiftLeft') || teclas.has('ShiftRight') ? CORRE : PASO) * dt;
        const sx = -Math.sin(yo.yaw), sz = -Math.cos(yo.yaw); // hacia donde miro
        mover((sx * f - sz * l) * v, (sz * f + sx * l) * v);
        avisar();
      }
      yo.ojo += (yo.y - yo.ojo) * Math.min(1, dt * 10); // los escalones se suben suave
      camera.position.set(yo.x, yo.ojo + OJOS, yo.z); camera.rotation.set(yo.pitch, yo.yaw, 0);
    } else orbita.update();
    if (lloviendo) llover(dt, ahora / 1000);
    renderer.render(scene, camera);
    if (vista === 'plano') { // los rótulos del desagüe, sólo al acercarse (de lejos se amontonan)
      for (const o of marcas) if (o.element.classList.contains('det')) o.visible = camera.position.distanceTo(o.position) < 11;
      etiquetas.render(scene, camera);
    }
  });

  construir(); ponerVista('caminar'); avisar();

  const superficie = (a: Ambiente) => a.rects.reduce((s, rc) => s + area(rc), 0);
  return {
    plano,
    vista: () => vista,
    ponerVista,
    ambientes: () => ambientes,
    propuestas: plano.propuestas ?? [],
    propuesta: () => propuesta,
    elegidas: () => elegidas,
    lluvia: () => lloviendo,
    ponerLluvia,
    // varias a la vez: se suman en el orden del plano; lo que una quita sale también de las anteriores; una caracol con el
    // mismo centro y un ambiente con el mismo id reemplazan al anterior
    ponerPropuesta(ids: string[] | string | null) {
      const todas = plano.propuestas ?? [], quiero = new Set<string>(), sumar = (id: string) => { if (quiero.has(id)) return; quiero.add(id); for (const r of todas.find(p => p.id === id)?.requiere ?? []) sumar(r); };
      for (const id of ids === null ? [] : typeof ids === 'string' ? [ids] : ids) if (todas.some(p => p.id === id)) sumar(id);
      elegidas = todas.filter(p => quiero.has(p.id)).map(p => p.id);
      if (!elegidas.length) propuesta = null;
      else {
        const m: Propuesta = { id: elegidas.join('+'), nombre: '', ambientes: [], muros: [], caracoles: [], escaleras: [], muebles: [], sanitarios: [], canteros: [], cajas: [], desague: {}, quita: { ambientes: [], muros: [] } };
        const mismo = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) < .01 && Math.abs(a[1] - b[1]) < .01;
        const notas: string[] = [];
        for (const p of todas.filter(p => quiero.has(p.id))) {
          const q = p.quita;
          if (q?.ambientes) { m.ambientes = m.ambientes!.filter(a => !q.ambientes!.includes(a.id)); m.quita!.ambientes!.push(...q.ambientes); }
          if (q?.muros) { m.muros = m.muros!.filter(mu => !q.muros!.some(([d, a]) => (mismo(mu.de, d) && mismo(mu.a, a)) || (mismo(mu.de, a) && mismo(mu.a, d)))); m.quita!.muros!.push(...q.muros); }
          for (const a of p.ambientes ?? []) { m.ambientes = m.ambientes!.filter(b => b.id !== a.id); m.ambientes.push(a); }
          m.muros!.push(...(p.muros ?? [])); m.escaleras!.push(...(p.escaleras ?? [])); m.placas = [...(m.placas ?? []), ...(p.placas ?? [])];
          for (const c of p.caracoles ?? []) { m.caracoles = m.caracoles!.filter(b => !mismo(b.centro, c.centro)); m.caracoles.push(c); }
          const suyos = (q: Propuesta): string[] => [...(q.ambientes ?? []).map(a => a.id), ...(q.requiere ?? []).flatMap(r => { const o = todas.find(x => x.id === r); return o ? suyos(o) : []; })];
          const pisos = suyos(p);
          m.muebles!.push(...(p.muebles ?? []).map(x => ({ ...x, pisos }))); m.sanitarios!.push(...(p.sanitarios ?? []).map(x => ({ ...x, pisos }))); m.cajas!.push(...(p.cajas ?? [])); m.canteros!.push(...(p.canteros ?? []));
          for (const [k, v] of Object.entries(p.desague ?? {})) ((m.desague as any)[k] ??= []).push(...(v as any[]));
          if (p.nota) notas.push(p.nota);
        }
        m.nombre = todas.filter(p => quiero.has(p.id)).map(p => p.nombre).join(' + '); m.nota = notas.join('\n\n');
        propuesta = m;
      }
      construir();
      const h = pisoEn(yo.x, yo.z, yo.y); // si estabas donde ya no hay piso (en la terraza, en la escalera), al suelo
      if (h === null) { yo.y = 0; empujar(); }
      ultimo = '-'; avisar();
    },
    irA(a: Ambiente) { // al centro del ambiente (el rectángulo más grande)
      const rc = a.rects.reduce((p, q) => area(q) > area(p) ? q : p);
      if (vista === 'plano') { orbita.target.set((rc[0] + rc[2]) / 2, a.nivel ?? 0, (rc[1] + rc[3]) / 2); orbita.update(); return; }
      yo.x = (rc[0] + rc[2]) / 2; yo.z = (rc[1] + rc[3]) / 2; yo.y = yo.ojo = a.nivel ?? 0; empujar(); avisar();
    },
    superficie, escena: scene,
    // para probar (sólo en desarrollo, desde la página): dónde estoy, ponerme en un punto, dar un paso, mirar
    yo: () => ({ ...yo }),
    ponerEn(x: number, z: number, y = 0, yawGrados?: number) { yo.x = x; yo.z = z; yo.y = yo.ojo = y; if (yawGrados !== undefined) yo.yaw = yawGrados * Math.PI / 180; avisar(); },
    paso(dx: number, dz: number) { mover(dx, dz); yo.ojo = yo.y; avisar(); },
    mirar(yawGrados: number, pitchGrados = 0) { yo.yaw = yawGrados * Math.PI / 180; yo.pitch = pitchGrados * Math.PI / 180; },
  };
}
