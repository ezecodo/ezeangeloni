/*
 * Los elementos de la mesa (Eze, 2026-11-27): piezas que acompañan al dragón, diseñadas con sus mismas reglas gráficas
 * (src/cronovisor/dragon/estilo.ts) y dibujadas con su mismo motor, para animarlas en una segunda etapa. Cada elemento
 * es un objeto con su nombre, una línea sobre él y `dibujar`: dibuja el elemento centrado en un lienzo de w × h, al
 * reloj t (segundos), sin estado (así el bucle y el video salen exactos). Se muestran en /leo/elementos/.
 * Para agregar uno: un archivo en esta carpeta que exporte su Elemento, y sumarlo a ELEMENTOS. Por ahora son
 * estáticos (Eze: el diseño primero); el movimiento previsto queda en `animacion`.
 */
export interface Elemento {
  id: string;
  grupo?: string;          // para agruparlos en la página (los tres wagara, por ejemplo)
  nombre: string;
  descripcion: string;
  animacion?: string;      // el movimiento previsto, tal como lo describió Eze: para la etapa de animación
  dibujar(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void;
  listo?(): boolean;       // false mientras carga lo que necesita (las caras): las miniaturas esperan
}

import { seigaiha, asanoha, shippo } from './wagara';
import { enso, fuego } from './shodo';
import { chawan, piedra } from './kintsugi';
import { fusion, sabor, bienvenidos } from './neon';
import { darumaDeseo, darumaGuino } from './daruma';
import { toriiAgua, toriiTunel } from './torii';
import { sensuAbierto, wagasa, sensuFila } from './sensu';
import { chochinGrande, chochinHilera } from './chochin';
import { fujiAmanecer, fujiNoche, fujiEclipse } from './fuji';
import { bosqueBambu, bambuDorado } from './bambu';
import { momijiCae, sakuraCae, cortina } from './sakura';
import { olaOro, olaNeonE } from './ola';
import { nekoOro, nekoCalle } from './neko';
import { kitsuneMascara, kyubi } from './kitsune';
import { tsuruSol, tsuruNubes } from './tsuru';
import { koiYinYang, koiEstanque } from './koi';
import { hanabiRio, hanabiKiku, senko } from './hanabi';
import { norenRyu, norenMon } from './noren';
import { dragonEntero, dragonPaso, dragonHondo, dragonPez } from './dragon';
import { carasMorph } from './caras';
import { geisha, geishaHonda } from './geisha';
import { kong1, kong2, kongDragon } from './kong';
import { kongArroz1, kongArroz2, kongArroz3, kongArrozNeon1, kongArrozNeon2 } from './kongArroz';

export const ELEMENTOS: Elemento[] = [norenRyu, norenMon, dragonEntero, dragonPaso, dragonHondo, dragonPez, carasMorph, geisha, geishaHonda, kong1, kong2, kongDragon, kongArroz1, kongArroz2, kongArroz3, kongArrozNeon1, kongArrozNeon2, seigaiha, asanoha, shippo, enso, fuego, chawan, piedra, fusion, sabor, bienvenidos, darumaDeseo, darumaGuino, toriiAgua, toriiTunel, sensuAbierto, wagasa, sensuFila, chochinGrande, chochinHilera, fujiAmanecer, fujiNoche, fujiEclipse, bosqueBambu, bambuDorado, momijiCae, sakuraCae, cortina, olaOro, olaNeonE, nekoOro, nekoCalle, kitsuneMascara, kyubi, tsuruSol, tsuruNubes, koiYinYang, koiEstanque, hanabiRio, hanabiKiku, senko];

// El elemento quieto (Eze, 2026-11-27: poder ver el elemento estático, no sólo animado): el segundo de su animación que
// mejor lo muestra entero, como fue diseñado (el ensō ya escrito, el cuenco ya reparado, el neón encendido, los fuegos
// abiertos). Sin entrada, el segundo 0.
export const FOTO: Record<string, number> = {
  asanoha: 3, shippo: 1, enso: 5.5, 'kanji-fuego': 6.5, 'kintsugi-chawan': 10.5, 'kintsugi-piedra': 10.5,
  'neon-fusion': 6.3, 'neon-sabor': 6.3, 'neon-bienvenidos': 6.3, 'daruma-deseo': 3, 'daruma-guino': 5.65,
  sensu: 4, wagasa: 5, 'sensu-fila': 2.35, 'fuji-amanecer': 15, 'fuji-noche': 5, 'fuji-eclipse': 15,
  'sakura-cortina': 3.75, 'neko-oro': 1.3, 'neko-streetwear': 1.3, 'kitsune-mascara': 2,
  'noren-ryu': 2, 'noren-mon': 2, 'dragon-entero': 3, 'dragon-paso': 7, 'dragon-hondo': 12, 'dragon-pez': 9, caras: .8, geisha: 0, 'geisha-honda': 6, 'kong-1': 8, 'kong-2': 8, 'kong-dragon': 10, 'kong-arroz-1': 13, 'kong-arroz-2': 13, 'kong-arroz-3': 13, 'kong-arroz-neon-1': 14, 'kong-arroz-neon-2': 14,
  'hanabi-rio': 6.2, 'hanabi-kiku': 1.8, 'hanabi-senko': 9,
};
