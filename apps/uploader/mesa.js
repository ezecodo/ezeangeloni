// The restaurant project's door (Eze, 2026-12-06: the progress page for the owner, the dragon and the noren, behind a
// password, "lo bonito y lo seguro a la vez"): /leo/, /dragon/ and /barra/. One shared password for the owner,
// `MESA_PASSWORD` in .env; Eze's UPLOAD_PASSWORD opens it too. How a door works: puerta.js (same key and signature as
// before it was generalised, so open sessions survive).
import { puerta } from './puerta.js';

export const { passwordOk, cookieFor, cookieGone, valid } = puerta('mesa', 'MESA_PASSWORD');
