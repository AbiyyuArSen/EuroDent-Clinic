import { Clinic, ensure, allow, today } from '../backend/clinic.mjs';
import { randomBytes, createHash } from 'node:crypto';

const hash = s => createHash('sha256').update(s).digest('hex');

let db;
function getDb() {
  if (!db) db = new Clinic(process.env.TURSO_URL, process.env.TURSO_TOKEN);
  return db;
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");

  const json = (value, code = 200) => {
    res.status(code).json(value);
  };

  try {
    const db = getDb();
    await db.ready();

    const p = req.url.replace(/\?.*$/, '');
    const q = req.query || {};
    const post = req.method === 'POST';

    ensure(post || req.method === 'GET', 'Metode tidak didukung.', '', 405);

    let body = {};
    if (post) {
      ensure(
        req.headers['content-type']?.split(';')[0] === 'application/json' && req.headers['x-eurodent'] === '1',
        'Gunakan klien EuroDent.', '', 403
      );
      body = req.body;
      ensure(body && typeof body === 'object' && !Array.isArray(body), 'Periksa format data.');
    }

    const sessionKey = 'ed_session';
    const token = req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(sessionKey + '='))?.slice(sessionKey.length + 1) || '';
    const u = await db.session(token);
    const session = async (user) => ({ user: user || null, today: today(), clinic: await db.clinic() });
    const cookie = (value, age) => res.setHeader('Set-Cookie', `${sessionKey}=${value}; Path=/; HttpOnly; SameSite=None; Secure; Max-Age=${age}`);

    if (!post && p === '/api/session') return json(await session(u));
    if (post && p === '/api/login') {
      const login = await db.login(body);
      await db.logout(token);
      cookie(login.token, 28800);
      return json(await session(login.user));
    }
    if (post && p === '/api/logout') { await db.logout(token); cookie('', 0); return json({ ok: true }); }

    allow(u);

    const route = p.match(/^\/api\/([a-z]+)(?:\/([1-9]\d{0,9}))?(?:\/([a-z]+))?$/);
    ensure(route, 'Tidak ditemukan.', '', 404);
    const id = Number(route[2] || 0), key = route[1] + (id ? '/:id' : '') + (route[3] ? '/' + route[3] : '');

    const reads = {
      dashboard: () => db.dashboard(u),
      patients: () => db.people(u),
      'patients/:id': () => db.history(u, id),
      transactions: () => db.search(u, q),
      'transactions/:id': () => db.detail(u, id),
      report: () => db.report(u, q),
      users: () => db.users(u),
      audit: () => db.logs(u, q)
    };
    const writes = {
      patients: () => db.addPerson(u, body),
      transactions: () => db.newInvoice(u, body),
      'transactions/:id/pay': () => db.pay(u, id, body),
      'transactions/:id/cancel': () => db.cancel(u, id, body),
      users: () => db.saveUser(u, body),
      'users/:id': () => db.saveUser(u, body, id),
      clinic: () => db.editClinic(u, body)
    };

    const handlers = post ? writes : reads;
    ensure(Object.hasOwn(handlers, key), 'Tidak ditemukan.', '', 404);

    return json(post
      ? await db.once(u.id, req.headers['idempotency-key'], p, body, handlers[key])
      : await handlers[key]()
    );

  } catch (err) {
    if (!err.public) console.error(err);
    json(
      { error: err.public ? err.message : 'Permintaan gagal. Silakan coba kembali.', field: err.field },
      err.public ? err.code : 500
    );
  }
}
