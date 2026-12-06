/*
 * El noren en 3D (Eze, 2026-12-06, después de ver un noren de verdad en una foto: "¿hay noren en 3D para descargar?").
 * Los modelos que hay son telas quietas con su dibujo pegado; el nuestro es propio: una vara de bambú, la manga de cada
 * paño dando la vuelta por encima de la vara y los paños colgando con pliegues de verdad (profundidad, luz y sombra
 * reales), mecidos por la misma brisa que el noren plano. La tela lleva, en vivo, la composición del editor
 * (`telaDe`: el mismo lienzo que el noren plano corta en paños), así que todo lo que se compone sirve en las dos vistas.
 *
 * Se dibuja en su propio lienzo WebGL y se copia al lienzo 2D del editor (`dibujar3D(g, …)`), así el editor (pantalla
 * completa, enlace, miniaturas) no cambia. Sin estado: la forma sale del reloj, como todo lo del estilo.
 * - en la tela: el noren entero, con la luz cálida del local detrás (asoma por las rendijas y bajo el dobladillo);
 * - detrás: la composición en un plano al fondo y el noren corto (龍 o el emblema) colgado delante, arriba.
 * La tela es geometría que se rehace cada cuadro en la CPU (≤ 5 paños de 41 × 73 puntos): la anchura de cada fila se
 * conserva a lo largo de la tela (un pliegue hondo la recoge, como una tela de verdad), y la sombra de los valles va en
 * colores por vértice. `orbita` gira un poco la vista (arrastrando en el editor), para verla de lado.
 */
import * as THREE from 'three';
import { RENDIJA } from '../elementos/noren';
import { telaDe, componer, type Composicion } from './plataforma';

const TAU = Math.PI*2;

const PX = 1400;               // ancho en píxeles de la textura de la tela

export interface Orbita { yaw: number; pitch: number }

class Escena3D {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(26, 16/9, .05, 50);
  textura: THREE.CanvasTexture | null = null;
  telaMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true });
  paños: THREE.Mesh[] = [];
  clave = '';
  vara: THREE.Group;
  luzLocal: THREE.Mesh;
  fondo: THREE.Mesh;
  fondoTex: THREE.CanvasTexture | null = null;
  fondoLienzo = document.createElement('canvas');
  sombra: THREE.Mesh;

  constructor(){
    const cv = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color('#000');
    // la luz: una lámpara delante, arriba a la izquierda (como el noren plano), y un poco de luz de sala
    const lampara = new THREE.DirectionalLight('#fff1df', 2.1); lampara.position.set(-1.2, 1.4, 2.2); this.scene.add(lampara);
    this.scene.add(new THREE.AmbientLight('#ffe6cf', .55));
    this.scene.add(new THREE.HemisphereLight('#ffd9b0', '#120806', .35));
    this.vara = hacerVara(); this.scene.add(this.vara);
    // la luz del local detrás del noren (en la tela): un plano con un resplandor cálido
    this.luzLocal = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), new THREE.MeshBasicMaterial({ map: resplandor(), transparent: true, depthWrite: false, toneMapped: false }));
    this.scene.add(this.luzLocal);
    // detrás: la composición al fondo, y una sombra bajo el noren corto
    this.fondo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }));
    this.scene.add(this.fondo);
    this.sombra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: degradeSombra(), transparent: true, depthWrite: false, toneMapped: false }));
    this.scene.add(this.sombra);
  }

  // los paños: uno por paño, con sus uv sobre la parte de la textura que le toca
  armar(n: number){
    for(const m of this.paños){ this.scene.remove(m); m.geometry.dispose(); }
    this.paños = [];
    const pw = (1 - RENDIJA*(n - 1))/n;
    for(let i = 0; i < n; i++){
      const geo = new THREE.BufferGeometry(), N = (SC + 1)*(SF + 1);
      const pos = new Float32Array(N*3), uv = new Float32Array(N*2), col = new Float32Array(N*3), idx: number[] = [];
      const u0 = i*(pw + RENDIJA);
      for(let r = 0; r <= SF; r++) for(let c = 0; c <= SC; c++){
        const k = r*(SC + 1) + c; uv[k*2] = u0 + pw*c/SC; uv[k*2 + 1] = 1 - r/SF;
      }
      for(let r = 0; r < SF; r++) for(let c = 0; c < SC; c++){
        const a = r*(SC + 1) + c, b = a + 1, d = a + SC + 1, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, this.telaMat);
      m.userData = { i, u0, pw };
      this.scene.add(m); this.paños.push(m);
    }
  }

  // la forma de los paños: una tela simulada (ver `Paño`). `t` es el reloj del editor: si no avanza (pausa), quieta
  sim: Paño[] = []; simClave = ''; tSim = 0;
  moldear(t: number, alto: number){
    const clave = `${this.paños.length}|${alto.toFixed(3)}`;
    if(clave !== this.simClave){
      const n = this.paños.length, pw = (1 - RENDIJA*(n - 1))/n;
      this.sim = this.paños.map((m, i) => new Paño(i, -.5 + (m.userData.u0 as number) + pw/2, pw, alto));
      for(let k = 0; k < 360; k++) for(const p of this.sim) p.paso(H, t - 3 + k*H);   // tres segundos para que se asiente
      this.simClave = clave; this.tSim = t;
    }
    let dt = t - this.tSim;
    if(dt < 0 || dt > .5){ this.tSim = t; dt = 0; }                 // un salto del reloj: sigue desde aquí
    const pasos = Math.min(8, Math.floor(dt/H));
    for(let k = 0; k < pasos; k++){ this.tSim += H; for(const p of this.sim) p.paso(H, this.tSim); }
    this.paños.forEach((m, i) => this.sim[i].volcar(m.geometry));
  }
}

