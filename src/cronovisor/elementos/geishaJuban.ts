/*
 * La geisha sin tanto escote (Eze, 2026-12-14): la prenda interior cruzada que lleva todo kimono (el juban), dibujada
 * sobre la figura, entre las dos solapas, con las mismas tintas y el mismo trazo. Tapa el pecho de hombro a solapa; la
 * cara, los hombros y el tatuaje quedan como estaban. Va en vectores, en las coordenadas de la imagen original
 * (1456 × 720, medidas a mano sobre ella), y se pinta en el mismo lienzo que la figura: la malla la mueve con ella.
 */
type P = [number, number];

// una curva suave por sus puntos (Catmull-Rom), añadida al trazo
function curva(p: Path2D, pts: P[], sigue = false){
  sigue ? p.lineTo(...pts[0]) : p.moveTo(...pts[0]);
  for(let i = 0; i < pts.length - 1; i++){
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    p.bezierCurveTo(b[0] + (c[0] - a[0])/6, b[1] + (c[1] - a[1])/6, c[0] - (d[0] - b[0])/6, c[1] - (d[1] - b[1])/6, c[0], c[1]);
  }
}
const Z = (x: number, y: number): P => [430 + x/3, 420 + y/3];

// el borde de arriba, de la solapa izquierda al hombro derecho
const BORDE: P[] = [Z(716, 428), Z(860, 425), Z(1000, 410), Z(1150, 388), Z(1310, 358), Z(1420, 334), Z(1500, 318)];
// los bordes de las dos solapas rojas, por donde la prenda se mete debajo
const IZQ: P[] = [Z(716, 428), Z(780, 437), Z(860, 464), Z(950, 506), Z(1035, 560), Z(1115, 625), Z(1192, 696), Z(1262, 770), Z(1322, 846)];
const DER: P[] = [Z(1500, 318), Z(1505, 400), Z(1494, 480), Z(1469, 566), Z(1431, 655), Z(1387, 742), Z(1322, 846)];
// el borde corrido hacia abajo: los límites del cuello de la prenda (más angosto hacia la izquierda, donde se mete)
const bajo = (d: number): P[] => BORDE.map(([x, y], i) => [x + d*.12, y + d*(.72 + .28*i/(BORDE.length - 1))]);

export function juban(g: CanvasRenderingContext2D, tintas: Record<string, string>){
  const { crema, negro, oscuro, rojo } = tintas;
  const zona = new Path2D();
  curva(zona, BORDE); curva(zona, DER, true); curva(zona, [...IZQ].reverse(), true); zona.closePath();
  const linea = (pts: P[], ancho: number, color: string) => { const p = new Path2D(); curva(p, pts); g.lineWidth = ancho; g.strokeStyle = color; g.stroke(p); };
  const franja = (a: number, b: number, color: string) => { const p = new Path2D(); curva(p, bajo(a)); curva(p, bajo(b).reverse(), true); p.closePath(); g.fillStyle = color; g.fill(p); };

  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.save(); g.clip(zona);
  g.fillStyle = oscuro; g.fill(zona);
  // la tela: olas (seigaiha) en rojo, como las del resto del proyecto
  const R = 13;
  for(let f = 0, y = 515; y < 720; y += R/2, f++) for(let x = 650 + (f % 2)*R; x < 950; x += 2*R){
    g.beginPath(); g.arc(x, y + R, R, Math.PI, 0); g.closePath(); g.fillStyle = oscuro; g.fill();
    g.strokeStyle = rojo; g.lineWidth = 1.1;
    for(const r of [R, R*.66, R*.33]){ g.beginPath(); g.arc(x, y + R, r, Math.PI, 0); g.stroke(); }
  }
  // el cuello: un filo crema y la banda roja, con su sombra rayada sobre la tela
  franja(0, 24, rojo); franja(0, 6.5, crema);
  linea(bajo(6.5), 1.3, negro); linea(bajo(24), 2, negro);
  // pliegues de la tela, hacia donde cruzan las solapas
  g.fillStyle = negro;
  const pliegue = (a: P, m: P, b: P, gr: number) => { g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(m[0] - gr, m[1], ...b); g.quadraticCurveTo(m[0] + gr, m[1] + gr*.4, ...a); g.fill(); };
  pliegue(Z(1395, 470), Z(1385, 590), Z(1325, 760), 2.4);
  pliegue(Z(1300, 500), Z(1325, 610), Z(1312, 800), 1.8);
  pliegue(Z(1120, 515), Z(1225, 590), Z(1290, 770), 1.8);
  // el rayado de grabado: la sombra de las solapas sobre la prenda
  g.strokeStyle = negro; g.lineWidth = .9;
  const rayas = (pts: P[], n: number, dx: number, dy: number) => {
    for(let i = 0; i < n; i++){
      const u = (i + .5)/n*(pts.length - 1), k = Math.floor(u), q = u - k, a = pts[k], b = pts[k + 1];
      const x = a[0] + (b[0] - a[0])*q, y = a[1] + (b[1] - a[1])*q, l = .65 + .35*Math.sin(i*2.4);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx*l, y + dy*l); g.stroke();
    }
  };
  rayas(IZQ.slice(2), 46, 5, -15);
  rayas(DER.slice(1), 40, -13, 9);
  g.restore();
  // los contornos, encima: el borde de arriba y los de las dos solapas
  linea(BORDE, 3, negro); linea(IZQ, 2.6, negro); linea(DER, 2.6, negro);
  g.restore();
}
