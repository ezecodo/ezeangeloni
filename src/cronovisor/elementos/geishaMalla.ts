/*
 * Lo que se mueve de ella misma (Eze, 2026-12-06: "¿y los labios, el vestido?"): la figura de la geisha se dibuja a
 * través de una malla en WebGL (un lienzo fuera de pantalla, compartido, que luego se pega con drawImage), y cada
 * vértice se corre según dónde está en la imagen original (coordenadas de 1456 × 720, medidas a mano):
 * - la cabeza se ladea sobre el cuello (pivote 720, 450): peso 1 en la cabeza y el pelo, 0 desde el cuello hacia abajo,
 *   y a los lados del cuello sólo hasta los hombros (no se los lleva);
 * - las comisuras de los labios (692, 359) y (749, 358) suben (y se abren un poco): una sonrisa;
 * - la tela del kimono ondula (bajo la línea de la solapa, sin tocar la piel del escote);
 * y en el color, sin mover nada: un brillo de seda que cruza el kimono en diagonal (sólo aclara lo oscuro: la tela, no
 * las flores ni la piel) y un anillo de luz dorada que se abre desde el centro del crisantemo tatuado (enciende sus
 * trazos, lo oscuro). Todo muy sutil: deformar mucho un dibujo plano se nota enseguida.
 */
export interface Malla { inclina: number; sonrisaI: number; sonrisaD: number; tela: number; t: number; seda: number; sedaI: number; tatuaje: number; tatuajeI: number }