// ── la tela simulada
// Cada paño es una malla de puntos con masa (Verlet, con restricciones de distancia al estilo de las dinámicas basadas
// en posiciones): colgada de la vara (las filas de la manga, fijas, dan la vuelta por encima de ella), con gravedad, el
// dobladillo más pesado (la tela doblada y cosida), resistencia del aire y un viento que empuja según cómo esté
// orientada la tela en cada punto (de frente empuja, de canto apenas), con ráfagas que cruzan el noren de un paño al
// siguiente. Restricciones: hilos (horizontales y verticales), diagonales (que no se deforme en rombo) y de flexión
// (saltando un punto, blandas: la tela se dobla pero no se arruga en picos), más una que impide que un punto quede más
// lejos de la vara que el largo de tela que lo separa (sin ella, con pocas iteraciones, la tela se estira y se alarga).
// Las filas tienen un poco más de tela que la vara (`HOLGURA`), así salen solas las ondas suaves de un noren colgado.
const H = 1/120;                 // el paso de la simulación (dos por cuadro a 60 fps)
const SC = 22, SF = 40;          // puntos a lo ancho y a lo alto de cada paño (la malla que se dibuja)
const ITER = 10;
const G = 11;                    // la gravedad (el noren mide 1 de ancho, unos 90 cm)
const HOLGURA = 1;              // (con 1.035 los paños se ensanchaban abajo y se montaban: los pliegues vienen de la forma inicial)
// la fuerza del viento. Medido (el dobladillo, cuánto se aparta de colgar quieto, en anchos del noren): con .8 llegaba
// a .34 (Eze, 2026-12-06: "muy abusivo, como si hubiera mucho viento"); .15 da típico .016 y máximo .078, lo mismo que
// la versión de ondas que le gustaba, pero moviéndose como tela
export const ajustes = { viento: .15 };

// el viento en un punto del noren y un instante: casi todo de frente (z, del local a la calle y de vuelta), un poco de
// lado; una brisa que respira despacio y ráfagas que cruzan el noren de izquierda a derecha
function viento(x: number, y: number, t: number, out: number[]){
  const respira = .35 + .25*Math.sin(t*.31) + .15*Math.sin(t*.73 + 1.3);
  const racha = Math.max(0, Math.sin(t*.9 - x*2.2))**4*1.3 + Math.max(0, Math.sin(t*.47 + 2 - x*1.4))**6*1.6;
  const remolino = .35*Math.sin(t*2.3 - x*5.1 + y*3) + .2*Math.sin(t*3.7 + x*7.3 - y*4.1);
  out[0] = ajustes.viento*(.1*Math.sin(t*.21 + .5) + .08*remolino);
  out[1] = ajustes.viento*.06*remolino;
  out[2] = ajustes.viento*(respira + racha + remolino)*1.6;
}

