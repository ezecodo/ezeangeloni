// La casa de Eze en 3D (2026-12-07): un PH dibujado en Canva, llevado a three.js para caminarlo por dentro y pensar
// las reformas. Este archivo es el motor y no sabe nada de la casa: el plano (ambientes, muros, aberturas, en metros)
// llega de /casa/plano.json, que vive detrás de la puerta de /casa/ (apps/uploader/casa.js). El JS de /_astro/ es
// público, así que la dirección y las medidas no van aquí.
//
// Dos vistas: «caminar» (primera persona a 1,6 m, con choques contra los muros) y «plano» (desde arriba, sin techos,
// con nombre, medidas y m² de cada ambiente; un clic en el suelo te deja caminando ahí).
import { OLAMBRILLAS } from './olambrillas';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Rect = [number, number, number, number]; // x0, z0, x1, z1
export type Abertura = { tipo: 'puerta' | 'ventana' | 'ventanal' | 'puerta-ventana' | 'paso'; en: number; ancho: number; alto?: number; antepecho?: number; nombre?: string; alero?: 'x+' | 'x-' | 'z+' | 'z-'; hoja?: 'x+' | 'x-' | 'z+' | 'z-'; maciza?: boolean; bisagra?: 'en' }; // hoja: una puerta de verdad (madera y vidrio; maciza: toda madera), hacia dónde abre, con la bisagra en la punta de `en` + `ancho` (o en `en`); // alero: un techito de tejas sobre ella, hacia ese lado
// `base`: a qué altura arranca (0, o el piso de una terraza); `alto`: cuánto mide desde ahí. Una baranda es de hierro.
// 'alambre': reja de alambre grueso entretejido (celdas de 4 × 15 cm), con parantes; `pintura`: el color de una de sus caras
export type Pintura = { cara: 'x+' | 'x-' | 'z+' | 'z-'; color: string; de?: number; a?: number };
export type Muro = { de: [number, number]; a: [number, number]; tipo?: 'medianera' | 'interior' | 'baranda' | 'alambre'; pintura?: Pintura | Pintura[]; base?: number; alto?: number; aberturas?: Abertura[]; enPlano?: boolean; hastaTecho?: boolean; ladrillo?: Ladrillo; viga?: 'madera' }; // viga: el muro es una viga a la vista, forrada en madera
// un zócalo de ladrillo a la vista sobre una cara del muro: del piso hasta `hasta` (bajo una ventana, hasta su antepecho), del `de` al `a` del muro (distancias desde su `de`)
export type Ladrillo = { cara: 'x+' | 'x-' | 'z+' | 'z-'; hasta: number; de?: number; a?: number }; // hastaTecho: su borde de arriba sigue al techo que tiene encima
// `nivel`: la altura del piso (0 en planta baja; una terraza, encima de la losa)
// `pendiente`: el piso cae `caida` metros hacia un lado (`nivel` es la altura del lado bajo); `techoPendiente`, el techo
// `de`/`a`: el tramo (en ese eje) sobre el que cae, si es más que el rect: varios rects bajo un mismo plano
export type Pendiente = { hacia: 'x+' | 'x-' | 'z+' | 'z-'; caida: number; de?: number; a?: number; cumbrera?: boolean }; // cumbrera: a dos aguas, sube `caida` hasta la mitad de de–a (en el eje de `hacia`) y baja otra vez
export type Ambiente = { id: string; nombre: string; rects: Rect[]; piso: string; techo: 'losa' | 'tejas' | 'traslucido' | 'ninguno'; exterior?: boolean; luces?: number; nivel?: number; pendiente?: Pendiente; techoPendiente?: Pendiente; techoAlto?: number; enPlano?: boolean; tirantes?: boolean; cubierta?: 'panel'; alero?: number }; // alero: cuánto vuela el traslúcido más allá de su borde bajo (caída hacia x+) · cubierta 'panel': en vez de tejas, panel sándwich de chapa prepintada (el resto del techo es igual)
// // tirantes: false = losa de viguetas con el machimbre aplicado directo (sin tirantes a la vista)
// `techoAlto`: a qué altura del piso está el techo (su lado bajo), si no es el `alto` de la casa
// `enPlano: false`: un techo caminable (o lo que está encima): se ve caminando, pero no tapa la planta en la vista plano
// El desagüe (Eze, 2026-12-07: «la canaleta entre el techo traslúcido y la cocina es un desastre, eso hay que hacerlo muy
// bien»). Puntos en [x, y, z]; una canaleta va de `de` a `a` por su fondo; un recorrido es el camino del agua (bajo el
// piso si y < 0), dibujado en el plano y seguido por las gotas cuando llueve.
type P3 = [number, number, number];
export type Desague = {
  canaletas?: { de: P3; a: P3; ancho: number; hondo: number; color?: string; nombre?: string; abierta?: boolean }[];
  babetas?: { de: P3; a: P3; alto: number; color?: string; nombre?: string }[];
  rejillas?: { de: P3; a: P3; ancho: number; nombre?: string }[];
  embudos?: { en: P3; nombre?: string }[];
  'caños'?: { puntos: P3[]; diametro?: number; color?: string; nombre?: string }[]; // color: pintado como la pared
  bocas?: { en: [number, number]; nombre?: string; lado?: number }[]; // lado: de la rejilla, m (0,32 por defecto)
  gargolas?: { en: P3; dir: [number, number]; nombre?: string }[];
  // pasa: los desagües (`salidas`) por los que va; se corta si alguno está tapado. si: el camino de emergencia, sólo cuando ése está tapado
  recorridos?: { nombre?: string; puntos: P3[]; pasa?: string[]; si?: string }[];
  // la simulación de lluvia: m² que junta cada salida, sigue: a cuál le llega después, cap: litros por segundo que admite, va: adónde va el agua si se tapa
  salidas?: { id: string; nombre: string; m2: number; cap: number; sigue?: string; va?: string; aviso: string }[];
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
export type Tramo = { de: [number, number]; a: [number, number]; ancho: number; desde: number; hasta: number; peldanos: number; baranda?: 'izq' | 'der'; pasamanos?: ('izq' | 'der')[] }; // pasamanos: de madera, contra la pared de ese lado
// una placa de forma libre (un polígono en planta) a una altura, que se camina: el chaflán entre las dos terrazas
export type Placa = { nombre: string; puntos: [number, number][]; nivel: number; piso: string; grosor?: number };
export type Escalera = { nombre?: string; tramos: Tramo[]; descansos?: { r: Rect; y: number }[]; huellas?: string; luces?: boolean }; // huellas: el color de las tapas de madera de cada escalón; luces: balizas en las paredes cada tres escalones
// un paño fijo de vidrio parado sobre de–a, de y0 hasta las alturas `h` (una por punta: el borde de arriba puede ir inclinado)
export type Vidriado = { de: [number, number]; a: [number, number]; y0: number; h: [number, number]; hojas?: number; macizo?: boolean; nombre?: string }; // macizo: el mismo paño, de pared
export type Propuesta = { id: string; nombre: string; nota?: string; detalles?: { nombre: string; archivo: string }[]; ambientes?: Ambiente[]; muros?: Muro[]; caracoles?: Caracol[]; escaleras?: Escalera[]; excluye?: string[]; reemplaza?: string[]; oculta?: boolean; placas?: Placa[]; desague?: Desague; redes?: Red[]; cajas?: { de: P3; a: P3; nombre?: string }[]; pergolas?: Pergola[]; invernaderos?: Invernadero[]; tragaluces?: Tragaluz[]; muebles?: Mueble[]; sanitarios?: Sanitario[]; canteros?: Cantero[]; quita?: { ambientes?: string[]; muros?: [[number, number], [number, number]][]; sanitarios?: boolean; desague?: string[] }; vidrios?: Vidriado[]; requiere?: string[] };
// canteros: de ladrillo, separados `separa` de la pared del lado `contra` (la tierra mojada no toca la medianera); banco: un
// tramo [de, a] a lo largo, con tapa de madera en vez de tierra; cables: hasta qué altura sobre el piso suben los cables de
// acero de las trepadoras en esa pared; plantas: cada una en su punto (x, z)
export type Planta = { tipo: 'hortensia' | 'helecho' | 'clivia' | 'jazmin' | 'limonero' | 'romero' | 'lavanda' | 'platanera' | 'monstera' | 'pino-bonsai' | 'sansevieria' | 'poto' | 'suculenta' | 'trepadora'; en: [number, number]; alto?: number; guias?: P3[][] }; // guias: por dónde trepa (postes y vigas)
export type Cantero = { r: Rect; alto: number; nombre?: string; contra?: 'x+' | 'x-' | 'z+' | 'z-'; separa?: number; banco?: [number, number]; cables?: number; plantas?: Planta[]; maceta?: string; base?: number; pisos?: string[] }; // base: sobre un mueble, a esa altura // maceta: una maceta redonda de ese color (en vez del cantero de ladrillo), del diámetro del lado corto de r
// oculta: sin botón propio (parte de «la casa nueva», o archivada; por la dirección ?p= sigue andando) · reemplaza: va en lugar de otra
// requiere: otras propuestas que ésta necesita (el studio, la terraza con su caracol); se combinan en el orden del plano
// quita: lo que la variante saca de la casa como está (ambientes por id, muros por sus dos puntas); lo que reemplaza va en sus propios ambientes y muros
// muebles: en el piso que haya en (x, z) (una terraza también); mira: hacia dónde da su frente (el fondo contra la pared, si tiene)
// pérgola de madera (Eze, 2026-12-08): `puntos` el contorno de arriba (convexo, en orden), `postes` donde apoya, `alto` sobre
// el piso; vigas por el contorno, cabios a lo largo de z cada `separacion`, y debajo una lona corrediza tipo ola: paños
// de lado a lado colgando entre carros que corren por los cabios, recogida hacia `recoge`, extendida `extendida` (0..1)
// una ventana de techo (tipo Velux) en un techo de tejas del piso `nivel`: `en` su centro en planta, `largo` en x y `ancho` en z (en planta)
export type Tragaluz = { en: [number, number]; largo: number; ancho: number; nivel: number; nombre?: string };
export type Pergola = { puntos: [number, number][]; postes: [number, number][]; nivel: number; alto?: number; separacion?: number; lona?: { extendida: number; recoge: 'z+' | 'z-'; olas?: number; color?: string; mando?: [number, number]; mandoLado?: 'x+' | 'x-' | 'z+' | 'z-' }; nombre?: string };
// invernadero adosado (Eze y su sobrino, 2026-12-08): `r` su planta, `contra` la pared donde apoya, zócalo de ladrillo,
// perfiles de hierro y vidrio, techo que cae desde `alto` (contra la pared) a `altoFrente`; `puerta` corrediza en el
// frente (`en` desde el comienzo del frente, a lo largo de la pared)
export type Invernadero = { r: Rect; contra: 'x+' | 'x-' | 'z+' | 'z-'; alto?: number; altoFrente?: number; zocalo?: number; puerta?: { en: number; ancho: number }; nombre?: string };
// una línea de instalación (calefacción, agua, luz, gas): se ve a través de las paredes al prender «instalaciones»
export type Red = { mapa?: string; grosor?: number; punteado?: boolean; sistema: string; color: string; puntos: P3[]; nombre?: string; tramos?: P3[][]; marcas?: { tipo: 'toma' | 'llave' | 'boca' | 'tablero'; en: P3; mira?: string; nombre?: string }[] }; // tramos: varios recorridos del mismo circuito · marcas: enchufes, llaves, luces y tableros (tools/casa/electrico.py)
export type Mueble = { tipo: 'parrilla' | 'tumbona' | 'mesa-plegable' | 'mesita' | 'maceta' | 'sofa' | 'sofa-l' | 'sillon' | 'mesa-ratona' | 'alfombra' | 'cama' | 'cocineta' | 'mesa' | 'lavarropas' | 'pileta-lavar' | 'cocina-chica' | 'tender' | 'cosas-guardadas' | 'tv' | 'banco' | 'mesa-juego' | 'cuadro' | 'estanteria' | 'biblioteca' | 'minibar' | 'bacha-exterior' | 'mesa-redonda' | 'alacena' | 'colchon' | 'mesa-grande' | 'barra' | 'mesada' | 'salida-campana' | 'agua-caliente' | 'termotanque' | 'bomba' | 'placard-escalera' | 'divan' | 'cortinas' | 'mueble-jardin' | 'aplique' | 'lampara-pie' | 'aire' | 'aire-afuera' | 'mueble-plantas' | 'rejilla-aire' | 'perchero' | 'mesa-dos' | 'radiador' | 'toallero' | 'colector' | 'moldura' | 'despensa' | 'heladera' | 'foto' | 'tanque-lluvia' | 'puerta-hierro'; foto?: string; pisos?: string[]; sillas?: number; suelto?: boolean; abre?: 'izq' | 'der'; cama?: boolean; aparta?: [number, number]; junta?: 'izq' | 'der'; desde?: number; blackout?: boolean; en: [number, number]; mira: 'x+' | 'x-' | 'z+' | 'z-'; ancho?: number; fondo?: number; largo?: number; inclina?: [number, number]; y?: number; pulgadas?: number; sonido?: boolean; pileta?: number; anafe?: number; freezer?: number }; // mesada: pileta y anafe, su lugar a lo ancho (x local), el anafe con horno abajo y campana arriba · barra: la tapa de una pared baja, a la altura `largo` · mesa-grande: ancho (el largo de la mesa) × fondo, con sus sillas
// pulgadas y sonido: de la tv (65 si no dice; sonido: dos columnas de pie a los lados, canal central y amplificador)
// // sofa-l: en = la esquina de afuera (las dos paredes); el tramo largo va hacia +x local (ancho), la vuelta hacia el frente (largo), con el respaldo en x = 0 // cajas: piezas de hierro (vigas)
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
const POR_TIPO = { puerta: { alto: 2.1, antepecho: 0 }, ventana: { alto: 1.2, antepecho: 1.0 }, ventanal: { alto: 2.3, antepecho: 0.35 }, 'puerta-ventana': { alto: 2.2, antepecho: 0 }, paso: { alto: 9, antepecho: 0 } };

// cuánto sube una superficie con pendiente en (x, z), sobre su lado bajo
const caidaEn = (p: Pendiente | undefined, rc: Rect, x: number, z: number) => {
  if (!p) return 0;
  const enX = p.hacia[0] === 'x', a0 = p.de ?? (enX ? rc[0] : rc[1]), a1 = p.a ?? (enX ? rc[2] : rc[3]);
  const fx = (x - a0) / (a1 - a0), fz = (z - a0) / (a1 - a0);
  if (p.cumbrera) return p.caida * Math.max(0, 1 - Math.abs(2 * (enX ? fx : fz) - 1));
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
const lonaGuardada = new Map<string, number>(); // cómo quedó cada lona de pérgola (al cambiar de variante no vuelve a su lugar)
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
  olambrilla() { // el suelo real de la galería (fotos de Eze, 2026-12-28): baldosa roja 2:1 en molinete y, en cada cruce, una olambrilla
    // La unidad es el lado de la olambrilla (7 cm; la baldosa, 14 × 28: medida clásica, a confirmar con cinta). La traba se
    // repite cada 6 unidades; los dibujos (corona, león, lis, castillo) corren en diagonal y se repiten cada 12: 0,84 m
    const U = enMaqueta ? 32 : 128, N = U * 12, [c, g] = lienzo(N), r = rnd(41), e = U / 128;
    const envuelto = (x: number, y: number, pinta: () => void) => { // lo que sale por un borde entra por el otro
      for (const ox of [0, -N]) for (const oy of [0, -N]) { g.save(); g.translate(x * U + ox, y * U + oy); pinta(); g.restore(); }
    };
    const motas = (w: number, h: number, n: number, claras: number) => Array.from({ length: n }, () => ({ x: r() * w, y: r() * h, s: (.6 + r() * 1.5) * e, c: r() < claras ? `rgba(226,205,188,${.1 + r() * .3})` : `rgba(38,14,10,${.08 + r() * .16})` }));
    const junta = (w: number, h: number) => { // la pastina clara, con el borde comido
      g.strokeStyle = 'rgba(46,34,30,.9)'; g.lineWidth = 3.4 * e; g.strokeRect(0, 0, w, h);
      g.strokeStyle = '#a9aca3'; g.lineWidth = 1.8 * e; g.strokeRect(0, 0, w, h);
    };
    for (let q = 0; q < 2; q++) for (let k = 0; k < 2; k++) for (const [x, y, w, h] of [[1, 0, 2, 4], [3, 1, 4, 2], [4, 3, 2, 4], [0, 4, 4, 2]]) {
      const t = .9 + r() * .17, W = w * U, H = h * U, ms = motas(W, H, 620, .55), gx = r() * W, gy = r() * H;
      envuelto(x + q * 6, y + k * 6, () => {
        g.fillStyle = `rgb(${120 * t | 0},${74 * t | 0},${63 * t | 0})`; g.fillRect(0, 0, W, H);
        const luz = g.createRadialGradient(gx, gy, 0, gx, gy, U * 2.4); luz.addColorStop(0, 'rgba(190,120,98,.13)'); luz.addColorStop(1, 'rgba(190,120,98,0)'); // el lustre gastado
        g.fillStyle = luz; g.fillRect(0, 0, W, H);
        for (const p of ms) { g.fillStyle = p.c; g.fillRect(p.x, p.y, p.s, p.s); }
        junta(W, H);
      });
    }
    const trazos = OLAMBRILLAS.map(o => [new Path2D(o.rojo), new Path2D(o.amarillo)]);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const [rojo, amarillo] = trazos[(i + j) % 4], ms = motas(U, U, 90, .6);
      envuelto(i * 3, j * 3, () => {
        g.fillStyle = '#1b1e20'; g.fillRect(0, 0, U, U);
        g.save(); g.scale(U / 100, U / 100); g.fillStyle = '#6e4037'; g.fill(rojo); g.fillStyle = '#dc9f3f'; g.fill(amarillo); g.restore();
        for (const p of ms) { g.fillStyle = p.c; g.fillRect(p.x, p.y, p.s, p.s); }
        junta(U, U);
      });
    }
    for (let n = 0; n < 150; n++) { // la pastina que se comió las juntas, junto a las olambrillas
      const i = Math.floor(r() * 4) * 3, j = Math.floor(r() * 4) * 3, a = r(), l = Math.floor(r() * 4), R = (1.5 + r() * 3.2) * e;
      envuelto(i + (l === 0 ? 0 : l === 1 ? 1 : a), j + (l === 2 ? 0 : l === 3 ? 1 : a), () => { g.fillStyle = 'rgba(172,174,164,.75)'; g.beginPath(); g.ellipse(0, 0, R * (l > 1 ? 1.7 : .7), R * (l > 1 ? .7 : 1.7), 0, 0, Math.PI * 2); g.fill(); });
    }
    return textura(c, .84);
  },
  rombos() { // el suelo real de afuera, al pie del escalón del patio (foto de Eze, 2026-12-28): ocre arenado con un rombo escalonado bordó
    // y blanco. Una sola baldosa puesta en espejo: cuatro juntas cierran el rombo chico y el grande. Escalones medidos en la
    // foto, en partes de la baldosa y desde la esquina del rombo chico. Lado: 20 cm, a confirmar; 4 × 4 baldosas, 0,8 m
    const s = enMaqueta ? 64 : 256, [c, g] = lienzo(s * 4), r = rnd(59), e = s / 256;
    const escalera = (xs: number[], color: string) => { // la escalera de un borde al otro, simétrica: hasta xs[k], alto xs[último − k]
      g.fillStyle = color; let x = 0; xs.forEach((v, k) => { g.fillRect(x * s, 0, (v - x) * s + .5, xs[xs.length - 1 - k] * s); x = v; });
    };
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const t = .94 + r() * .11, k = (R: number, G: number, B: number) => `rgb(${R * t | 0},${G * t | 0},${B * t | 0})`;
      const ocre = k(181, 143, 92), bordo = k(104, 66, 64), blanco = k(206, 203, 192);
      g.save(); g.translate((i + (i % 2 ? 0 : 1)) * s, (j + (j % 2 ? 0 : 1)) * s); g.scale(i % 2 ? 1 : -1, j % 2 ? 1 : -1); // en espejo
      g.beginPath(); g.rect(0, 0, s, s); g.clip();
      g.fillStyle = ocre; g.fillRect(0, 0, s, s);
      escalera([.231, .407, .581, .755, .934, 1], blanco);
      escalera([.170, .348, .523, .699, .877, 1], bordo);
      escalera([.063, .240, .416, .591, .767, .944], ocre);
      escalera([.110, .202, .294], blanco); escalera([.056, .150, .246], bordo);
      g.fillStyle = blanco; g.beginPath(); g.roundRect(.008 * s, .008 * s, .058 * s, .058 * s, .016 * s); g.fill();
      for (let q = 0; q < 5200; q++) { const o = r(); g.fillStyle = o < .5 ? `rgba(48,30,16,${.06 + r() * .2})` : `rgba(250,232,200,${.05 + r() * .16})`; const d = (.8 + r() * 1.3) * e; g.fillRect(r() * s, r() * s, d, d); } // el grano
      g.restore();
      g.strokeStyle = 'rgba(52,46,42,.8)'; g.lineWidth = 2.6 * e; g.strokeRect(i * s, j * s, s, s);
    }
    return textura(c, .8);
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
  panel() { // chapa prepintada gris clara de un panel sándwich: lisa, con microondas a favor de la caída y la unión entre paneles cada metro, 1 m
    const [c, g] = lienzo(256);
    g.fillStyle = '#c9cecd'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) { g.fillStyle = 'rgba(90,100,102,.10)'; g.fillRect(0, y, 256, 2); }
    g.fillStyle = 'rgba(60,68,70,.45)'; g.fillRect(0, 0, 256, 2);
    return textura(c, 1);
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
  colorada() { // baldosa colorada mate de 20 cm, la del patio (Eze, 2026-12-28), 0,8 m; el lado, a confirmar
    const N = enMaqueta ? 256 : 1024, [c, g] = lienzo(N), r = rnd(71), s = N / 4, e = N / 1024;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const t = .88 + r() * .2; g.fillStyle = `rgb(${140 * t | 0},${76 * t | 0},${61 * t | 0})`; g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 2600; k++) { g.fillStyle = r() < .5 ? `rgba(225,185,160,${.03 + r() * .1})` : `rgba(45,18,10,${.04 + r() * .12})`; const d = (1 + r() * 2) * e; g.fillRect(i * s + r() * s, j * s + r() * s, d, d); }
    }
    g.strokeStyle = 'rgba(78,62,54,.9)'; g.lineWidth = 5 * e; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, N); g.moveTo(0, k * s); g.lineTo(N, k * s); g.stroke(); }
    return textura(c, .8);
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
export async function casa(lienzoCanvas: HTMLCanvasElement, ui: { etiquetas: HTMLElement; onAmbiente: (a: Lugar | null) => void; onVista: (v: 'caminar' | 'plano') => void; onPiso?: (p: 'baja' | 'alta' | 'todo') => void; onBloqueo: (b: boolean) => void }, opts?: { maqueta?: boolean; salida?: Maqueta }) {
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
  let puertas: { hoja: THREE.Object3D; x: number; z: number; y: number; cerca?: number; abre?: number; corre?: number }[] = []; // puertas de hierro que se abren solas al acercarse
  let apartables: { g: THREE.Object3D; de: [number, number]; a: [number, number]; r: Rect; choque: { r: Rect } }[] = []; // las mesas que se corren al abrir el sofá cama
  let lonas: { clave: string; en: [number, number, number]; ext: number; meta: number; armar: (e: number) => void; cortina?: boolean; vel?: number; textos?: [string, string]; dir?: [number, number] }[] = []; // las lonas de pérgola con mando
  let pisos: THREE.Mesh[] = [], techos: THREE.Object3D[] = [], marcas: CSS2DObject[] = [], soloPlano: THREE.Object3D[] = [], redes: THREE.Object3D[] = [], verRedes: string | null = null; // el mapa de instalaciones que se ve: 'agua', 'cloacas', 'calefacción'…
  let gotas: { pasa?: string[]; si?: string; malla: THREE.InstancedMesh; puntos: THREE.Vector3[]; tiempos: number[]; total: number }[] = [];
  let choques: { r: Rect; y0: number; y1: number }[] = [];
  let ambientes: Ambiente[] = [], caracoles: Caracol[] = [], descansos: { r: Rect; y: number }[] = [];
  let placas: Placa[] = [];
  let escaleras: Escalera[] = [], pisadas: { r: Rect; y: number; nombre: string }[] = []; // pisadas: huellas y descansos de las escaleras rectas, donde se camina
  let propuesta: Propuesta | null = null, elegidas: string[] = [];

  // un ambiente de pared a pared, como lo mide la cinta: sus bordes van por el eje de los muros, así que se le quita medio muro donde lo hay
  let murosAhora: Muro[] = [];
  const neto = (rc: Rect, nivel: number): Rect => {
    const r = [...rc] as Rect;
    for (const mu of murosAhora) {
      if (mu.tipo === 'baranda' || mu.tipo === 'alambre') continue;
      const b = mu.base ?? 0; if (b > nivel + 1 || b + (mu.alto ?? 3) < nivel + 1) continue; // que esté a la altura de ese piso
      const g = (mu.tipo === 'medianera' ? plano.grosor.medianera : plano.grosor.interior) / 2;
      for (const e of [0, 1]) { // e: el eje que cruza (0, un muro a lo largo de z)
        if (Math.abs(mu.de[e] - mu.a[e]) > .01) continue;
        const o = 1 - e, s0 = Math.min(mu.de[o], mu.a[o]), s1 = Math.max(mu.de[o], mu.a[o]);
        if (Math.min(s1, rc[o + 2]) - Math.max(s0, rc[o]) < (rc[o + 2] - rc[o]) * .5) continue; // corre a lo largo de ese borde
        if (Math.abs(rc[e] - mu.de[e]) < .02) r[e] = Math.max(r[e], rc[e] + g);
        if (Math.abs(rc[e + 2] - mu.de[e]) < .02) r[e + 2] = Math.min(r[e + 2], rc[e + 2] - g);
      }
    }
    return r;
  };
  function construir() {
    mundo.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); });
    for (const o of marcas) o.element.remove();
    scene.remove(mundo); mundo = new THREE.Group(); scene.add(mundo);
    lonas = []; apartables = []; puertas = []; pisos = []; techos = []; marcas = []; choques = []; descansos = []; soloPlano = []; redes = []; gotas = []; pisadas = [];
    const q = propuesta?.quita, mismo = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) < .01 && Math.abs(a[1] - b[1]) < .01;
    ambientes = [...plano.ambientes.filter(a => !q?.ambientes?.includes(a.id)), ...(propuesta?.ambientes ?? [])];
    caracoles = propuesta?.caracoles ?? [];
    escaleras = propuesta?.escaleras ?? [];
    placas = propuesta?.placas ?? [];
    const muros = murosAhora = [...plano.muros.filter(m => !q?.muros?.some(([d, a]) => (mismo(m.de, d) && mismo(m.a, a)) || (mismo(m.de, a) && mismo(m.a, d)))), ...(propuesta?.muros ?? [])];

    // suelos
    for (const a of ambientes) for (const rc of a.rects) {
      const t = texs[a.piso] ??= (PISOS[a.piso] ?? PISOS.ceramica)();
      const w = rc[2] - rc[0], d = rc[3] - rc[1];
      const tex = t.tex.clone(); tex.needsUpdate = true; tex.repeat.set(w / t.lado, d / t.lado); tex.offset.set(rc[0] / t.lado, -rc[3] / t.lado); // en coordenadas del mundo: el dibujo sigue de un ambiente al otro
      const nada = a.piso === 'ninguno' || a.piso === 'hueco'; // se camina, pero lo que se ve es otra cosa (el techo de tejas); 'hueco': ni se ve ni se camina (el hueco de una escalera, bajo un techo)
      const geo = inclinar(new THREE.PlaneGeometry(w, d, 4, 4).rotateX(-Math.PI / 2), rc[0] + w / 2, rc[1] + d / 2, a.pendiente, rc);
      const enrejado = a.piso === 'rejilla';
      const p = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: a.piso === 'ceramica' ? .45 : a.piso === 'olambrilla' ? .55 : a.piso === 'colorada' ? 1 : enrejado ? .4 : .8, metalness: enrejado ? .6 : 0, alphaTest: enrejado ? .5 : 0, side: enrejado ? THREE.DoubleSide : THREE.FrontSide }));
      if (enrejado) p.castShadow = true;
      if (nada) (p.material as THREE.Material).visible = false;
      if (a.enPlano === false) techos.push(p);
      p.position.set(rc[0] + w / 2, (a.nivel ?? 0) + (a.nivel ? .01 : 0), rc[1] + d / 2); p.receiveShadow = true; p.userData.ambiente = a;
      mundo.add(p); pisos.push(p);
      if (enPlantaBaja(a)) { // el escalón: el canto entre este piso y el de alrededor
        const canto = new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: .9 }), hh = Math.abs(a.nivel!);
        for (const [enX, fijo, afuera, l0, l1] of [[true, rc[1], -1, rc[0], rc[2]], [true, rc[3], 1, rc[0], rc[2]], [false, rc[0], -1, rc[1], rc[3]], [false, rc[2], 1, rc[1], rc[3]]] as [boolean, number, number, number, number][]) {
          const cortes = [...new Set([l0, l1, ...ambientes.flatMap(o => o.rects.flatMap(q => enX ? [q[0], q[2]] : [q[1], q[3]])).filter(v => v > l0 && v < l1)])].sort((m, n) => m - n);
          for (let k = 1; k < cortes.length; k++) { // sin canto donde el piso de al lado está a la misma altura
            const m = (cortes[k - 1] + cortes[k]) / 2, L = cortes[k] - cortes[k - 1], f = fijo + afuera * .05;
            if (Math.abs((enX ? sueloEn(m, f) : sueloEn(f, m)) - a.nivel!) < .01) continue;
            const e = new THREE.Mesh(new THREE.BoxGeometry(enX ? L : .04, hh, enX ? .04 : L), canto); e.position.set(enX ? m : fijo, a.nivel! / 2, enX ? fijo : m); e.receiveShadow = true; mundo.add(e);
          }
        }
      }
    }

    // techos: losa (se esconde en la vista plano), traslúcido (deja pasar el sol), lámpara en cada ambiente techado
    const losaMat = new THREE.MeshStandardMaterial({ color: '#efeae2', roughness: .95 });
    // el cielorraso de una losa: blanco, con una luz propia tenue (la que en la realidad rebota en las paredes; sin eso se ve marrón)
    const cieloraso = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95, emissive: '#ffffff', emissiveIntensity: .42 });
    const trasMat = new THREE.MeshStandardMaterial({ color: '#dceeff', roughness: .3, transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide });
    for (const a of ambientes) {
      if (a.techo === 'ninguno') continue;
      for (const rc of a.rects) {
        const w = rc[2] - rc[0], d = rc[3] - rc[1], y = (a.nivel ?? 0) + (a.techoAlto ?? H);
        if (a.techo === 'tejas') { // machimbre sobre tirantes (visto desde adentro), tejas a la vista encima, con su caída
          const tej = texs.machimbre ??= PISOS.machimbre(), mem = a.cubierta === 'panel' ? (texs.panel ??= PISOS.panel()) : (texs.teja ??= PISOS.teja());
          const rep = (t: Tex) => { const x = t.tex.clone(); x.needsUpdate = true; x.repeat.set(w / t.lado, d / t.lado); x.offset.set(rc[0] / t.lado, rc[1] / t.lado); return x; };
          const lado = new THREE.MeshStandardMaterial({ color: '#9c8f80', roughness: .9 });
          const mats = [lado, lado, new THREE.MeshStandardMaterial({ map: rep(mem), bumpMap: a.cubierta ? null : rep(mem), bumpScale: 3, roughness: a.cubierta ? .5 : .75 }), new THREE.MeshStandardMaterial({ map: rep(tej), roughness: .7 }), lado, lado];
          // los huecos de las ventanas de techo de este piso, recortados al rect
          const huecos = (propuesta?.tragaluces ?? []).filter(tl => Math.abs(tl.nivel - (a.nivel ?? 0)) < .05).map(tl => [Math.max(rc[0], tl.en[0] - tl.largo / 2), Math.max(rc[1], tl.en[1] - tl.ancho / 2), Math.min(rc[2], tl.en[0] + tl.largo / 2), Math.min(rc[3], tl.en[1] + tl.ancho / 2)] as Rect).filter(h => h[2] - h[0] > .01 && h[3] - h[1] > .01);
          if (!huecos.length) {
            const t = new THREE.Mesh(inclinar(new THREE.BoxGeometry(w, .2, d, 8, 1, 8), rc[0] + w / 2, rc[1] + d / 2, a.techoPendiente, rc), mats);
            t.position.set(rc[0] + w / 2, y + .1, rc[1] + d / 2); t.castShadow = t.receiveShadow = true; mundo.add(t); techos.push(t);
          } else { // el techo en trozos alrededor de los huecos (cortados también en la cumbrera, así cada trozo es plano)
            let trozos: Rect[] = [rc];
            for (const h of huecos) trozos = trozos.flatMap(q => {
              if (h[2] <= q[0] || h[0] >= q[2] || h[3] <= q[1] || h[1] >= q[3]) return [q];
              return ([[q[0], q[1], q[2], h[1]], [q[0], h[3], q[2], q[3]], [q[0], Math.max(q[1], h[1]), h[0], Math.min(q[3], h[3])], [h[2], Math.max(q[1], h[1]), q[2], Math.min(q[3], h[3])]] as Rect[]).filter(r => r[2] - r[0] > .005 && r[3] - r[1] > .005);
            });
            const tp = a.techoPendiente;
            if (tp?.cumbrera) { const enX = tp.hacia[0] === 'x', c = ((tp.de ?? (enX ? rc[0] : rc[1])) + (tp.a ?? (enX ? rc[2] : rc[3]))) / 2;
              trozos = trozos.flatMap(r => enX && r[0] < c && r[2] > c ? [[r[0], r[1], c, r[3]], [c, r[1], r[2], r[3]]] as Rect[] : !enX && r[1] < c && r[3] > c ? [[r[0], r[1], r[2], c], [r[0], c, r[2], r[3]]] as Rect[] : [r]); }
            for (const r of trozos) {
              const rw = r[2] - r[0], rd = r[3] - r[1];
              const rep2 = (tx: Tex) => { const x = tx.tex.clone(); x.needsUpdate = true; x.repeat.set(rw / tx.lado, rd / tx.lado); x.offset.set(r[0] / tx.lado, r[1] / tx.lado); return x; };
              const t = new THREE.Mesh(inclinar(new THREE.BoxGeometry(rw, .2, rd, 2, 1, 2), r[0] + rw / 2, r[1] + rd / 2, tp, rc), [lado, lado, new THREE.MeshStandardMaterial({ map: rep2(mem), bumpMap: rep2(mem), bumpScale: 3, roughness: .75 }), new THREE.MeshStandardMaterial({ map: rep2(tej), roughness: .7 }), lado, lado]);
              t.position.set(r[0] + rw / 2, y + .1, r[1] + rd / 2); t.castShadow = t.receiveShadow = true; mundo.add(t); techos.push(t);
            }
            const alu = new THREE.MeshStandardMaterial({ color: '#3b3d40', roughness: .4, metalness: .5 });
            const cristal = new THREE.MeshStandardMaterial({ color: '#bfdcec', roughness: .05, metalness: .2, transparent: true, opacity: .3, depthWrite: false });
            const pieza = (x0: number, z0: number, x1: number, z1: number, y0: number, alto: number, mat: THREE.Material) => {
              const g = new THREE.Mesh(inclinar(new THREE.BoxGeometry(x1 - x0, alto, z1 - z0, 2, 1, 2), (x0 + x1) / 2, (z0 + z1) / 2, tp, rc), mat);
              g.position.set((x0 + x1) / 2, y + y0 + alto / 2, (z0 + z1) / 2); g.castShadow = mat !== cristal; mundo.add(g); techos.push(g);
            };
            for (const h of huecos) { // el marco de aluminio, que asoma sobre las tejas, y el vidrio
              const f = .06;
              pieza(h[0] - f, h[1] - f, h[2] + f, h[1], .05, .2, alu); pieza(h[0] - f, h[3], h[2] + f, h[3] + f, .05, .2, alu);
              pieza(h[0] - f, h[1], h[0], h[3], .05, .2, alu); pieza(h[2], h[1], h[2] + f, h[3], .05, .2, alu);
              pieza(h[0], h[1], h[2], h[3], .2, .02, cristal);
            }
          }
          if (a.cubierta === 'panel') { // los nervios del panel, a favor de la caída, cada 1/3 m (alineados en toda la casa)
            const chapa = new THREE.MeshStandardMaterial({ color: '#c3c8c7', roughness: .5 });
            for (let k = Math.ceil(rc[1] * 3) / 3; k < rc[3] - .01; k += 1 / 3) {
              const n = new THREE.Mesh(inclinar(new THREE.BoxGeometry(w, .04, .05, 4, 1, 1), rc[0] + w / 2, k, a.techoPendiente, rc), chapa);
              n.position.set(rc[0] + w / 2, y + .22, k); n.castShadow = n.receiveShadow = true; mundo.add(n); techos.push(n);
            }
          }
          const enX = a.techoPendiente?.hacia[0] !== 'z'; // los tirantes van a favor de la caída, cada 50 cm
          if (a.tirantes !== false) {
          const madera = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: .8 });
          for (let k = (enX ? rc[1] : rc[0]) + .25; k < (enX ? rc[3] : rc[2]) - .1; k += .5) {
            const cx = enX ? rc[0] + w / 2 : k, cz = enX ? k : rc[1] + d / 2;
            const hue = (propuesta?.tragaluces ?? []).filter(tl => Math.abs(tl.nivel - (a.nivel ?? 0)) < .05 && Math.abs((enX ? cz : cx) - (enX ? tl.en[1] : tl.en[0])) < (enX ? tl.ancho : tl.largo) / 2 + .04);
            if (hue.length) { // un tirante que cruza una ventana de techo se corta a los lados (lleva su brochal)
              let tramos: [number, number][] = [enX ? [rc[0], rc[2]] : [rc[1], rc[3]]];
              for (const tl of hue) { const c0 = (enX ? tl.en[0] - tl.largo / 2 : tl.en[1] - tl.ancho / 2) - .04, c1 = (enX ? tl.en[0] + tl.largo / 2 : tl.en[1] + tl.ancho / 2) + .04;
                tramos = tramos.flatMap(([u0, u1]) => c1 <= u0 || c0 >= u1 ? [[u0, u1]] : ([[u0, c0], [c1, u1]] as [number, number][]).filter(([p, q]) => q - p > .05)); }
              for (const [u0, u1] of tramos) { const L = u1 - u0, mx = enX ? (u0 + u1) / 2 : cx, mz = enX ? cz : (u0 + u1) / 2;
                const b = new THREE.Mesh(inclinar(new THREE.BoxGeometry(enX ? L : .07, .14, enX ? .07 : L, enX ? 8 : 1, 1, enX ? 1 : 8), mx, mz, a.techoPendiente, rc), madera);
                b.position.set(mx, y - .07, mz); b.castShadow = true; mundo.add(b); techos.push(b); }
              continue;
            }
            const b = new THREE.Mesh(inclinar(new THREE.BoxGeometry(enX ? w : .07, .14, enX ? .07 : d, enX ? 8 : 1, 1, enX ? 1 : 8), cx, cz, a.techoPendiente, rc), madera);
            b.position.set(cx, y - .07, cz); b.castShadow = true; mundo.add(b); techos.push(b);
          }
          }
          if (area(rc) >= .6) { // un pedacito de techo (sobre un escalón) no lleva su propia lámpara
            const bajo = placas.find(pl => pl.nivel > (a.nivel ?? 0) + .3 && pl.nivel < y && dentro(pl.puntos, rc[0] + w / 2, rc[1] + d / 2)); // con una losita en el medio, la lámpara cuelga de ella
            const l = new THREE.PointLight('#fff2e4', 1.5 + area(rc) * .22, 9, 2); l.position.set(rc[0] + w / 2, bajo ? bajo.nivel - (bajo.grosor ?? .19) - .1 : y - .45 + caidaEn(a.techoPendiente, rc, rc[0] + w / 2, rc[1] + d / 2), rc[1] + d / 2); mundo.add(l);
            const foco = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff1d6' })); foco.position.copy(l.position); mundo.add(foco); techos.push(foco);
          }
          continue;
        }
        const losa = a.techo === 'losa';
        // una losa que es piso de una terraza no se esconde en el plano (se ve la terraza)
        const bajoTerraza = ambientes.some(b => (b.nivel ?? 0) > 0 && b.enPlano !== false && b.rects.some(q => q[0] <= rc[0] + .01 && q[2] >= rc[2] - .01 && q[1] <= rc[1] + .01 && q[3] >= rc[3] - .01));
        const t = new THREE.Mesh(inclinar(new THREE.BoxGeometry(w, losa ? .2 : .03, d, 4, 1, 4), rc[0] + w / 2, rc[1] + d / 2, a.techoPendiente, rc), losa ? [losaMat, losaMat, losaMat, cieloraso, losaMat, losaMat] : trasMat); // la cara de abajo, blanca
        if (a.alero && !losa) { // la punta baja se estira, siguiendo la misma caída: el agua se suelta afuera del murete
          const pos = t.geometry.getAttribute('position'), baja = (a.techoPendiente?.caida ?? 0) / w * a.alero;
          for (let i = 0; i < pos.count; i++) if (pos.getX(i) > w / 2 - 1e-3) { pos.setX(i, pos.getX(i) + a.alero); pos.setY(i, pos.getY(i) - baja); }
          t.geometry.computeVertexNormals();
        }
        t.position.set(rc[0] + w / 2, y + (losa ? .1 : a.techoPendiente ? .02 : 0), rc[1] + d / 2);
        t.castShadow = losa; t.receiveShadow = true; mundo.add(t); if (!bajoTerraza) techos.push(t);
        if (losa && a.luces) { // luces embutidas en fila a lo largo (el pasillo); la luz de verdad, una cada dos (cada una le cuesta a toda la escena)
          const alo = d > w, L = alo ? d : w, n = Math.max(1, Math.round(L / a.luces)), p = L / n; // `luces`: una cada tantos metros
          for (let k = 0; k < n; k++) { const u = (k + .5) * p, m = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .012, 24), new THREE.MeshBasicMaterial({ color: '#fff1d6' })); m.position.set(alo ? rc[0] + w / 2 : rc[0] + u, y - .008, alo ? rc[1] + u : rc[1] + d / 2); mundo.add(m); techos.push(m); }
          for (let k = 0; k < Math.ceil(n / 2); k++) { const u = (k + .5) * L / Math.ceil(n / 2), l = new THREE.PointLight('#fff2e4', 3.2, 9, 2); l.position.set(alo ? rc[0] + w / 2 : rc[0] + u, y - .7, alo ? rc[1] + u : rc[1] + d / 2); mundo.add(l); }
        } else if (losa) {
          const l = new THREE.PointLight('#fff2e4', 1.5 + area(rc) * .22, 9, 2); l.position.set(rc[0] + w / 2, y - .45, rc[1] + d / 2); mundo.add(l);
          const foco = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff1d6' })); foco.position.copy(l.position); mundo.add(foco); techos.push(foco);
        } else {
          // vigas de madera a favor de la caída, una por junta de placa (~1,05 m), por debajo; arriba, el perfil de aluminio que tapa la junta
          const enX = a.techoPendiente?.hacia[0] !== 'z', L = enX ? w : d, A = enX ? d : w, n = Math.max(1, Math.round(A / 1.08));
          const madera = new THREE.MeshStandardMaterial({ color: '#7a5232', roughness: .7 }), alu = new THREE.MeshStandardMaterial({ color: '#c9ccce', roughness: .4, metalness: .5 });
          for (let k = 1; k < n; k++) {
            const u = k * A / n, p0 = enX ? [rc[0], rc[1] + u] : [rc[0] + u, rc[1]], p1 = enX ? [rc[2], rc[1] + u] : [rc[0] + u, rc[3]];
            const h0 = caidaEn(a.techoPendiente, rc, p0[0], p0[1]), h1 = caidaEn(a.techoPendiente, rc, p1[0], p1[1]);
            const ym = y + (a.techoPendiente ? .02 : 0) + (h0 + h1) / 2, ang = Math.atan2(h1 - h0, L);
            for (const [alto, ancho, dy, m] of [[.15, .075, -.09, madera], [.015, .06, .022, alu]] as const) {
              const c = new THREE.Mesh(new THREE.BoxGeometry(enX ? L : ancho, alto, enX ? ancho : L), m);
              c.position.set((p0[0] + p1[0]) / 2, ym + dy, (p0[1] + p1[1]) / 2); if (enX) c.rotation.z = ang; else c.rotation.x = -ang;
              c.castShadow = true; mundo.add(c); techos.push(c);
            }
          }
        }
      }
    }

    // muros y barandas, con sus aberturas; lo que no se puede pasar por encima ni por debajo es un obstáculo
    // la luz propia hace de la que rebota entre paredes blancas: sin ella se veían beige grisáceo (Eze, 2026-12-28; en la maqueta de la galaxia, no: brillaría)
    const muroMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95, emissive: '#ffffff', emissiveIntensity: opts?.maqueta ? 0 : .38 });
    const mediMat = new THREE.MeshStandardMaterial({ color: '#d6ccbd', roughness: 1 });
    const marcoMat = new THREE.MeshStandardMaterial({ color: '#5b3b26', roughness: .6 });
    const herrajeMat = new THREE.MeshStandardMaterial({ color: '#b08a4a', roughness: .35, metalness: .7 }); // picaportes
    const vidrioMat = new THREE.MeshStandardMaterial({ color: '#cfe6f2', roughness: .05, metalness: .1, transparent: true, opacity: .22, depthWrite: false });
    const hierro = new THREE.MeshStandardMaterial({ color: '#2c2c30', roughness: .45, metalness: .6 });
    const bajoTecho = (x: number, z: number) => { // cuánto sube el techo inclinado sobre (x, z), en planta baja
      let h = 0;
      for (const a of ambientes) if (!a.nivel && a.techo !== 'ninguno' && (a.techoPendiente || a.techoAlto)) for (const rc of a.rects)
        if (x >= rc[0] - .01 && x <= rc[2] + .01 && z >= rc[1] - .01 && z <= rc[3] + .01) h = Math.max(h, (a.techoAlto ?? H) - H + caidaEn(a.techoPendiente, rc, x, z) + (a.techo === 'traslucido' ? .02 : 0));
      // si justo encima arranca un muro del piso alto, el de abajo llega hasta ahí (si no, taparía sus ventanas)
      for (const mu of muros) if (h && (mu.base ?? 0) >= H && mu.hastaTecho && mu.tipo !== 'baranda' && (mu.alto ?? 0) > 1) {
        const [ax, az] = mu.de, bx = mu.a[0] - ax, bz = mu.a[1] - az, q = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
        if (Math.hypot(x - ax - q * bx, z - az - q * bz) < .04) h = Math.min(h, mu.base! - H);
      }
      return h;
    };
    const techoArriba = (x: number, z: number, base: number) => { // a qué altura está el techo del piso alto sobre (x, z) en el que arranca un muro (no el de un piso más arriba), si lo hay
      let h: number | null = null;
      for (const a of ambientes) if (a.nivel && !enPlantaBaja(a) && a.techo !== 'ninguno' && a.nivel > base - 1.3 && a.nivel < base + 1.3) for (const rc of a.rects)
        if (x >= rc[0] - .2 && x <= rc[2] + .2 && z >= rc[1] - .2 && z <= rc[3] + .2) {
          const cx = Math.min(rc[2], Math.max(rc[0], x)), cz = Math.min(rc[3], Math.max(rc[1], z));
          h = Math.max(h ?? -1e9, a.nivel + (a.techoAlto ?? H) + caidaEn(a.techoPendiente, rc, cx, cz));
        }
      return h;
    };
    for (const vd of propuesta?.vidrios ?? []) {
      const [x0, z0] = vd.de, [x1, z1] = vd.a, L = Math.hypot(x1 - x0, z1 - z0), n = vd.hojas ?? Math.max(1, Math.round(L / .8));
      const en = (f: number, y: number) => new THREE.Vector3(x0 + (x1 - x0) * f, y, z0 + (z1 - z0) * f), alto = (f: number) => vd.h[0] + (vd.h[1] - vd.h[0]) * f;
      choques.push({ r: [Math.min(x0, x1) - .075, Math.min(z0, z1) - .075, Math.max(x0, x1) + .075, Math.max(z0, z1) + .075], y0: vd.y0 - .2, y1: Math.max(...vd.h) });
      if (vd.macizo) {
        const f = new THREE.Shape([new THREE.Vector2(0, vd.y0), new THREE.Vector2(L, vd.y0), new THREE.Vector2(L, vd.h[1]), new THREE.Vector2(0, vd.h[0])]);
        const o = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: .15, bevelEnabled: false }).translate(0, 0, -.075), muroMat);
        o.position.set(x0, 0, z0); o.rotation.y = -Math.atan2(z1 - z0, x1 - x0); o.castShadow = o.receiveShadow = true; mundo.add(o); continue;
      }
      const barra = (p: THREE.Vector3, q: THREE.Vector3, g: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(g, g, p.distanceTo(q)), hierro); o.position.copy(p).add(q).multiplyScalar(.5); o.lookAt(q); o.castShadow = true; mundo.add(o); };
      const geo = new THREE.BufferGeometry(); const P4 = [en(0, vd.y0), en(1, vd.y0), en(1, alto(1)), en(0, alto(0))];
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P4.flatMap(p => [p.x, p.y, p.z]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
      const vm = vidrioMat.clone(); vm.side = THREE.DoubleSide; mundo.add(new THREE.Mesh(geo, vm));
      barra(P4[0], P4[1], .05); barra(P4[3], P4[2], .05); for (let k = 0; k <= n; k++) if (alto(k / n) - vd.y0 > .08) barra(en(k / n, vd.y0), en(k / n, alto(k / n)), .04);
    }
    const reja = (mu: Muro) => { // alambre grueso entretejido: los verticales ondean, uno por delante y el siguiente por detrás de cada horizontal
      const base = mu.base ?? 0, alto = mu.alto ?? 1, CW = .04, CH = .15, R = .0025;
      const dx = mu.a[0] - mu.de[0], dz = mu.a[1] - mu.de[1], L = Math.hypot(dx, dz), ang = -Math.atan2(dz, dx);
      const g = new THREE.Group(); g.position.set(mu.de[0], base, mu.de[1]); g.rotation.y = ang; mundo.add(g);
      const mat = new THREE.MeshStandardMaterial({ color: '#c3c8c5', roughness: .7, metalness: 0 }), n = Math.round(L / CW);
      const postes = Math.max(1, Math.round(L / 2.7)); // los parantes que la sostienen
      for (let k = 0; k <= postes; k++) { const p = new THREE.Mesh(new THREE.BoxGeometry(.03, alto + .02, .03), mat); p.position.set(Math.min(L - .015, Math.max(.015, L * k / postes)), alto / 2, 0); p.castShadow = true; g.add(p); }
      const y0 = (alto % CH) / 2; // las hileras, centradas en la altura
      for (let y = y0; y <= alto + 1e-6; y += CH) { const h = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 6).rotateZ(Math.PI / 2), mat); h.position.set(L / 2, y, 0); g.add(h); }
      if (enMaqueta) return; // en la maqueta del universo, 270 alambres de 5 mm no se verían
      const curva = new THREE.CatmullRomCurve3(Array.from({ length: Math.ceil(alto / CH * 4) + 1 }, (_, k) => { const y = Math.min(alto, k * CH / 4); return new THREE.Vector3(0, y, Math.cos((y - y0) / CH * Math.PI) * R * 2); }));
      const im = new THREE.InstancedMesh(new THREE.TubeGeometry(curva, 28, R, 5), mat, n + 1), o = new THREE.Object3D();
      for (let k = 0; k <= n; k++) { o.position.set(L * k / n, 0, 0); o.rotation.y = k % 2 ? Math.PI : 0; o.updateMatrix(); im.setMatrixAt(k, o.matrix); }
      im.computeBoundingSphere(); g.add(im);
    };
    for (const mu of muros) {
      if (mu.tipo === 'alambre') { reja(mu); continue; }
      const baranda = mu.tipo === 'baranda';
      const t = baranda ? .05 : mu.tipo === 'medianera' ? plano.grosor.medianera : plano.grosor.interior;
      const base = mu.base ?? 0, alto = mu.alto ?? (mu.tipo === 'medianera' ? H + .6 : baranda ? 1 : H);
      const dx = mu.a[0] - mu.de[0], dz = mu.a[1] - mu.de[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, ang = -Math.atan2(dz, dx);
      const caja = (s0: number, s1: number, y0: number, y1: number, mat: THREE.Material, grosor: number) => {
        if (s1 - s0 < 1e-3 || y1 - y0 < 1e-3) return;
        if (base <= 0 && y0 === 0 && !baranda) y0 = -.3;
        const g = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, y1 - y0, grosor, Math.max(1, Math.ceil((s1 - s0) / .5))), mat), sm = (s0 + s1) / 2;
        g.position.set(mu.de[0] + ux * sm, base + (y0 + y1) / 2, mu.de[1] + uz * sm); g.rotation.y = ang;
        if (mu.hastaTecho && base > 0) { // un muro de un piso alto: su borde de arriba sigue el techo de ese piso (lo de abajo, marcos y vidrios, quedan como están)
          if (y1 >= alto - 1e-3) { const pos = g.geometry.getAttribute('position'), c = Math.cos(ang), sn = Math.sin(ang);
          for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) {
            const lx = pos.getX(i) - Math.sign(pos.getX(i)) * (t / 2 + .03), r = techoArriba(g.position.x + lx * c, g.position.z - lx * sn, base);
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
      if (mu.viga) { // la de hierro queda adentro: se ve el forro, con la veta a lo largo
        const [c, g] = lienzo(), az = rnd(41);
        g.fillStyle = '#80552f'; g.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 150; i++) { const y = az() * 512, am = 2 + az() * 5, f = az() * 6; g.strokeStyle = az() < .3 ? `rgba(190,135,80,${.1 + az() * .18})` : `rgba(48,26,10,${.1 + az() * .24})`; g.lineWidth = .6 + az() * 2.4; g.beginPath(); for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin(x / 512 * Math.PI * 2 + f) * am); g.stroke(); }
        const tx = textura(c, 1.6).tex; tx.repeat.set(L / 1.6, 1);
        const v = new THREE.Mesh(new THREE.BoxGeometry(L, alto + .018, t + .06), new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: 1.5, roughness: .7, emissive: '#80552f', emissiveIntensity: opts?.maqueta ? 0 : .12 }));
        v.position.set((mu.de[0] + mu.a[0]) / 2, base + alto / 2 - .011, (mu.de[1] + mu.a[1]) / 2); v.rotation.y = ang; v.castShadow = v.receiveShadow = true; mundo.add(v);
      }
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
        if (ab.tipo === 'puerta-ventana') { // corrediza de vidrio de dos hojas, abierta: las dos hojas apiladas en la primera mitad, la otra mitad libre para pasar
          const m = ab.en + ab.ancho / 2; // una hoja fija y la otra se corre sola al acercarse
          pieza(ab.en + f, m + f / 2, a0 + f, a1 - f, vidrioMat, .02);
          pieza(m - f / 2, m + f / 2, a0, a1, marcoMat, .05, false); // el parante de la hoja fija
          pieza(ab.en, ab.en + ab.ancho, 0, .02, marcoMat, t + .04, false); // el umbral con su riel
          const g = new THREE.Group(), an = ab.ancho / 2 - f, al = a1 - a0 - f - .03, corre = new THREE.Group();
          g.position.set(mu.de[0] + ux * m, base + a0 + .025, mu.de[1] + uz * m); g.rotation.y = -Math.atan2(uz, ux); mundo.add(g); g.add(corre);
          const H1 = (w: number, h: number, d: number, x: number, y: number, ma: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ma); o.position.set(x, y, .045); o.castShadow = ma !== vidrioMat; corre.add(o); };
          for (const x of [f / 2, an - f / 2]) H1(f, al, .035, x, al / 2, marcoMat); for (const y of [f / 2, al - f / 2]) H1(an, f, .035, an / 2, y, marcoMat);
          H1(an - 2 * f, al - 2 * f, .012, an / 2, al / 2, vidrioMat); H1(.02, .22, .06, an - f / 2, 1.05, herrajeMat);
          puertas.push({ hoja: corre, x: mu.de[0] + ux * (m + an / 2), z: mu.de[1] + uz * (m + an / 2), y: base, cerca: 1.3, corre: -an + .02 });
        } else if (ab.tipo !== 'puerta') { // vidrio, con un travesaño al medio en los ventanales
          pieza(ab.en + f, ab.en + ab.ancho - f, a0, a1 - f, vidrioMat, .02);
          pieza(ab.en, ab.en + ab.ancho, a0, a0 + f, marcoMat, t + .02, false);
          if (ab.tipo === 'ventanal') pieza(ab.en + ab.ancho / 2 - f / 2, ab.en + ab.ancho / 2 + f / 2, a0, a1, marcoMat, t + .02, false);
        } else if (ab.hoja) { // la hoja: bastidor de madera, tablero abajo y vidrio partido arriba; se abre sola al acercarse (Eze, 2026-12-29)
          const an = ab.ancho - 2 * f - .01, al = a1 - a0 - f - .02, b = .1, zoc = .75, eje = new THREE.Group(), g = new THREE.Group(), giro = -Math.atan2(uz, ux);
          const haciaFin = ab.bisagra ? 1 : -1, fin = ab.bisagra ? ab.en + f + .003 : ab.en + ab.ancho - f - .003, afuera = ab.hoja[1] === '+' ? 1 : -1, sg = afuera * (ab.hoja[0] === 'x' ? Math.sin(giro) : Math.cos(giro)) > 0 ? 1 : -1;
          g.position.set(mu.de[0] + ux * fin, base + a0 + .012, mu.de[1] + uz * fin); g.rotation.y = giro; g.translateZ(sg * (t / 2 - .025)); mundo.add(g); g.add(eje); // la bisagra, del lado al que abre
          const H1 = (w: number, h: number, d: number, x: number, y: number, ma: THREE.Material, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ma); o.position.set(haciaFin * x, y, z); o.castShadow = ma !== vidrioMat; o.receiveShadow = true; eje.add(o); };
          for (const x of [b / 2, an - b / 2]) H1(b, al, .045, x, al / 2, marcoMat);
          for (const y of [b / 2, zoc, al - b / 2]) H1(an - 2 * b, b, .045, an / 2, y, marcoMat);
          H1(an - 2 * b, zoc - b, .02, an / 2, zoc / 2, marcoMat); H1(an - 2 * b - .12, zoc - b - .16, .034, an / 2, zoc / 2 + .01, marcoMat);
          if (ab.maciza) { const h = al - zoc - b; H1(an - 2 * b, h, .02, an / 2, (al + zoc) / 2, marcoMat); H1(an - 2 * b - .12, h - .16, .034, an / 2, (al + zoc) / 2, marcoMat); }
          else { H1(an - 2 * b, al - zoc - b, .012, an / 2, (al + zoc) / 2, vidrioMat); H1(an - 2 * b, .03, .03, an / 2, (al + zoc) / 2 + .02, marcoMat); }
          for (const s of [-1, 1]) { H1(.035, .2, .008, an - b / 2, 1.02, herrajeMat, s * .027); H1(.13, .018, .018, an - b / 2 - .04, 1.06, herrajeMat, s * .055); H1(.018, .018, .04, an - b / 2, 1.06, herrajeMat, s * .04); }
          const m = ab.en + ab.ancho / 2; puertas.push({ hoja: eje, x: mu.de[0] + ux * m, z: mu.de[1] + uz * m, y: base + a0, cerca: ab.maciza ? 1.05 : 1.5, abre: -haciaFin * sg * 1.55 });
        }
      }
      tramo(s, baranda ? L : L + t / 2);
      // una piel de 6 mm sobre una cara, recortada en puertas y ventanas: el muro sigue con su color del otro lado y en las
      // puntas que se meten en los vecinos. `techoEn`: hasta dónde llega (altura del mundo) en cada punto, si no es todo el muro
      const pielDe = (cara: string, mat: THREE.Material, p0: number, p1: number, desde = -.3, techoEn?: (x: number, z: number) => number) => {
        const off = (t / 2 + .003) * (cara[1] === '+' ? 1 : -1);
        const parte = (s0: number, s1: number, y0: number, y1: number) => {
          s0 = Math.max(s0, p0); s1 = Math.min(s1, p1); y0 = Math.max(y0, desde); if (s1 - s0 < .005 || y1 - y0 < .005) return;
          const sm = (s0 + s1) / 2, g = new THREE.BoxGeometry(s1 - s0, y1 - y0, .006, techoEn ? Math.ceil((s1 - s0) / .25) : 1);
          if (techoEn) { const pos = g.getAttribute('position'), ym = (y0 + y1) / 2;
            for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) { const q = sm + pos.getX(i); pos.setY(i, Math.max(y0, Math.min(y1, techoEn(mu.de[0] + ux * q, mu.de[1] + uz * q) - base)) - ym); } }
          const m = new THREE.Mesh(g, mat);
          m.position.set(mu.de[0] + ux * sm + (cara[0] === 'x' ? off : 0), base + (y0 + y1) / 2, mu.de[1] + uz * sm + (cara[0] === 'z' ? off : 0));
          m.rotation.y = ang; m.receiveShadow = true; mundo.add(m); if (mu.enPlano === false) techos.push(m);
        };
        let c0 = p0; const pie = base <= 0 ? -.3 : 0; // hasta debajo del piso: la parte de la entrada está un escalón más abajo
        for (const ab of [...(mu.aberturas ?? [])].sort((p, q) => p.en - q.en)) {
          const def = POR_TIPO[ab.tipo], a0 = ab.antepecho ?? def.antepecho;
          parte(c0, ab.en, pie, alto); parte(ab.en, ab.en + ab.ancho, a0 > 0 ? pie : 0, a0); parte(ab.en, ab.en + ab.ancho, a0 + (ab.alto ?? def.alto), alto);
          c0 = ab.en + ab.ancho;
        }
        parte(c0, p1, pie, alto);
      };
      for (const pi of [mu.pintura ?? []].flat()) pielDe(pi.cara, new THREE.MeshStandardMaterial({ color: pi.color, roughness: 1 }), pi.de ?? 0, pi.a ?? L);
      // por dentro las paredes son blancas (Eze, 2026-12-28): los muros interiores ya lo son; una medianera, sólo en la cara que da a un ambiente, hasta su techo
      if (mu.tipo === 'medianera' && (Math.abs(ux) < 1e-3 || Math.abs(uz) < 1e-3)) {
        const enZ = Math.abs(ux) < 1e-3, eje = enZ ? mu.de[0] : mu.de[1], o0 = enZ ? mu.de[1] : mu.de[0], sen = enZ ? uz : ux;
        for (const a of ambientes) if (!a.exterior && a.id !== 'galeria' && a.id !== 'pasillo-patio') for (const rc of a.rects) {
          const [b0, b1, l0, l1] = enZ ? [rc[0], rc[2], rc[1], rc[3]] : [rc[1], rc[3], rc[0], rc[2]];
          const lado = Math.abs(b0 - eje) < .02 ? '+' : Math.abs(b1 - eje) < .02 ? '-' : ''; if (!lado) continue;
          const q = [(l0 - o0) * sen, (l1 - o0) * sen].sort((m, n) => m - n), p0 = Math.max(0, q[0]), p1 = Math.min(L, q[1]); if (p1 - p0 < .02) continue;
          const n = a.nivel ?? 0; if (n + (a.techoAlto ?? H) + (a.techoPendiente?.caida ?? 0) <= base) continue;
          pielDe((enZ ? 'x' : 'z') + lado, muroMat, p0, p1, base > 0 ? Math.max(0, n - base) : n - base - (a.piso === 'hueco' ? .22 : 0), (x, z) => n + (a.techoAlto ?? H) + caidaEn(a.techoPendiente, rc, x, z));
        }
      }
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
      const escSel = e;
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
        const madera = (escSel as any).huellas ? new THREE.MeshStandardMaterial({ color: (escSel as any).huellas, roughness: .55 }) : null;
        if (madera) for (let i = 1; i < n; i++) { // la tapa de madera de cada huella, con su nariz de 3 cm
          const s0 = (i - 1) * t - .03, s1 = i * t, cx = tr.de[0] + ux * (s0 + s1) / 2, cz = tr.de[1] + uz * (s0 + s1) / 2;
          const tapa = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(ux) > .5 ? s1 - s0 : w, .035, Math.abs(ux) > .5 ? w : s1 - s0), madera);
          tapa.position.set(cx, tr.desde + i * h + .0175, cz); tapa.castShadow = tapa.receiveShadow = true; mundo.add(tapa);
        }
        for (const lado of tr.pasamanos ?? []) { // pasamanos de madera contra la pared, con sus soportes
          const sg = lado === 'izq' ? 1 : -1, ox = uz * sg * (w / 2 + .02), oz = -ux * sg * (w / 2 + .02), ix = uz * sg * (w / 2 - .06), iz = -ux * sg * (w / 2 - .06);
          const mat = madera ?? new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: .5 });
          const p0 = new THREE.Vector3(tr.de[0] + ix - ux * .1, tr.desde + h + .9, tr.de[1] + iz - uz * .1), p1 = new THREE.Vector3(tr.a[0] + ix + ux * .1, tr.hasta + .9, tr.a[1] + iz + uz * .1);
          const pm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 4, .025, 10), mat); pm.castShadow = true; mundo.add(pm);
          for (const f of [.12, .5, .88]) { const q = p0.clone().lerp(p1, f), sop = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .08, 6), hierro); sop.position.set(q.x + (ox - ix) / 2, q.y - .03, q.z + (oz - iz) / 2); sop.rotation.set(Math.abs(uz) > .5 ? 0 : Math.PI / 2, 0, Math.abs(uz) > .5 ? Math.PI / 2 : 0); mundo.add(sop); }
          if ((escSel as any).luces) for (let i = 2; i < n; i += 3) { // una baliza baja en la pared, cada tres escalones
            const s0 = (i - .5) * t, k = (w / 2 - .008) / (w / 2 + .02), bx = tr.de[0] + ux * s0 + ox * k, bz = tr.de[1] + uz * s0 + oz * k;
            const b = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(ux) > .5 ? .14 : .015, .05, Math.abs(ux) > .5 ? .015 : .14), new THREE.MeshBasicMaterial({ color: '#ffe1ad' }));
            b.position.set(bx, tr.desde + i * h + .3, bz); mundo.add(b);
          }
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
        if (e.huellas) { const tapa = new THREE.Mesh(new THREE.BoxGeometry(w, .035, dd), new THREE.MeshStandardMaterial({ color: e.huellas, roughness: .55 })); tapa.position.set(d.r[0] + w / 2, d.y + .0175, d.r[1] + dd / 2); tapa.receiveShadow = true; mundo.add(tapa); }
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
      for (const sa of [...(propuesta?.quita?.sanitarios ? [] : plano.sanitarios ?? []), ...(propuesta?.sanitarios ?? [])]) {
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
        const y0 = mb.y ?? pisoMueble(mb.en[0], mb.en[1], (mb as any).pisos), g = new THREE.Group(); g.position.set(mb.en[0], y0, mb.en[1]); g.rotation.y = ROT[mb.mira];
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
          const asientos: THREE.Mesh[] = [];
          for (let k = 0; k < n; k++) { const cx = -w / 2 + br + cw * (k + .5); asientos.push(B(cw - .02, .14, d - .24, cx, .45, .2 + (d - .2) / 2, tela)); B(cw - .06, .38, .14, cx, .66, .27, tela, -.18); } // almohadones
          for (const xs of [-1, 1]) for (const zs of [.06, d - .06]) B(.05, .16, .05, xs * (w / 2 - .06), .08, zs, pata);
          if (mb.cama) { // sofá cama a la italiana (Eze, 2026-12-29): los asientos se guardan en la base y sale un colchón de 1,95 entre los brazos; la mesa ratona (`aparta`) se corre sola
            choca = false; g.updateMatrixWorld();
            const an = w - 2 * br - .02, z0 = .21, U = (ww: number, h: number, x: number, y: number, m: THREE.Material) => { const o = B(ww, h, 1, x, y, 0, m); return o; };
            const colchon = U(an, .16, 0, .45, M('#f3efe8', .95)), somier = U(an - .04, .03, 0, .355, M('#3b3e41', .5)), manta = U(an + .01, .04, 0, .535, M('#55695f', .95));
            const almohadas = [-1, 1].map(s => B(an / 2 - .08, .12, .36, s * an / 4, .585, .56, M('#fbf8f1', .95))), patas = [-1, 1].map(s => B(.035, .34, .035, s * (an / 2 - .08), .17, 0, M('#3b3e41', .5)));
            const suelo = (ax: number, az: number, bx: number, bz: number) => { const p = g.localToWorld(new THREE.Vector3(ax, 0, az)), q = g.localToWorld(new THREE.Vector3(bx, 0, bz)); return [Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z)] as Rect; };
            const cuerpo = { r: suelo(-w / 2, 0, w / 2, d), y0, y1: y0 + 1.2 }, cama = { r: suelo(-an / 2, 0, an / 2, d), y0, y1: y0 + .6 }; choques.push(cuerpo, cama);
            const armar = (e: number) => {
              const baja = Math.min(1, e * 4), sale = Math.max(0, (e - .2) / .8), L = d - z0 - .03 + (1.95 - d + z0 + .03) * sale, hay = e > .2;
              for (const a of asientos) { a.position.y = .45 - .18 * baja; a.scale.x = 1 - .02 * baja; }
              for (const o of [colchon, somier, manta, ...patas]) o.visible = hay;
              colchon.scale.z = L; colchon.position.z = z0 + L / 2; somier.scale.z = L - .04; somier.position.z = z0 + L / 2;
              const lm = Math.max(.01, L - .62); manta.scale.z = lm; manta.position.z = z0 + .62 + lm / 2 + .005; for (const p of patas) p.position.z = z0 + L - .08;
              for (const a of almohadas) a.visible = e > .85;
              cama.r = suelo(-an / 2, 0, an / 2, hay ? z0 + L : d);
              for (const q of apartables) { q.g.position.x = q.de[0] + (q.a[0] - q.de[0]) * baja; q.g.position.z = q.de[1] + (q.a[1] - q.de[1]) * baja; const dx = q.g.position.x - q.de[0], dz = q.g.position.z - q.de[1]; q.choque.r = [q.r[0] + dx, q.r[1] + dz, q.r[2] + dx, q.r[3] + dz]; }
            };
            const p = g.localToWorld(new THREE.Vector3(w / 2 - .15, 0, d + .1)), clave = 'sofá ' + mb.en.join(','), ext = lonaGuardada.get(clave) ?? 0;
            armar(ext); lonas.push({ clave, en: [p.x, y0 + 1.2, p.z], ext, meta: ext, armar, textos: ['E · abrir el sofá cama', 'E · guardar la cama'] });
          }
        } else if (mb.tipo === 'mesa-ratona') {
          const w = mb.ancho ?? .9; B(w, .04, .5, 0, .4, 0, teca); for (const xs of [-1, 1]) for (const zs of [-1, 1]) B(.04, .38, .04, xs * (w / 2 - .05), .19, zs * .2, teca);
          B(w - .1, .02, .4, 0, .12, 0, teca); C(.08, .06, .12, .2, .48, 0, M('#d9cbb0', .5)); // un estante abajo y un cuenco
          if (mb.aparta) { // le hace lugar al sofá cama (en el plano, después del sofá)
            choca = false; g.updateMatrixWorld(); const bx = new THREE.Box3().setFromObject(g), r: Rect = [bx.min.x, bx.min.z, bx.max.x, bx.max.z], choque = { r, y0, y1: y0 + 1.2 }; choques.push(choque);
            apartables.push({ g, de: [g.position.x, g.position.z], a: mb.aparta, r, choque }); for (const l of lonas) if (l.textos) l.armar(l.ext);
          }
        } else if (mb.tipo === 'colchon') { // un colchón bajo, sobre una tarima: almohadones contra la pared y una manta
          const w = mb.ancho ?? 1.2, L = mb.largo ?? 1.9;
          B(w, .16, L, 0, .08, L / 2, M('#ece6da', .95));
          B(w - .04, .03, L * .5, 0, .175, L * .68, M('#8a4b36', .95));
          for (const k of [-1, 1]) B(w * .42, .13, .32, k * w * .23, .225, .24, M(k < 0 ? '#c9a46a' : '#55695f', .95));
          choca = false;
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
          if (mb.suelto) { B(.24, .2, .18, -.14, .95, .2, M('#d97a3a', .6)); B(.14, .24, .1, .14, .97, .18, M('#6fa3c7', .5)); } // sin pared detrás: el jabón, encima
          else { B(.62, .025, .35, 0, 1.3, .175, madera); B(.62, .025, .35, 0, 1.6, .175, madera);            // estantes (bajo el tanque)
          B(.24, .2, .18, -.14, 1.41, .15, M('#d97a3a', .6)); B(.14, .24, .1, .14, 1.43, .12, M('#6fa3c7', .5)); } // jabón y botellas
        } else if (mb.tipo === 'pileta-lavar') { // pileta de lavar: mesada con bacha honda de acero, bajo mesada, estante y canilla
          const w = mb.ancho ?? 1.2, frente = M('#e4ded2', .6), mesada = M('#4a4641', .35), acero = M('#b9bcbf', .3, .7);
          B(w, .86, .6, 0, .43, .3, frente);
          for (let x = -w / 2 + .3; x < w / 2; x += .6) B(.005, .7, .005, x, .45, .601, M('#8f877b', .6));
          B(w + .02, .04, .64, 0, .88, .32, mesada);
          B(.55, .02, .45, -w / 2 + .38, .9, .3, acero); B(.5, .25, .4, -w / 2 + .38, .77, .3, M('#55595c', .4, .5)); // la bacha honda
          C(.015, .015, .32, -w / 2 + .38, 1.06, .06, acero, 8); B(.03, .025, .2, -w / 2 + .38, 1.2, .14, acero);
          B(w, .025, .28, 0, 1.55, .14, madera);                                                       // un estante
          for (let k = 0; k < 4; k++) B(.09, .12 + (k % 2) * .05, .09, -w / 2 + .2 + k * .2, 1.63 + (k % 2) * .025, .14, M(['#f2efe8', '#7fb0a5', '#e8c36a', '#c9d2d6'][k], .5));
        } else if (mb.tipo === 'tender') { // sogas con roldanas que cruzan el patio (Eze, 2026-12-29): se cuelga y se recoge parado en la terraza, la soga da la vuelta. `largo`: hasta los postes del fondo; `fondo`: cuánto más abajo está su piso
          choca = false;
          const lejos = mb.largo ?? 4.1, baja = mb.fondo ?? 3.8, hy = 1.38, cerca0 = .24, lej = lejos - .12, R = .055, hierro = M('#1c1d1f', .5, .5), soga = M('#f3efe4', .8), rueda = M('#c9cdd0', .35, .6), xs = [-.55, 0, .55];
          for (const s of [-1, 1]) B(.05, 2.1, .05, s * .8, 1.05, .1, hierro); B(1.65, .05, .05, 0, 2.1, .1, hierro); // el caballete, en la línea de la baranda; el travesaño pasa por encima de la cabeza
          for (const x of [-1.1, .88]) B(.06, hy + .1 + baja, .06, x, (hy + .1 - baja) / 2, lejos, hierro); B(2.04, .06, .06, -.11, hy + .1, lejos, hierro); // los postes del fondo, desde el piso del patio
          for (const x of xs) { for (const z of [cerca0, lej]) { C(R, R, .022, x, hy, z, rueda, 24).rotation.z = Math.PI / 2; const s = z < 1 ? 2.1 - hy : .1; B(.014, s, .014, x + .02, hy + s / 2, z, hierro); B(.014, .014, .16, x + .02, hy + s, z + (z < 1 ? -.07 : .06), hierro); }
            for (const s of [-1, 1]) C(.004, .004, lej - cerca0, x, hy + s * R, (cerca0 + lej) / 2, soga, 6).rotation.x = Math.PI / 2; }
          // la ropa: [soga, lugar (m desde la terraza), ancho, alto, color, forma]
          const paño = (w: number, h: number, f: string) => { const s = new THREE.Shape(), p = f === 'remera' ? [[-w * .3, 0], [w * .3, 0], [w * .5, -.12], [w * .42, -.24], [w * .3, -.17], [w * .3, -h], [-w * .3, -h], [-w * .3, -.17], [-w * .42, -.24], [-w * .5, -.12]] : f === 'pantalon' ? [[-w / 2, 0], [w / 2, 0], [w / 2, -h], [w * .07, -h], [0, -h * .3], [-w * .07, -h], [-w / 2, -h]] : [[-w / 2, 0], [w / 2, 0], [w / 2, -h], [-w / 2, -h]];
            p.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); return new THREE.ExtrudeGeometry(s, { depth: .008, bevelEnabled: false }); };
          const ropa = ([[0, .75, 1.15, .95, '#f4efe4', 'paño'], [0, 2.1, 1.15, .95, '#dfe8ea', 'paño'], [0, 3.1, .5, .75, '#7fb0a5', 'paño'], [1, .55, .7, .68, '#c65a3a', 'remera'], [1, 1.35, .7, .66, '#f4efe4', 'remera'], [1, 2.15, .7, .68, '#5b7a99', 'remera'], [1, 2.95, .4, .95, '#38506b', 'pantalon'],
            [2, .5, .5, .8, '#e8c36a', 'paño'], [2, 1.1, .5, .8, '#e8c36a', 'paño'], [2, 1.75, .4, .92, '#6b6257', 'pantalon'], [2, 2.45, .65, .62, '#8fa87a', 'remera'], [2, 3.1, .35, .5, '#f4efe4', 'paño']] as [number, number, number, number, string, string][]).map(([k, u, w, h, col, f], i) => {
            const p = new THREE.Group(), m = new THREE.Mesh(paño(w, h, f), new THREE.MeshStandardMaterial({ color: col, roughness: 1, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; p.add(m);
            for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.012, .06, .022), madera); b.position.set(s * w * (f === 'remera' ? .26 : .42), 0, .004); p.add(b); } // los broches
            p.position.set(xs[k], hy - R, 0); p.rotation.set(0, Math.PI / 2, 0); m.rotation.x = .05 * Math.sin(i * 2.3); g.add(p); return { p, u, w }; });
          C(.27, .21, .3, -.35, .15, -.75, M('#b98d57', .9), 24); C(.245, .245, .01, -.35, .301, -.75, M('#5b452c', 1), 24); // el canasto
          const monton = [['#f4efe4', 0, 0], ['#c65a3a', .1, .06], ['#5b7a99', -.1, .05], ['#e8c36a', .02, -.11]].map(([col, x, z]) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 1), M(col as string, 1)); m.scale.y = .6; m.position.set(-.35 + (x as number), .3, -.75 + (z as number)); m.castShadow = true; g.add(m); return m; });
          const tramo = lej - cerca0, clave = 'tender ' + mb.en.join(','), ext = lonaGuardada.get(clave) ?? 1;
          const armar = (e: number) => { for (const r of ropa) { const z = r.u - (1 - e) * tramo; r.p.visible = z > r.w / 2 - .1; r.p.position.z = cerca0 + z; } monton.forEach((m, i) => { m.visible = e < .8 - i * .2; }); }; // cada prenda viaja con la soga y, al llegar a la mano, va al canasto
          armar(ext); g.updateMatrixWorld(true); const q = g.localToWorld(new THREE.Vector3(0, 0, -.45)); lonas.push({ clave, en: [q.x, y0 + 1.2, q.z], ext, meta: ext, armar, vel: .22, textos: ['E · tender la ropa', 'E · recoger la ropa'] });
        } else if (mb.tipo === 'cocina-chica') { // la cocinita del lavadero de arriba (Eze, 2026-12-29): heladera bajo mesada, una bacha honda que también es la de lavar, anafe de dos y extractor a la calle por la pared del costado. +x local: la heladera
          const w = mb.ancho ?? 1.95, frente = M('#e4ded2', .6), mesada = M('#4a4641', .35), acero = M('#b9bcbf', .3, .7), hondo = M('#55595c', .4, .5), junta = M('#8f877b', .6), negro = M('#15171a', .2), blanco = M('#eef0f0', .35), roble = M('#a97c4c', .62);
          const xf = w / 2 - .29, xb = .09, xa = -w / 2 + .365; // centros: la heladera, la bacha, el anafe
          B(w - .56, .78, .56, -.28, .47, .28, frente); B(w, .08, .5, 0, .04, .25, M('#5a554d', .7)); B(w + .01, .04, .62, 0, .88, .31, mesada); B(w, .5, .012, 0, 1.15, .006, M('#dfe7e2', .3)); // muebles, zócalo, mesada y el revestimiento
          for (const x of [xb + .25, xb - .25, xa + .3]) B(.005, .74, .005, x, .47, .562, junta); B(.62, .005, .005, xa, .66, .562, junta);
          for (const x of [xb + .19, xb - .19]) B(.014, .16, .02, x, .74, .57, negro); B(.2, .014, .02, xa, .76, .57, negro); B(.2, .014, .02, xa, .56, .57, negro);
          B(.52, .78, .55, xf, .46, .285, blanco); B(.5, .75, .02, xf, .465, .57, blanco); B(.02, .3, .025, xf - .21, .6, .59, acero); // la heladera
          B(.46, .012, .42, xb, .903, .31, acero); B(.41, .02, .36, xb, .903, .32, hondo); C(.014, .014, .3, xb, 1.05, .07, acero, 10); B(.026, .022, .2, xb, 1.2, .16, acero); // la bacha
          B(.31, .01, .52, xa, .906, .31, negro); for (const z of [.19, .43]) { const o = new THREE.Mesh(new THREE.TorusGeometry(z < .3 ? .07 : .085, .003, 6, 32), M('#9aa1a5', .4)); o.rotation.x = Math.PI / 2; o.position.set(xa, .912, z); g.add(o); } // el anafe
          C(.085, .08, .1, xa, .963, .19, M('#c65a3a', .4), 24); C(.088, .088, .012, xa, 1.018, .19, M('#c65a3a', .4), 24); B(.03, .02, .16, xa, .99, .33, negro); // una cacerola
          B(.5, .1, .42, xa, 1.6, .21, acero); B(.42, .006, .34, xa, 1.547, .21, hondo); C(.05, .05, w / 2 + .3 + xa, (xa - w / 2 - .3) / 2, 1.61, .34, acero, 18).rotation.z = Math.PI / 2; // el extractor y su caño, derecho a la pared de la terraza
          const aw = w / 2 - (xa + .3); B(aw, .62, .32, w / 2 - aw / 2, 1.83, .16, frente); for (const k of [1, 2]) B(.005, .6, .005, w / 2 - aw * k / 3, 1.83, .322, junta); for (const k of [0, 1, 2]) B(.1, .012, .02, w / 2 - aw * (k + .5) / 3, 1.55, .325, negro); // las alacenas
          B(aw - .1, .008, .02, w / 2 - aw / 2, 1.515, .26, new THREE.MeshBasicMaterial({ color: '#ffe8c4' })); // la tira de luz
          C(.075, .065, .17, xb + .52, .985, .2, acero, 20); C(.02, .02, .02, xb + .52, 1.08, .2, negro, 10); B(.02, .1, .03, xb + .61, 1.0, .2, negro); // la pava
          B(.26, .02, .2, xb - .42, .91, .4, roble); C(.04, .035, .09, xb + .78, .945, .3, M('#c9775a', .6), 16); C(.04, .035, .09, xb + .68, .945, .4, M('#7fb0a5', .6), 16); // tabla y tazas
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
        } else if (mb.tipo === 'mesa-grande') { // la mesa del comedor: roble, sillas de a 70 cm por lado y una en cada cabecera
          const w = mb.ancho ?? 2.2, d = mb.fondo ?? .9, roble = M('#a97c4c', .6), osc = M('#6b4a2e', .7), junco = M('#cdb68a', .95);
          B(w, .045, d, 0, .735, 0, roble); B(w - .24, .08, .03, 0, .67, d / 2 - .1, roble); B(w - .24, .08, .03, 0, .67, -d / 2 + .1, roble);
          for (const xs of [-1, 1]) for (const zs of [-1, 1]) B(.075, .71, .075, xs * (w / 2 - .1), .355, zs * (d / 2 - .09), roble);
          const silla = (x: number, z: number, ry: number) => { // mirando a la mesa: el respaldo del lado de afuera
            const sl = new THREE.Group(); sl.position.set(x, 0, z); sl.rotation.y = ry; g.add(sl);
            const P = (ww: number, hh: number, dd: number, px: number, py: number, pz: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; sl.add(m); };
            P(.43, .03, .42, 0, .45, 0, junco); for (const xx of [-.195, .195]) { P(.035, .45, .035, xx, .225, .19, osc); P(.035, .84, .035, xx, .42, -.2, osc); }
            for (const yy of [.6, .74]) P(.39, .05, .02, 0, yy, -.2, osc);
          };
          const n = Math.floor(w / .7);
          for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * .68; silla(x, d / 2 + .12, Math.PI); silla(x, -d / 2 - .12, 0); }
          silla(w / 2 + .12, 0, -Math.PI / 2); silla(-w / 2 - .12, 0, Math.PI / 2);
          C(.13, .07, .08, 0, .8, 0, M('#d8d2c4', .5), 24);                                            // un bol con naranjas
          for (const [x, z] of [[-.04, .02], [.05, .03], [0, -.05]]) { const o = new THREE.Mesh(new THREE.SphereGeometry(.04, 14, 10), M('#e08a2c', .6)); o.position.set(x, .85, z); g.add(o); }
        } else if (mb.tipo === 'barra') { // tapa de madera sobre una pared baja, con vuelo a los dos lados
          const w = mb.ancho ?? 2, h = mb.largo ?? 1, d = mb.fondo ?? .42;
          B(w, .045, d, 0, h + .022, 0, M('#a97c4c', .55));
          C(.05, .035, .16, -w / 2 + .35, h + .125, .02, barro, 18); const f = new THREE.Mesh(new THREE.IcosahedronGeometry(.12, 1), verde2); f.position.set(-w / 2 + .35, h + .29, .02); f.castShadow = true; g.add(f); // una maceta de hierbas
          choca = false;                                                                             // choca la pared de abajo
        } else if (mb.tipo === 'mesada') { // un frente de cocina: bajo mesada, mesada de piedra, y donde diga la pileta y el anafe con horno y campana
          const w = mb.ancho ?? 2.4, frente = M('#e9e4d8', .55), piedra = M('#3d3a37', .35), acero = M('#b9bcbf', .3, .7), junta = M('#a59d8e', .6), vid = M('#121316', .2, .2);
          B(w, .78, .58, 0, .47, .29, frente); B(w, .08, .5, 0, .04, .25, M('#4a453d', .8)); B(w, .04, .63, 0, .88, .315, piedra);
          for (let x = -w / 2 + .6; x < w / 2 - .1; x += .6) B(.006, .72, .004, x, .47, .582, junta);
          B(w, .02, .004, 0, .8, .582, junta);
          if (mb.pileta !== undefined) { const x = mb.pileta; B(.62, .008, .42, x, .903, .32, acero); B(.54, .006, .34, x, .908, .32, M('#6a6e71', .4, .5)); C(.014, .014, .3, x, 1.05, .07, acero, 10); B(.02, .02, .18, x, 1.2, .15, acero); }
          if (mb.anafe !== undefined) { const x = mb.anafe;
            B(.6, .012, .5, x, .907, .32, vid); for (const xs of [-.14, .14]) for (const zs of [-.11, .11]) C(.075, .075, .02, x + xs, .92, .32 + zs, M('#2b2c2e', .6, .4), 18);
            B(.58, .56, .01, x, .47, .588, vid); B(.46, .018, .03, x, .7, .605, acero);                 // el horno
            B(.7, .07, .48, x, 1.66, .24, acero); B(.28, 1.7, .28, x, 2.54, .15, acero); }              // la campana y su caño
          if (mb.freezer !== undefined) { const x = mb.freezer; // freezer bajo mesada: tres cajones de acero, 60 cm
            B(.59, .76, .012, x, .465, .586, acero); for (const y of [.33, .59]) B(.59, .006, .004, x, y, .594, M('#5b5e61', .5));
            for (const y of [.29, .55, .8]) B(.36, .014, .022, x, y, .605, M('#8d9093', .3, .7)); }
        } else if (mb.tipo === 'perchero') { // perchero de roble con estante y ganchos, y un banquito para calzarse (Eze, 2026-12-28)
          const w = mb.ancho ?? 1.1, roble = M('#8a5f3a', .6), hierro = M('#24262a', .5, .6), n = 6;
          B(w, .14, .022, 0, 1.72, .012, roble); B(w, .025, .24, 0, 1.86, .12, roble);
          for (const x of [-1, 1]) B(.02, .1, .18, x * (w / 2 - .06), 1.8, .1, hierro);
          const gx = (k: number) => -w / 2 + (k + .5) * w / n;
          for (let k = 0; k < n; k++) { C(.008, .008, .09, gx(k), 1.7, .065, hierro, 8).rotation.x = Math.PI / 2; C(.015, .015, .02, gx(k), 1.7, .11, hierro, 10).rotation.x = Math.PI / 2; }
          for (const [k, col, largo] of [[0, '#3c4a5c', .85], [2, '#7a5a34', .72], [5, '#4c5a43', .95]] as const) { // tres abrigos colgados
            const t = M(col, .95); C(.09, .2, largo, gx(k), 1.66 - largo / 2, .11, t, 14).scale.z = .42;
            for (const x of [-1, 1]) { const m = C(.045, .05, largo * .72, gx(k) + x * .135, 1.58 - largo * .36, .12, t, 10); m.rotation.z = x * .1; }
          }
          C(.15, .16, .015, w / 2 - .25, 1.88, .12, M('#c9b48a', .95), 24); C(.08, .09, .1, w / 2 - .25, 1.935, .12, M('#c9b48a', .95), 20); // un sombrero
          B(w, .035, .32, 0, .44, .17, roble); B(w - .08, .02, .28, 0, .16, .17, roble);
          for (const x of [-1, 1]) for (const z of [.04, .3]) B(.03, .43, .03, x * (w / 2 - .04), .215, z, hierro);
          for (const [x, col] of [[-.32, '#2b2422'], [-.21, '#2b2422'], [.12, '#8f8b82'], [.23, '#8f8b82']] as const) B(.085, .08, .25, x, .21, .17, M(col, .8));
        } else if (mb.tipo === 'mesa-dos') { // mesita redonda de café con dos sillas enfrentadas, contra un ventanal (Eze, 2026-12-28)
          const D = mb.ancho ?? .75, zc = D / 2 + .06, roble = M('#8a5f3a', .6), hierro = M('#24262a', .5, .6), paja = M('#cbb68c', .95);
          C(D / 2, D / 2, .03, 0, .735, zc, roble, 40); C(.03, .03, .7, 0, .37, zc, hierro, 16); C(.2, .22, .025, 0, .013, zc, hierro, 30);
          for (const l of [-1, 1]) { // las sillas, mirándose
            const x = l * (D / 2 + .17);
            B(.42, .035, .42, x, .45, zc, paja);
            for (const u of [-1, 1]) { B(.035, .44, .035, x - l * .18, .22, zc + u * .18, roble); B(.035, .86, .035, x + l * .19, .43, zc + u * .18, roble); }
            for (const y of [.62, .8]) B(.025, .07, .36, x + l * .19, y, zc, roble);
          }
          const loza = M('#f2efe8', .35);
          for (const l of [-1, 1]) { C(.065, .055, .01, l * .2, .756, zc + .05, loza, 20); C(.035, .026, .055, l * .2, .788, zc + .05, loza, 18); }
          C(.045, .035, .12, 0, .81, zc - .16, M('#33584d', .5), 18); for (const [a, b] of [[0, 0], [.03, .02], [-.03, .015]]) C(.022, .022, .03, a, .92, zc - .16 + b, M('#7d8fd0', .9), 10); // un florero
        } else if (mb.tipo === 'bomba') { // bomba presurizadora con su pulmón, colgada a media altura, y la llave de la casa
          const azul = M('#2f5f8a', .45, .3), negro = M('#24262a', .5, .5), bronce = M('#b08d57', .35, .8);
          B(.5, .03, .3, 0, .32, .16, M('#a7a39b', .9));
          C(.12, .12, .26, .1, .47, .16, azul, 24); C(.1, .1, .03, .1, .615, .16, azul, 24);
          C(.07, .07, .2, -.13, .42, .16, negro, 20).rotation.z = Math.PI / 2; B(.1, .08, .1, -.13, .52, .16, negro);
          C(.016, .016, .5, -.2, .85, .1, bronce, 10); B(.09, .02, .025, -.2, .95, .13, M('#b3352a', .5));
        } else if (mb.tipo === 'placard-escalera') { // placard cerrado: bajo la escalera o contra una pared, con `inclina` pareja (Eze, 2026-12-28: cerrado en vez de estantes a la vista): las puertas siguen la pendiente; las dos altas son un ropero y se abren al acercarse
          const w = mb.ancho ?? 2.3, d = mb.fondo ?? .85, [hI, hD] = mb.inclina ?? [2, 2], n = 4, bw = w / n, e = .025, corte = 2.06;
          const roble = M('#b8915f', .65), marco = M('#a07c50', .7), dentro = M('#8a6a45', .85), negro = M('#2c2c30', .4, .6);
          const tope = (x: number) => hI + (hD - hI) * (x + w / 2) / w - .03;
          const placa = (pts: [number, number][], gr: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: gr, bevelEnabled: false }), mat); m.castShadow = m.receiveShadow = true; return m; };
          const contorno: [number, number][] = [[-w / 2, 0], [w / 2, 0], [w / 2, tope(w / 2)], [-w / 2, tope(-w / 2)]];
          g.add(placa(contorno, .085, dentro)); if (hI !== hD) B(.05, 1.46, .03, w / 2 + .014, .73, d - .02, marco); // y la tapita contra la puerta de al lado
                                                                 // el fondo
          for (const x of [-w / 2 + e / 2, 0, w / 2 - e / 2]) B(e, tope(x), d - .03, x, tope(x) / 2, (d - .03) / 2, marco);
          B(Math.hypot(w, hD - hI), e, d, 0, (hI + hD) / 2 - .015, d / 2, marco).rotation.z = Math.atan2(hD - hI, w);
          B(w, .08, d - .04, 0, .04, (d - .04) / 2, dentro);
          const pieza = (x0: number, x1: number, y0: number, techo: number | null) => { const a = x0 + .004, b = x1 - .004; return placa([[a, y0], [b, y0], [b, techo ?? tope(b) - .025], [a, techo ?? tope(a) - .025]], .022, roble); };
          const ropa = ['#3c4a5c', '#a24b2f', '#e3dccb', '#4c5a43', '#7a5a34', '#5d6f73', '#c9775a', '#2b2f38', '#d8cdb8'], ad = Math.min(.46, d - .16);
          for (let par = 0; par < n / 2; par++) { // de a dos puertas: si hay altura, un cuerpo de ropero que se abre; si no, dos puertas bajas
            const a = -w / 2 + par * 2 * bw, b = a + 2 * bw, xc = (a + b) / 2;
            if (tope(b) < corte + .15) {
              for (const s of [0, 1]) { const m = pieza(a + s * bw, a + (s + 1) * bw, .09, null); m.position.z = d - .022; g.add(m); B(.02, .16, .03, xc + (s ? .05 : -.05), 1.05, d + .015, negro); }
              continue;
            }
            B(b - a, e, d - .05, xc, corte, (d - .05) / 2, marco);                                      // el estante de arriba
            if (!par) { // para colgar
              C(.012, .012, b - a - .04, xc, corte - .09, d / 2, M('#c9ccce', .3, .8), 10).rotation.z = Math.PI / 2;
              ropa.forEach((k, i) => { const l = .8 + (i * 37 % 5) * .08; B(.05, l, ad, a + .14 + i * .108, corte - .12 - l / 2, d / 2 + .02, M(k, .95)); });
              for (const x of [-.27, .27]) B(.42, .2, .4, xc + x, .18, d - .28, M('#c7b08a', .95));
            } else for (let k = 0; k < 5; k++) { // estantes con ropa doblada; abajo, dos cajones
              const y = .62 + k * .29; B(b - a - .03, .02, d - .12, xc, y, .09 + (d - .12) / 2, marco);
              if (k < 4) for (const [j, x] of [-.34, 0, .34].entries()) for (let q = 0; q < 2 + (j + k) % 3; q++) B(.27, .045, ad - .06, xc + x, y + .035 + q * .048, d / 2 + .02, M(ropa[(j * 4 + k * 3 + q) % ropa.length], .95));
              if (k < 2) { B(b - a - .05, .24, d - .16, xc, .21 + k * .255, .09 + (d - .16) / 2, roble); B(.16, .015, .02, xc, .21 + k * .255, d - .06, negro); }
            }
            for (const s of [0, 1]) {
              const x0 = a + s * bw, x1 = x0 + bw, xb = s ? x1 : x0;
              const alta = pieza(x0, x1, corte + .005, null); alta.position.z = d - .022; g.add(alta);
              const eje = new THREE.Group(); eje.position.set(xb, 0, d - .022); g.add(eje); eje.add(pieza(x0 - xb, x1 - xb, .09, corte - .003));
              const t = new THREE.Mesh(new THREE.BoxGeometry(.02, .22, .03), negro); t.position.set(s ? -bw + .05 : bw - .05, 1.05, .037); eje.add(t);
              puertas.push({ hoja: eje, x: mb.en[0] - xc, z: mb.en[1] - d, y: y0, cerca: 1.15, abre: (s ? 1 : -1) * 1.55 }); // mira z-
            }
          }
        } else if (mb.tipo === 'aplique') { // luz de pared de afuera, un cilindro que alumbra hacia arriba y abajo; se prende en el modo noche (`y`: su altura)
          choca = false;
          B(.09, .14, .02, 0, 0, .01, negro); C(.045, .045, .2, 0, 0, .08, negro, 20);
          for (const k of [-1, 1]) C(.036, .036, .006, 0, k * .101, .08, new THREE.MeshStandardMaterial({ color: '#e9dfca', emissive: '#ffca7a', emissiveIntensity: .05, roughness: .5 }), 20);
          const l = new THREE.PointLight('#ffc98a', 4.2, 7, 2); l.position.set(0, -.05, .3); l.userData.noche = true; l.visible = false; g.add(l);
        } else if (mb.tipo === 'rejilla-aire') { // ventilación permanente de la cocina, de 15 × 15 (`y`: su centro)
          choca = false; const bl = M('#f4f2ec', .5); B(.19, .19, .012, 0, 0, .006, bl); B(.15, .15, .004, 0, 0, .013, M('#3b3e41', .8));
          for (let k = -3; k <= 3; k++) B(.15, .012, .014, 0, k * .021, .016, bl, .6);
        } else if (mb.tipo === 'mueble-plantas') { // mueble bajo y largo para plantas, delante de un ventanal: roble, dos cajones, estante abierto y una bandeja de chapa arriba para el agua (Eze, 2026-12-28)
          const w = mb.ancho ?? 2.2, d = mb.fondo ?? .36, h = mb.largo ?? .44, roble = M('#b8915f', .65), osc = M('#7d5a3a', .8), bl = M('#e9e4d8', .6), t = .025, azar = rnd(23);
          for (const x of [-1, 1]) for (const z of [.05, d - .05]) C(.013, .013, .1, x * (w / 2 - .09), .05, z, negro, 10);
          B(w, t, d, 0, .11, d / 2, roble); B(w, t, d, 0, h - t / 2, d / 2, roble); B(w, h - .12, .012, 0, .1 + (h - .1) / 2, .008, osc);
          const xs = [-w / 2 + t / 2, -w / 6, w / 6, w / 2 - t / 2]; for (const x of xs) B(t, h - .12, d - .01, x, .1 + (h - .1) / 2, d / 2, roble);
          for (const s of [-1, 1]) { const x = s * w / 3; B(w / 3 - .035, h - .17, .02, x, .1 + (h - .1) / 2, d - .012, bl); B(.12, .012, .02, x, h - .11, d + .006, negro); } // los cajones de las puntas
          for (let k = 0, x = -w / 6 + .03; k < 11; k++) { const g = .02 + azar() * .018, a = .17 + azar() * .06; B(g, a, .2, x + g / 2, .125 + a / 2, d - .14, M(['#7a2f22', '#33584d', '#c9a46a', '#2f4560', '#e4d6bd'][Math.floor(azar() * 5)], .9)); x += g + .003; }
          C(.075, .06, .15, w / 6 - .12, .2, d - .13, M('#4a5358', .5), 20);
          B(w - .06, .008, d - .05, 0, h + .004, d / 2, M('#6d7672', .45, .5)); for (const z of [.03, d - .03]) B(w - .06, .022, .006, 0, h + .012, z, M('#6d7672', .45, .5)); for (const x of [-1, 1]) B(.006, .022, d - .06, x * (w / 2 - .033), h + .012, d / 2, M('#6d7672', .45, .5));
        } else if (mb.tipo === 'aire') { // aire acondicionado: la parte de adentro, colgada (`y`: su centro)
          choca = false; const w = mb.ancho ?? .82, bl = M('#f8f8f5', .35);
          B(w, .27, .19, 0, .01, .095, bl); C(.05, .05, w, 0, -.09, .15, bl, 20).rotation.z = Math.PI / 2; B(w - .06, .012, .07, 0, -.135, .15, M('#d5d7d6', .5), .5);
          B(w - .1, .02, .1, 0, .147, .1, M('#c9cbca', .6)); B(.05, .012, .003, w / 2 - .1, -.03, .192, M('#7fe06a', .4));
        } else if (mb.tipo === 'aire-afuera') { // y la de afuera, sobre ménsulas a la pared, con su ventilador
          const w = mb.ancho ?? .78, bl = M('#eceae4', .5), rej = M('#3b3e41', .6);
          for (const s of [-1, 1]) { B(.04, .04, .4, s * (w / 2 - .1), .12, .22, negro); B(.04, .3, .03, s * (w / 2 - .1), .26, .02, negro); }
          B(w, .54, .28, 0, .42, .24, bl); C(.21, .21, .012, -.1, .42, .385, rej, 36).rotation.x = Math.PI / 2;
          for (const r of [.06, .11, .16, .205]) { const a = new THREE.Mesh(new THREE.TorusGeometry(r, .005, 6, 36), bl); a.position.set(-.1, .42, .394); g.add(a); }
          C(.05, .05, .02, -.1, .42, .39, bl, 20).rotation.x = Math.PI / 2;
        } else if (mb.tipo === 'lampara-pie') { // lámpara de pie de tres patas de roble con pantalla de lino; alumbra en el modo noche
          choca = false; const roble = M('#8a5f3a', .6);
          for (const a of [.5, 2.6, 4.7]) { const p = C(.012, .016, 1.38, Math.cos(a) * .11, .68, Math.sin(a) * .11, roble, 10); p.rotation.set(-Math.sin(a) * .16, 0, Math.cos(a) * .16); }
          C(.17, .22, .32, 0, 1.5, 0, new THREE.MeshStandardMaterial({ color: '#efe3cb', emissive: '#ffca7a', emissiveIntensity: .05, roughness: .95, side: THREE.DoubleSide }), 32).castShadow = false;
          const l = new THREE.PointLight('#ffcd92', 4.5, 7, 2); l.position.set(0, 1.55, 0); l.userData.noche = true; l.visible = false; g.add(l);
          choques.push({ r: [mb.en[0] - .16, mb.en[1] - .16, mb.en[0] + .16, mb.en[1] + .16], y0, y1: y0 + 1.6 });
        } else if (mb.tipo === 'mueble-jardin') { // mueble de jardín de teca, con techito de chapa: armario alto para las herramientas largas, mesada para trasplantar y guardado abajo (Eze, 2026-12-28)
          const w = mb.ancho ?? 1.7, d = mb.fondo ?? .45, W = .56, H1 = 1.95, x0 = -w / 2, xm = x0 + W, wb = w - W, hm = .88;
          const hierro = M('#8d9093', .35, .7), barro = M('#b5633c', .9), adentro = M('#6f4a2d', .85);
          for (const x of [x0 + .04, xm - .02, w / 2 - .04]) for (const z of [.05, d - .05]) C(.02, .02, .1, x, .05, z, hierro, 10); // patas: la madera nunca toca el piso mojado
          const tablas = (x: number, y: number, an: number, al: number, z: number) => { const n = Math.max(1, Math.round(al / .11)), h = al / n; for (let k = 0; k < n; k++) B(an, h - .006, .018, x, y + (k + .5) * h, z, teca); };
          tablas(0, .1, w, H1 - .1, .012);                                                          // el fondo de tablas
          for (const x of [x0 + .012, xm - .012]) B(.024, H1 - .1, d - .02, x, .1 + (H1 - .1) / 2, d / 2, teca);
          B(.024, hm - .1, d - .02, w / 2 - .012, .1 + (hm - .1) / 2, d / 2, teca);
          B(.045, H1 - hm, .045, w / 2 - .023, hm + (H1 - hm) / 2, d - .04, teca);                  // el parante que lleva el techito
          B(w, .024, d - .02, 0, .112, d / 2, adentro);
          const techito = B(w + .14, .012, d + .14, 0, H1 + .06, d / 2 + .04, M('#5f6d64', .45, .5)); techito.rotation.x = .16; // chapa, cae hacia adelante
          B(wb + .03, .035, d + .03, xm + wb / 2, hm + .018, d / 2 + .015, teca);                   // la mesada
          B(wb - .06, .022, .17, xm + wb / 2, 1.38, .1, teca);                                      // el estante de las macetas
          for (const [x, r] of [[.14, .06], [.31, .075], [.5, .055], [.63, .055], [.86, .07]] as [number, number][]) { C(r, r * .72, r * 1.7, xm + x, 1.391 + r * .85, .1, barro, 18); C(r * 1.08, r * 1.08, r * .4, xm + x, 1.391 + r * 1.6, .1, barro, 18); }
          C(.085, .06, .15, xm + .2, hm + .11, .26, barro, 20); C(.1, .1, .025, xm + .2, hm + .185, .26, barro, 20);
          const zinc = M('#9fb0ac', .35, .65);                                                     // la regadera
          C(.09, .1, .2, w / 2 - .27, hm + .135, .22, zinc, 22); const pico = C(.011, .018, .28, w / 2 - .46, hm + .19, .22, zinc, 10); pico.rotation.z = .85; C(.032, .02, .03, w / 2 - .565, hm + .285, .22, zinc, 14).rotation.z = .85;
          const asa = new THREE.Mesh(new THREE.TorusGeometry(.08, .009, 8, 24, Math.PI), zinc); asa.position.set(w / 2 - .27, hm + .235, .22); asa.castShadow = true; g.add(asa);
          for (let k = 0; k < 4; k++) { const x = xm + .16 + k * .15; C(.004, .004, .04, x, 1.24, .035, hierro, 6).rotation.x = Math.PI / 2; C(.012, .012, .11, x, 1.17, .05, M(k % 2 ? '#3f7a4d' : '#c9775a', .7), 10); B(k % 2 ? .012 : .05, .1, .008, x, 1.065, .05, hierro); } // las palitas, colgadas
          // en el armario alto: escoba, rastrillo, pala y la manguera
          for (const [x, col] of [[.13, '#c9a46a'], [.27, '#a8713f'], [.41, '#c9a46a']] as [number, string][]) C(.012, .012, 1.4, x0 + x, .95, .1, M(col, .7), 10);
          B(.2, .16, .05, x0 + .14, .24, .1, M('#b98a3e', 1)); B(.02, .17, .012, x0 + .27, .26, .1, hierro); B(.15, .22, .012, x0 + .41, .24, .1, hierro);
          for (let k = -3; k <= 3; k++) C(.004, .004, .1, x0 + .27 + k * .02, .2, .11, hierro, 6);
          for (let k = 0; k < 4; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.12 - (k % 2) * .012, .012, 8, 28), M('#3f7a4d', .6)); r.position.set(x0 + .3, 1.45, .2 + k * .024); g.add(r); }
          B(.32, .36, .2, xm + .3, .304, .2, M('#4c5a3a', .95)); B(.3, .28, .2, xm + .75, .264, .2, M('#c8b48a', .95)); // las bolsas de tierra
          const puerta = (xb: number, an: number, y: number, al: number, izq: boolean) => {        // de tablillas, para que ventile
            const eje = new THREE.Group(), sg = izq ? 1 : -1; eje.position.set(xb, y, d - .008); g.add(eje);
            const Q = (a: number, b: number, e: number, x: number, yy: number, z: number, m: THREE.Material, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, e), m); o.position.set(x * sg, yy, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; eje.add(o); };
            for (const x of [.025, an - .025]) Q(.05, al, .022, x, al / 2, 0, teca); for (const yy of [.03, al - .03]) Q(an, .06, .022, an / 2, yy, 0, teca);
            for (let yy = .09; yy < al - .07; yy += .055) Q(an - .09, .056, .008, an / 2, yy, 0, teca, -.5);
            Q(.016, .13, .02, an - .025, al * .55, .02, hierro);
            puertas.push({ hoja: eje, x: mb.en[0] - (d + .5), z: mb.en[1] + xb + sg * an / 2, y: y0, cerca: .8, abre: -sg * 1.75 }); // mira x-
          };
          puerta(x0 + .026, W - .052, .13, H1 - .2, true);
          puerta(xm + .004, wb / 2 - .02, .13, hm - .15, true); puerta(w / 2 - .028, wb / 2 - .02, .13, hm - .15, false);
          choca = false; choques.push({ r: [mb.en[0] - d, mb.en[1] - w / 2, mb.en[0], mb.en[1] + w / 2], y0, y1: y0 + 1.9 }); // sin las hojas
        } else if (mb.tipo === 'cortinas') { // de techo a piso, en un riel doble: visillo de lino y cortina gruesa, dos paños cada una (Eze, 2026-12-28)
          // `en`: el centro del ventanal; `ancho`, de punta a punta con lugar para los paños recogidos. ext: 0 abiertas · 1 el visillo · 2 también la gruesa
          choca = false;
          const w = mb.ancho ?? 2.9, h = (mb.largo ?? H) - .07, SEG = 8, FILAS = 10;
          B(w, .035, .17, 0, h + .05, .1, M('#f7f6f2', .7));                                      // el riel, blanco, al ras del cielorraso
          const visillo = new THREE.MeshStandardMaterial({ color: '#fbf8f1', roughness: 1, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false, emissive: '#fff8ea', emissiveIntensity: .18 });
          const gruesa = new THREE.MeshStandardMaterial({ color: mb.blackout ? '#f0e9dc' : '#e4d6bd', roughness: 1, side: THREE.DoubleSide, emissive: mb.blackout ? '#f0e9dc' : '#e4d6bd', emissiveIntensity: .16 }); // blackout: clara, con el forro que no deja pasar la luz
          const paños = [{ mat: visillo, z: .055, ond: 13, hondo: .03, min: .2 }, { mat: gruesa, z: .14, ond: 9, hondo: .05, min: .25 }].flatMap(q => (mb.junta ? [mb.junta === 'izq' ? -1 : 1] : [-1, 1]).map(lado => {
            const n = q.ond * SEG + 1, geo = new THREE.BufferGeometry(), idx: number[] = [];
            geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (FILAS + 1) * 3), 3));
            for (let j = 0; j < FILAS; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
            geo.setIndex(idx);
            const m = new THREE.Mesh(geo, q.mat); m.castShadow = q.mat === gruesa; m.receiveShadow = true; m.frustumCulled = false; g.add(m);
            return { ...q, lado, n, geo };
          }));
          const armar = (ext: number) => { for (const q of paños) {
            const e = Math.max(0, Math.min(1, q.mat === visillo ? ext : ext - 1)), largo = q.min * (mb.junta ? 1.3 : 1) + (w / (mb.junta ? 1 : 2) + (mb.junta ? 0 : .02) - q.min * (mb.junta ? 1.3 : 1)) * e, pos = q.geo.attributes.position as THREE.BufferAttribute;
            const hondo = q.hondo * (1 - .45 * e);                                                // recogida, los pliegues son más hondos
            for (let j = 0; j <= FILAS; j++) for (let i = 0; i < q.n; i++) {
              const f = i / (q.n - 1), v = j / FILAS, ang = f * q.ond * Math.PI * 2;                 // v: 0 el riel, 1 el piso
              const suelta = .75 + .25 * v + .22 * v * Math.sin(f * 7 + q.lado * 2 + q.z * 30);     // abajo cae más suelta, cada pliegue a su modo
              pos.setXYZ(j * q.n + i, q.lado * (w / 2 - f * largo + .012 * v * Math.sin(ang * .5 + 1)), h + .035 - v * (h + .02 - (mb.desde ?? 0)), q.z + Math.sin(ang) * hondo * suelta);
            }
            pos.needsUpdate = true; q.geo.computeVertexNormals();
          } };
          const clave = 'cortina ' + mb.en.join(','), ext = lonaGuardada.get(clave) ?? 0;
          armar(ext); lonas.push({ clave, en: [mb.en[0], y0 + 1.2, mb.en[1]], ext, meta: ext, armar, cortina: true, dir: [mb.mira[0] === 'x' ? (mb.mira[1] === '+' ? 1 : -1) : 0, mb.mira[0] === 'z' ? (mb.mira[1] === '+' ? 1 : -1) : 0] });
        } else if (mb.tipo === 'divan') { // diván bajo, sin respaldo, para un ventanal: un solo brazo para recostarse mirando afuera (Eze, 2026-12-28)
          const w = mb.ancho ?? 2, d = mb.fondo ?? .85, tela = M('#b7aa93', .95), roble = M('#8a5f3a', .6);
          B(w, .07, d, 0, .185, d / 2, roble);
          for (const x of [-1, 1]) for (const z of [.08, d - .08]) B(.05, .15, .05, x * (w / 2 - .08), .075, z, roble);
          B(w - .04, .2, d - .04, 0, .32, d / 2, tela);
          B(.16, .3, d - .04, -w / 2 + .1, .55, d / 2, tela);                                           // el brazo
          C(.1, .1, d - .16, -w / 2 + .29, .52, d / 2, M('#33584d', .95), 20).rotation.x = Math.PI / 2;  // el rollo
          B(.12, .36, .4, -w / 2 + .43, .59, d * .32, M('#c9775a', .95)).rotation.z = .3;
          B(.5, .015, d + .01, w / 2 - .5, .425, d / 2, M('#c9775a', .95)); B(.5, .26, .015, w / 2 - .5, .3, d + .002, M('#c9775a', .95)); // la manta a los pies
        } else if (mb.tipo === 'radiador') { // panel de acero blanco colgado, con sus canales y la válvula termostática
          const w = mb.ancho ?? 1, h = mb.largo ?? .6, bl = M('#f7f6f2', .35), n = Math.round(w / .05);
          B(w, h, .05, 0, .14 + h / 2, .06, bl); B(w, .02, .09, 0, .14 + h, .055, bl);
          for (let k = 0; k < n; k++) B(.02, h - .06, .008, -w / 2 + (k + .5) * w / n, .14 + h / 2, .088, bl);
          C(.02, .02, .06, w / 2 + .03, .14 + h - .05, .06, M('#d8d8d6', .4), 14).rotation.z = Math.PI / 2;
          for (const s of [-.03, .03]) C(.008, .008, .14, w / 2 - .08 + s, .07, .06, M('#c9ccce', .3, .7), 8);
        } else if (mb.tipo === 'toallero') { // radiador toallero cromado, con una toalla
          const w = mb.ancho ?? .5, cr = M('#d5d9db', .2, .8);
          for (const s of [-1, 1]) C(.014, .014, 1.1, s * w / 2, 1.2, .07, cr, 10);
          for (let k = 0; k < 9; k++) C(.01, .01, w, 0, .72 + k * .12, .07, cr, 8).rotation.z = Math.PI / 2;
          for (const z of [.055, .09]) B(w * .7, .5, .012, 0, 1.32, z, M('#c9775a', .95)); choca = false;
        } else if (mb.tipo === 'colector') { // la caja de colectores, embutida: de ahí sale cada circuito
          const w = mb.ancho ?? .55; B(w, .5, .015, 0, .6, .008, M('#f4f2ec', .5)); B(w - .04, .46, .004, 0, .6, .017, M('#e6e3da', .5)); B(.03, .03, .01, w / 2 - .06, .6, .022, M('#8d9093', .3, .7)); choca = false;
        } else if (mb.tipo === 'moldura') { // cajón blanco contra el techo de abajo, para los caños
          B(mb.ancho ?? 2, .12, .12, 0, 3.335, .06, M('#f7f6f2', .9)); choca = false;
        } else if (mb.tipo === 'termotanque') { // el redondo, parado en el rincón, con la mesada recortada alrededor (`en`: su centro)
          const r = (mb.ancho ?? .5) / 2, h = mb.largo ?? 1.45, blanco = M('#f6f5f1', .3), gris = M('#c9ccce', .35, .5), cobre = M('#b5703f', .35, .75);
          C(r, r, h - .1, 0, .06 + (h - .1) / 2, 0, blanco, 48); C(r * .82, r, .05, 0, h - .015, 0, blanco, 48); for (const a of [.5, 2.6, 4.7]) C(.02, .02, .06, Math.cos(a) * r * .8, .03, Math.sin(a) * r * .8, negro, 10);
          for (const y of [.94, h - .06]) C(r + .003, r + .003, .012, 0, y, 0, gris, 48);
          C(r + .012, r + .012, .025, 0, .905, 0, M('#d8d5cc', .6), 48);                              // el sello contra la mesada
          B(.12, .07, .02, 0, Math.min(1.5, h - .3), r, M('#1b2d3c', .2, .2)); C(.022, .022, .03, 0, Math.min(1.4, h - .4), r + .005, negro, 18).rotation.x = Math.PI / 2; // indicador y perilla
          for (const s of [-1, 1]) { C(.011, .011, .22, s * .1, h + .1, -.06, cobre, 10); C(.011, .011, r - .02, s * .1, h + .2, -.06 - (r - .02) / 2, cobre, 10).rotation.x = Math.PI / 2; } // agua fría y caliente, a la pared
          choca = false;                                                                             // choca la mesada
        } else if (mb.tipo === 'agua-caliente') { // mueble colgado con la caldera mural adentro, puerta de listones que se abre al acercarse, y la salida de tiro balanceado por la pared de atrás
          const w = mb.ancho ?? .62, d = .42, y1 = 1.45, h = 1.15, frente = M('#e9e4d8', .55), blanco = M('#f7f7f5', .35), cobre = M('#b5703f', .35, .75), inox = M('#c4c9cc', .3, .75);
          for (const s of [-1, 1]) B(.02, h, d, s * (w / 2 - .01), y1 + h / 2, d / 2, frente);
          for (const y of [y1 + .01, y1 + h - .01]) B(w, .02, d, 0, y, d / 2, frente);
          B(.42, .72, .3, 0, y1 + .62, .17, blanco); B(.16, .05, .004, 0, y1 + .4, .322, M('#1b2d3c', .15, .2)); for (const s of [-1, 1]) C(.018, .018, .02, s * .14, y1 + .4, .33, M('#8d9093', .3, .6), 16).rotation.x = Math.PI / 2;
          for (let k = -2; k <= 2; k++) C(.009, .009, .24, k * .07, y1 + .14, .14, k ? cobre : M('#d9b23a', .5), 10);
          C(.05, .05, .5, 0, y1 + 1.04, -.05, inox, 20).rotation.x = Math.PI / 2; C(.065, .065, .05, 0, y1 + 1.04, -.3, inox, 20).rotation.x = Math.PI / 2; // la salida al patio
          const eje = new THREE.Group(); eje.position.set(-w / 2, y1, d + .01); g.add(eje); // la hoja de listones, bisagra del lado del rincón
          const P = (a: number, hh: number, e: number, x: number, y: number, z: number, m: THREE.Material, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, hh, e), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; eje.add(o); };
          for (const x of [.025, w - .025]) P(.05, h, .02, x, h / 2, 0, frente); for (const y of [.03, h - .03]) P(w, .06, .02, w / 2, y, 0, frente);
          for (let y = .09; y < h - .07; y += .045) P(w - .1, .045, .006, w / 2, y, 0, frente, -.6);
          P(.014, .2, .022, w - .025, .3, .02, M('#8d9093', .3, .7));
          puertas.push({ hoja: eje, x: mb.en[0], z: mb.en[1] - d, y: y0, cerca: 1.2, abre: -1.5 }); // mira z-
          choca = false;                                                                             // choca la mesada de abajo
        } else if (mb.tipo === 'salida-campana') { // el caño de la campana: por el techo de la cocina hacia el fondo (`largo`, hacia -x local) y arriba, por la terraza
          const l = mb.largo ?? 2, inox = M('#c4c9cc', .3, .75), z = .11, x = -l, top = 6.85;
          B(l - .04, .2, .2, x / 2 - .12, 3.29, z, M('#f4f1ea', .9));                                 // el tramo de adentro, forrado
          C(.075, .075, top - 3.25, x, (top + 3.25) / 2, z, inox, 24);
          C(.1, .12, .16, x, 3.69, z, inox, 24);                                                     // el cuello en el piso de la terraza
          for (const y of [4.5, 5.25]) { C(.082, .082, .03, x, y, z, negro, 24); B(.03, .03, z, x, y, z / 2, negro); } // abrazaderas a la medianera
          for (const a of [0, 2.1, 4.2]) B(.008, .12, .008, x + Math.cos(a) * .07, top + .05, z + Math.sin(a) * .07, inox); C(.01, .14, .07, x, top + .14, z, inox, 24); // el sombrerete
          choca = false;
        } else if (mb.tipo === 'despensa') { // alacena alta con dos puertas que se abren al acercarse, el hueco de la heladera a su derecha, y guardado arriba de los dos
          const w = mb.ancho ?? 2.06, d = .6, H = 2.6, ha = 1.98, t = .02, wd = w - .86, x0 = -w / 2, xm = x0 + t + wd; // wd: el ancho libre de la alacena; la heladera, 80 cm
          const frente = M('#e9e4d8', .55), roble = M('#b8915f', .65), tirador = M('#8d9093', .3, .7), azar = rnd(41);
          for (const x of [x0 + t / 2, xm + t / 2, w / 2 - t / 2]) B(t, H, d, x, H / 2, d / 2, frente);
          B(w, H, .01, 0, H / 2, .005, roble); B(w, t, d, 0, H - t / 2, d / 2, frente); B(w - .04, t, d - .01, 0, ha, d / 2, frente); B(wd, .08, d - .05, x0 + t + wd / 2, .04, (d - .05) / 2, M('#4a453d', .8));
          for (let k = 0; k < 4; k++) { const pw = w / 4, x = x0 + (k + .5) * pw; B(pw - .008, H - ha - .02, .02, x, (H + ha) / 2, d + .01, frente); B(.12, .012, .02, x, ha + .06, d + .03, tirador); }
          const xc = x0 + t + wd / 2, ys = [.62, .95, 1.28, 1.61]; // los estantes
          for (const y of ys) B(wd, .02, d - .08, xc, y, (d - .08) / 2 + .01, roble);
          for (const s of [-1, 1]) for (const y of [.2, .46]) { B(wd / 2 - .02, .22, d - .1, xc + s * wd / 4, y, (d - .1) / 2 + .01, M('#a07c50', .75)); for (let k = -2; k <= 2; k++) B(.05, .012, .004, xc + s * wd / 4 + k * .08, y, d - .087, M('#3a2a1c', .9)); } // cajones ventilados: papas, cebollas
          const vid = new THREE.MeshStandardMaterial({ color: '#dcebef', roughness: .08, transparent: true, opacity: .35, depthWrite: false });
          const granos = ['#d9b36a', '#8a4b2a', '#f0e6cf', '#5f3a24', '#c9572e', '#7d8a4a'], latas = ['#b5342a', '#d8a13a', '#3f6b4f', '#2f5670', '#e6ddc8'];
          ys.forEach((y, f) => { // frascos, latas, paquetes y canastos
            for (let x = x0 + t + .09; x < xm - .07;) {
              if (f % 2 === 0) { const h = .14 + azar() * .1; C(.05, .05, h, x, y + .01 + h / 2, .4, vid, 18).castShadow = false; C(.045, .045, h * .7, x, y + .015 + h * .35, .4, M(granos[Math.floor(azar() * 6)], .9), 16); C(.052, .052, .02, x, y + .02 + h, .4, roble, 18); x += .13; }
              else if (azar() < .3 && x < xm - .32) { B(.28, .17, .34, x + .1, y + .095, .3, M('#c19a5f', .95)); x += .33; }
              else if (azar() < .5) { for (const k of azar() < .6 ? [0, 1] : [0]) C(.037, .037, .1, x, y + .062 + k * .102, .42, M(latas[Math.floor(azar() * 5)], .4, .2), 18); x += .1; }
              else { const h = .17 + azar() * .07; B(.09, h, .15, x, y + .01 + h / 2, .38, M(latas[Math.floor(azar() * 5)], .8)); x += .12; }
            } });
          for (const s of [-1, 1]) { // las dos hojas, con bisagra en los costados
            const eje = new THREE.Group(), pw = wd / 2; eje.position.set(xc + s * wd / 2, 0, d + .01); g.add(eje);
            const P = (a: number, h: number, e: number, x: number, y: number, z: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, h, e), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; eje.add(o); };
            P(pw - .004, ha - .1, .02, -s * pw / 2, .08 + (ha - .1) / 2, 0, frente); P(.014, .5, .022, -s * (pw - .05), 1.1, .02, tirador);
            puertas.push({ hoja: eje, x: mb.en[0] + xc, z: mb.en[1] + d, y: y0, cerca: 1.35, abre: s * 1.75 }); // mira z+
          }
          choques.push({ r: [mb.en[0] - w / 2, mb.en[1], mb.en[0] + w / 2, mb.en[1] + d + .03], y0, y1: y0 + 2 }); choca = false; // sin las hojas
        } else if (mb.tipo === 'heladera') {
          const w = mb.ancho ?? .7, ac = M('#c4c7ca', .35, .6);
          B(w, 1.85, .64, 0, .945, .33, ac); B(w, .012, .004, 0, .72, .652, M('#5b5e61', .5)); for (const y of [.55, .98]) B(.025, .3, .03, -w / 2 + .07, y, .665, M('#8d9093', .3, .7));
        } else if (mb.tipo === 'tv') { // la tele colgada de la pared (65", 1,45 × 0,83) sobre un mueble bajo de madera con dos cajones (Eze, 2026-12-08)
          const w = mb.ancho ?? 1.8, nogal = M('#5a3c26', .6), negroTv = M('#111214', .4, .3);
          B(w, .42, .4, 0, .21 + .08, .2, nogal);                                                     // el mueble bajo, flotando un poco
          B(w, .02, .42, 0, .51, .21, nogal);
          for (const xs of [-1, 1]) B(w / 2 - .03, .32, .005, xs * w / 4, .29, .402, M('#4a3020', .6)); // los dos frentes
          for (const xs of [-1, 1]) B(.12, .012, .015, xs * w / 4, .41, .41, M('#c9a46a', .35, .6)); // tiradores
          const pul = mb.pulgadas ?? 65, tw = pul * .0254 * .8716, th = pul * .0254 * .4903, ty = Math.max(1.25, .72 + th / 2); // 16:9
          B(tw + .01, th + .03, .03, 0, ty, .035, negroTv);                                                  // la tele
          B(tw - .02, th, .005, 0, ty, .052, new THREE.MeshStandardMaterial({ color: '#0d1720', emissive: '#1b2d3c', emissiveIntensity: .35, roughness: .08, metalness: .2 })); // la pantalla
          if (mb.sonido) { // las columnas (dos conos de graves y un tweeter), el canal central bajo la pantalla y el amplificador
            const caja = M('#2a1c13', .45), cono = M('#1a1b1d', .7), aro = M('#8d8f92', .35, .7), alu = M('#b9bbbd', .35, .6);
            const parlante = (x: number, y: number, z: number, radio: number) => {
              const a = C(radio, radio, .012, x, y, z, aro, 28); a.rotation.x = Math.PI / 2;
              const c = C(radio * .86, radio * .5, .016, x, y, z + .001, cono, 28); c.rotation.x = Math.PI / 2;
            };
            for (const xs of [-1, 1]) {
              const x = xs * (w / 2 + .15);
              B(.24, .03, .32, x, .015, .2, negroTv); B(.2, 1.0, .28, x, .53, .2, caja);
              parlante(x, .42, .343, .078); parlante(x, .62, .343, .078); parlante(x, .82, .343, .055); parlante(x, .94, .343, .022);
            }
            B(.5, .15, .24, 0, .595, .16, caja);
            for (const xs of [-1, 1]) parlante(xs * .16, .595, .283, .055);
            parlante(0, .595, .283, .022);
            B(.4, .1, .3, -w / 2 + .3, .57, .2, alu); const p = C(.028, .028, .02, -w / 2 + .42, .57, .36, negroTv, 20); p.rotation.x = Math.PI / 2;
          } else B(.36, .1, .22, 0, .58, .14, negroTv);                                               // la barra de sonido
          C(.09, .07, .18, w / 2 - .22, .61, .2, M('#cfc3ad', .7), 16);                               // un jarrón
        } else if (mb.tipo === 'banco') { // banco de teca con respaldo bajo, el respaldo del lado del fondo
          const w = mb.ancho ?? 1, d = mb.fondo ?? .42;
          B(w, .04, d - .04, 0, .45, .02 + d / 2, teca);
          for (let z = .06; z < d - .02; z += .09) B(w, .005, .06, 0, .472, z + .03, teca);
          for (const xs of [-1, 1]) for (const zs of [.06, d - .06]) B(.05, .43, .05, xs * (w / 2 - .05), .215, zs, teca);
          for (let k = 0; k < 3; k++) B(w, .07, .025, 0, .62 + k * .11, .03, teca, -.08);     // el respaldo, tres tablas
          for (const xs of [-1, 1]) B(.05, .45, .04, xs * (w / 2 - .05), .7, .04, teca, -.08);
          B(w - .1, .06, d - .12, 0, .5, .03 + d / 2, M('#6f8a6a', .95));                      // un almohadón
        } else if (mb.tipo === 'mesa-juego') { // mesita de juego: tablero de ajedrez con una partida, un mazo de truco
          const w = mb.ancho ?? .6, h = .72;
          B(w, .035, w, 0, h, 0, teca); C(.04, .05, h - .02, 0, (h - .02) / 2, 0, negro, 10); C(.22, .24, .02, 0, .01, 0, negro, 20);
          const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cg = cv.getContext('2d')!;
          cg.fillStyle = '#5a3a22'; cg.fillRect(0, 0, 256, 256);
          for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { cg.fillStyle = (i + j) % 2 ? '#6b4428' : '#e4d3b0'; cg.fillRect(16 + i * 28, 16 + j * 28, 28, 28); }
          const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
          const tab = new THREE.Mesh(new THREE.BoxGeometry(.4, .015, .4), [teca, teca, new THREE.MeshStandardMaterial({ map: tx, roughness: .5 }), teca, teca, teca]); tab.position.set(0, h + .025, 0); tab.castShadow = tab.receiveShadow = true; g.add(tab);
          const casilla = (.4 - .05) / 8, en = (i: number) => -.4 / 2 + .025 + casilla * (i + .5);
          const blancas = M('#efe6d2', .4), negras = M('#2a211b', .35);
          const partida: [number, number, number, boolean][] = [ // columna, fila, alto, blancas: una apertura italiana a medio jugar
            [0, 0, .045, true], [4, 0, .07, true], [5, 0, .055, true], [7, 0, .045, true], [2, 3, .055, true], [5, 2, .05, true], [0, 1, .03, true], [1, 1, .03, true], [2, 1, .03, true], [3, 1, .03, true], [4, 3, .03, true], [5, 1, .03, true], [6, 1, .03, true], [7, 1, .03, true],
            [0, 7, .045, false], [2, 7, .055, false], [3, 7, .065, false], [4, 7, .07, false], [7, 7, .045, false], [2, 5, .05, false], [5, 5, .05, false], [5, 7, .055, false], [0, 6, .03, false], [1, 6, .03, false], [2, 6, .03, false], [3, 6, .03, false], [4, 4, .03, false], [5, 6, .03, false], [6, 6, .03, false], [7, 6, .03, false]];
          for (const [i, j, hh, b] of partida) { C(.011, .015, hh, en(i), h + .033 + hh / 2, en(j), b ? blancas : negras, 10); C(.009, .009, .012, en(i), h + .033 + hh + .006, en(j), b ? blancas : negras, 8); }
          const mazo = B(.06, .02, .09, w / 2 - .07, h + .028, -w / 2 + .09, M('#f3ede0', .6)); mazo.rotation.y = .3;   // el mazo de truco
          for (let k = 0; k < 3; k++) { const c = B(.06, .002, .09, -w / 2 + .1 + k * .025, h + .02, w / 2 - .1, M(k === 1 ? '#c23b22' : '#f3ede0', .6)); c.rotation.y = -.5 + k * .25; } // tres cartas
        } else if (mb.tipo === 'cuadro') { // un cuadro del mar, colgado: `ancho` y `largo` (el alto), centro a 1,6 m del piso
          const w = mb.ancho ?? 1, h = mb.largo ?? .7, yc = 1.6, cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
          const cg = cv.getContext('2d')!, W = cv.width, H = cv.height, hz = H * .46, azar = rnd(7);
          let gr = cg.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, '#7fa6c4'); gr.addColorStop(.7, '#e9d3b0'); gr.addColorStop(1, '#f2c48f');
          cg.fillStyle = gr; cg.fillRect(0, 0, W, hz);                                                       // el cielo, cayendo la tarde
          for (let k = 0; k < 5; k++) { cg.fillStyle = `rgba(255,248,236,${.25 + azar() * .3})`; cg.beginPath(); cg.ellipse(azar() * W, hz * (.15 + azar() * .45), 40 + azar() * 70, 6 + azar() * 8, 0, 0, Math.PI * 2); cg.fill(); }
          cg.fillStyle = 'rgba(255,214,150,.9)'; cg.beginPath(); cg.arc(W * .72, hz - 4, 16, Math.PI, 0); cg.fill();   // el sol tocando el horizonte
          gr = cg.createLinearGradient(0, hz, 0, H); gr.addColorStop(0, '#3f6e86'); gr.addColorStop(.55, '#2c5a72'); gr.addColorStop(1, '#1f4357');
          cg.fillStyle = gr; cg.fillRect(0, hz, W, H - hz);                                                  // el mar
          cg.fillStyle = 'rgba(255,210,150,.35)'; for (let y = hz + 3; y < H * .8; y += 5) { const a = (y - hz) * .9 + 6; cg.fillRect(W * .72 - a / 2 + (azar() - .5) * a * .4, y, a * (.3 + azar() * .4), 2); } // el reflejo del sol
          for (let k = 0; k < 140; k++) { const y = hz + 4 + Math.pow(azar(), 1.6) * (H - hz - 8), l = 6 + (y - hz) * .35 * azar(); cg.strokeStyle = `rgba(230,240,240,${.18 + (y - hz) / H * .5})`; cg.lineWidth = 1 + (y - hz) / H * 2.5; const x = azar() * W; cg.beginPath(); cg.moveTo(x, y); cg.quadraticCurveTo(x + l / 2, y - 2 - (y - hz) * .02, x + l, y); cg.stroke(); } // olas y espuma
          cg.fillStyle = 'rgba(245,247,244,.85)'; for (let x = 0; x < W; x += 3) { const y = H - 14 + Math.sin(x * .05) * 5 + Math.sin(x * .013) * 4; cg.fillRect(x, y, 3, H - y); } // la orilla
          cg.fillStyle = '#2b2b30'; cg.beginPath(); cg.moveTo(W * .3, hz + 16); cg.lineTo(W * .34, hz + 16); cg.lineTo(W * .335, hz + 20); cg.lineTo(W * .305, hz + 20); cg.fill(); // un velero
          cg.fillStyle = '#f6efe2'; cg.beginPath(); cg.moveTo(W * .32, hz - 18); cg.lineTo(W * .32, hz + 14); cg.lineTo(W * .345, hz + 14); cg.fill();
          const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
          const marco = M('#6b4a2e', .6);
          B(w + .08, h + .08, .035, 0, yc, .0175, marco);
          const tela = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tx, roughness: .8 })); tela.position.set(0, yc, .036); g.add(tela);
          choca = false;
        } else if (mb.tipo === 'estanteria') { // estantería de roble claro; `inclina`: la altura arriba en cada punta (−x, +x locales), para seguir una escalera
          const w = mb.ancho ?? 1.2, d = mb.fondo ?? .4, [hI, hD] = mb.inclina ?? [mb.largo ?? 2, mb.largo ?? 2], roble = M('#b8915f', .65), e = .025;
          const tope = (x: number) => hI + (hD - hI) * (x + w / 2) / w;                             // la altura de arriba en x
          const azar = rnd(Math.round(mb.en[0] * 100 + mb.en[1] * 7));
          for (const xs of [-1, 1]) B(e, tope(xs * (w / 2 - e / 2)), d, xs * (w / 2 - e / 2), tope(xs * (w / 2 - e / 2)) / 2, d / 2, roble);
          const L = Math.hypot(w, hD - hI); B(L, e, d, 0, (hI + hD) / 2 - e / 2, d / 2, roble).rotation.z = Math.atan2(hD - hI, w); // la tapa, inclinada
          B(w, .08, d - .03, 0, .04, d / 2 + .015, M('#8a6a45', .7));                              // el zócalo
          const bahias = Math.max(1, Math.round(w / .6)), bw = w / bahias;
          for (let k = 1; k < bahias; k++) { const x = -w / 2 + k * bw; B(e, tope(x) - .02, d - .02, x, (tope(x) - .02) / 2, d / 2, roble); }
          const colores = ['#c9b79a', '#8c6b4f', '#5d6f73', '#a24b2f', '#d8cdb8', '#3e4c5a', '#b5884b'];
          for (let y = .08; ; y += .38) {
            let alguno = false;
            for (let k = 0; k < bahias; k++) {
              const x0 = -w / 2 + k * bw, x1 = x0 + bw, libre = Math.min(tope(x0), tope(x1)) - y;
              if (libre < .3) continue; alguno = true;
              if (y > .1) B(bw - e, e, d - .02, (x0 + x1) / 2, y, d / 2, roble);                  // el estante
              const r = azar(), cx = (x0 + x1) / 2, alto = Math.min(.3, libre - .06);
              if (r < .35) { for (let x = x0 + .05; x < x1 - .06; x += .035 + azar() * .015) { const hh = alto * (.7 + azar() * .3); B(.03, hh, .22, x, y + e / 2 + hh / 2, .14, M(colores[Math.floor(azar() * colores.length)], .8)); } } // libros
              else if (r < .7) { const hh = Math.min(.26, alto); B(bw - .1, hh, d - .1, cx, y + e / 2 + hh / 2, d / 2, M(azar() < .5 ? '#c7b08a' : '#9a7b52', .95)); } // un canasto de mimbre
              else if (r < .9) { const hh = Math.min(.24, alto); B(bw - .12, hh, d - .12, cx, y + e / 2 + hh / 2, d / 2, M(['#e8e2d6', '#5d6f73', '#a24b2f'][Math.floor(azar() * 3)], .6)); } // una caja
            }
            if (!alguno) break;
          }
        } else if (mb.tipo === 'biblioteca') { // de pared a pared (Eze, 2026-12-28): armarios abajo, estantes llenos de libros, un nicho con asiento para leer en el medio y una escalera corrediza
          const w = mb.ancho ?? 3.6, h = mb.largo ?? 2.6, d = .34, dBajo = .44, hBajo = .5, e = .028, nicho = 1.25, hNicho = 1.9;
          const roble = M('#a97c4c', .62), fondo = M('#8a6238', .8), tapiz = M('#3f5a4c', .95), bronce = M('#b08d57', .35, .8);
          const luz = new THREE.MeshStandardMaterial({ color: '#ffe2b0', emissive: '#ffca7a', emissiveIntensity: .9 });
          const azar = rnd(Math.round(mb.en[0] * 100 + mb.en[1] * 7) + 5), lomos: { x: number; y: number; z: number; w: number; h: number; d: number; giro: number; color: string }[] = [];
          const colores = ['#7a2e22', '#a24b2f', '#c08a3e', '#d9cbb0', '#e8dfcb', '#2f4a43', '#4d6b5c', '#2e3b4e', '#5b6f86', '#6b4a35', '#3a2a22', '#8c7a5e'];
          B(w, h, .015, 0, h / 2, .0075, fondo);                                                   // el respaldo
          B(w, .07, dBajo - .04, 0, .035, (dBajo - .04) / 2, M('#6e4e2e', .8));                    // el zócalo
          B(w, .035, dBajo + .02, 0, hBajo - .0175, (dBajo + .02) / 2, roble);                     // la tapa de los armarios, y el asiento del nicho
          B(w, .07, d + .03, 0, h - .035, (d + .03) / 2, roble);                                   // la cornisa
          const lado = (w - nicho) / 2, bahias = Math.max(1, Math.round(lado / .62)), bw = lado / bahias;
          const puertas = Math.max(2, Math.round(w / .47)), pw = w / puertas;
          B(w, hBajo - .11, dBajo - .03, 0, .07 + (hBajo - .11) / 2, (dBajo - .03) / 2, fondo);
          for (let k = 0; k < puertas; k++) { const x = -w / 2 + (k + .5) * pw; B(pw - .008, hBajo - .12, .02, x, .07 + (hBajo - .11) / 2, dBajo - .02, roble); C(.011, .011, .02, x + (k % 2 ? -1 : 1) * (pw / 2 - .05), hBajo - .12, dBajo, bronce, 10).rotation.x = Math.PI / 2; }
          const estante = (x0: number, x1: number, y: number, alto: number, r: number) => { // lo que hay en un estante: libros de pie, alguno recostado, y cada tanto un objeto
            const z = (g: number) => .03 + g / 2; let x = x0 + .02; const fin = x1 - .02 - (r < .55 ? 0 : .12 + azar() * .12);
            while (x < fin - .02) {
              const g = .018 + azar() * .03, hh = Math.min(alto - .03, alto * (.62 + azar() * .3)), dd = .17 + azar() * .07; if (x + g > fin) break;
              lomos.push({ x: x + g / 2, y: y + hh / 2, z: z(dd) + .05, w: g - .002, h: hh, d: dd, giro: 0, color: colores[Math.floor(azar() * colores.length)] }); x += g;
            }
            const hueco = x1 - .02 - x; if (hueco < .12) return;
            const cx = x + hueco / 2;
            if (r < .75) for (let k = 0, yy = y; k < 3; k++) { const g = .025 + azar() * .015; lomos.push({ x: cx, y: yy + g / 2, z: .19, w: Math.min(hueco - .02, .2), h: g, d: .22, giro: (azar() - .5) * .3, color: colores[Math.floor(azar() * colores.length)] }); yy += g; } // unos acostados
            else if (r < .9) { const a = Math.min(.055, hueco / 2 - .01); C(a * .6, a, .14, cx, y + .07, .19, M(azar() < .5 ? '#d9cbb0' : '#6f8579', .5), 18); } // un florero
            else { const a = Math.min(.06, hueco / 2 - .01); const m = new THREE.Mesh(new THREE.SphereGeometry(a, 20, 14), M('#4d7a8c', .5)); m.position.set(cx, y + a + .04, .19); m.castShadow = true; g.add(m); C(.03, .04, .04, cx, y + .02, .19, bronce, 14); } // un globo
          };
          const filas = 6, paso = (h - .07 - hBajo) / filas;
          for (const s of [-1, 1]) {
            const x0 = s < 0 ? -w / 2 : nicho / 2;
            for (let k = 0; k <= bahias; k++) B(e, h - hBajo, d, Math.max(-w / 2 + e / 2, Math.min(w / 2 - e / 2, x0 + k * bw)), hBajo + (h - hBajo) / 2, d / 2, roble);
            for (let f = 0; f < filas; f++) { const y = hBajo + f * paso;
              if (f) { B(lado, e, d - .01, x0 + lado / 2, y, d / 2, roble); B(lado - .06, .006, .012, x0 + lado / 2, y - e / 2 - .003, d - .04, luz); } // la luz cálida bajo cada estante
              for (let k = 0; k < bahias; k++) estante(x0 + k * bw + e / 2, x0 + (k + 1) * bw - e / 2, y + (f ? e / 2 : 0), paso - e, azar()); }
          }
          for (const y of [hNicho, h - .07 - (h - .07 - hNicho) / 2]) { B(nicho, e, d, 0, y, d / 2, roble); } // los dos estantes sobre el nicho
          const media = (h - .07 - hNicho) / 2; for (let f = 0; f < 2; f++) for (let k = 0; k < 2; k++) estante(-nicho / 2 + k * nicho / 2 + e, -nicho / 2 + (k + 1) * nicho / 2 - e, hNicho + f * media + e / 2, media - e, azar() * .7);
          B(nicho - .06, .09, dBajo - .03, 0, hBajo + .045, dBajo / 2, tapiz); B(nicho - .06, .42, .07, 0, hBajo + .31, .06, tapiz); // el asiento y el respaldo tapizados
          B(.4, .36, .12, -nicho / 2 + .27, hBajo + .27, .17, M('#c08a3e', .95), -.2); B(.34, .3, .11, nicho / 2 - .26, hBajo + .24, .17, M('#e8dfcb', .95), -.2);
          B(nicho - .1, .008, .02, 0, hNicho - e / 2 - .005, d - .08, luz);
          for (const s of [-1, 1]) { const x = s * (nicho / 2 - .05); B(.05, .09, .03, x, 1.42, .1, bronce); C(.03, .055, .09, x - s * .06, 1.42, .2, luz, 16); } // dos apliques para leer
          const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .8 }), lomos.length), o = new THREE.Object3D(), col = new THREE.Color();
          lomos.forEach((l, k) => { o.position.set(l.x, l.y, l.z); o.rotation.y = l.giro; o.scale.set(l.w, l.h, l.d); o.updateMatrix(); im.setMatrixAt(k, o.matrix); im.setColorAt(k, col.set(l.color)); });
          im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im);
          const xe = nicho / 2 + lado * .55, yr = 2.12, ze = d + .05, pie = .72, incl = Math.atan2(pie - ze, yr), le = Math.hypot(yr, pie - ze); // la escalera, colgada de su riel
          C(.012, .012, w - .1, 0, yr, ze, bronce, 10).rotation.z = Math.PI / 2;
          for (const s of [-1, 1]) B(.03, le + .1, .055, xe + s * .2, (le + .1) / 2 * Math.cos(incl), pie - (le + .1) / 2 * Math.sin(incl), roble, -incl);
          for (let k = 1; k <= 7; k++) { const q = k / 7.6; B(.38, .022, .09, xe, yr * q, pie + (ze - pie) * q, roble); }
          g.updateMatrixWorld(); choca = false; // chocan el mueble y el pie de la escalera, no la caja entera
          for (const [a, b] of [[[-w / 2, 0], [w / 2, dBajo]], [[xe - .22, 0], [xe + .22, pie]]]) { const p = g.localToWorld(new THREE.Vector3(a[0], 0, a[1])), q = g.localToWorld(new THREE.Vector3(b[0], 0, b[1])); choques.push({ r: [Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z)], y0, y1: y0 + 2 }); }
        } else if (mb.tipo === 'foto') { // una foto de Eze colgada: marco negro fino, margen blanco; centro a 1,55 m (public/casa/fotos/)
          const w = mb.ancho ?? .9, h = mb.largo ?? .6, yc = 1.55, m = .05;
          B(w + 2 * m + .03, h + 2 * m + .03, .03, 0, yc, .035, negro); B(w + 2 * m, h + 2 * m, .004, 0, yc, .052, new THREE.MeshStandardMaterial({ color: '#fbfaf6', roughness: .9, emissive: '#ffffff', emissiveIntensity: opts?.maqueta ? 0 : .3 }));
          const mat = new THREE.MeshStandardMaterial({ roughness: .75 }); // un poco de luz propia: en la sombra del pasillo la foto se tiene que ver
          if (!opts?.maqueta) { const tx = new THREE.TextureLoader().load(`/casa/fotos/${mb.foto}`, () => { mat.needsUpdate = true; }); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; mat.map = tx; mat.emissiveMap = tx; mat.emissive.set('#ffffff'); mat.emissiveIntensity = .35; }
          const lam = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); lam.position.set(0, yc, .056); g.add(lam);
          choca = false;
        } else if (mb.tipo === 'puerta-hierro') { // hoja de hierro con barrotes y vidrio, bisagra a la derecha (+x local), un paño fijo a la izquierda y otro arriba hasta el techo (`largo`)
          const w = mb.ancho ?? 1.3, H = mb.largo ?? 3.4, hp = 2.15, hoja = .9, hierro = M('#1d1f22', .5, .5), bronce = M('#b08d57', .35, .8);
          const vid = new THREE.MeshStandardMaterial({ color: '#d8ecf2', roughness: .05, transparent: true, opacity: .14, depthWrite: false });
          const pano = (en: THREE.Object3D, x0: number, x1: number, y0: number, y1: number, chapa: number) => { // marco, chapa abajo, vidrio y barrotes cada ~11 cm
            const P = (ww: number, hh: number, dd: number, x: number, y: number, z: number, m: THREE.Material = hierro) => { const o = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = m !== vid; en.add(o); };
            const a = x1 - x0, xm = (x0 + x1) / 2, h = y1 - y0, ym = (y0 + y1) / 2, f = .045;
            P(f, h, f, x0 + f / 2, ym, 0); P(f, h, f, x1 - f / 2, ym, 0); P(a, f, f, xm, y0 + f / 2, 0); P(a, f, f, xm, y1 - f / 2, 0);
            if (chapa) { P(a, chapa, .012, xm, y0 + chapa / 2, 0); P(a, f, f, xm, y0 + chapa, 0); }
            P(a - f, h - chapa - f, .008, xm, y0 + chapa + (h - chapa) / 2, -.012, vid);
            const n = Math.max(2, Math.round((a - 2 * f) / .11)); for (let k = 1; k < n; k++) P(.014, h - chapa, .014, x0 + f + k * (a - 2 * f) / n, y0 + chapa + (h - chapa) / 2, .01);
          };
          const xh = w / 2 - .03, xi = xh - hoja; // la bisagra y el borde de la hoja
          pano(g, -w / 2, xi - .01, 0, hp, .75); pano(g, -w / 2, w / 2, hp + .01, H, 0); B(.03, hp, .06, w / 2 - .015, hp / 2, 0, hierro);
          const eje = new THREE.Group(); eje.position.set(xh, 0, 0); g.add(eje); pano(eje, -hoja, 0, .01, hp - .01, .75);
          for (const zz of [-1, 1]) { const o = new THREE.Mesh(new THREE.BoxGeometry(.02, .4, .02), bronce); o.position.set(-hoja + .08, 1.1, zz * .05); eje.add(o); }
          { const o = new THREE.Mesh(new THREE.BoxGeometry(.07, .16, .05), bronce); o.position.set(-hoja + .035, .84, 0); eje.add(o); }
          puertas.push({ hoja: eje, x: mb.en[0], z: mb.en[1], y: y0 });
          choques.push({ r: [mb.en[0] - w / 2, mb.en[1] - .03, mb.en[0] + xi, mb.en[1] + .03], y0, y1: y0 + 2 }); // sólo el paño fijo (mira z+)
          choca = false;
        } else if (mb.tipo === 'tanque-lluvia') { // tanque de lluvia bajo la ventana: base de ladrillo, listones de madera, tapa, canilla de bronce y una regadera
          const w = mb.ancho ?? 1.8, d = .45, h0 = .2, h = .6, bronce = M('#b08d57', .35, .8), n = Math.round(w / .1);
          B(w, h0, d, 0, h0 / 2, d / 2 + .02, brick(w, h0));
          B(w - .04, h, d - .04, 0, h0 + h / 2, d / 2 + .02, M('#2f2a25', .9));
          for (let k = 0; k < n; k++) B(w / n - .012, h, .02, -w / 2 + (k + .5) * w / n, h0 + h / 2, d + .01, teca);
          for (const s of [-1, 1]) for (let k = 0; k < 4; k++) B(.02, h, d / 4 - .012, s * (w / 2 - .01), h0 + h / 2, .02 + (k + .5) * d / 4, teca);
          B(w + .04, .03, d + .05, 0, h0 + h + .015, d / 2 + .025, teca); B(.45, .02, .3, w * .22, h0 + h + .04, d / 2 + .02, M('#74482a', .75)); C(.012, .012, .1, w * .22, h0 + h + .07, d / 2 + .02, bronce, 10).rotation.z = Math.PI / 2;
          const xc = w * .28, yk = h0 + .17; C(.012, .012, .1, xc, yk, d + .07, bronce, 12).rotation.x = Math.PI / 2; C(.011, .011, .05, xc, yk - .025, d + .11, bronce, 12); B(.07, .01, .014, xc, yk + .03, d + .09, bronce);
          const zinc = M('#8fa3a6', .4, .6); C(.1, .11, .22, xc, .11, d + .16, zinc, 24); { const pico = C(.012, .02, .3, xc + .2, .19, d + .16, zinc, 12); pico.rotation.z = -.9; } // la regadera
          const asa = new THREE.Mesh(new THREE.TorusGeometry(.085, .008, 8, 20, Math.PI), zinc); asa.position.set(xc, .22, d + .16); g.add(asa);
        } else if (mb.tipo === 'minibar') { // barra de bebidas contra la pared (Eze, 2026-12-28): mueble de roble con una heladerita de puerta de vidrio, tapa de madera oscura, y arriba un estante con botellas y copas
          const w = mb.ancho ?? 1.7, d = .48, roble = M('#a97c4c', .62), oscura = M('#4a2f1e', .5), bronce = M('#b08d57', .35, .8), hb = .92;
          const luz = new THREE.MeshStandardMaterial({ color: '#ffe2b0', emissive: '#ffca7a', emissiveIntensity: .9 });
          const vid = new THREE.MeshStandardMaterial({ color: '#cfe6f2', roughness: .05, transparent: true, opacity: .22, depthWrite: false });
          const nev = .5, xn = w / 2 - nev / 2 - .02, resto = w - nev - .04, azar = rnd(77);
          const botella = (x: number, y: number, z: number, col: string, k = 1) => { const m = M(col, .25); C(.034 * k, .034 * k, .19 * k, x, y + .095 * k, z, m, 14); C(.012 * k, .032 * k, .05 * k, x, y + .215 * k, z, m, 14); C(.012 * k, .012 * k, .06 * k, x, y + .27 * k, z, m, 10); };
          const vidrios = ['#2f4a2c', '#5a2a1a', '#a8712c', '#d9cbb0', '#24343f', '#7a2e22'];
          B(w, .07, d - .06, 0, .035, (d - .06) / 2, M('#6e4e2e', .8));
          B(resto, hb - .11, d - .03, -w / 2 + resto / 2, .07 + (hb - .11) / 2, (d - .03) / 2, roble);
          for (let k = 0; k < 2; k++) { const pw = resto / 2, x = -w / 2 + (k + .5) * pw; B(pw - .01, hb - .13, .02, x, .07 + (hb - .11) / 2, d - .02, roble); C(.011, .011, .02, x + (k ? -1 : 1) * (pw / 2 - .05), hb - .2, d, bronce, 10).rotation.x = Math.PI / 2; }
          const negroN = M('#17181a', .5, .3), hn = hb - .1; // la heladerita: caja negra, dos parrillas con botellas, luz adentro, puerta de vidrio
          B(nev, hn, .02, xn, .06 + hn / 2, .03, negroN); for (const s of [-1, 1]) B(.02, hn, d - .06, xn + s * (nev / 2 - .01), .06 + hn / 2, (d - .06) / 2 + .02, negroN);
          B(nev, .02, d - .06, xn, .07, (d - .06) / 2 + .02, negroN); B(nev, .02, d - .06, xn, .05 + hn, (d - .06) / 2 + .02, negroN);
          B(nev - .08, .008, .02, xn, .03 + hn, d - .1, luz);
          for (const y of [.08, .45]) { if (y > .1) B(nev - .04, .008, d - .1, xn, y, d / 2, bronce); for (let k = 0; k < 5; k++) for (const z of [.16, .32]) botella(xn - .17 + k * .085, y + .005, z, vidrios[Math.floor(azar() * vidrios.length)], .95); }
          B(nev - .02, hn - .02, .012, xn, .06 + hn / 2, d - .02, vid).castShadow = false; for (const s of [-1, 1]) B(.03, hn, .02, xn + s * (nev / 2 - .015), .06 + hn / 2, d - .015, negroN);
          B(.015, .3, .025, xn - nev / 2 + .05, .06 + hn * .6, d + .01, bronce);
          B(w + .04, .04, d + .03, 0, hb, (d + .03) / 2, oscura);                                  // la tapa
          B(.3, .02, .2, -w / 2 + .32, hb + .03, .25, bronce); for (const x of [-.4, -.26]) C(.032, .028, .09, -w / 2 + .58 + x, hb + .085, .25, vid, 16); // una bandeja con dos vasos
          C(.07, .055, .16, -w / 2 + .72, hb + .1, .22, M('#c9ccd0', .25, .8), 20);                // la hielera
          for (const y of [1.45, 1.85]) { B(w - .1, .035, .2, 0, y, .1, roble); B(w - .2, .006, .012, 0, y - .02, .17, luz); }
          for (let x = -w / 2 + .14; x < w / 2 - .1; x += .1) { if (azar() < .86) botella(x, 1.47, .1, vidrios[Math.floor(azar() * vidrios.length)], .95 + azar() * .1); }
          for (let x = -w / 2 + .16; x < w / 2 - .12; x += .13) { C(.036, .022, .08, x, 1.99, .1, vid, 16); C(.004, .004, .07, x, 1.915, .1, vid, 6); C(.03, .03, .005, x, 1.872, .1, vid, 16); } // copas
        } else if (mb.tipo === 'mesa-redonda') { // mesa redonda de teca para cuatro, con sus sillas en diagonal (los pasos quedan libres)
          const R = (mb.ancho ?? 1.1) / 2;
          C(R, R, .035, 0, .74, 0, teca, 48); C(R - .06, R - .06, .04, 0, .705, 0, M('#74482a', .75), 40);
          C(.045, .055, .62, 0, .38, 0, teca, 16); for (const a of [0, Math.PI / 2]) B(Math.min(.8, R * 1.6), .06, .08, 0, .05, 0, teca, 0, a);
          C(.09, .06, .07, 0, .795, 0, barro, 18); const mata = new THREE.Mesh(new THREE.IcosahedronGeometry(.09, 1), verde2); mata.position.set(0, .88, 0); mata.castShadow = true; g.add(mata);
          const ns = mb.sillas ?? 4; if (ns === 2) for (const s of [-1, 1]) { C(.04, .032, .08, .06 * s, .797, s * .2, M('#f2efe8', .4), 18); C(.075, .075, .008, .06 * s, .761, s * .2, M('#f2efe8', .4), 24); } // dos tazas
          for (let k = 0; k < ns; k++) {
            const a = ns === 2 ? k * Math.PI + .25 : Math.PI / 4 + k * Math.PI / 2, si = new THREE.Group(); si.position.set(Math.sin(a) * (R + .12), 0, Math.cos(a) * (R + .12)); si.rotation.y = a; g.add(si); // +z local: el respaldo, hacia afuera
            const P = (w: number, h: number, d: number, x: number, y: number, z: number, mat = teca, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; si.add(m); };
            P(.44, .03, .42, 0, .43, 0); P(.4, .04, .38, 0, .465, 0, lona);
            for (const s of [-1, 1]) { P(.035, .43, .035, s * .19, .215, -.18); P(.035, .88, .035, s * .19, .44, .2); }
            for (const y of [.6, .7, .8]) P(.36, .055, .02, 0, y, .2);
          }
        } else if (mb.tipo === 'bacha-exterior') { // la pileta de la terraza, junto a la parrilla: base de ladrillo, mesada de cemento, bacha de acero, canilla alta
          const w = mb.ancho ?? 1, d = .55, acero = M('#c4c9cc', .25, .85), xb = w / 2 - .4; // la bacha en la punta (+x local); lo que sobra es mesada de preparación
          const pilares = [w / 2 - .05]; if (w > 1.3) pilares.push(w / 2 - .9); // los pilares: a los lados de la bacha, y repartidos bajo la mesada
          { const desde = -w / 2 + .05, hasta = pilares[pilares.length - 1], n = w > 1.3 ? Math.max(1, Math.round((hasta - desde) / .95)) : 1; for (let k = 0; k < n; k++) pilares.push(desde + k * (hasta - desde) / n); }
          pilares.sort((a, b) => a - b);
          B(w, .85, .1, 0, .425, .05, brick(w, .85)); for (const x of pilares) B(.1, .85, d - .04, x, .425, (d - .04) / 2, brick(d, .85));
          for (let k = 1; k < pilares.length; k++) B(pilares[k] - pilares[k - 1] - .1, .03, d - .1, (pilares[k] + pilares[k - 1]) / 2, .3, d / 2, M('#8a6440', .7)); // estantes
          C(.14, .11, .24, xb - .2, .435, .3, M('#5d6f73', .5), 20);                               // un balde bajo la bacha
          if (w > 1.3) { // la mesada en uso: zócalo contra la pared, tabla con cuchillo, un bol, cajones con carbón abajo
            B(w, .1, .02, 0, .95, .01, cemento);
            B(.5, .03, .32, -.35, .915, .3, teca); B(.2, .003, .03, -.35, .932, .34, acero); B(.1, .02, .025, -.2, .938, .34, negro);
            C(.13, .07, .08, .2, .94, .28, barro, 24);
            const x0 = (pilares[0] + pilares[1]) / 2; B(.42, .26, .34, x0, .445, .3, M('#a98a5c', .85)); B(.38, .02, .3, x0, .57, .3, M('#1f1d1c', .95));
          }
          const sb = .42, zb = .3, pb = .34, izq = xb - sb / 2 + w / 2, der = w / 2 - xb - sb / 2; // la mesada, alrededor de la bacha
          B(izq, .05, d, -w / 2 + izq / 2, .875, d / 2, cemento); B(der, .05, d, w / 2 - der / 2, .875, d / 2, cemento);
          B(sb, .05, zb - pb / 2, xb, .875, (zb - pb / 2) / 2, cemento); B(sb, .05, d - zb - pb / 2, xb, .875, d - (d - zb - pb / 2) / 2, cemento);
          B(sb, .01, pb, xb, .72, zb, acero); for (const s of [-1, 1]) { B(.01, .18, pb, xb + s * sb / 2, .81, zb, acero); B(sb, .18, .01, xb, .81, zb + s * pb / 2, acero); }
          C(.025, .025, .006, xb, .728, zb, M('#2c2c30', .5), 16);
          C(.03, .03, .02, xb, .91, .07, acero, 16); C(.013, .013, .3, xb, 1.05, .07, acero, 12);
          const arco = new THREE.Mesh(new THREE.TorusGeometry(.075, .012, 8, 20, Math.PI).rotateY(Math.PI / 2), acero); arco.position.set(xb, 1.2, .145); arco.castShadow = true; g.add(arco);
          C(.012, .012, .06, xb, 1.17, .22, acero, 12); B(.07, .012, .02, xb + .05, .96, .07, acero);
        } else if (mb.tipo === 'alacena') { // el frente de un armario metido en un hueco: una puerta con su marco y su tirador
          const w = mb.ancho ?? .8, h = mb.largo ?? 1.4, roble = M('#b8915f', .65);
          if (mb.abre) { // una hoja que se abre al acercarse, delante de un hueco de verdad en la pared; `abre`: de qué lado (local) están las bisagras
            const s = mb.abre === 'izq' ? -1 : 1, eje = new THREE.Group(); eje.position.set(s * w / 2, 0, .016); g.add(eje);
            const P = (ww: number, hh: number, dd: number, x: number, y: number, z: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), mat); m.position.set(x - s * w / 2, y, z); m.castShadow = m.receiveShadow = true; eje.add(m); };
            P(w - .008, h - .01, .02, 0, h / 2, .01, M('#a07c50', .7)); P(w - .1, h - .11, .012, 0, h / 2, .024, roble); P(.02, .16, .03, -s * (w / 2 - .06), h * .35, .04, M('#2c2c30', .4, .6));
            puertas.push({ hoja: eje, x: mb.en[0], z: mb.en[1], y: pisoMueble(mb.en[0], mb.en[1], (mb as any).pisos), cerca: 1.2, abre: s * 1.6 }); choca = false; g.updateMatrixWorld(true); mundo.add(g); continue;
          }
          B(w, h, .03, 0, h / 2, .015, M('#a07c50', .7));
          B(w - .08, h - .1, .02, 0, h / 2 + .02, .035, roble);
          B(.02, .16, .03, w / 2 - .1, h * .55, .06, M('#2c2c30', .4, .6));
          choca = true;
        } else if (mb.tipo === 'cosas-guardadas') { // lo que hay en el guardado sobre la escalera: cajas, valijas, frazadas
          choca = false;
          const carton = M('#b98f5f', .95), cinta = M('#d8c49a', .7), tela = (c: string) => M(c, .9), caja = (x: number, z: number, y: number, w: number, h: number, d: number) => { B(w, h, d, x, y + h / 2, z, carton); B(.05, .004, d + .002, x, y + h, z, cinta); B(.12, .07, .003, x, y + h * .55, z + d / 2 + .002, M('#f4efe4', .9)); };
          caja(.72, .4, 0, .5, .36, .45); caja(.74, .4, .36, .42, .28, .4); caja(.15, .35, 0, .5, .4, .45); caja(-.75, .4, 0, .5, .36, .5);
          for (const [x, z, c, h] of [[.15, .85, '#a8452f', .62], [-.4, .85, '#38506b', .5]] as [number, number, string, number][]) { B(.42, h, .24, x, h / 2 + .02, z, tela(c)); B(.16, .02, .03, x, h + .05, z, negro); for (const s of [-1, 1]) { B(.015, .04, .02, x + s * .07, h + .03, z, negro); B(.02, h - .04, .005, x + s * .12, h / 2 + .02, z + .122, negro); } }
          for (const [k, c] of ['#e8d9bd', '#7fb0a5', '#c98a5a', '#f0ebe0'].entries()) B(.5, .1, .4, -.75, .41 + k * .1, .4, tela(c)); // las frazadas de invierno
          B(.03, .012, 1.2, 0, 1.0, .02, new THREE.MeshBasicMaterial({ color: '#ffe8c4' })); // la tira de luz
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

      for (const iv of propuesta?.invernaderos ?? []) { // invernadero adosado: zócalo de ladrillo, hierro negro, vidrio, puerta corrediza
        const [x0, z0, x1, z1] = iv.r, enX = iv.contra[0] === 'x', mas = iv.contra[1] === '+';
        const L = enX ? z1 - z0 : x1 - x0, D = enX ? x1 - x0 : z1 - z0;
        const pared: [number, number] = enX ? [mas ? x1 : x0, (z0 + z1) / 2] : [(x0 + x1) / 2, mas ? z1 : z0];
        const sale = ({ 'x+': 'x-', 'x-': 'x+', 'z+': 'z-', 'z-': 'z+' } as const)[iv.contra];
        const y0 = pisoMueble(pared[0] + (enX ? (mas ? -.3 : .3) : 0), pared[1] + (enX ? 0 : (mas ? -.3 : .3)), (iv as any).pisos);
        const g = new THREE.Group(); g.position.set(pared[0], y0, pared[1]); g.rotation.y = ROT[sale]; mundo.add(g);
        const hA = iv.alto ?? 2.45, hF = iv.altoFrente ?? 2.15, zo = iv.zocalo ?? .4, hierroN = M('#1d1d1f', .45, .6);
        const vidrio = new THREE.MeshStandardMaterial({ color: '#d8ecf2', roughness: .04, metalness: .1, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
        const paredes: THREE.Mesh[] = [];
        const caja = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, choca = false, rx = 0) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = mat !== vidrio; m.receiveShadow = true; g.add(m); if (choca) paredes.push(m); return m; };
        const alto = (z: number) => hA + (hF - hA) * z / D; // el techo cae de la pared al frente
        const u0 = -L / 2, pu = iv.puerta ? [u0 + iv.puerta.en, u0 + iv.puerta.en + iv.puerta.ancho] : null;
        // zócalo de ladrillo con tapa: los dos costados y el frente, salvo la puerta
        const tramos: [number, number][] = pu ? [[u0, pu[0]], [pu[1], -u0]] : [[u0, -u0]];
        for (const [a, b] of tramos) { caja(b - a, zo, .14, (a + b) / 2, zo / 2, D - .07, brick(b - a, zo), true); caja(b - a + .02, .03, .18, (a + b) / 2, zo + .015, D - .07, M('#a4553a', .85)); }
        for (const xs of [-1, 1]) { caja(.14, zo, D - .074, xs * (L / 2 - .07), zo / 2, (D - .074) / 2, brick(D - .074, zo), true); caja(.18, .03, D - .074, xs * (L / 2 - .07), zo + .015, (D - .074) / 2, M('#a4553a', .85)); }
        // el frente: vidrio fijo sobre el zócalo, la puerta corrediza (un poco abierta, por fuera)
        for (const [a, b] of tramos) caja(b - a, hF - zo - .06, .008, (a + b) / 2, zo + (hF - zo) / 2, D - .07, vidrio, true);
        if (pu) {
          const w = pu[1] - pu[0];
          caja(w, hF - .08, .01, (pu[0] + pu[1]) / 2 + w * .55, (hF - .04) / 2, D - .05, vidrio);
          for (const dx of [-w / 2, w / 2]) caja(.03, hF - .08, .03, (pu[0] + pu[1]) / 2 + w * .55 + dx, (hF - .04) / 2, D - .05, hierroN);
          caja(w, .03, .03, (pu[0] + pu[1]) / 2 + w * .55, .02, D - .05, hierroN); caja(w + .6, .05, .05, (pu[0] + pu[1]) / 2 + .3, hF - .03, D - .05, hierroN); // el riel
          caja(.012, .25, .025, (pu[0] + pu[1]) / 2 + w * .55 - w / 2 + .06, 1.05, D - .025, M('#c9a46a', .35, .6));     // la manija
        }
        // los costados: vidrio sobre el zócalo, en trapecio bajo el techo que cae
        for (const xs of [-1, 1]) {
          const sh = new THREE.Shape([new THREE.Vector2(0, zo + .03), new THREE.Vector2(D - .07, zo + .03), new THREE.Vector2(D - .07, alto(D - .07) - .04), new THREE.Vector2(0, hA - .04)]);
          const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), vidrio); m.rotation.y = -Math.PI / 2; m.position.set(xs * (L / 2 - .07), 0, 0); g.add(m); paredes.push(m);
        }
        // perfiles: parantes en las esquinas y cada ~0,7 m, las soleras de arriba, los cabios del techo
        const nF = Math.max(2, Math.round(L / .7));
        for (let k = 0; k <= nF; k++) { const u = u0 + .02 + (L - .04) * k / nF; if (pu && u > pu[0] + .02 && u < pu[1] - .02) continue; caja(.04, hF - zo, .04, u, zo + (hF - zo) / 2, D - .07, hierroN); }
        for (const xs of [-1, 1]) { const nS = Math.max(1, Math.round(D / .7)); for (let k = 0; k <= nS; k++) { const z = .02 + (D - .074) * k / nS; caja(.04, alto(z) - zo, .04, xs * (L / 2 - .07), zo + (alto(z) - zo) / 2, z, hierroN); } }
        caja(L, .06, .06, 0, hF, D - .07, hierroN); caja(L, .06, .06, 0, hA, .03, hierroN);
        const pend = Math.atan2(hA - hF, D - .073), largoT = Math.hypot(hA - hF, D - .073) + .1;
        for (let k = 0; k <= nF; k++) { const u = u0 + .02 + (L - .04) * k / nF; caja(.04, .06, largoT, u, (hA + hF) / 2 + .03, (D - .07) / 2, hierroN, false, pend); }
        caja(L + .04, .01, largoT, 0, (hA + hF) / 2 + .07, (D - .07) / 2, vidrio, false, pend);             // el techo de vidrio
        caja(L + .1, .08, .08, 0, hF - .02, D - .02, M('#8c8f91', .4, .6)).rotation.x = 0;                  // la canaleta del frente
        // una lamparita colgando sobre la mesa
        const cx = 0, cz = D * .45, yb = alto(cz) - .65;
        caja(.006, alto(cz) - yb, .006, cx, (alto(cz) + yb) / 2, cz, hierroN);
        const foco = new THREE.Mesh(new THREE.SphereGeometry(.05, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffe2b0' })); foco.position.set(cx, yb - .04, cz); g.add(foco);
        const pantalla = new THREE.Mesh(new THREE.ConeGeometry(.14, .12, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: .5, side: THREE.DoubleSide })); pantalla.position.set(cx, yb + .02, cz); g.add(pantalla);
        const luz = new THREE.PointLight('#ffd49a', 1.2, 3.2, 2); luz.position.set(cx, yb - .1, cz); g.add(luz);
        g.updateMatrixWorld();
        for (const m of paredes) { const b = new THREE.Box3().setFromObject(m); choques.push({ r: [b.min.x - .02, b.min.z - .02, b.max.x + .02, b.max.z + .02], y0, y1: y0 + 2 }); }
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
          const [x0, z0, x1, z1] = ca.r, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y0 = pisoMueble(cx, cz, ca.pisos) + (ca.base ?? 0), h = ca.alto, e = .12, tc = .05;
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
            cil(rr, rr * .78, h - .04, y0 + (h - .04) / 2, mat); cil(rr + .02, rr + .02, .05, y0 + h - .025, mat); cil(rr - .035, rr - .035, .02, y0 + h - .006, tierra); // la tierra, apenas sobre el borde (macizo)
          } else for (const [a, b] of tramos) if (b - a > .01) caja(a, b, t0, t1, y0 + h - .1, .06, tierra);       // la tierra, 7 cm bajo el borde
          if (ca.banco) { // el banco: dos tabiques que lo cierran y listones de teca a lo largo, volados hacia el patio
            const [a, b] = ca.banco, [T0, T1] = largoZ ? [x0, x1] : [z0, z1], n = 5, ancho = (T1 - T0 + .04) / n;
            for (const s of [a, b]) caja(s - e / 2, s + e / 2, t0, t1, y0 + (h - tc) / 2, h - tc, brick(t1 - t0, h - tc));
            for (let k = 0; k < n; k++) { const tA = T0 - .02 + k * ancho + .006; caja(a - .05, b + .05, tA, tA + ancho - .012, y0 + h + .0175, .035, teca); }
            if (contra) { // el respaldo, tres listones delante de la pared, y dos almohadones
              const alta = contra[1] === '+', tr = (d: number, g: number): [number, number] => alta ? [T1 - d - g, T1 - d] : [T0 + d, T0 + d + g], tela = M('#e8e1d3', .95), verdeA = M('#3f5f4a', .95);
              for (const y of [.2, .33, .46]) caja(a, b, ...tr(.0, .025), y0 + h + y, .09, teca);
              for (const s of [a + .12, b - .16]) caja(s, s + .04, ...tr(-.03, .03), y0 + h + .27, .5, teca);
              const mitad = (a + b) / 2; for (const [p, q] of [[a + .04, mitad - .015], [mitad + .015, b - .04]]) caja(p, q, ...tr(.05, .42), y0 + h + .065, .06, tela);
              caja(a + .1, a + .5, ...tr(.03, .11), y0 + h + .27, .34, verdeA); caja(b - .5, b - .1, ...tr(.03, .11), y0 + h + .27, .34, verdeA);
            }
          }
          if (!ca.base) choques.push({ r: [x0, z0, x1, z1], y0, y1: y0 + 1 });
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
          const yb = ca.maceta ? y0 + h + .004 : y0 + h - .07; // la superficie de la tierra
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
              for (let i = 0; i < 18; i++) { const az = i / 18 * 6.283 + r() * .3, c = elige(r, ['#4e7d2f', '#5d8c37', '#456f29']), L = (.22 + r() * .12) * (pl.alto ?? 1);
                const p1 = hoja(c, px, yb + .02, pz, az, -.75 - r() * .3, L, .09), p2 = hoja(c, p1[0], p1[1], p1[2], az, .15 + r() * .3, L, .085);
                hoja(c, p2[0], p2[1], p2[2], az, .7 + r() * .3, L * .7, .06); }
            } else if (pl.tipo === 'sansevieria') { // lengua de suegra: hojas de espada, derechas, con el borde amarillo
              const alto = pl.alto ?? .55;
              for (let i = 0; i < 11; i++) { const az = r() * 6.283, L = alto * (.6 + .4 * r()), q = r() * .05, x = px + Math.sin(az) * q, z = pz + Math.cos(az) * q, ca2 = -1.5 + r() * .16, gi = r() * 3;
                hoja('#c9c46a', x, yb, z, az, ca2, L, .058, gi); const d = .004; hoja(elige(r, ['#3d6b43', '#2f5a3a', '#4b7a4c']), x + d, yb, z + d, az, ca2, L * .985, .044, gi); hoja(elige(r, ['#3d6b43', '#2f5a3a']), x - d, yb, z - d, az, ca2, L * .985, .044, gi); }
            } else if (pl.tipo === 'poto') { // potus: una mata de hojas en corazón y guías que cuelgan por delante del mueble
              for (let i = 0; i < 30; i++) { const az = r() * 6.283; hoja(elige(r, ['#6fa23c', '#5b8f35', '#86b34a']), px + Math.sin(az) * .04, yb + .02 + r() * .1, pz + Math.cos(az) * .04, az, -.5 + r() * .8, .1 + r() * .05, .075); }
              for (let g = 0; g < 5; g++) { const az = -Math.PI / 2 + (g - 2) * .42, lx = Math.sin(az), lz = Math.cos(az), cae = .3 + r() * .3; // hacia x-, el lado del cuarto
                let ant = P(px, yb + .02, pz); const n = 9;
                for (let k = 1; k <= n; k++) { const t = k / n, s = .21 * Math.min(1, t * 2.6) + .02 * t, q = P(px + lx * s, yb + .05 * Math.sin(Math.min(1, t * 2.6) * Math.PI) - cae * Math.max(0, t - .3) / .7, pz + lz * s);
                  rama('#5b7f35', ant, q, .003); hoja(elige(r, ['#6fa23c', '#5b8f35', '#93bd55']), q.x, q.y, q.z, az + (k % 2 ? .9 : -.9), .5 + r() * .4, .075, .06); ant = q; } }
            } else if (pl.tipo === 'trepadora') { // jazmín estrella llevado por una pérgola: sube enroscado al poste, corre por las vigas y cuelga un poco
              for (const guia of pl.guias ?? []) { const ps = guia.map(q => P(q[0], q[1], q[2]));
                for (let i = 1; i < ps.length; i++) { const a = ps[i - 1], b = ps[i], L = a.distanceTo(b), d = b.clone().sub(a).divideScalar(L), sube = Math.abs(d.y) > .7;
                  const u = sube ? P(1, 0, 0) : P(-d.z, 0, d.x).normalize(), v = sube ? P(0, 0, 1) : P(0, 1, 0), R = sube ? .085 : .12;
                  const en = (s: number, g: number, rr: number) => a.clone().addScaledVector(d, s).addScaledVector(u, Math.cos(g) * rr).addScaledVector(v, Math.sin(g) * rr);
                  for (let k = 0; k < 3; k++) { let ant = en(0, k * 2.1, R), n = Math.ceil(L / .12); for (let j = 1; j <= n; j++) { const q = en(L * j / n, k * 2.1 + j * .42, R); rama('#5a4330', ant, q, .007); ant = q; } }
                  for (let k = 0; k < L * (sube ? 150 : 260); k++) { const q = en(r() * L, r() * 6.283, R + r() * r() * (sube ? .07 : .13)), l = .06 + r() * .03;
                    pon(HOJA, elige(r, ['#2c4d25', '#37602d', '#23401f', '#44733a']), eul(r() * 2.4 - 1.2, r() * 6.283, r() * 2 - 1), q.x, q.y, q.z, l / 4, .006, l / 2); }
                  if (!sube) for (let s = .15; s < L; s += .22 + r() * .4) { // las guías que cuelgan
                    let q = en(s, r() * 6.283, .1); const n = 3 + Math.floor(r() * 6); for (let j = 0; j < n; j++) { const w = q.clone().add(P((r() - .5) * .05, -.06, (r() - .5) * .05)); rama('#4d6b36', q, w, .0035);
                      for (const g of [0, 3.1]) hoja(elige(r, ['#37602d', '#44733a', '#4f8242']), w.x, w.y, w.z, g + r(), .5, .065, .034); q = w; } }
                  for (let k = 0; k < L * (sube ? 10 : 34); k++) { const q = en(r() * L, r() * 6.283, R + .07 + r() * .06); pon(BOLA, '#fbfaf2', eul(0, 0), q.x, q.y, q.z, .015, .015, .015); } } }
            } else if (pl.tipo === 'suculenta') { // una roseta de hojas gordas
              for (let k = 0; k < 4; k++) for (let i = 0; i < 9 - k * 2; i++) { const az = i / (9 - k * 2) * 6.283 + k * .4; hoja(['#8fb39a', '#9fc0a4', '#b3cfae', '#c9b7a8'][k], px, yb + .012 + k * .012, pz, az, -.2 - k * .35, .1 - k * .018, .042); }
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
            } else if (pl.tipo === 'pino-bonsai') { // un pino llevado como bonsái grande: tronco en S que se afina, ramas casi horizontales y nubes chatas de agujas; musgo al pie
              { const l = new THREE.PointLight('#ffd9a0', 2.6, 4, 2); l.position.set(pl.en[0] - .75, .25, pl.en[1] + .35); l.userData.noche = true; l.visible = false; mundo.add(l); } // de noche, una luz desde abajo
              const alto = pl.alto ?? 1.4, corteza = ['#5b4636', '#6a5341', '#4d3b2e'];
              const eje = (t: number) => P(px + .17 * Math.sin(t * 5.2) * (1 - t * .45), yb + t * alto * .93, pz + .1 * Math.sin(t * 4.1 + .8) * (1 - t * .4) - .07);
              for (let i = 0; i < 26; i++) { const t = i / 26; rama(elige(r, corteza), eje(t), eje(t + 1.25 / 26), .085 * (1 - t) ** .8 + .014); }
              for (let k = 0; k < 7; k++) { const u = k / 7 * 6.283 + r() * .4, L = .16 + r() * .1; rama(corteza[0], eje(.045), P(px + Math.cos(u) * L, yb - .005, pz - .01 + Math.sin(u) * L), .024); } // las raíces a la vista
              const nube = (x: number, y: number, z: number, R: number) => { // una nube: copa chata, plana por abajo, erizada de agujas
                for (let k = 0; k < 7; k++) { const u = r() * 6.283, d = k ? R * .55 : 0; bola(elige(r, ['#24462a', '#2b5230']), x + Math.cos(u) * d, y + .02, z + Math.sin(u) * d, R * .5, R * .2, R * .5); }
                const n = Math.round(2600 * R); for (let i = 0; i < n; i++) { const u = r() * 6.283, d = R * Math.sqrt(r()), h = .02 + R * .3 * (1 - (d / R) ** 2);
                  hoja(elige(r, ['#2f5d35', '#3a6e3d', '#28502d', '#4a7f45']), x + Math.cos(u) * d, y + h, z + Math.sin(u) * d, r() * 6.283, -.35 - r() * 1.1, .06 + r() * .035, .008); }
              };
              for (const [t, u, L, R] of [[.36, .3, .46, .25], [.46, 3.5, .43, .23], [.56, 1.9, .33, .2], [.66, 5.1, .31, .19], [.76, .9, .24, .17], [.84, 3.3, .2, .15]]) { // cada rama sale, baja apenas y termina en su nube
                const a = eje(t), m2 = P(a.x + Math.cos(u) * L * .5, a.y + .03, a.z + Math.sin(u) * L * .5), b = P(a.x + Math.cos(u) * L, a.y - .01, a.z + Math.sin(u) * L), g = .034 * (1 - t) + .012;
                rama(corteza[0], a, m2, g); rama(corteza[1], m2, b, g * .75); nube(b.x, b.y, b.z, R); nube(m2.x, m2.y + .03, m2.z, R * .55); }
              const pt = eje(1); nube(pt.x, pt.y - .03, pt.z, .2);
              for (let i = 0; i < 420; i++) { const u = r() * 6.283, d = .4 * Math.sqrt(r()), g = .022 + r() * .02; bola(elige(r, ['#3f5a28', '#4a6830', '#36502a']), px + Math.cos(u) * d, yb, pz + Math.sin(u) * d, g, .012 + r() * .014, g); } // musgo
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

    for (const pl of placas) { // (un pelo más finas que la losa: con el mismo grosor, su cara de abajo se peleaba con el cielorraso) placas de forma libre: el piso arriba (la textura en coordenadas del mundo) y el canto de la losa
      const t = texs[pl.piso] ??= (PISOS[pl.piso] ?? PISOS.ceramica)();
      const forma = new THREE.Shape(pl.puntos.map(([x, z]) => new THREE.Vector2(x, -z)));
      const tex = t.tex.clone(); tex.needsUpdate = true; tex.repeat.set(1 / t.lado, 1 / t.lado);
      const piso = new THREE.Mesh(new THREE.ShapeGeometry(forma).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: .8 }));
      piso.position.y = pl.nivel + .002; piso.receiveShadow = true; mundo.add(piso); pisos.push(piso);
      const e = pl.grosor ?? .19, canto = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: e, bevelEnabled: false }).rotateX(-Math.PI / 2), losaMat);
      canto.position.y = pl.nivel - e; canto.castShadow = canto.receiveShadow = true; mundo.add(canto);
    }
    for (const c of propuesta?.cajas ?? []) { // vigas y piezas de hierro, de esquina a esquina
      const [x0, y0, z0] = c.de, [x1, y1, z1] = c.a;
      const g = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), hierro);
      g.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.castShadow = g.receiveShadow = true; mundo.add(g);
    }

    const plaquitas: NonNullable<Red['marcas']> = [];
    for (const r of propuesta?.redes ?? []) { // instalaciones, a través de las paredes
      const mat = new THREE.MeshBasicMaterial({ color: r.color, depthTest: false, depthWrite: false, transparent: true, opacity: .92 });
      const poner = (m: THREE.Mesh) => { m.renderOrder = 60; m.userData.mapa = r.mapa ?? 'calefacción'; m.userData.g = r.grosor ?? .018; m.userData.tubo = m.geometry instanceof THREE.CylinderGeometry; m.userData.sistema = r.sistema; m.userData.y = m.position.y; m.visible = false; mundo.add(m); redes.push(m); }, g = r.grosor ?? .018;
      for (const pts of [r.puntos, ...(r.tramos ?? [])]) { const ps = pts.map(p => new THREE.Vector3(...p));
      ps.forEach((q, i) => {
        const e = new THREE.Mesh(new THREE.SphereGeometry(g, 10, 8), mat); e.position.copy(q); poner(e);
        if (!i) return;
        const d = q.clone().sub(ps[i - 1]), largo = d.length(), n = r.punteado ? Math.max(1, Math.round(largo / .5)) : 1; d.normalize(); // punteado: lo que falta confirmar
        for (let k = 0; k < n; k++) {
          const t = new THREE.Mesh(new THREE.CylinderGeometry(g, g, largo / n * (n > 1 ? .6 : 1), 8), mat);
          t.position.copy(ps[i - 1]).addScaledVector(d, (k + .5) * largo / n); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); poner(t);
        }
      });
      }
      for (const q of r.marcas ?? []) { // ■ enchufe · ◆ llave · ● luz, en el mapa; y en la pared, la plaquita de verdad
        const e = new THREE.Mesh(q.tipo === 'toma' ? new THREE.BoxGeometry(.11, .11, .11) : q.tipo === 'llave' ? new THREE.OctahedronGeometry(.085) : q.tipo === 'tablero' ? new THREE.BoxGeometry(.3, .44, .3) : new THREE.SphereGeometry(.07, 14, 10), mat);
        e.position.set(...q.en); poner(e); e.userData.g = .06;
        if (q.mira) plaquitas.push(q);
      }
    }

    if (plaquitas.length) { // las placas de enchufes y llaves (y las puertas de los tableros), instanciadas: una sola pieza por tipo
      const G: Record<string, number> = { 'z+': 0, 'x+': Math.PI / 2, 'z-': Math.PI, 'x-': -Math.PI / 2 }, bl = new THREE.MeshStandardMaterial({ color: '#fbfaf6', roughness: .45 }), gr = new THREE.MeshStandardMaterial({ color: '#4a4c50', roughness: .6 }), cl = new THREE.MeshStandardMaterial({ color: '#e3e0d8', roughness: .4 });
      const piezas = (tipo: string, geo: THREE.BufferGeometry, mat: THREE.Material, d: number, lados: number[] = [0], alto = 0) => {
        const L = plaquitas.filter(q => q.tipo === tipo); if (!L.length) return;
        const im = new THREE.InstancedMesh(geo, mat, L.length * lados.length), o = new THREE.Object3D(); let k = 0;
        for (const q of L) for (const x of lados) { const a = G[q.mira!]; o.position.set(q.en[0] + Math.sin(a) * d + Math.cos(a) * x, q.en[1] + alto, q.en[2] + Math.cos(a) * d - Math.sin(a) * x); o.rotation.y = a; o.updateMatrix(); im.setMatrixAt(k++, o.matrix); }
        im.receiveShadow = true; im.frustumCulled = false; mundo.add(im);
      };
      piezas('toma', new THREE.BoxGeometry(.12, .08, .01), bl, .006); piezas('toma', new THREE.CylinderGeometry(.018, .018, .003, 18).rotateX(Math.PI / 2), gr, .0115, [-.028, .028]);
      piezas('llave', new THREE.BoxGeometry(.08, .12, .01), bl, .006); piezas('llave', new THREE.BoxGeometry(.024, .055, .006), cl, .013, [-.015, .015]);
      piezas('tablero', new THREE.BoxGeometry(.36, .5, .05), bl, .02); piezas('tablero', new THREE.BoxGeometry(.28, .1, .006), gr, .047, [0], .08);
    }

    for (const pg of propuesta?.pergolas ?? []) { // pérgola de madera con lona corrediza (se esconde en la vista plano, como un techo)
      const top = pg.nivel + (pg.alto ?? 2.5), pino = new THREE.MeshStandardMaterial({ color: '#7d5a3a', roughness: .75 });
      const pon = (m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; mundo.add(m); techos.push(m); return m; };
      const P = pg.puntos, n = P.length;
      const corteX = (x: number) => { let lo = Infinity, hi = -Infinity; // dónde la recta x = c corta el contorno
        for (let i = 0; i < n; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % n];
          if ((x - ax) * (x - bx) > 0 || ax === bx) { if (ax === bx && Math.abs(x - ax) < 1e-6) { lo = Math.min(lo, az, bz); hi = Math.max(hi, az, bz); } continue; }
          const z = az + (bz - az) * (x - ax) / (bx - ax); lo = Math.min(lo, z); hi = Math.max(hi, z); }
        return [lo, hi]; };
      const corteZ = (z: number) => { let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < n; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % n];
          if ((z - az) * (z - bz) > 0 || az === bz) { if (az === bz && Math.abs(z - az) < 1e-6) { lo = Math.min(lo, ax, bx); hi = Math.max(hi, ax, bx); } continue; }
          const x = ax + (bx - ax) * (z - az) / (bz - az); lo = Math.min(lo, x); hi = Math.max(hi, x); }
        return [lo, hi]; };
      for (const [x, z] of pg.postes) { // postes de 12 × 12 sobre una placa de anclaje
        const y0 = pisoMueble(x, z, (pg as any).pisos), h = top - .15 - y0;
        pon(new THREE.Mesh(new THREE.BoxGeometry(.12, h, .12), pino)).position.set(x, y0 + h / 2, z);
        pon(new THREE.Mesh(new THREE.BoxGeometry(.2, .012, .2), hierro)).position.set(x, y0 + .006, z);
        choques.push({ r: [x - .07, z - .07, x + .07, z + .07], y0, y1: y0 + 2.3 });
      }
      for (let i = 0; i < n; i++) { // vigas de 8 × 20 por el contorno, los cabios apoyan encima
        const [ax, az] = P[i], [bx, bz] = P[(i + 1) % n], L = Math.hypot(bx - ax, bz - az);
        const v = pon(new THREE.Mesh(new THREE.BoxGeometry(L + .16, .2, .08), pino)); v.position.set((ax + bx) / 2, top - .25, (az + bz) / 2); v.rotation.y = -Math.atan2(bz - az, bx - ax);
      }
      const xs = P.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), sep = pg.separacion ?? .5;
      const nc = Math.max(2, Math.round((x1 - x0) / sep) + 1);
      for (let k = 0; k < nc; k++) { // cabios de 5 × 15 a lo largo de z, que sobresalen un poco
        const x = Math.min(x1 - .03, Math.max(x0 + .03, x0 + (x1 - x0) * k / (nc - 1))), [z0, z1] = corteX(x);
        if (!(z1 > z0)) continue;
        pon(new THREE.Mesh(new THREE.BoxGeometry(.05, .15, z1 - z0 + .2), pino)).position.set(x, top - .075, (z0 + z1) / 2);
      }
      if (pg.lona) { // la lona tipo ola: todas las olas se achican juntas al recogerla, y cuelgan más hondo; se arma de nuevo cada
        // cuadro mientras corre (Eze, 2026-12-08: acercarse al mando y recogerla o desplegarla)
        const l = pg.lona, zs = P.map(q => q[1]), zA = Math.min(...zs) + .03, zB = Math.max(...zs) - .03, largo = zB - zA;
        const olas = l.olas ?? Math.max(3, Math.round(largo / .55)), tela = (largo / olas) * 1.08, yc = top - .17;
        const desde = l.recoge === 'z-' ? zA : zB, sg = l.recoge === 'z-' ? 1 : -1, S = 12;
        const grupo = new THREE.Group(); mundo.add(grupo); techos.push(grupo);
        const lienzo = new THREE.MeshStandardMaterial({ color: l.color ?? '#ece3cf', roughness: .95, side: THREE.DoubleSide });
        const alu = new THREE.MeshStandardMaterial({ color: '#c8c9c7', roughness: .35, metalness: .7 });
        const clave = P.flat().join(','), ext0 = lonaGuardada.get(clave) ?? l.extendida;
        const armar = (ext: number) => {
          for (const c of [...grupo.children]) { grupo.remove(c); (c as THREE.Mesh).geometry.dispose(); }
          const w = largo * Math.min(1, Math.max(.06, ext)) / olas, hondo = Math.max(.06, Math.sqrt(Math.max(0, tela * tela - w * w)) / 2);
          const pos: number[] = [], idx: number[] = [];
          for (let o = 0; o < olas; o++) for (let j = 0; j <= S; j++) {
            const t = j / S, z = desde + sg * (o + t) * w, [xl, xr] = corteZ(z), y = yc - hondo * Math.sin(Math.PI * t);
            pos.push(xl + .03, y, z, xr - .03, y, z);
            if (j) { const b = pos.length / 3 - 4; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
          }
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
          const m = new THREE.Mesh(geo, lienzo); m.castShadow = m.receiveShadow = true; grupo.add(m);
          for (let o = 0; o <= olas; o++) { // los carros: un caño de aluminio de lado a lado en cada pliegue
            const z = desde + sg * o * w, [xl, xr] = corteZ(z);
            const c = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, xr - xl - .04, 8), alu); c.rotation.z = Math.PI / 2; c.position.set((xl + xr) / 2, yc, z); c.castShadow = true; grupo.add(c);
          }
        };
        armar(ext0);
        if (l.mando) { // el mando: una cajita con su tecla en el poste, a 1,2 m (motor en la viga)
          const [mx, mz] = l.mando, y0 = pisoMueble(mx, mz, (pg as any).pisos), caja = pon(new THREE.Mesh(new THREE.BoxGeometry(.09, .14, .05), new THREE.MeshStandardMaterial({ color: '#efece6', roughness: .5 })));
          const lado = l.mandoLado ?? 'z-', d = .06 + .025, off: Record<string, [number, number]> = { 'x+': [d, 0], 'x-': [-d, 0], 'z+': [0, d], 'z-': [0, -d] };
          caja.position.set(mx + off[lado][0], y0 + 1.2, mz + off[lado][1]); if (lado[0] === 'x') caja.rotation.y = Math.PI / 2;
          const tecla = pon(new THREE.Mesh(new THREE.BoxGeometry(.04, .06, .02), new THREE.MeshStandardMaterial({ color: '#c9a46a', roughness: .4, emissive: '#5a3b10', emissiveIntensity: .4 })));
          tecla.position.copy(caja.position).add(new THREE.Vector3(off[lado][0] * .4, 0, off[lado][1] * .4)); tecla.rotation.copy(caja.rotation);
          const ruido = new THREE.Mesh(new THREE.BoxGeometry(.5, .1, .1), alu); ruido.position.set(mx, top - .4, mz + (lado === 'z-' ? -.1 : 0)); // el motor, bajo la viga
          pon(ruido);
          lonas.push({ clave, en: [mx, y0 + 1.2, mz], ext: ext0, meta: ext0, armar });
        }
      }
      if (pg.nombre) rotulo(pg.nombre, new THREE.Vector3((x0 + x1) / 2, top + .3, P.reduce((a, q) => a + q[1], 0) / n));
    }

    if (plano.desague) desague(plano.desague); // lo que ya existe
    if (propuesta?.desague) desague(propuesta.desague);

    // etiquetas de la vista plano: nombre, medidas y superficie
    for (const a of ambientes) {
      if (a.enPlano === false || a.piso === 'hueco') continue;
      const sup = a.rects.reduce((s, rc) => s + area(neto(rc, a.nivel ?? 0)), 0);
      const mayor = a.rects.reduce((p, q) => area(q) > area(p) ? q : p);
      const div = document.createElement('div'); div.className = 'amb' + (a.exterior ? ' ext' : '') + (a.nivel ? ' alto' : '');
      const libre = neto(mayor, a.nivel ?? 0);
      const medidas = a.rects.length === 1 ? `${m(libre[2] - libre[0])} × ${m(libre[3] - libre[1])} · ` : '';
      div.innerHTML = `<b></b><span>${medidas}${m2(sup)} m²</span>`; div.querySelector('b')!.textContent = a.nombre.replace(' (arriba)', '');
      const o = new CSS2DObject(div); o.position.set((mayor[0] + mayor[2]) / 2, (a.nivel ?? 0) + .05, (mayor[1] + mayor[3]) / 2); mundo.add(o); marcas.push(o);
      o.userData = { alta: (a.nivel ?? 0) > 2, sup, ancho: Math.max(60, a.nombre.replace(' (arriba)', '').length * 6.6 + 14) };
    }
    for (const t of techos) t.visible = vista === 'caminar';
    for (const o of soloPlano) o.visible = vista === 'plano';
    pintarAgua();
    luzDelDia();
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
      const de = v3(c.de), a = v3(c.a), w = c.ancho, h = c.hondo, chapa = c.color ? new THREE.MeshStandardMaterial({ color: c.color, roughness: .7 }) : galva;
      largo(de, a, (g, L) => {
        const caja = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), chapa); m.position.set(x, y, z); g.add(m); };
        caja(w, .004, L, 0, 0, L / 2); caja(.004, h, L, -w / 2, h / 2, L / 2); caja(.004, h, L, w / 2, h / 2, L / 2);
        caja(w, h, .004, 0, h / 2, 0); if (!c.abierta) caja(w, h, .004, 0, h / 2, L); // abierta: suelta el agua por la punta
        for (const x of [-w / 2, w / 2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, L, 6), chapa); r.rotation.x = Math.PI / 2; r.position.set(x, h, L / 2); g.add(r); } // bordes enrollados
      });
      rotulo(c.nombre, de.clone().lerp(a, .5).add(new THREE.Vector3(0, .3, 0)));
    }
    for (const b of d.babetas ?? []) { // chapa que sube por la pared y tapa la unión
      const de = v3(b.de), a = v3(b.a);
      largo(de, a, (g, L) => { const m = new THREE.Mesh(new THREE.BoxGeometry(b.color ? .012 : .004, b.alto, L), b.color ? new THREE.MeshStandardMaterial({ color: b.color, roughness: .5, metalness: .4 }) : galva); m.position.set(0, b.alto / 2, L / 2); g.add(m); });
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
      const ps = c.puntos.map(v3), r = (c.diametro ?? .11) / 2, camino = new THREE.CurvePath<THREE.Vector3>(), mat = c.color ? new THREE.MeshStandardMaterial({ color: c.color, roughness: .9 }) : pvc;
      for (let i = 1; i < ps.length; i++) camino.add(new THREE.LineCurve3(ps[i - 1], ps[i]));
      const tubo = new THREE.Mesh(new THREE.TubeGeometry(camino, ps.length * 12, r, 12, false), mat); tubo.castShadow = tubo.receiveShadow = true; mundo.add(tubo);
      for (const q of ps.slice(1, -1)) { const k = new THREE.Mesh(new THREE.SphereGeometry(r * 1.12, 12, 8), mat); k.position.copy(q); mundo.add(k); }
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
      if (!r.si) for (let i = 1; i < ps.length; i++) { // el camino de emergencia, sin flechas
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
      gotas.push({ pasa: r.pasa, si: r.si, malla, puntos: ps, tiempos, total });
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
    const gr = Math.max(.7, Math.min(1.7, Math.sqrt(mm / 50)));
    for (const g of gotas) {
      if (!g.malla.visible) continue;
      const n = g.malla.count;
      for (let k = 0; k < n; k++) {
        const tt = (t + k / n * g.total) % g.total;
        let i = 1; while (i < g.tiempos.length - 1 && g.tiempos[i] < tt) i++;
        const f = (tt - g.tiempos[i - 1]) / (g.tiempos[i] - g.tiempos[i - 1] || 1);
        q.copy(g.puntos[i - 1]).lerp(g.puntos[i], f); m.makeScale(gr, gr, gr).setPosition(q.x, q.y + .02, q.z); g.malla.setMatrixAt(k, m);
      }
      g.malla.instanceMatrix.needsUpdate = true;
    }
  }
  // cuánta agua pasa por cada salida (Eze, 2026-12-28: ver cómo trabajan los desagües). Litros por minuto = m² × mm/h ÷ 60. Las capacidades son
  // orientativas (un embudo Ø 110 con poca agua encima, un caño Ø 110 con 1 % de pendiente): los números finales los hace el plomero
  const tapados = new Set<string>(); let mm = 50;
  function simular() {
    const ss = [...(plano.desague?.salidas ?? []), ...(propuesta?.desague?.salidas ?? [])], de = (id: string) => ss.find(s => s.id === id);
    const lleva = new Map(ss.map(s => [s.id, 0]));
    for (const s of ss) { // sigue el agua que junta cada una, desviándose en las tapadas
      let id: string | undefined = s.id; const vistas = new Set<string>();
      while (id && !vistas.has(id)) { vistas.add(id); const x = de(id); if (!x) break; lleva.set(id, lleva.get(id)! + s.m2); id = tapados.has(id) ? x.va : x.sigue; if (id && vistas.has(id)) id = de('calle')?.id; }
    }
    return { mm, salidas: ss.map(s => { const tapada = tapados.has(s.id), lmin = lleva.get(s.id)! * mm / 60; return { id: s.id, nombre: s.nombre, aviso: s.aviso, tapada, lmin, uso: lmin / 60 / s.cap }; }) };
  }
  function pintarAgua() {
    const { salidas } = simular(), uso = new Map(salidas.map(s => [s.id, s.uso]));
    for (const g of gotas) {
      g.malla.visible = lloviendo && !(g.pasa ?? []).some(p => tapados.has(p)) && (!g.si || tapados.has(g.si));
      const u = Math.max(0, ...(g.pasa ?? []).map(p => uso.get(p) ?? 0));
      (g.malla.material as THREE.MeshBasicMaterial).color.set(g.si ? '#ffb347' : u > 1 ? '#ff5a4a' : u > .7 ? '#ffb347' : '#8fd3ff');
    }
    lluvia.geometry.setDrawRange(0, 2 * Math.round(N_LLUVIA * Math.min(1, .25 + mm / 160))); (lluvia.material as THREE.LineBasicMaterial).opacity = Math.min(.7, .3 + mm / 300);
  }
  function ponerLluvia(si: boolean) {
    lloviendo = si; lluvia.visible = si;
    pintarAgua(); luzDelDia(); limpiarPlano();
  }
  // de día o de noche (Eze, 2026-12-28): de noche, luna y cielo apenas, las lámparas cálidas y más fuertes, las de afuera prendidas.
  // El blanco de los muros lleva de día un poco de luz propia (la que rebota): de noche se apaga; lo que de verdad alumbra, se enciende
  let noche = false; const brilloDia = new WeakMap<THREE.Material, number>(), PRENDIDAS = ['ffca7a', 'c2410c', '1b2d3c'];
  const estrellas = new THREE.Group(); estrellas.visible = false; scene.add(estrellas);
  { const p: number[] = []; for (let k = 0; k < 700; k++) { const az = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }, a = az(k) * Math.PI * 2, y = .04 + .96 * az(k + 5000), r = Math.sqrt(1 - y * y); p.push(Math.cos(a) * r * 140, y * 140, Math.sin(a) * r * 140); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const luna = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 16), new THREE.MeshBasicMaterial({ color: '#f3eeda' })); luna.position.set(55, 85, -80);
    estrellas.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#cfdcff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: .75 })), luna); }
  function luzDelDia() {
    (scene.background as THREE.Color).set(noche ? (lloviendo ? '#0c0f15' : '#0b1328') : lloviendo ? '#8f9aa5' : '#b9cfe2');
    sol.color.set(noche ? '#9fb9ff' : '#fff3df'); sol.intensity = noche ? (lloviendo ? .05 : .28) : lloviendo ? .55 : 2.6;
    cielo.color.set(noche ? '#6d86c4' : '#e4ecf6'); cielo.groundColor.set(noche ? '#2a231c' : '#8b7e6c'); cielo.intensity = noche ? .2 : lloviendo ? .8 : 1.1;
    estrellas.visible = noche && !lloviendo;
    mundo.traverse(o => {
      const l = o as THREE.PointLight;
      if (l.isPointLight) {
        if (l.userData.noche) { l.visible = noche; return; }
        l.userData.dia ??= { i: l.intensity, c: l.color.getHex() };
        l.intensity = l.userData.dia.i * (noche ? 1.7 : 1); l.color.set(noche ? '#ffd3a1' : l.userData.dia.c); return;
      }
      const m = (o as THREE.Mesh).material; if (!m) return;
      for (const mat of (Array.isArray(m) ? m : [m]) as THREE.MeshStandardMaterial[]) {
        if (!mat.emissive) continue;
        if (!brilloDia.has(mat)) brilloDia.set(mat, mat.emissiveIntensity);
        const b = brilloDia.get(mat)!; mat.emissiveIntensity = !noche ? b : PRENDIDAS.includes(mat.emissive.getHexString()) ? Math.max(1, b * 1.4) : b * .16;
      }
    });
  }
  function ponerNoche(si: boolean) { noche = si; luzDelDia(); }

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
  // volar sobre la casa (Eze, 2026-12-28): arrastrar la mueve, el botón derecho (o shift) la gira, la rueda acerca hacia el puntero
  orbita.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  orbita.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  orbita.screenSpacePanning = false; orbita.zoomToCursor = true; orbita.minDistance = 2.5; orbita.maxDistance = 70;
  let vuelo: { p: THREE.Vector3; t: THREE.Vector3 } | null = null; // la cámara yendo a un lugar, en la vista aérea
  orbita.addEventListener('start', () => { vuelo = null; });
  // el piso que se mira: la casa se corta a 2 m de ese suelo, como en un plano, con los muros cortados en oscuro
  let pisoVisto: 'baja' | 'alta' | 'todo' = 'todo', conNombres = true, corte: THREE.InstancedMesh | null = null;
  const CORTE = { baja: 2, alta: 5.6 }, lados = new WeakMap<THREE.Material, THREE.Side>(), planoCorte = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2);
  const hayAlta = () => ambientes.some(a => (a.nivel ?? 0) > 2 && a.piso !== 'ninguno');
  renderer.localClippingEnabled = true;
  function cortar() {
    const y = vista === 'plano' && pisoVisto !== 'todo' ? CORTE[pisoVisto] : null, aparte = new Set<THREE.Object3D>([...redes, ...soloPlano]);
    if (corte) { corte.removeFromParent(); corte.geometry.dispose(); corte = null; }
    if (y !== null) planoCorte.constant = y;
    mundo.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh || aparte.has(o)) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!lados.has(mat)) lados.set(mat, mat.side);
        const lado = y !== null ? THREE.DoubleSide : lados.get(mat)!;
        if (mat.side !== lado) { mat.side = lado; mat.needsUpdate = true; }
        mat.clippingPlanes = y !== null ? [planoCorte] : null; mat.clipShadows = true;
      }
    });
    if (y === null) return;
    const cs = choques.filter(q => q.y0 < y && q.y1 > y && Math.min(q.r[2] - q.r[0], q.r[3] - q.r[1]) < .7); // sin el tanque de agua if (!cs.length) return;
    corte = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a2826' }), cs.length);
    const M4 = new THREE.Matrix4(); cs.forEach(({ r }, i) => corte!.setMatrixAt(i, M4.makeScale(r[2] - r[0], 1, r[3] - r[1]).setPosition((r[0] + r[2]) / 2, y - .003, (r[1] + r[3]) / 2)));
    corte.frustumCulled = false; mundo.add(corte);
  }
  // los nombres: sólo los del piso que se mira, de mayor a menor, y el que se pisaría con otro no se muestra
  const pv = new THREE.Vector3();
  const tapado = (p: THREE.Vector3) => ambientes.some(q => (q.nivel ?? 0) > 2 && q.piso !== 'ninguno' && q.rects.some(r => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3])); // tiene un piso encima
  function acomodarNombres() {
    const mapa = !!verRedes && redes.some(o => o.userData.mapa === verRedes), puestos: number[][] = [], medidas = camera.position.distanceTo(orbita.target) < 11;
    ui.etiquetas.classList.toggle('cerca', medidas);
    for (const o of [...marcas].sort((a, b) => (b.userData.sup ?? 0) - (a.userData.sup ?? 0))) {
      if (o.element.classList.contains('det')) { o.visible = (lloviendo || (verRedes === 'cloacas' && /cámara|interceptor/.test(o.element.textContent ?? ''))) && camera.position.distanceTo(o.position) < 11; continue; }
      if (!conNombres || mapa || (hayAlta() && (pisoVisto === 'todo' ? !o.userData.alta && tapado(o.position) : o.userData.alta !== (pisoVisto === 'alta')))) { o.visible = false; continue; }
      pv.copy(o.position).project(camera);
      const x = (pv.x + 1) / 2 * innerWidth, y = (1 - pv.y) / 2 * innerHeight, a = o.userData.ancho / 2 + 3, h = medidas ? 22 : 13;
      o.visible = pv.z < 1 && !puestos.some(q => Math.abs(q[0] - x) < q[2] + a && Math.abs(q[1] - y) < q[3] + h);
      if (o.visible) puestos.push([x, y, a, h]);
    }
  }
  function ponerPiso(p: 'baja' | 'alta' | 'todo') {
    pisoVisto = p === 'alta' && !hayAlta() ? 'baja' : p;
    const dy = (pisoVisto === 'alta' ? 3.6 : 0) - orbita.target.y; // la cámara sube o baja con el piso, sin moverse del lugar
    if (vista === 'plano' && !vuelo && dy) { orbita.target.y += dy; camera.position.y += dy; }
    cortar(); mostrarRedes(); ui.onPiso?.(pisoVisto); }
  function sobre(a: Ambiente) { // en la vista aérea: ir volando a mirar un ambiente, en su piso
    const rc = a.rects.reduce((p, q) => area(q) > area(p) ? q : p), t = new THREE.Vector3((rc[0] + rc[2]) / 2, a.nivel ?? 0, (rc[1] + rc[3]) / 2);
    if (pisoVisto !== 'todo') ponerPiso((a.nivel ?? 0) > 2 ? 'alta' : 'baja');
    const g = Math.atan2(camera.position.x - orbita.target.x, camera.position.z - orbita.target.z), d = Math.max(5.5, Math.max(rc[2] - rc[0], rc[3] - rc[1]) * 1.35);
    vuelo = { t, p: t.clone().add(new THREE.Vector3(Math.sin(g) * d * .5, d * .87, Math.cos(g) * d * .5)) };
  }
  const arriba3 = new THREE.Vector3(0, 1, 0);
  function volar(dt: number) { // wasd o flechas mueven, q/e giran, r/f suben y bajan
    const t = (...k: string[]) => k.some(q => teclas.has(q)) ? 1 : 0, off = camera.position.clone().sub(orbita.target);
    const f = t('KeyW', 'ArrowUp') - t('KeyS', 'ArrowDown'), l = t('KeyD', 'ArrowRight') - t('KeyA', 'ArrowLeft'), g = t('KeyE') - t('KeyQ'), z = t('KeyF') - t('KeyR');
    if (f || l || g || z) {
      vuelo = null;
      const v = Math.max(4, off.length() * .75) * (t('ShiftLeft', 'ShiftRight') ? 2 : 1) * dt, ang = Math.atan2(off.x, off.z), n = Math.hypot(f, l) || 1;
      orbita.target.x = Math.max(X0 - 3, Math.min(X1 + 3, orbita.target.x + (-Math.sin(ang) * f + Math.cos(ang) * l) / n * v));
      orbita.target.z = Math.max(Z0 - 3, Math.min(Z1 + 3, orbita.target.z + (-Math.cos(ang) * f - Math.sin(ang) * l) / n * v));
      off.applyAxisAngle(arriba3, g * 1.5 * dt);
      off.setLength(Math.max(orbita.minDistance, Math.min(orbita.maxDistance, off.length() * Math.exp(-z * 1.2 * dt))));
      camera.position.copy(orbita.target).add(off);
    } else if (vuelo) {
      const k = 1 - Math.exp(-dt * 5); orbita.target.lerp(vuelo.t, k); camera.position.lerp(vuelo.p, k);
      if (camera.position.distanceTo(vuelo.p) < .02) vuelo = null;
    }
    orbita.update();
  }

  let ultimo = '';
  const avisar = () => { const a = lugarEn(yo.x, yo.z, yo.y); if ((a?.id ?? '') !== ultimo) { ultimo = a?.id ?? ''; ui.onAmbiente(a); } };

  // en el plano con un mapa de instalaciones: sin los nombres de los ambientes ni el agua de lluvia, la casa oscurecida y los caños más gruesos
  const velo = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#080810', transparent: true, opacity: .5, depthTest: false, depthWrite: false }));
  velo.renderOrder = 59; velo.position.y = .01; velo.visible = false; scene.add(velo);
  // qué cañerías se ven: las del mapa elegido (o un solo circuito); la luz, además, sólo la del piso en que se está, o no se entiende
  let soloSis: string | null = null, pisoRed = '';
  const pisoDeRed = () => vista === 'plano' ? pisoVisto : yo.y > 2.4 ? 'alta' : 'baja';
  function mostrarRedes() {
    pisoRed = pisoDeRed();
    for (const o of redes) { const u = o.userData; o.visible = u.mapa === verRedes && (!soloSis || u.sistema === soloSis) && (u.mapa !== 'luz' || pisoRed === 'todo' || (u.y > 3.5) === (pisoRed === 'alta'));
      if (u.mapa !== 'luz' && u.mapa !== 'gas') continue;
      const chato = vista === 'plano'; // desde arriba, todo apoyado en su piso: por el techo, la perspectiva lo corre fuera de la casa
      o.position.y = chato ? (u.y > 3.5 ? 3.66 : .06) : u.y;
      if (chato && u.tubo && Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion).y) > .7) o.visible = false; // las bajadas
    }
  }
  function limpiarPlano() {
    mostrarRedes();
    const plan = vista === 'plano', mapa = plan && !!verRedes && redes.some(o => o.userData.mapa === verRedes);
    velo.visible = mapa;
    for (const o of marcas) o.visible = false; // los acomoda cada cuadro acomodarNombres()
    for (const o of soloPlano) o.visible = plan && !mapa && lloviendo; // el camino del agua, sólo con la lluvia
    cortar();
    for (const o of redes) { const k = !mapa ? 1 : o.userData.g === .06 ? 1.8 : Math.max(1, (o.userData.mapa === 'luz' ? .032 : .05) / o.userData.g); o.userData.tubo ? o.scale.set(k, 1, k) : o.scale.setScalar(k); }
  }
  function ponerVista(v: 'caminar' | 'plano') {
    const deNuevo = v === vista; // «centrar»: la casa entera otra vez, en el mismo piso
    vista = v;
    for (const t of techos) t.visible = v === 'caminar';
    limpiarPlano();
    ui.etiquetas.style.display = v === 'plano' ? '' : 'none';
    if (v === 'plano') {
      if (document.pointerLockElement) document.exitPointerLock();
      // casi cenital, con lo de arriba del dibujo arriba, encuadrando la casa entera
      const R = ambientes.flatMap(q => q.rects).filter(r => area(r) > 6 && Math.min(r[2] - r[0], r[3] - r[1]) > 2); // la casa, sin el pasillo largo
      const x0 = Math.min(...R.map(r => r[0])), x1 = Math.max(...R.map(r => r[2])), z0 = Math.min(...R.map(r => r[1])), z1 = Math.max(...R.map(r => r[3]));
      const fy = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), d = Math.max((z1 - z0) / 2, (x1 - x0) / 2 / camera.aspect) / fy * 1.3;
      vuelo = null; orbita.target.set((x0 + x1) / 2, 0, (z0 + z1) / 2 + 1);
      camera.position.set((x0 + x1) / 2, d, (z0 + z1) / 2 + 1 + d * .22);
      ponerPiso(deNuevo ? pisoVisto : yo.y > 2 ? 'alta' : 'baja');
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
      const hit = ray.intersectObjects(pisos).find(h => h.object.visible && (pisoVisto === 'todo' || h.point.y < CORTE[pisoVisto])); // no el piso de arriba, si no se ve
      if (hit) { yo.x = hit.point.x; yo.z = hit.point.z; yo.y = yo.ojo = Math.max(sueloEn(hit.point.x, hit.point.z), Math.round(hit.point.y * 100) / 100); empujar(); avisar(); ponerVista('caminar'); }
    }
    if (arrastre.stick) { stick.x = stick.y = 0; }
    arrastre = null;
  };
  addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
  document.addEventListener('pointerlockchange', () => ui.onBloqueo(document.pointerLockElement === el));

  // la lona de la pérgola: acercándose al mando aparece «E · recoger la lona» (también se toca) y corre (Eze, 2026-12-08)
  const accion = document.createElement('button'); accion.type = 'button';
  accion.style.cssText = 'position:fixed;left:50%;bottom:150px;transform:translateX(-50%);display:none;z-index:20;padding:10px 18px;background:rgba(8,8,16,.78);color:#f0ede8;border:1px solid rgba(240,237,232,.35);font:12px "DM Mono",ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;cursor:pointer';
  if (!opts?.maqueta) document.body.appendChild(accion);
  let cerca: (typeof lonas)[number] | null = null;
  const tocarLona = () => { if (!cerca) return; cerca.meta = cerca.textos ? 1 - Math.round(cerca.meta) : cerca.cortina ? (Math.round(cerca.meta) + 1) % 3 : cerca.meta > .3 ? .08 : .95; };
  accion.addEventListener('pointerdown', e => e.stopPropagation()); accion.addEventListener('click', e => { e.stopPropagation(); tocarLona(); });
  addEventListener('keydown', e => {
    if ((e.target as HTMLElement).closest?.('input, textarea, select')) return;
    if (e.code === 'KeyE' && vista === 'caminar' && cerca) { tocarLona(); return; }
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
    } else volar(dt);
    if (verRedes && pisoRed !== pisoDeRed()) mostrarRedes(); // al subir o bajar la escalera
    cerca = null; // el mando más cercano, a mano (1,6 m)
    if (vista === 'caminar') for (const l of lonas) { const d = Math.hypot(l.en[0] - yo.x, l.en[2] - yo.z); if (l.dir && (yo.x - l.en[0]) * l.dir[0] + (yo.z - l.en[2]) * l.dir[1] < 0) continue; if (d < (l.cortina ? 2 : l.textos ? 1.75 : 1.6) && Math.abs(l.en[1] - 1.2 - yo.y) < .6 && (!cerca || d < Math.hypot(cerca.en[0] - yo.x, cerca.en[2] - yo.z))) cerca = l; }
    const texto = cerca ? cerca.textos ? cerca.textos[Math.round(cerca.meta)] : cerca.cortina ? ['E · correr el visillo', 'E · cerrar la cortina', 'E · abrir las cortinas'][Math.round(cerca.meta)] : (cerca.meta > .3 ? 'E · recoger la lona' : 'E · desplegar la lona') : '';
    if (accion.textContent !== texto) accion.textContent = texto;
    accion.style.display = cerca ? 'block' : 'none';
    for (const l of lonas) if (l.ext !== l.meta) { // corre a ~25 cm por segundo de lona, como un motor de toldo
      const paso = (l.vel ? l.vel : l.cortina ? .7 : l.textos ? .55 : .2) * dt; l.ext = Math.abs(l.meta - l.ext) <= paso ? l.meta : l.ext + Math.sign(l.meta - l.ext) * paso;
      l.armar(l.ext); lonaGuardada.set(l.clave, l.ext); if (l.textos) empujar(); // que la cama no te quede encima
    }
    for (const p of puertas) { // se abre hacia el patio cuando estás a menos de 1,7 m, y se cierra al irte
      const meta = vista === 'caminar' && Math.abs(p.y - yo.y) < .6 && Math.hypot(p.x - yo.x, p.z - yo.z) < (p.cerca ?? 1.7) ? (p.abre ?? -1.5) : 0;
      if (p.corre) { p.hoja.position.x += ((meta ? p.corre : 0) - p.hoja.position.x) * Math.min(1, dt * 4); continue; } // la corrediza
      p.hoja.rotation.y += (meta - p.hoja.rotation.y) * Math.min(1, dt * 5);
    }
    if (lloviendo) llover(dt, ahora / 1000);
    renderer.render(scene, camera);
    if (vista === 'plano') {
      acomodarNombres();
      etiquetas.render(scene, camera);
    }
  });

  construir(); ponerVista('caminar'); avisar();

  const superficie = (a: Ambiente) => a.rects.reduce((s, rc) => s + area(neto(rc, a.nivel ?? 0)), 0);
  return {
    plano,
    vista: () => vista,
    ponerVista,
    ambientes: () => ambientes,
    propuestas: plano.propuestas ?? [],
    propuesta: () => propuesta,
    elegidas: () => elegidas,
    lluvia: () => lloviendo,
    redesALaVista: () => redes.filter(o => o.visible && o.parent).length,
    simular, ponerIntensidad(v: number) { mm = v; pintarAgua(); }, tapar(id: string) { if (!tapados.delete(id)) tapados.add(id); pintarAgua(); },
    ponerInstalaciones(mapa: string | null) { verRedes = mapa; soloSis = null; limpiarPlano(); },
    ponerSoloSistema(s: string | null) { soloSis = s; limpiarPlano(); }, soloSistema: () => soloSis,
    instalaciones: () => verRedes,
    ponerNoche, noche: () => noche,
    ponerLluvia,
    // varias a la vez: se suman en el orden del plano; lo que una quita sale también de las anteriores; una caracol con el
    // mismo centro y un ambiente con el mismo id reemplazan al anterior
    ponerPropuesta(ids: string[] | string | null) {
      const todas = plano.propuestas ?? [], quiero = new Set<string>(), sumar = (id: string) => { if (quiero.has(id)) return; quiero.add(id); for (const r of todas.find(p => p.id === id)?.requiere ?? []) sumar(r); };
      for (const id of ids === null ? [] : typeof ids === 'string' ? [ids] : ids) if (todas.some(p => p.id === id)) sumar(id);
      for (const p of todas) if (quiero.has(p.id)) for (const r of p.reemplaza ?? []) quiero.delete(r); // va en lugar de otra, aunque alguna la requiera
      elegidas = todas.filter(p => quiero.has(p.id)).map(p => p.id);
      if (!elegidas.length) propuesta = null;
      else {
        const m: Propuesta = { id: elegidas.join('+'), nombre: '', ambientes: [], muros: [], caracoles: [], escaleras: [], muebles: [], sanitarios: [], canteros: [], cajas: [], pergolas: [], vidrios: [], desague: {}, quita: { ambientes: [], muros: [] } };
        const mismo = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) < .01 && Math.abs(a[1] - b[1]) < .01;
        const notas: string[] = [];
        for (const p of todas.filter(p => quiero.has(p.id))) {
          const q = p.quita;
          if (q?.sanitarios) m.quita!.sanitarios = true; // los de la casa como está (los de las variantes quedan)
          if (q?.ambientes) { m.ambientes = m.ambientes!.filter(a => !q.ambientes!.includes(a.id)); m.quita!.ambientes!.push(...q.ambientes); }
          if (q?.muros) { m.muros = m.muros!.filter(mu => !q.muros!.some(([d, a]) => (mismo(mu.de, d) && mismo(mu.a, a)) || (mismo(mu.de, a) && mismo(mu.a, d)))); m.quita!.muros!.push(...q.muros); }
          if (q?.desague) for (const [k, v] of Object.entries(m.desague ?? {})) (m.desague as any)[k] = (v as any[]).filter(x => !q.desague!.includes(x.nombre)); // por su nombre
          m.vidrios!.push(...(p.vidrios ?? []));
          for (const a of p.ambientes ?? []) { m.ambientes = m.ambientes!.filter(b => b.id !== a.id); m.ambientes.push(a); }
          m.muros!.push(...(p.muros ?? [])); m.escaleras!.push(...(p.escaleras ?? [])); m.placas = [...(m.placas ?? []), ...(p.placas ?? [])];
          for (const c of p.caracoles ?? []) { m.caracoles = m.caracoles!.filter(b => !mismo(b.centro, c.centro)); m.caracoles.push(c); }
          const suyos = (q: Propuesta): string[] => [...(q.ambientes ?? []).map(a => a.id), ...(q.requiere ?? []).flatMap(r => { const o = todas.find(x => x.id === r); return o ? suyos(o) : []; })];
          const pisos = suyos(p);
          // un mueble puede decir sus pisos ([] = planta baja); si no, los de su variante y las que requiere
          m.muebles!.push(...(p.muebles ?? []).map(x => ({ pisos, ...x }))); m.sanitarios!.push(...(p.sanitarios ?? []).map(x => ({ pisos, ...x }))); m.cajas!.push(...(p.cajas ?? [])); m.pergolas = [...(m.pergolas ?? []), ...(p.pergolas ?? []).map(x => ({ ...x, pisos }))]; m.tragaluces = [...(m.tragaluces ?? []), ...(p.tragaluces ?? [])]; m.invernaderos = [...(m.invernaderos ?? []), ...(p.invernaderos ?? []).map(x => ({ ...x, pisos }))]; 
          for (const c of p.canteros ?? []) { m.canteros = m.canteros!.filter(b => !c.nombre || b.nombre !== c.nombre); m.canteros.push(c); } // con el mismo nombre, reemplaza al anterior
          m.redes = [...(m.redes ?? []), ...(p.redes ?? [])];
          for (const [k, v] of Object.entries(p.desague ?? {})) ((m.desague as any)[k] ??= []).push(...(v as any[]));
          if (p.nota) notas.push(p.nota);
        }
        m.nombre = todas.filter(p => quiero.has(p.id)).map(p => p.nombre).join(' + '); m.nota = notas.join('\n\n');
        propuesta = m;
      }
      construir(); if (vista === 'plano') ponerPiso(pisoVisto); limpiarPlano();
      const h = pisoEn(yo.x, yo.z, yo.y); // si estabas donde ya no hay piso (en la terraza, en la escalera), al suelo
      if (h === null) { yo.y = 0; empujar(); }
      ultimo = '-'; avisar();
    },
    // un atajo (Eze, 2026-12-28): aparecer caminando en el ambiente, en un rincón libre de muebles y mirando hacia el centro,
    // como la foto de una inmobiliaria: se ve el lugar entero
    vista: () => vista, sobre, ponerPiso, piso: () => pisoVisto, hayAlta,
    ponerNombres(si: boolean) { conNombres = si; }, nombres: () => conNombres,
    visitar(a: Ambiente) {
      const rc = a.rects.reduce((p, q) => area(q) > area(p) ? q : p), y = a.nivel ?? 0;
      const cx = (rc[0] + rc[2]) / 2, cz = (rc[1] + rc[3]) / 2;
      const cuerpo = choques.filter(c => c.y1 > y + ESCALON && c.y0 < y + 1.8), ojos = cuerpo.filter(c => c.y0 < y + 1.6 && c.y1 > y + 1.3);
      const lejos = (cs: typeof choques, x: number, z: number) => cs.reduce((m, { r }) => Math.min(m, Math.hypot(x - Math.max(r[0], Math.min(x, r[2])), z - Math.max(r[1], Math.min(z, r[3])))), 9);
      let mejor: { x: number; z: number; v: number } | null = null;
      for (let x = rc[0] + .1; x < rc[2]; x += .15) for (let z = rc[1] + .1; z < rc[3]; z += .15) {
        const libre = lejos(cuerpo, x, z);
        if (libre < RADIO + .08 || lugarEn(x, z, y)?.id !== a.id || pisoEn(x, z, y) === null) continue;
        if (a.techo !== 'ninguno' && (a.techoAlto ?? H) + caidaEn(a.techoPendiente, rc, x, z) < 2) continue; // bajo un techo inclinado, donde se está de pie
        const d = Math.hypot(cx - x, cz - z);
        let v = Math.min(d, 4.5) + Math.min(libre, .6);
        for (let t = .2; t < d; t += .2) if (lejos(ojos, x + (cx - x) * t / d, z + (cz - z) * t / d) < .12) v -= t < 1.5 ? .5 : .2; // algo alto tapa la vista
        if (!mejor || v > mejor.v) mejor = { x, z, v };
      }
      yo.x = mejor?.x ?? cx; yo.z = mejor?.z ?? cz; yo.y = y; yo.y = yo.ojo = pisoEn(yo.x, yo.z, y) ?? y;
      if (Math.hypot(cx - yo.x, cz - yo.z) > .1) yo.yaw = Math.atan2(yo.x - cx, yo.z - cz);
      yo.pitch = -.12;
      if (!mejor) empujar();
      if (vista === 'plano') ponerVista('caminar');
      avisar();
    },
    irA(a: Ambiente) { // al centro del ambiente (el rectángulo más grande)
      const rc = a.rects.reduce((p, q) => area(q) > area(p) ? q : p);
      if (vista === 'plano') { sobre(a); return; }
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