const ZONAS = `
float cabeza(vec2 p){
  float wy = 1. - smoothstep(380., 452., p.y);
  float dx = abs(p.x - 720.);
  float wx = mix(1., 1. - smoothstep(62., 112., dx), smoothstep(340., 392., p.y));
  return wy*wx;
}
float tramo(float x, float x0, float y0, float x1, float y1){ return mix(y0, y1, clamp((x - x0)/(x1 - x0), 0., 1.)); }
float kimono(vec2 p){
  float borde = p.x < 480. ? tramo(p.x, 440., 615., 480., 600.) : p.x < 640. ? tramo(p.x, 480., 600., 640., 560.) : p.x < 740. ? tramo(p.x, 640., 560., 740., 590.) : tramo(p.x, 740., 590., 770., 650.);
  float izq = smoothstep(borde, borde + 18., p.y)*(1. - smoothstep(752., 772., p.x));
  float der = smoothstep(905., 928., p.x)*smoothstep(505., 528., p.y);
  return max(izq, der);
}`;
const VS = `
precision highp float;
attribute vec2 a;
uniform vec2 uTam; uniform float uInclina, uSonI, uSonD, uTela, uT;
varying vec2 vP;
${ZONAS}
void main(){
  vec2 p = a, c = vec2(720., 450.), d = p - c;
  float an = uInclina*cabeza(p);
  vec2 q = c + vec2(cos(an)*d.x - sin(an)*d.y, sin(an)*d.x + cos(an)*d.y);
  vec2 L = vec2(692., 359.), R = vec2(749., 358.);
  float gL = exp(-dot(p - L, p - L)/128.), gR = exp(-dot(p - R, p - R)/128.);
  q += vec2(-1.4, -4.6)*uSonI*gL + vec2(1.4, -4.6)*uSonD*gR;
  float k = kimono(p);
  q += uTela*k*vec2(sin(p.y*.045 - uT*3. + p.x*.012) + .4*sin(p.y*.11 - uT*4.7), .45*sin(p.x*.03 - uT*2.4));
  vP = p;
  gl_Position = vec4(q.x/uTam.x*2. - 1., 1. - q.y/uTam.y*2., 0., 1.);
}`;
const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex; uniform vec2 uTam; uniform float uSeda, uSedaI, uTat, uTatI;
varying vec2 vP;
${ZONAS}
void main(){
  vec4 c = texture2D(uTex, vP/uTam);
  if(c.a < .003){ gl_FragColor = vec4(0.); return; }
  vec3 col = c.rgb/c.a;
  float luma = dot(col, vec3(.3, .59, .11));
  // el brillo de la seda: una banda que cruza en diagonal, sobre la tela oscura
  float banda = exp(-pow((dot(vP, vec2(.944, .33)) - uSeda)/46., 2.));
  float k = kimono(vP);
  col += vec3(.62, .34, .24)*banda*k*pow(1. - luma, 1.5)*uSedaI;
  // el tatuaje: un anillo de luz dorada que se abre y enciende los trazos
  float r = length(vP - vec2(590., 520.));
  float anillo = exp(-pow((r - uTat)/11., 2.))*(1. - smoothstep(70., 82., r));
  float brillo = (1. - smoothstep(0., 80., r))*.35;
  col = mix(col, vec3(.98, .74, .33), clamp((anillo + brillo)*uTatI*(1. - luma)*1.1, 0., .9));
  gl_FragColor = vec4(col*c.a, c.a);
}`;

let roto = false;
let gl: WebGLRenderingContext | null = null, prog: WebGLProgram | null = null, tex: WebGLTexture | null = null;
let fuente: HTMLCanvasElement | null = null, n = 0, tamAnt = '';
const U: Record<string, WebGLUniformLocation | null> = {};
export const lienzoMalla = document.createElement('canvas');

function iniciar(){
  gl = lienzoMalla.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true, preserveDrawingBuffer: true });
  if(!gl) return false;
  try {
  const sh = (tipo: number, src: string) => { const s = gl!.createShader(tipo)!; gl!.shaderSource(s, src); gl!.compileShader(s); if(!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) ?? ''); return s; };
  prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  // (la precisión de un uniform compartido tiene que ser la misma en los dos shaders, o no enlaza: la figura quedaba en blanco)
  if(!gl.getProgramParameter(prog, gl.LINK_STATUS)){ console.warn('geisha: malla', gl.getProgramInfoLog(prog)); gl = null; roto = true; return false; }
  gl.useProgram(prog);
  for(const u of ['uTam', 'uInclina', 'uSonI', 'uSonD', 'uTela', 'uT', 'uTex', 'uSeda', 'uSedaI', 'uTat', 'uTatI']) U[u] = gl.getUniformLocation(prog, u);
  tex = gl.createTexture();
  return true;
  } catch(e){ console.warn('geisha: malla', e); gl = null; return false; }
}

// la malla: 10 px de la imagen por celda, en triángulos
function armar(W: number, H: number){
  const C = Math.ceil(W/10), F = Math.ceil(H/10), v: number[] = [];
  const P = (c: number, f: number) => [Math.min(W, c*10), Math.min(H, f*10)];
  for(let f = 0; f < F; f++) for(let c = 0; c < C; c++){
    const a = P(c, f), b = P(c + 1, f), d = P(c, f + 1), e = P(c + 1, f + 1);
    v.push(...a, ...d, ...b, ...b, ...d, ...e);
  }
  const buf = gl!.createBuffer(); gl!.bindBuffer(gl!.ARRAY_BUFFER, buf); gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array(v), gl!.STATIC_DRAW);
  const loc = gl!.getAttribLocation(prog!, 'a'); gl!.enableVertexAttribArray(loc); gl!.vertexAttribPointer(loc, 2, gl!.FLOAT, false, 0, 0);
  n = v.length/2;
}

// deforma `figura` (pintada a escala: su ancho es W*k) y devuelve el lienzo con el resultado, o null sin WebGL
export function deformar(figura: HTMLCanvasElement, W: number, H: number, m: Malla): HTMLCanvasElement | null {
  if(roto) return null;
  if(!gl && !iniciar()){ roto = true; return null; }
  const g = gl!;
  const clave = `${figura.width}x${figura.height}`;
  if(clave !== tamAnt){
    lienzoMalla.width = figura.width; lienzoMalla.height = figura.height; g.viewport(0, 0, figura.width, figura.height);
    if(!n) armar(W, H);
    tamAnt = clave; fuente = null;
  }
  if(fuente !== figura){
    g.bindTexture(g.TEXTURE_2D, tex); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, figura);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    fuente = figura;
  }
  g.uniform2f(U.uTam, W, H); g.uniform1f(U.uInclina, m.inclina); g.uniform1f(U.uSonI, m.sonrisaI); g.uniform1f(U.uSonD, m.sonrisaD);
  g.uniform1f(U.uTela, m.tela); g.uniform1f(U.uT, m.t); g.uniform1i(U.uTex, 0);
  g.uniform1f(U.uSeda, m.seda); g.uniform1f(U.uSedaI, m.sedaI); g.uniform1f(U.uTat, m.tatuaje); g.uniform1f(U.uTatI, m.tatuajeI);
  g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
  g.drawArrays(g.TRIANGLES, 0, n);
  return lienzoMalla;
}
