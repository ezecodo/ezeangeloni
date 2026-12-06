/*
 * El morphing de las caras, sacado de /caras/ (src/pages/caras.astro) para usarlo también como elemento del noren
 * (Eze, 2026-12-04: "proyectar lo de las caras también en la cortina"). Lo que hace está explicado en caras.astro: cada
 * cara se deforma hacia la forma de la siguiente mientras se funden; cada una se dibuja sola en su propia imagen
 * (`rtA`, `rtB`) y después las dos se mezclan (`escenaMezcla`), la que se va 1-f y la que llega f. Alfa premultiplicado.
 *
 * `cargarCaras()` trae los datos y las imágenes una sola vez (la página y el elemento comparten la misma promesa).
 * `Morph` vive en un WebGLRenderer ajeno: `medir(w, h, pr)` encuadra, `preparar(t)` dibuja las dos caras del momento t
 * (milisegundos) en sus imágenes; quien lo usa dibuja después `escenaMezcla` con `camMezcla` donde quiera.
 */
import * as THREE from 'three';

export interface Caras {
  datos: { w: number; h: number; fondo?: string; tri: number[]; formas: number[][] };
  texturas: THREE.Texture[];
  mascaras: THREE.Texture[];
}

let cargando: Promise<Caras> | null = null;
export function cargarCaras(): Promise<Caras> {
  return cargando ??= (async () => {
    const texto = await (await fetch('/caras/morph.json', { cache: 'no-cache' })).text();
    const datos: Caras['datos'] = JSON.parse(texto);
    // las imágenes se sirven como inmutables (un año en caché) y se llaman igual aunque cambien (cara0…: al dejar sólo
    // las caras asiáticas se renumeraron y el navegador mezclaba las fotos viejas con los puntos nuevos): su dirección
    // lleva una huella de morph.json, que cambia cada vez que se rehacen
    let h = 0; for(let i = 0; i < texto.length; i++) h = (h*31 + texto.charCodeAt(i)) | 0;
    const v = (h >>> 0).toString(36);
    const cargador = new THREE.TextureLoader();
    const texturas = await Promise.all(datos.formas.map((_, k) => cargador.loadAsync(`/caras/cara${k}.jpg?v=${v}`)));
    // la máscara de cada cara (pintada y difuminada en tools/caras/preparar.py), pegada a su imagen
    const mascaras = await Promise.all(datos.formas.map((_, k) => cargador.loadAsync(`/caras/cara${k}-m.png?v=${v}`)));
    texturas.forEach(t => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; }); // sin conversión de color: el shader saca la imagen tal cual
    return { datos, texturas, mascaras };
  })();
}

export interface OpcionesMorph {
  mascara?: boolean;   // false: la foto entera (?mascara=0)
  quieta?: number;     // ms quieta en cada cara
  paso?: number;       // ms del paso a la siguiente
  encima?: boolean;    // la mezcla se suma encima de lo que haya (con su alfa); si no, lo reemplaza
  opaco?: boolean;     // negro sólido alrededor de la cara; si no, transparente
}

const suave = (x: number) => x*x*(3 - 2*x);

export class Morph {
  readonly N: number; readonly CICLO: number; readonly QUIETA: number; readonly PASO: number;
  readonly escenaMezcla = new THREE.Scene();
  readonly camMezcla = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private escenaA = new THREE.Scene(); private escenaB = new THREE.Scene();
  private rtA: THREE.WebGLRenderTarget; private rtB: THREE.WebGLRenderTarget;
  private mezcla: THREE.Mesh; private A: THREE.Mesh; private B: THREE.Mesh;
  private camera: THREE.OrthographicCamera;
  private puntos: number;
  private caja: { x0: number; y0: number; x1: number; y1: number };

