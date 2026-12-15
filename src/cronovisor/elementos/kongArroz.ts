/*
 * KONG escrito con granos de arroz (Eze, 2026-12-14: la idea del dueño, "granos de arroz que vayan formando el nombre").
 * La G de KONG es gohan, "el arroz que se comparte", y el crema de la marca se llama así: granos crema sobre su rojo (o
 * su negro). En 3D: miles de granos de arroz japonés (gordito, con la muesca del germen) llueven sobre la mesa, rebotan
 * y quedan desparramados; corren a su sitio y se acomodan, los del borde siguiendo la línea de la letra; cae el último
 * grano; un golpe en la mesa los hace saltar; y un soplido se los lleva. Ciclo de `CICLO` s.
 * **En neón** (Eze, el mismo día: el arroz realista se escapaba de la estética de los carteles): los mismos granos, pero
 * cada uno es una brasa, un grano oscuro con su contorno de luz; forman el nombre, y cuando cae el último se cierra el
 * circuito: desde ahí corre la luz por los tubos (los trazos de kong.json, los mismos de los carteles) y KONG se
 * enciende; con el golpe en la mesa se corta la luz y las brasas saltan y se van.
 * Sin estado: la posición de cada grano sale del reloj (no hay física simulada), así el bucle y los videos cuadro por
 * cuadro son exactos. Los logos, los dos vectores del libro de marca (public/leo/kong/logo-1.svg, logo-2.svg).
 */
import * as THREE from 'three';
import { hash } from '../dragon/estilo';
import type { Elemento } from './index';
import { PARED, pared } from './kong';

export const CICLO = 22;
// con el dragón (kongDragonArroz.ts): en vez de llover, cada grano entra desde fuera de la pantalla (`ex`, `ey`) a
// partir de `ll` y en `lv` s se posa sobre un punto del dragón de neón (`x`, `y`; todo en fracciones del lienzo);
// queda ahí, y el dragón hace de su desparramo: desde ahí corre a su lugar en el logo, como los demás. Los tiempos, en el
// reloj del arroz; desde `FIN_D` sigue la coreografía de siempre
export const FIN_D = 4.95;
export interface Origen { x: number; y: number; ex: number; ey: number; ll: number; lv: number; fuera?: boolean }
// `fuera`: no va al dragón sino directo a su lugar en el desparramo, llenando el espacio alrededor (más apagado)
const JUNTA = 5.1, ULTIMO = 10.8, GOLPE = 16.6, SOPLO = 17.7;
// los logos del libro de marca: 1 el grueso, 2 el fino, 3 el grueso apilado (KO/NG), para formatos altos
type Logo = 1 | 2 | 3;
export type Fondo = 'rojo' | 'negro' | 'neon';
export const arroz: { fondo: Fondo } = { fondo: 'rojo' };
// la paleta de la marca: AKA, SUMI, GOHAN
const FONDO: Record<'rojo' | 'negro', { color: number; sombra: number; fuerza: number }> = {
  rojo: { color: 0xd11d1e, sombra: 0x3a0203, fuerza: .62 }, negro: { color: 0x0a0908, sombra: 0x000000, fuerza: .9 } };