class Paño {
  N: number; p: Float32Array; o: Float32Array; im: Float32Array; fijo: Uint8Array;
  ca: Int32Array; cb: Int32Array; cl: Float32Array; ck: Float32Array;   // restricciones: puntos, largo, rigidez
  ancla: Int32Array; largoAncla: Float32Array;                            // el punto fijo de su columna y la tela hasta él
  nrm: Float32Array; tmp = [0, 0, 0];
  constructor(public i: number, public cx: number, public pw: number, public alto: number){
    const N = this.N = (SC + 1)*(SF + 1);
    this.p = new Float32Array(N*3); this.o = new Float32Array(N*3); this.im = new Float32Array(N); this.fijo = new Uint8Array(N);
    this.nrm = new Float32Array(N*3);
    this.ancla = new Int32Array(N); this.largoAncla = new Float32Array(N);
    const R = alto*.03 + .006, vuelta = R*Math.PI/2, dy = alto/SF, dx = pw/SC;
    for(let r = 0; r <= SF; r++) for(let c = 0; c <= SC; c++){
      const k = r*(SC + 1) + c, d = r*dy;
      let x = cx - pw/2 + c*dx, y: number, z: number;
      if(d <= vuelta){ const th = d/R; y = -R + R*Math.cos(th); z = R*Math.sin(th); this.fijo[k] = 1; }
      else {
        y = -R - (d - vuelta); z = R;
        // una semilla de ondas para que la holgura se pliegue hacia los dos lados y no en uno solo
        const q = (d - vuelta)/(alto - vuelta);
        z += pw*.035*Math.pow(q, .7)*(Math.sin((c/SC)*TAU*(2.2 + (i % 3)*.3) + i*2.1) + .4*Math.sin((c/SC)*TAU*4.4 + i));
      }
      this.p.set([x, y, z], k*3); this.o.set([x, y, z], k*3);
      // el dobladillo (las últimas filas) pesa el triple
      this.im[k] = this.fijo[k] ? 0 : r >= SF - 1 ? 1/3 : 1;
    }
    // la primera fila libre cuelga del frente de la vara: también fija (la manga cosida)
    const r0 = Math.ceil(vuelta/dy); for(let c = 0; c <= SC; c++){ const k = r0*(SC + 1) + c; this.fijo[k] = 1; this.im[k] = 0; }
    for(let r = 0; r <= SF; r++) for(let c = 0; c <= SC; c++){
      const k = r*(SC + 1) + c, a = Math.min(r, r0)*(SC + 1) + c;
      this.ancla[k] = a; this.largoAncla[k] = Math.max(0, (r - r0))*dy;
    }
    const A: number[] = [], B: number[] = [], L: number[] = [], K: number[] = [];
    const id = (r: number, c: number) => r*(SC + 1) + c;
    const une = (a: number, b: number, l: number, k: number) => { A.push(a); B.push(b); L.push(l); K.push(k); };
    for(let r = 0; r <= SF; r++) for(let c = 0; c <= SC; c++){
      const h = r > r0 ? dx*HOLGURA : dx, dg = Math.hypot(h, dy);
      const largo = (a: number, b: number) => Math.hypot(this.p[b*3] - this.p[a*3], this.p[b*3 + 1] - this.p[a*3 + 1], this.p[b*3 + 2] - this.p[a*3 + 2]);
      if(c < SC) une(id(r, c), id(r, c + 1), r > r0 ? largo(id(r, c), id(r, c + 1)) : dx, 1);
      if(r < SF) une(id(r, c), id(r + 1, c), dy, 1);
      if(c < SC && r < SF){ une(id(r, c), id(r + 1, c + 1), dg, .6); une(id(r, c + 1), id(r + 1, c), dg, .6); }
      // la flexión a lo ancho tiene de largo el de la forma inicial, con sus ondas: la tela recuerda sus pliegues de estar
      // colgada (sin viento quedaba lisa como una tabla) sin necesitar más tela que la vara
      if(c < SC - 1){ const a = id(r, c)*3, b = id(r, c + 2)*3; une(id(r, c), id(r, c + 2), r > r0 ? largo(id(r, c), id(r, c + 2)) : 2*h, .5); }
      if(r < SF - 1) une(id(r, c), id(r + 2, c), 2*dy, .12);
    }
    this.ca = Int32Array.from(A); this.cb = Int32Array.from(B); this.cl = Float32Array.from(L); this.ck = Float32Array.from(K);
  }

