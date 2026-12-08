// Eze's house (2026-12-07): /casa/, the PH walked in 3D to plan its refurbishment. Its own door: only Eze's
// UPLOAD_PASSWORD, or `CASA_PASSWORD` in .env if he sets one to share it (family, an architect). The restaurant's
// password never opens it. How a door works: puerta.js.
import { puerta } from './puerta.js';

export const { passwordOk, cookieFor, cookieGone, valid } = puerta('casa', 'CASA_PASSWORD');