const lim = (x: number) => Math.min(1, Math.max(0, x));
const suave = (x: number) => { x = lim(x); return x*x*(3 - 2*x); };
const entra = (x: number) => { x = lim(x); return x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3)/2; };
function azar(s: number){ return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// ── dónde va cada grano: el logo dibujado en una máscara, la distancia a su borde, y granos tirados uno a uno sin
// encimarse. Primero el borde (acostados sobre la línea, para que la letra se lea nítida), después el relleno y una
// segunda capa encima
interface Sitio { x: number; z: number; a: number; y: number; capa: number }
interface Receta { ancho: number; largo: number; sitios: Sitio[]; tinta: [number, number, number, number]; tubos?: { w: number; h: number; t: { l: number; p: number[] }[] } }      // en unidades de mundo: el logo mide `ancho`
const ANCHO = 4;
async function receta(cual: Logo, neon: boolean): Promise<Receta> {
  const im = new Image(); im.src = `/leo/kong/logo-${cual}.svg`; await im.decode();
  const W = 1200, H = Math.round(W*im.naturalHeight/im.naturalWidth), B = 12, w = W + B*2, h = H + B*2;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, B, B, W, H);
  const px = g.getImageData(0, 0, w, h).data, D = new Float32Array(w*h);
  for(let i = 0; i < w*h; i++) D[i] = px[i*4 + 3] > 128 ? 1e6 : 0;
  // distancia al borde, en dos pasadas
  const r2 = Math.SQRT2;
  for(let y = 1; y < h - 1; y++) for(let x = 1; x < w - 1; x++){ const i = y*w + x; if(D[i]) D[i] = Math.min(D[i], D[i - 1] + 1, D[i - w] + 1, D[i - w - 1] + r2, D[i - w + 1] + r2); }
  for(let y = h - 2; y > 0; y--) for(let x = w - 2; x > 0; x--){ const i = y*w + x; if(D[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + w] + 1, D[i + w + 1] + r2, D[i + w - 1] + r2); }
  const d = (x: number, y: number) => { const i = Math.round(y)*w + Math.round(x); return D[i] ?? 0; };
  const L = neon ? [23, 19, 30][cual - 1] : [17, 14.5, 22][cual - 1], A = L*.47, u = ANCHO/W, rnd = azar(cual*77), sitios: Sitio[] = [];
  const adentro: number[] = []; for(let i = 0; i < w*h; i++) if(D[i] > A*.4) adentro.push(i);
  const celda = L, rejas: Map<number, Sitio[]>[] = [new Map(), new Map()];
  const poner = (x: number, y: number, a: number, capa: number, junto: number) => {
    const cx = Math.floor(x/celda), cy = Math.floor(y/celda), R = rejas[capa], ca = Math.cos(a), sa = Math.sin(a);
    for(let j = -1; j <= 1; j++) for(let i = -1; i <= 1; i++) for(const o of R.get((cy + j)*4096 + cx + i) ?? []){
      // la separación, como dos elipses: a lo largo piden más lugar que a lo ancho
      const dx = o.x - x, dy = o.z - y, p = (dx*ca + dy*sa)/L, q = (dy*ca - dx*sa)/A, oc = Math.cos(o.a), os = Math.sin(o.a), p2 = (dx*oc + dy*os)/L, q2 = (dy*oc - dx*os)/A;
      if(Math.min(p*p + q*q, p2*p2 + q2*q2) < junto*junto) return false;
    }
    const s = { x, z: y, a, y: 0, capa }; sitios.push(s);
    const k = cy*4096 + cx; R.get(k)?.push(s) ?? R.set(k, [s]); return true;
  };
  const azarSitio = () => { const i = adentro[Math.floor(rnd()*adentro.length)]; return [i % w + rnd() - .5, Math.floor(i/w) + rnd() - .5]; };
  const tang = (x: number, y: number) => Math.atan2(d(x, y + 3) - d(x, y - 3), d(x + 3, y) - d(x - 3, y)) + Math.PI/2;
  const entra2 = (x: number, y: number, a: number, m: number) => { const c = Math.cos(a)*L*.42, s = Math.sin(a)*L*.42; return d(x + c, y + s) > m && d(x - c, y - s) > m; };
  for(let n = 0; n < 90000; n++){ const [x, y] = azarSitio(); const q = d(x, y); if(q < A*.42 || q > A*.75) continue; const a = tang(x, y) + (rnd() - .5)*.25; if(entra2(x, y, a, A*.1)) poner(x, y, a, 0, .8); }
  for(let n = 0; n < 60000; n++){ const [x, y] = azarSitio(); if(d(x, y) < A*.5) continue; const a = rnd()*Math.PI; if(entra2(x, y, a, A*.22)) poner(x, y, a, 0, .78); }
  for(let n = 0; n < 30000; n++){ const [x, y] = azarSitio(); if(d(x, y) < A*.8) continue; const a = rnd()*Math.PI; if(entra2(x, y, a, A*.45)) poner(x, y, a, 1, 1.02); }
  for(const s of sitios){ s.x = (s.x - w/2)*u; s.z = (s.z - h/2)*u; s.y = s.capa ? 1.25 + rnd()*.35 : .5 + rnd()*.12; }
  // lo que ocupa la tinta, para calzar encima los tubos del neón
  let x0 = w, x1 = 0, y0 = h, y1 = 0; for(const i of adentro){ const x = i % w, y = (i - x)/w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const m = A*.4, tinta: Receta['tinta'] = [(x0 - m - w/2)*u, (x1 + m - w/2)*u, (y0 - m - h/2)*u, (y1 + m - h/2)*u];
  const tubos = neon ? (await (await fetch('/leo/kong/kong.json')).json())[`logo${cual}`] : undefined;
  return { ancho: ANCHO, largo: L*u, sitios, tinta, tubos };
}

// ── el grano: un elipsoide gordito, un poco más fino de un lado, con la muesca del germen en una punta. Largo 1
function grano(){
  const g = new THREE.SphereGeometry(.5, 14, 10); g.rotateZ(Math.PI/2);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), m = new THREE.Vector3(.43, .17, 0);
  for(let i = 0; i < p.count; i++){
    v.fromBufferAttribute(p, i);
    const f = v.x*2, k = (.47 - .05*f)*(1 + .05*Math.sin(f*3));
    v.y = v.y*k + .035*(1 - f*f); v.z *= k*.96;
    const q = Math.exp(-v.distanceToSquared(m)/.014); v.x -= .07*q; v.y -= .035*q;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}

// ── el neón: los granos, oscuros con el contorno encendido (más cuanto más caliente: `calor`, 1 cayendo), y los tubos.
// La luz sale del último grano (`uDe`) y corre hasta `uOnda`; `uK` es cuánto está encendido el cartel
const uniformes = () => ({ uDe: { value: new THREE.Vector3() }, uOnda: { value: -1 }, uK: { value: 0 } });
const BRASA = (u: ReturnType<typeof uniformes>) => new THREE.ShaderMaterial({ uniforms: u,
  vertexShader: `attribute float calor; attribute float tono; varying float vC; varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main(){ vC = calor; vT = tono; mat4 M = modelMatrix*instanceMatrix; vec4 w = M*vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(M)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 uDe; uniform float uOnda, uK; varying float vC, vT; varying vec3 vN, vV, vW;
    void main(){ float f = 1. - clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
      float borde = smoothstep(.34, .62, f), nucleo = smoothstep(.5, .68, f)*(1. - smoothstep(.86, 1., f));
      float d = distance(vW.xz, uDe.xz), pasa = uOnda < 0. ? 0. : exp(-pow((d - uOnda)/.16, 2.));
      float c = vC*(1. - .4*uK*step(d, uOnda)) + pasa*.9;
      vec3 col = mix(mix(vec3(.94, .17, .12), vec3(1., .48, .18), vT), vec3(1., .88, .68), clamp(c - .75, 0., 1.));
      vec3 o = vec3(.075, .018, .014) + vec3(.3, .03, .02)*c*.5 + col*borde*c + vec3(1., .8, .55)*nucleo*c*c*.55;
      gl_FragColor = vec4(o, 1.); }` });
const TUBO3 = (u: ReturnType<typeof uniformes>) => new THREE.ShaderMaterial({ uniforms: u, transparent: true,
  vertexShader: `varying vec3 vN, vV, vW; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 uDe; uniform float uOnda, uK; varying vec3 vN, vV, vW;
    void main(){ float d = distance(vW.xz, uDe.xz); if(uOnda < 0. || d > uOnda) discard;
      float f = clamp(dot(normalize(vN), normalize(vV)), 0., 1.), punta = exp(-(uOnda - d)*9.);
      vec3 col = mix(vec3(1., .25, .13), vec3(1., .89, .72), smoothstep(.72, .97, f)*.92 + punta);
      float k = max(uK, punta); gl_FragColor = vec4(mix(vec3(.3, .1, .08), col, k), .25 + .75*k); }` });
function tubos(rec: Receta, mat: THREE.Material){
  const [x0, x1, z0, z1] = rec.tinta, T = rec.tubos!, k = (x1 - x0)/T.w, g = new THREE.Group(), y = rec.largo*.95;
  for(const t of T.t){
    const v: THREE.Vector3[] = []; for(let i = 0; i < t.p.length; i += 2) v.push(new THREE.Vector3((x0 + x1)/2 + t.p[i]*k, y, (z0 + z1)/2 + t.p[i + 1]*k));
    const c = new THREE.CurvePath<THREE.Vector3>(); for(let i = 1; i < v.length; i++) if(v[i].distanceTo(v[i - 1]) > 1e-5) c.add(new THREE.LineCurve3(v[i - 1], v[i]));
    if(!c.curves.length) continue;
    g.add(new THREE.Mesh(new THREE.TubeGeometry(c as unknown as THREE.Curve<THREE.Vector3>, Math.max(8, Math.ceil(t.l*k/.018)), rec.largo*.19, 8), mat));
    for(const e of [v[0], v[v.length - 1]]){ const b = new THREE.Mesh(new THREE.SphereGeometry(rec.largo*.19, 10, 8), mat); b.position.copy(e); g.add(b); }
  }
  return g;
}

// ── un grano en el tiempo
interface Grano {
  sx: number; sz: number; sy: number; sq: THREE.Quaternion; cae: number; alto: number; vx: number; vz: number; eje: THREE.Vector3; gira: number;   // desparramado
  x: number; z: number; y: number; q: THREE.Quaternion; sale: number; dura: number; curva: number;                                              // en la letra
  salta: number; h1: number; h2: number; h3: number; suelto: boolean; r: number;
}
class Mesa {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(26, 1, .1, 60); malla: THREE.InstancedMesh; granos: Grano[] = [];
  piso: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>; sol: THREE.DirectionalLight; L: number; ultimo = 0;
  u = uniformes(); calor?: THREE.InstancedBufferAttribute; sombras: boolean;
  constructor(readonly rec: Receta, sem: number, readonly neon: boolean){
    this.sombras = !neon;
    const L = this.L = rec.largo, rnd = azar(sem*991), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
    // acostado: su largo en el piso, girado `a`, y rodado sobre sí mismo
    const acostado = (a: number, incl = 0) => new THREE.Quaternion().setFromAxisAngle(Y, -a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), incl)).multiply(new THREE.Quaternion().setFromAxisAngle(X, rnd()*Math.PI*2));
    const nuevo = (s: Sitio, suelto: boolean) => {
      // dónde cae: una nube ancha, más densa hacia el medio
      const a = rnd()*Math.PI*2, r = Math.pow(rnd(), .6), sx = suelto ? s.x : Math.cos(a)*r*3.7 + s.x*.12, sz = suelto ? s.z : Math.sin(a)*r*2.5 - .35;
      const e = new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize();
      // los primeros caen de a uno; después, el chaparrón
      const cae = .5 + 3.7*Math.pow(rnd(), .55);
      this.granos.push({ sx, sz, sy: L*(.25 + rnd()*.12), sq: acostado(rnd()*Math.PI*2, (rnd() - .5)*.2), cae, alto: 5 + rnd()*2, vx: (rnd() - .5)*.5, vz: (rnd() - .5)*.5, eje: e, gira: 6 + rnd()*12,
        x: s.x, z: s.z, y: s.y*L*.47, q: acostado(s.a, s.capa ? (rnd() - .5)*.5 : (rnd() - .5)*.12),
        sale: JUNTA + .9*(s.x/rec.ancho + .5) + rnd()*1.5 + (s.capa ? .7 : 0), dura: 1.3 + rnd()*.9, curva: (rnd() - .3)*.5,
        salta: .18 + rnd()*.42, h1: rnd(), h2: rnd(), h3: rnd(), suelto, r: .9 + rnd()*.2 });
    };
    for(const s of rec.sitios) nuevo(s, false);
    // unos pocos que no llegan: quedan sueltos alrededor
    const alto = Math.max(...rec.sitios.map(s => Math.abs(s.z)));
    for(let i = 0; i < 90; i++){
      let x = 0, z = 0; do { x = (rnd() - .5)*7; z = (rnd() - .5)*4; } while(Math.abs(x) < rec.ancho/2 + .12 && Math.abs(z) < alto + .12);
      nuevo({ x, z, a: 0, y: .5, capa: 0 }, true);
    }
    // el último grano: uno de arriba, cerca del centro de la última letra
    let mejor = 1e9; this.granos.forEach((g, i) => { const d = Math.hypot(g.x - rec.ancho*.36, g.z) + (g.y > L*.5 ? 0 : 1); if(!g.suelto && d < mejor){ mejor = d; this.ultimo = i; } });
    const mat = neon ? BRASA(this.u) : new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .42, sheen: .4, sheenColor: new THREE.Color(0xfff2dc), clearcoat: .25, clearcoatRoughness: .4 });
    this.malla = new THREE.InstancedMesh(grano(), mat as THREE.Material, this.granos.length);
    this.malla.castShadow = this.malla.receiveShadow = true; this.malla.frustumCulled = false;
    const c = new THREE.Color();
    this.granos.forEach((g, i) => { const v = .9 + .1*g.h1; c.set(0xf4f0e5).multiplyScalar(v); c.b *= .97 + .03*g.h2; this.malla.setColorAt(i, c); });
    if(neon){
      const n = this.granos.length, G = this.malla.geometry;
      this.calor = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); this.calor.setUsage(THREE.DynamicDrawUsage); G.setAttribute('calor', this.calor);
      G.setAttribute('tono', new THREE.InstancedBufferAttribute(Float32Array.from(this.granos, g => g.h3 > .72 ? 1 : g.h3*.5), 1));
      const ul = this.granos[this.ultimo]; this.u.uDe.value.set(ul.x, 0, ul.z);
      this.scene.add(tubos(rec, TUBO3(this.u)));
    }
    this.piso = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial());
    this.piso.rotation.x = -Math.PI/2; this.piso.receiveShadow = true;
    const sol = this.sol = new THREE.DirectionalLight(0xfff4e2, 2.5); sol.position.set(-3.2, 5.6, -3.4); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 2.5; sol.shadow.bias = -.0006; sol.shadow.normalBias = .004;
    const s = sol.shadow.camera; s.left = -4.2; s.right = 4.2; s.top = 3; s.bottom = -3; s.near = .5; s.far = 16;
    const contra = new THREE.DirectionalLight(0xffffff, .5); contra.position.set(4, 3, 4);
    if(neon){ this.scene.add(this.malla); return; }
    this.scene.add(this.malla, this.piso, sol, sol.target, contra, new THREE.HemisphereLight(0xfff6e6, 0xffffff, 1.55));
  }
  // el cartel: cae el último grano, la luz corre por los tubos, titubea y queda; con el golpe se corta
  encender(c: number){
    const a = c - ULTIMO, paso = (x: number) => Math.floor(x/.05), u = this.u;
    u.uOnda.value = a < 0 ? -1 : c > GOLPE + .5 ? -1 : 5.2*Math.pow(lim(a/1.5), 1.35) + .02;
    const p = a - 1.5, f = c - GOLPE;
    u.uK.value = a < 0 ? 0 : f > 0 ? (f < .06 ? 1.15 : hash(paso(f)*1.7) < .4 ? .5 : 0) : p < 0 ? .8 : p < .6 ? (hash(paso(p)*1.3) < .35 + p ? 1 : .2) : .97 + .03*Math.sin(c*31);
  }
  medir(asp: number){ this.cam.aspect = asp; }
  private enDragon = new WeakMap<Origen[], Float32Array>(); private ray = new THREE.Vector3(); private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private qa = new THREE.Quaternion(); private e = new THREE.Vector3(); private m = new THREE.Matrix4();
  poner(c: number, fondo: Fondo, origen?: Origen[]){
    const { L } = this;
    if(fondo === 'neon') this.encender(c); else {
    const F = FONDO[fondo];
    this.piso.material.color.setHex(F.sombra); this.piso.material.opacity = F.fuerza;
    (this.scene.children.find(o => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight).groundColor.setHex(fondo === 'rojo' ? 0xff8a78 : 0x6a625a); }
    // la cámara: baja y cerca mientras llueve, sube a mirar desde arriba cuando el nombre se forma, y respira
    const arriba = entra((c - JUNTA + .6)/4.4), baja = entra((c - SOPLO)/3.6), k = arriba*(1 - baja);
    const incl = (52 - 44*k)*Math.PI/180, asp = this.cam.aspect, fov = this.cam.fov*Math.PI/180;
    const ver = Math.max(this.rec.ancho/(asp > 1.15 ? .7 : .86), (this.rec.tinta[3] - this.rec.tinta[2])*asp/.74)*(1 - .16*(1 - k)) - .0075*Math.max(0, Math.min(c, SOPLO) - 9.5)*this.rec.ancho;
    const dist = ver/(2*Math.tan(fov/2)*asp);
    const gira = (1 - k)*-.12 + Math.sin(c*.35)*.012;
    this.cam.position.set(Math.sin(gira)*Math.sin(incl)*dist, Math.cos(incl)*dist, Math.cos(gira)*Math.sin(incl)*dist); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const M = this.malla.instanceMatrix.array as Float32Array, { p, q, qa, m, e } = this, esc = new THREE.Vector3();
    // en un marco alto (una historia de Instagram), el desparramo se angosta y se estira para llenarlo
    const alto = lim((1 - asp)/.44), fx = 1 - .15*alto, fz = 1 + 1.35*alto;
    // dónde queda cada grano sobre el dragón, en el mundo: se calcula una vez (la cámara se mueve después, el arroz no)
    let D = origen && this.enDragon.get(origen);
    if(origen && !D){
      const cam = this.cam.position; D = new Float32Array(this.granos.length*2);
      for(let i = 0; i < this.granos.length; i++){
        const o = origen[i % origen.length], r = this.ray.set(o.x*2 - 1, 1 - o.y*2, .5).unproject(this.cam).sub(cam); r.y = Math.min(r.y, -.04*r.length());
        const k = (L*.3 - cam.y)/r.y; D[i*2] = cam.x + r.x*k; D[i*2 + 1] = cam.z + r.z*k;
      }
      this.enDragon.set(origen, D);
    }
    this.granos.forEach((g0, i) => {
      const lejos = !g0.suelto || Math.abs(g0.sz) > .75;
      const od = !!(origen && D && !g0.suelto && !origen[i % origen.length].fuera);
      const g = od ? { ...g0, sx: D![i*2], sz: D![i*2 + 1], sy: L*.3 } : alto ? { ...g0, sx: lejos ? g0.sx*fx : g0.sx, sz: lejos ? g0.sz*fz : g0.sz } : g0;
      const ult = i === this.ultimo; let vis = 1, vd = -1;
      if(origen && c < FIN_D){
        const o = origen[i % origen.length];
        if(ult || c < o.ll){ vis = 0; p.set(0, -50, 0); q.copy(g.sq); }
        else {
          const cam = this.cam.position, yp = L*.3;
          const sobre = (sx: number, sy: number, y: number) => {
            const r = this.ray.set(sx*2 - 1, 1 - sy*2, .5).unproject(this.cam).sub(cam); r.y = Math.min(r.y, -.04*r.length());
            const k = (y - cam.y)/r.y; return [cam.x + r.x*k, cam.z + r.z*k];
          };
          const dx = g.sx, dz = g.sz, ty = g.sy;
          // llega desde afuera, en curva, y se posa sobre el dragón (o en el espacio de alrededor); ahí respira apenas
          const f = lim((c - o.ll)/o.lv), v = vd = f < 1 ? suave(f)*.999 : 1, [ex, ez] = sobre(o.ex, o.ey, yp + .6);
          const b = Math.sin(v*Math.PI), lado = (g.h2 - .5)*1.4, resp = f >= 1 && !o.fuera ? lim((FIN_D - c)/.8) : 0;
          p.set(ex + (dx - ex)*v + (dz - ez)*b*lado*.25, ty + (yp + .6 - ty)*(1 - v) + b*(.3 + g.h1*.4) + resp*Math.sin(c*2.3 + g.h3*9)*L*.06, ez + (dz - ez)*v - (dx - ex)*b*lado*.25);
          q.copy(g.sq); q.premultiply(qa.setFromAxisAngle(g.eje, (1 - v)*g.gira*.7 + resp*Math.sin(c*1.7 + g.h1*7)*.15));
          if(f >= 1) vd = 2;
          if(o.fuera) vd = 3 + v;
        }
      } else if(ult && c < GOLPE){
        // el último: cae solo, justo en su lugar
        const a = c - ULTIMO; if(a < -1) vis = 0;
        const T = .62, y = a < 0 ? 5*(1 - Math.pow((a + T)/T, 2)) : a < .26 ? .3*4*(a/.26)*(1 - a/.26) : 0;
        p.set(g.x, g.y + L*.12 + Math.max(0, a < -T ? 9 : y), g.z); q.copy(g.q);
        if(a < .26) q.premultiply(qa.setFromAxisAngle(g.eje, (.26 - a)*9));
      } else if(c < g.sale || g.suelto && c < GOLPE){
        // cae, rebota dos veces y queda donde sea
        const a = c - g.cae, T = Math.sqrt(g.alto/9), b1 = .3, b2 = .17, fin = b1 + b2;
        if(a < -T){ vis = 0; }
        const y = a < 0 ? g.alto*(1 - Math.pow((a + T)/T, 2)) : a < b1 ? .22*4*(a/b1)*(1 - a/b1)*(.4 + g.h1) : a < fin ? .06*4*((a - b1)/b2)*(1 - (a - b1)/b2) : 0;
        const r = Math.max(0, fin - a); p.set(g.sx - g.vx*r, g.sy + y, g.sz - g.vz*r);
        q.copy(g.sq); if(r > 0) q.premultiply(qa.setFromAxisAngle(g.eje, r*g.gira));
      } else if(c < GOLPE || g.suelto && c < GOLPE){
        // corre a su sitio: en curva, a saltitos, y se acomoda
        const f = lim((c - g.sale)/g.dura), v = entra(f), dx = g.x - g.sx, dz = g.z - g.sz, o = Math.sin(v*Math.PI)*g.curva;
        const n = 2 + Math.floor(g.h2*2), salto = Math.abs(Math.sin(v*Math.PI*n))*(1 - v)*.2*Math.min(1, Math.hypot(dx, dz)) + Math.sin(v*Math.PI)*L*1.2;
        p.set(g.sx + dx*v - dz*o, g.sy + (g.y - g.sy)*v + salto, g.sz + dz*v + dx*o);
        q.slerpQuaternions(g.sq, g.q, v); if(f < 1) q.premultiply(qa.setFromAxisAngle(g.eje, Math.sin(v*Math.PI)*g.gira*.28));
      } else {
        // el golpe en la mesa: todos saltan y caen casi donde estaban; y el soplido, de izquierda a derecha
        const bx = g.suelto ? g.sx : g.x, bz = g.suelto ? g.sz : g.z, by = g.suelto ? g.sy : g.y, a = c - GOLPE, T = .34 + g.salta*.5, f = lim(a/T);
        const jx = (g.h1 - .5)*.07, jz = (g.h2 - .5)*.07;
        const s = Math.max(0, c - SOPLO - (bx/7 + .5)*1.5 - g.h3*.35), s2 = s*s;
        const voltereta = 4*f*(1 - f)*g.salta;
        p.set(bx + jx*f + s2*(3.4 + g.h1*3.2), by + voltereta + (s > 0 ? Math.abs(Math.sin(s*7 + g.h2*3))*.16*Math.min(1, s*3)*(1 + g.h3*2) + s2*g.h3*.55 : 0), bz + jz*f + s2*(g.h2 - .5)*1.9 + Math.sin(s*3 + g.h1*6)*s*.12);
        q.copy(g.suelto ? g.sq : g.q); qa.setFromAxisAngle(g.eje, Math.sin(f*Math.PI)*g.salta*1.6 + f*(g.h3 - .5)*.5 + s*g.gira*.8); q.premultiply(qa);
      }
      if(this.calor){
        // la brasa: al rojo vivo mientras cae, se enfría al quedar quieta, se aviva al correr y al saltar
        const a = c - g.cae, f = (c - g.sale)/g.dura, s = c - GOLPE;
        let k = a < 0 ? 1.35 : .88 + .47*Math.exp(-a*2.2);
        if(!g.suelto && f > 0) k = Math.max(k, .88 + .42*Math.sin(lim(f)*Math.PI));
        if(s > 0) k = .88 + .6*Math.exp(-s*1.6) + (s > 1.1 ? .25 : 0);
        if(vd >= 3) k = 1.15 - .3*(vd - 3);
        else if(vd >= 0) k = vd >= 2 ? 1.4 : vd >= 1 ? .9 + .5*(vd - 1) : .95 + .45*vd;
        // los del dragón se van enfriando mientras corren al logo
        if(od && c >= FIN_D && c < GOLPE) k = Math.max(k, .9 + .5*(1 - lim((c - FIN_D)/2.5)));
        if(i === this.ultimo && c < GOLPE) k = 1.5;
        this.calor.array[i] = k*(.9 + .1*Math.sin(c*(3 + g.h1*5) + g.h2*20));
      }
      esc.setScalar(vis*L*g.r); m.compose(p, q, esc); m.toArray(M, i*16);
    });
    void e; if(this.calor) this.calor.needsUpdate = true;
    this.malla.instanceMatrix.needsUpdate = true;
  }
}

