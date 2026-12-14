// KONG escrito con arroz, para una historia de Instagram (Eze, 2026-12-14): 1080×1920, 30 fps, cuadro por cuadro (el
// reloj no es el de la página: cada cuadro se dibuja en su momento exacto), con el movimiento de cada cuadro promediado
// (media apertura, como una cámara) para que los granos que caen no salten. Con el servidor local andando:
//   node tools/video/kong-story.mjs <logo 1|2|3 (3 = KO/NG apilado)> [neon|rojo|negro] [salida.mp4]
//   FOTOS=3,8,14 … guarda sólo esos segundos como imágenes, para revisar; URL_BASE, por defecto http://localhost:4455
import { createRequire } from 'module';
import { spawn } from 'child_process';
import { homedir } from 'os';
import { writeFileSync } from 'fs';
const puppeteer = createRequire(homedir() + '/Desktop/dev/cv/package.json')('puppeteer');
const [logo = '1', fondo = 'neon', salida = `${homedir()}/Desktop/kong-historia-logo-${logo}.mp4`] = process.argv.slice(2);
const W = 1080, H = 1920, FPS = 30, DUR = 22,  base = process.env.URL_BASE ?? 'http://localhost:4455';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal'] });
const p = await b.newPage(); p.on('pageerror', e => console.log('ERROR', e.message));
await p.goto(`${base}/leo/kong/?v=${Number(logo) + 3}&t=0&fondo=${fondo}`, { waitUntil: 'load' });
await p.waitForFunction((n, f) => window.__kong?.lista(n, f), {}, String(Number(logo) + 3), fondo);
await p.evaluate((W, H) => {
  window.__kong.parar();
  const hacer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d'); };
  const uno = hacer(), suma = hacer();
  window.__cuadro = async (n, t, dt, sub) => {
    for(let i = 0; i < sub; i++){
      uno.setTransform(1, 0, 0, 1, 0, 0); uno.globalAlpha = 1; uno.globalCompositeOperation = 'source-over';
      window.__kong.dibujar(uno, n, t + dt*.4*i/sub);
      suma.globalAlpha = 1/(i + 1); suma.drawImage(uno.canvas, 0, 0);
    }
    const bl = await new Promise(r => suma.canvas.toBlob(r, 'image/jpeg', .97));
    return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(bl); });
  };
}, W, H);
const cuadro = async t => Buffer.from(await p.evaluate((n, t, dt, s) => window.__cuadro(n, t, dt, s), String(Number(logo) + 3), t, 1/FPS, t < 5 || (t > 16.4 && t < 21.5) ? 14 : 5), 'base64');
if(process.env.FOTOS){
  for(const t of process.env.FOTOS.split(',')) writeFileSync(`${salida.replace(/\.mp4$/, '')}-${t}.jpg`, await cuadro(Number(t)));
} else {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-maxrate', '14M', '-bufsize', '28M', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', salida], { stdio: ['pipe', 'inherit', 'inherit'] });
  for(let i = 0; i < DUR*FPS; i++){ if(!ff.stdin.write(await cuadro(i/FPS))) await new Promise(r => ff.stdin.once('drain', r)); if(i % 110 === 0) console.log(`${Math.round(i/(DUR*FPS)*100)} %`); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('listo', salida);
}
await b.close();
