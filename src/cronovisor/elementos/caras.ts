/*
 * Las caras que mutan como elemento (Eze, 2026-12-04: "proyectar lo de las caras también en la cortina"): el mismo
 * morphing de /caras/ (cronovisor/caras/morph.ts, las 9 caras asiáticas), para componerlo en el noren como cualquier
 * otro elemento: teñido en la tela (se pliega y se mece con ella) o detrás del noren.
 *
 * Es WebGL y los elementos son Canvas 2D: un solo WebGLRenderer fuera de pantalla para todas las capas de caras,
 * que dibuja el momento t y se pega en el lienzo con drawImage al instante (alfa premultiplicado: alrededor de la cara
 * es transparente, así que con `sinFondo` queda sólo el rostro sobre la tela). Mientras las imágenes cargan (la primera
 * vez) dibuja sólo el negro; `listo()` lo dice, para las miniaturas.
 */
import * as THREE from 'three';
import type { Elemento } from './index';
import { cargarCaras, Morph, type Caras } from '../caras/morph';

const GRUPO = 'Caras';
let caras: Caras | null = null, fallo = false;
let renderer: THREE.WebGLRenderer | null = null, morph: Morph | null = null;
let tam = '';
const MAX = 1280;   // el lado mayor de lo que se dibuja en WebGL (después se estira al lienzo)

function preparar(){
  if(caras || fallo) return;
  cargarCaras().then(c => { caras = c; }, () => { fallo = true; });
}

function dibujarCaras(ctx: CanvasRenderingContext2D, w: number, h: number, t: number){
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  preparar(); if(!caras) return;
  if(!renderer){
    const cv = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
    morph = new Morph(renderer, caras, { opaco: false });
  }
  const k = Math.min(1, MAX/Math.max(w, h)), rw = Math.max(1, Math.round(w*k)), rh = Math.max(1, Math.round(h*k)), clave = `${rw}x${rh}`;
  if(clave !== tam){ renderer.setSize(rw, rh, false); renderer.setViewport(0, 0, rw, rh); morph!.medir(rw, rh, 1); tam = clave; }
  morph!.preparar(Math.max(0, t)*1000);
  renderer.clear(); renderer.render(morph!.escenaMezcla, morph!.camMezcla);
  ctx.drawImage(renderer.domElement, 0, 0, w, h);
}

export const carasMorph: Elemento & { listo(): boolean } = {
  id: 'caras', grupo: GRUPO, nombre: 'Caras · se transforman',
  descripcion: 'Las nueve caras de /caras/ (generadas por IA, no son personas reales) mutando una en otra en bucle, como en Miss Ko: sólo el rostro, que se funde en la oscuridad. Sobre el noren se tiñe en la tela y se pliega con ella.',
  animacion: 'Cada cara se queda 1,6 s y se transforma en la siguiente en 2,4 s; nueve caras, un bucle de 36 s.',
  dibujar: dibujarCaras,
  listo: () => { preparar(); return !!caras || fallo; },
};