// un solo renderer fuera de pantalla, que se pega en el lienzo 2D
let renderer: THREE.WebGLRenderer | null = null, tam = '';
type Clave = `${Logo}${'' | 'n'}`;
const mesas: Partial<Record<Clave, Mesa>> = {}, pidiendo: Partial<Record<Clave, boolean>> = {}; let fallo = false, chica: HTMLCanvasElement | null = null;
const MAX = 2200, MAX_N = 1920;
const clave = (cual: Logo, f: Fondo) => `${cual}${f === 'neon' ? 'n' : ''}` as Clave;
function preparar(cual: Logo, f: Fondo){
  const k = clave(cual, f); if(pidiendo[k] || fallo) return; pidiendo[k] = true;
  receta(cual, f === 'neon').then(r => { mesas[k] = new Mesa(r, cual, f === 'neon'); }, () => { fallo = true; });
}
function dibujar(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, cual: Logo, fondo: Fondo, origen?: Origen[]){
  ctx.fillStyle = fondo === 'neon' ? PARED : `#${FONDO[fondo].color.toString(16).padStart(6, '0')}`; ctx.fillRect(0, 0, w, h);
  preparar(cual, fondo); const mesa = mesas[clave(cual, fondo)]; if(!mesa) return;
  if(!renderer){
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true }); } catch { fallo = true; return; }
    renderer.setPixelRatio(1); renderer.setClearColor(0, 0); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  const k = Math.min(1, (fondo === 'neon' ? MAX_N : MAX)/Math.max(w, h)), rw = Math.max(1, Math.round(w*k)), rh = Math.max(1, Math.round(h*k));
  if(tam !== `${rw}x${rh}`){ renderer.setSize(rw, rh, false); tam = `${rw}x${rh}`; }
  mesa.medir(rw/rh); mesa.poner(origen ? t : ((t % CICLO) + CICLO) % CICLO, fondo, origen);
  renderer.render(mesa.scene, mesa.cam);
  if(fondo === 'neon'){
    // como los carteles: el resplandor sobre la pared, la textura del muro, y la luz por delante
    const z = Math.min(1, 520/Math.max(w, h)), lw = Math.max(1, Math.round(w*z)), lh = Math.max(1, Math.round(h*z));
    chica ??= document.createElement('canvas'); if(chica.width !== lw || chica.height !== lh){ chica.width = lw; chica.height = lh; }
    const q = chica.getContext('2d')!; q.clearRect(0, 0, lw, lh); q.imageSmoothingQuality = 'high'; q.drawImage(renderer.domElement, 0, 0, lw, lh);
    // sólo brilla lo encendido: multiplicado por sí mismo, lo oscuro de cada grano no da luz
    q.globalCompositeOperation = 'multiply'; q.drawImage(chica, 0, 0); q.globalCompositeOperation = 'destination-over'; q.fillStyle = '#000'; q.fillRect(0, 0, lw, lh); q.globalCompositeOperation = 'source-over';
    const M = Math.min(h*.84, w*.5)*z, uK = mesa.u.uK.value as number;
    brillo(ctx, w, h, M*.05, 1.5 + .7*uK, true); brillo(ctx, w, h, M*.016, 1 + .3*uK, true); pared(ctx, w, h);
    ctx.drawImage(renderer.domElement, 0, 0, w, h);
    brillo(ctx, w, h, M*.006, .5 + .2*uK, false);
    return;
  }
  // la luz sobre la mesa: más clara arriba a la izquierda, de donde viene
  const g = ctx.createRadialGradient(w*.36, h*.3, 0, w*.5, h*.5, Math.max(w, h)*.72);
  g.addColorStop(0, fondo === 'rojo' ? 'rgba(255,90,70,.16)' : 'rgba(120,100,84,.2)'); g.addColorStop(.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.3)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(renderer.domElement, 0, 0, w, h);
}
// un resplandor de `chica` (fondo negro: en 'lighter' el negro no suma), desenfocado y teñido del rojo de la marca
let borrosa: HTMLCanvasElement | null = null;
function brillo(ctx: CanvasRenderingContext2D, w: number, h: number, radio: number, fuerza: number, rojo: boolean){
  borrosa ??= document.createElement('canvas'); if(borrosa.width !== chica!.width || borrosa.height !== chica!.height){ borrosa.width = chica!.width; borrosa.height = chica!.height; }
  const b = borrosa.getContext('2d')!; b.globalCompositeOperation = 'source-over'; b.fillStyle = '#000'; b.fillRect(0, 0, borrosa.width, borrosa.height);
  b.filter = `blur(${Math.max(.6, radio)}px)`; b.drawImage(chica!, 0, 0); b.filter = 'none';
  if(rojo){ b.globalCompositeOperation = 'multiply'; b.fillStyle = '#ff2a22'; b.fillRect(0, 0, borrosa.width, borrosa.height); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingQuality = 'high';
  for(let a = fuerza; a > 0; a -= 1){ ctx.globalAlpha = Math.min(1, a); ctx.drawImage(borrosa, 0, 0, w, h); }
  ctx.restore();
}

// para el dragón que se hace arroz: cuántos granos tiene el logo en neón (0 mientras se prepara) y el cuadro en el tiempo
// del arroz `c` con los granos naciendo de `origen`
export function cuantosGranos(cual: Logo){ preparar(cual, 'neon'); return mesas[clave(cual, 'neon')]?.granos.length ?? 0; }
export function dibujarDesdeDragon(ctx: CanvasRenderingContext2D, w: number, h: number, c: number, cual: Logo, origen: Origen[]){ dibujar(ctx, w, h, c, cual, 'neon', origen); }
export const arrozFallo = () => fallo;

const ANIMACION = 'Los granos llueven y rebotan, corren a su sitio y forman el nombre; cae el último; un golpe en la mesa los hace saltar y un soplido se los lleva. Bucle de 22 s.';
const ANIMACION_N = 'Los granos caen como brasas y forman el nombre; con el último se cierra el circuito, la luz corre por los tubos y KONG se enciende; un golpe en la mesa corta la luz y las brasas se van. Bucle de 22 s.';
const hacer = (n: Logo, nombre: string, descripcion: string, fijo?: Fondo): Elemento => ({
  id: `kong-arroz-${fijo ? fijo + '-' : ''}${n}`, grupo: 'Kong · arroz', nombre, descripcion, animacion: fijo ? ANIMACION_N : ANIMACION,
  dibujar: (g, w, h, t) => dibujar(g, w, h, t, n, fijo ?? arroz.fondo), listo: () => { const f = fijo ?? arroz.fondo; preparar(n, f); return !!mesas[clave(n, f)] || fallo; },
});
export const kongArroz1 = hacer(1, 'Kong · arroz, logo 1', 'El logo grueso de la propuesta 1 (SoléStudio) escrito con miles de granos de arroz japonés, en 3D. La G de Kong es gohan: el arroz que se comparte.');
export const kongArroz2 = hacer(2, 'Kong · arroz, logo 2', 'El logo fino de la propuesta 2 (SoléStudio), con su guion sobre la G, escrito con granos de arroz japonés, en 3D.');
export const kongArroz3 = hacer(3, 'Kong · arroz, KO/NG', 'El logo grueso apilado en dos líneas, la versión del libro de marca para formatos altos, escrito con arroz.');
export const kongArrozNeon1 = hacer(1, 'Kong · arroz en neón, logo 1', 'El logo grueso (SoléStudio) formado por granos de arroz como brasas; el último grano cierra el circuito y el nombre se enciende en neón.', 'neon');
export const kongArrozNeon2 = hacer(2, 'Kong · arroz en neón, logo 2', 'El logo fino (SoléStudio) formado por granos de arroz como brasas; el último grano cierra el circuito y el nombre se enciende en neón.', 'neon');
