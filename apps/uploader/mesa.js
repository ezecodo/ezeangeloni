// The restaurant project's door (Eze, 2026-12-06: the progress page for the owner, the dragon and the noren, behind a
// password, "lo bonito y lo seguro a la vez"). The site's own /entrada/ page posts the password here; a right one gets
// a signed cookie (`mesa`, 60 days, HttpOnly). nginx asks `check` before serving /mesa/, /dragon/ and /barra/
// (auth_request) and sends anyone without the cookie to /entrada/.
//
// One shared password for the owner, `MESA_PASSWORD` in .env; Eze's UPLOAD_PASSWORD opens it too. The cookie carries
// its expiry signed with a key made from both passwords, so changing either one closes every open session. Nothing is
// stored on the server.
import crypto from 'crypto';

const COOKIE = 'mesa';
const DAYS = 60;

const key = () => crypto.createHash('sha256').update(`mesa\0${process.env.MESA_PASSWORD || ''}\0${process.env.UPLOAD_PASSWORD || ''}`).digest();
const sign = (exp) => crypto.createHmac('sha256', key()).update(`mesa:${exp}`).digest('base64url');

function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function passwordOk(pass) {
  if (!pass) return false;
  const mesa = process.env.MESA_PASSWORD, eze = process.env.UPLOAD_PASSWORD;
  return (!!mesa && same(pass, mesa)) || (!!eze && same(pass, eze));
}

export function cookieFor() {
  const exp = Date.now() + DAYS * 864e5;
  return `${COOKIE}=${exp}.${sign(exp)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
export const cookieGone = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export function valid(cookieHeader) {
  const m = /(?:^|;\s*)mesa=(\d+)\.([A-Za-z0-9_-]+)/.exec(cookieHeader || '');
  if (!m) return false;
  const exp = Number(m[1]);
  return exp > Date.now() && same(m[2], sign(exp));
}