  constructor(private renderer: THREE.WebGLRenderer, private caras: Caras, o: OpcionesMorph = {}){
    const { datos } = caras, W = datos.w, H = datos.h, MASCARA = o.mascara !== false;
    this.N = datos.formas.length; this.puntos = datos.formas[0].length/2;
    this.QUIETA = o.quieta ?? 1600; this.PASO = o.paso ?? 2400; this.CICLO = this.QUIETA + this.PASO;
    // el negro de las fotos (un gris muy oscuro): se baja a negro puro
    const fondo = new THREE.Color(datos.fondo ?? '#000'), negro = Math.max(fondo.r, fondo.g, fondo.b) + .025;
    // las dos imágenes intermedias (una por cara), del tamaño del lienzo, y la mezcla final: la que se va 1-f, la que llega f
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: false });
    this.rtA = rt(); this.rtB = rt();
    this.mezcla = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, blending: o.encima ? THREE.CustomBlending : THREE.NoBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { tA: { value: this.rtA.texture }, tB: { value: this.rtB.texture }, uF: { value: 0 }, uOpaco: { value: o.opaco ? 1 : 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `uniform sampler2D tA, tB; uniform float uF, uOpaco; varying vec2 vUv;
        void main(){ vec4 c = mix(texture2D(tA, vUv), texture2D(tB, vUv), uF); gl_FragColor = vec4(c.rgb, max(c.a, uOpaco)); }`,
    }));
    this.mezcla.frustumCulled = false; this.escenaMezcla.add(this.mezcla);
    // la cámara mira la imagen en píxeles (y hacia abajo, como la imagen)
    this.camera = new THREE.OrthographicCamera(0, W, 0, H, -1, 1);

    // dos mallas con los mismos triángulos: la cara que se va (A) y la que llega (B)
    const malla = (escena: THREE.Scene) => {
      const g = new THREE.BufferGeometry(), n = this.puntos;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n*3), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n*2), 2));
      g.setIndex(datos.tri);
      // el eje y va hacia abajo (como la imagen), así que los triángulos quedan de espaldas: se dibujan de los dos lados.
      // Cada cara sola en su imagen, sin mezclar: los triángulos del costado que se dan vuelta en la transición se
      // pisan con sus vecinos en vez de sumarse (eran líneas claras junto a las orejas).
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        depthTest: false, side: THREE.DoubleSide, blending: THREE.NoBlending,
        uniforms: { uMap: { value: null }, uMask: { value: null }, uOpacity: { value: 1 }, uNegro: { value: negro }, uMascara: { value: MASCARA ? 1 : 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`,
        fragmentShader: `uniform sampler2D uMap, uMask; uniform float uOpacity, uNegro, uMascara; varying vec2 vUv;
          void main(){
            vec3 c = texture2D(uMap, vUv).rgb;
            c = clamp((c - uNegro)/(1. - uNegro), 0., 1.);         // el gris del fondo, a negro puro
            float mk = texture2D(uMask, vUv).r;                     // la máscara pintada, con una caída suave al final
            float m = mix(1., mk*mk*(3. - 2.*mk), uMascara);
            gl_FragColor = vec4(c*m*uOpacity, m*uOpacity);          // premultiplicado
          }`,
      }));
      m.frustumCulled = false; escena.add(m);
      return m;
    };
    this.A = malla(this.escenaA); this.B = malla(this.escenaB);

    // el encuadre: con máscara, la cara (los 468 puntos de todas, con un margen) llena el cuadro, como en Miss Ko;
    // sin máscara, la foto entera
    if(!MASCARA) this.caja = { x0: 0, y0: 0, x1: W, y1: H };
    else {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for(const f of datos.formas) for(let i = 0; i < 468; i++){ x0 = Math.min(x0, f[i*2]); x1 = Math.max(x1, f[i*2]); y0 = Math.min(y0, f[i*2 + 1]); y1 = Math.max(y1, f[i*2 + 1]); }
      const mx = (x1 - x0)*.2, my = (y1 - y0)*.16;   // margen para el difuminado de la máscara
      this.caja = { x0: x0 - mx, y0: y0 - my, x1: x1 + mx, y1: y1 + my };
    }
  }

  // la caja, centrada y entera, en un lienzo de w × h (lo de afuera es negro o transparente); pr: la densidad de píxeles
  medir(w: number, h: number, pr: number){
    this.rtA.setSize(w*pr, h*pr); this.rtB.setSize(w*pr, h*pr);
    const { caja } = this, cx = (caja.x0 + caja.x1)/2, cy = (caja.y0 + caja.y1)/2, bw = caja.x1 - caja.x0, bh = caja.y1 - caja.y0;
    const s = Math.min(w/bw, h/bh), hw = w/s/2, hh = h/s/2, c = this.camera;
    c.left = cx - hw; c.right = cx + hw; c.top = cy - hh; c.bottom = cy + hh; c.updateProjectionMatrix();
  }

  // la imagen de una cara, pegada a su propia forma (uv) y dibujada en la forma intermedia (posición)
  private poner(m: THREE.Mesh, cara: number, de: number[], a: number[], f: number){
    const { datos } = this.caras, W = datos.w, H = datos.h;
    const pos = m.geometry.attributes.position as THREE.BufferAttribute, uv = m.geometry.attributes.uv as THREE.BufferAttribute, propia = datos.formas[cara];
    for(let i = 0; i < this.puntos; i++){
      pos.setXYZ(i, de[i*2] + (a[i*2] - de[i*2])*f, de[i*2 + 1] + (a[i*2 + 1] - de[i*2 + 1])*f, 0);
      uv.setXY(i, propia[i*2]/W, 1 - propia[i*2 + 1]/H);
    }
    pos.needsUpdate = true; uv.needsUpdate = true;
    const mat = m.material as THREE.ShaderMaterial; mat.uniforms.uMap.value = this.caras.texturas[cara]; mat.uniforms.uMask.value = this.caras.mascaras[cara];
  }

  // las dos caras del momento t (ms) en sus imágenes; deja el renderer apuntando a la pantalla
  preparar(t: number){
    const { N, CICLO, QUIETA, PASO, renderer: r } = this, formas = this.caras.datos.formas;
    const k = Math.floor(t/CICLO), dentro = t - k*CICLO, a = ((k % N) + N) % N, b = (a + 1) % N;
    const f = dentro < QUIETA ? 0 : suave((dentro - QUIETA)/PASO);
    this.poner(this.A, a, formas[a], formas[b], f);
    r.setRenderTarget(this.rtA); r.clear(); r.render(this.escenaA, this.camera);
    if(f > 0){ this.poner(this.B, b, formas[a], formas[b], f); r.setRenderTarget(this.rtB); r.clear(); r.render(this.escenaB, this.camera); }
    (this.mezcla.material as THREE.ShaderMaterial).uniforms.uF.value = f;
    r.setRenderTarget(null);
  }
}