  // la orientación de la tela en cada punto (para el viento y para nada más: la luz la calcula three.js)
  normales(){
    const p = this.p, n = this.nrm, W = SC + 1;
    for(let r = 0; r <= SF; r++) for(let c = 0; c <= SC; c++){
      const k = r*W + c, l = r*W + Math.max(0, c - 1), d = r*W + Math.min(SC, c + 1), u = Math.max(0, r - 1)*W + c, b = Math.min(SF, r + 1)*W + c;
      const ax = p[d*3] - p[l*3], ay = p[d*3 + 1] - p[l*3 + 1], az = p[d*3 + 2] - p[l*3 + 2];
      const bx = p[b*3] - p[u*3], by = p[b*3 + 1] - p[u*3 + 1], bz = p[b*3 + 2] - p[u*3 + 2];
      let nx = ay*bz - az*by, ny = az*bx - ax*bz, nz = ax*by - ay*bx; const m = Math.hypot(nx, ny, nz) || 1;
      n[k*3] = nx/m; n[k*3 + 1] = ny/m; n[k*3 + 2] = nz/m;
    }
  }

  paso(h: number, t: number){
    const { p, o, im, N } = this, w = this.tmp;
    this.normales();
    const arrastre = .985;                                          // el aire frena la tela
    for(let k = 0; k < N; k++){
      if(!im[k]) continue;
      const j = k*3;
      const vx = (p[j] - o[j])/h, vy = (p[j + 1] - o[j + 1])/h, vz = (p[j + 2] - o[j + 2])/h;
      viento(p[j], p[j + 1], t, w);
      // el viento empuja según la cara que le ofrece la tela (y relativo a cómo se mueve ella)
      const rx = w[0] - vx, ry = w[1] - vy, rz = w[2] - vz;
      const nx = this.nrm[j], ny = this.nrm[j + 1], nz = this.nrm[j + 2];
      const f = (rx*nx + ry*ny + rz*nz)*2.6*im[k];
      const ax = f*nx + .15*rx, ay = f*ny - G + .15*ry, az = f*nz + .15*rz;
      o[j] = p[j]; o[j + 1] = p[j + 1]; o[j + 2] = p[j + 2];
      p[j] += vx*h*arrastre + ax*h*h; p[j + 1] += vy*h*arrastre + ay*h*h; p[j + 2] += vz*h*arrastre + az*h*h;
    }
    const { ca, cb, cl, ck, ancla, largoAncla } = this;
    for(let it = 0; it < ITER; it++){
      for(let c = 0; c < ca.length; c++){
        const a = ca[c], b = cb[c], wa = im[a], wb = im[b], ws = wa + wb; if(!ws) continue;
        const ja = a*3, jb = b*3;
        const dx = p[jb] - p[ja], dy = p[jb + 1] - p[ja + 1], dz = p[jb + 2] - p[ja + 2];
        const d = Math.sqrt(dx*dx + dy*dy + dz*dz) || 1e-9;
        const s = ck[c]*(d - cl[c])/(d*ws);
        p[ja] += dx*s*wa; p[ja + 1] += dy*s*wa; p[ja + 2] += dz*s*wa;
        p[jb] -= dx*s*wb; p[jb + 1] -= dy*s*wb; p[jb + 2] -= dz*s*wb;
      }
      // cada paño en su franja: no pasa al sitio del vecino (los paños no se chocan entre sí en la simulación)
      const x0 = this.cx - this.pw/2 - RENDIJA*.45, x1 = this.cx + this.pw/2 + RENDIJA*.45;
      for(let k = 0; k < N; k++){ const j = k*3; if(p[j] < x0) p[j] = x0; else if(p[j] > x1) p[j] = x1; }
      // que ningún punto quede más lejos de la vara que la tela que hay hasta ella
      for(let k = 0; k < N; k++){
        if(!im[k]) continue;
        const j = k*3, a = ancla[k]*3, L = largoAncla[k]*1.01;
        const dx = p[j] - p[a], dy = p[j + 1] - p[a + 1], dz = p[j + 2] - p[a + 2], d = Math.sqrt(dx*dx + dy*dy + dz*dz);
        if(d > L){ const s = L/d; p[j] = p[a] + dx*s; p[j + 1] = p[a + 1] + dy*s; p[j + 2] = p[a + 2] + dz*s; }
      }
    }
  }

