// A door to a private part of the site (first the restaurant project's, `mesa`; then Eze's house, `casa`). The site's
// /entrada/ page posts the password; a right one gets a signed cookie named after the door (60 days, HttpOnly). nginx
// asks `check` before serving what's behind it (auth_request) and sends anyone without the cookie to /entrada/.
//
// Each door has its own password in .env (`envClave`); Eze's UPLOAD_PASSWORD opens every door. The cookie carries its
// expiry signed with a key made from the door's name and both passwords, so changing either closes every open session
// of that door, and one door's cookie never opens another. Nothing is stored on the server.
import crypto from 'crypto';

const DAYS = 60;

function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function puerta(nombre, envClave) {
  const key = () => crypto.createHash('sha256').update(`${nombre}\0${process.env[envClave] || ''}\0${process.env.UPLOAD_PASSWORD || ''}`).digest();
  const sign = (exp) => crypto.createHmac('sha256', key()).update(`${nombre}:${exp}`).digest('base64url');
  const re = new RegExp(`(?:^|;\\s*)${nombre}=(\\d+)\\.([A-Za-z0-9_-]+)`);
  return {
    passwordOk(pass) {
      if (!pass) return false;
      const propia = process.env[envClave], eze = process.env.UPLOAD_PASSWORD;
      return (!!propia && same(pass, propia)) || (!!eze && same(pass, eze));
    },
    cookieFor() {
      const exp = Date.now() + DAYS * 864e5;
      return `${nombre}=${exp}.${sign(exp)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
    },
    cookieGone: () => `${nombre}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
    valid(cookieHeader) {
      const m = re.exec(cookieHeader || '');
      if (!m) return false;
      const exp = Number(m[1]);
      return exp > Date.now() && same(m[2], sign(exp));
    },
  };
}