  // a la malla que se dibuja: las posiciones, y la sombra de los valles (lo que queda detrás de su fila, más oscuro)
  volcar(geo: THREE.BufferGeometry){
    const pos = (geo.getAttribute('position') as THREE.BufferAttribute), col = geo.getAttribute('color') as THREE.BufferAttribute;
    (pos.array as Float32Array).set(this.p);
    const p = this.p, cc = col.array as Float32Array, W = SC + 1;
    for(let r = 0; r <= SF; r++){
      let m = 0; for(let c = 0; c <= SC; c++) m += p[(r*W + c)*3 + 2]; m /= W;
      for(let c = 0; c <= SC; c++){ const k = r*W + c, z = p[k*3 + 2] - m; const v = .8 + .2*Math.min(1, Math.max(0, .5 + z/(this.pw*.09))); cc[k*3] = cc[k*3 + 1] = cc[k*3 + 2] = v; }
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    geo.computeVertexNormals(); geo.computeBoundingSphere();
  }
}

// la vara de bambú: una caña con nudos, que sobresale a los lados
function hacerVara(){
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64;
  const c = cv.getContext('2d')!;
  const gr = c.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#3a2412'); gr.addColorStop(.5, '#6b4524'); gr.addColorStop(1, '#2a180b');
  c.fillStyle = gr; c.fillRect(0, 0, 1024, 64);
  for(let j = 0; j < 60; j++){ c.fillStyle = `rgba(${j % 2 ? '255,220,170' : '0,0,0'},.06)`; c.fillRect(0, (j*37) % 64, 1024, 1); }
  for(const x of [90, 330, 560, 800, 960]){ c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(x, 0, 7, 64); c.fillStyle = 'rgba(255,220,170,.25)'; c.fillRect(x + 7, 0, 3, 64); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const caña = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 1, false), new THREE.MeshLambertMaterial({ map: tex }));
  caña.rotation.z = Math.PI/2;
  g.add(caña);
  const tapa = new THREE.MeshLambertMaterial({ color: '#2a1a0d' });
  for(const s of [-1, 1]){ const p = new THREE.Mesh(new THREE.CircleGeometry(1, 32), tapa); p.rotation.y = s*Math.PI/2; p.position.x = s*.5; p.scale.setScalar(.999); g.add(p); }
  g.userData.caña = caña;
  return g;
}
function resplandor(){
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 352;
  const c = cv.getContext('2d')!;
  const gr = c.createRadialGradient(256, 330, 10, 256, 290, 330);
  gr.addColorStop(0, 'rgba(255,200,120,.75)'); gr.addColorStop(.35, 'rgba(255,140,60,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr; c.fillRect(0, 0, 512, 352);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function degradeSombra(){
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 128;
  const c = cv.getContext('2d')!, gr = c.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(.55, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr; c.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(cv); return t;
}

let escena: Escena3D | null = null;
if(import.meta.env.DEV) (window as any).__n3d = { ajustes, escena: () => escena };
export const orbita: Orbita = { yaw: 0, pitch: 0 };

// dibuja la composición en 3D y la copia en `g` (w × h)
export function dibujar3D(g: CanvasRenderingContext2D, w: number, h: number, t: number, comp: Composicion){
  const e = escena ??= new Escena3D();
  const r = e.renderer;
  if(r.domElement.width !== w || r.domElement.height !== h) r.setSize(w, h, false);
  const aspecto = w/h, cam = e.camera;
  cam.aspect = aspecto;
  const tanM = Math.tan(cam.fov*Math.PI/360);
  const detras = comp.manera === 'detras';
  // el tamaño del noren, como en el plano: en la tela, .8 del ancho y .86 del alto; detrás, 1.02 del ancho y .36 del alto
  const alto = detras ? .36/1.02/aspecto : (.86/.8)/aspecto;
  // la tela, teñida con la composición en este instante
  const { lienzo, tela } = telaDe(comp, PX, Math.round(PX*alto), t);
  const clave = `${comp.manera}|${tela.paños}`;
  if(clave !== e.clave){ e.armar(tela.paños); e.clave = clave; }
  if(!e.textura || e.textura.image !== lienzo){
    e.textura?.dispose();
    e.textura = new THREE.CanvasTexture(lienzo); e.textura.colorSpace = THREE.SRGBColorSpace; e.textura.anisotropy = 4;
    e.telaMat.map = e.textura; e.telaMat.needsUpdate = true;
  }
  e.textura.needsUpdate = true;
  e.moldear(t, alto);
  // la vara: un poco más larga que el noren, del radio de la manga
  const Rv = alto*.03;
  const caña = e.vara.userData.caña as THREE.Mesh; caña.scale.set(Rv, 1.1, Rv);
  e.vara.children.forEach(o => { if(o !== caña){ o.scale.setScalar(Rv); o.position.x = Math.sign(o.position.x)*.55; } });
  e.vara.position.set(0, -Rv - .006, 0);
  // la cámara: de frente, a la distancia en que el noren ocupa lo que ocupa en el plano; `orbita` la gira un poco
  let d: number, cy: number;
  if(detras){ d = 1/(1.02*2*tanM*aspecto); const Hv = 2*d*tanM; cy = .015*Hv - Hv/2 + Rv; }
  else { d = Math.max(1/(.8*2*tanM*aspecto), alto/(.86*2*tanM)); const Hv = 2*d*tanM; cy = -alto/2 + (.06 - .07)*Hv/2; }
  const yaw = orbita.yaw, pitch = orbita.pitch;
  cam.position.set(Math.sin(yaw)*Math.cos(pitch)*d, cy + Math.sin(pitch)*d, Math.cos(yaw)*Math.cos(pitch)*d);
  cam.lookAt(0, cy, 0);
  cam.updateProjectionMatrix();
  // detrás del noren
  e.luzLocal.visible = !detras;
  e.fondo.visible = e.sombra.visible = detras;
  if(detras){
    const Z = .8, Hb = 2*(d + Z)*tanM*1.02, Wb = Hb*aspecto;
    const fl = e.fondoLienzo; if(fl.width !== w || fl.height !== h){ fl.width = w; fl.height = h; }
    const fg = fl.getContext('2d')!;
    fg.setTransform(1, 0, 0, 1, 0, 0); fg.globalAlpha = 1; fg.fillStyle = '#000'; fg.fillRect(0, 0, w, h);
    fg.lineJoin = 'round'; fg.lineCap = 'round';
    componer(fg, w, h, t, comp.capas);   // la composición a pantalla completa, como en el plano
    if(!e.fondoTex || e.fondoTex.image !== fl){ e.fondoTex?.dispose(); e.fondoTex = new THREE.CanvasTexture(fl); e.fondoTex.colorSpace = THREE.SRGBColorSpace; (e.fondo.material as THREE.MeshBasicMaterial).map = e.fondoTex; (e.fondo.material as THREE.MeshBasicMaterial).needsUpdate = true; }
    e.fondoTex.needsUpdate = true;
    // de cara a la cámara y a su misma distancia, así lo cubre todo aunque se gire la vista (la sombra, en lo alto)
    const dir = new THREE.Vector3(0, cy, 0).sub(cam.position).normalize(), dist = d + Z;
    e.fondo.position.copy(cam.position).addScaledVector(dir, dist); e.fondo.quaternion.copy(cam.quaternion);
    e.fondo.scale.set(Wb, Hb, 1);
    const hs = alto*1.6*dist/d, up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    e.sombra.position.copy(e.fondo.position).addScaledVector(up, Hb/1.25/2 - hs/2).addScaledVector(dir, -.01); e.sombra.quaternion.copy(cam.quaternion);
    e.sombra.scale.set(Wb, hs, 1);
  } else {
    e.luzLocal.position.set(0, -alto*.62, -.35); e.luzLocal.scale.set(1, alto/.6, 1);
  }
  r.render(e.scene, cam);
  g.drawImage(r.domElement, 0, 0, w, h);
}
