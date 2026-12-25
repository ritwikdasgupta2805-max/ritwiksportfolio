// LOCAL TESTING ONLY – a tiny stand-in for the parts of Supabase the Studio app uses
// (password login, /rest/v1/rpc, /storage/v1), running on a plain local Postgres that has
// dev/supabase-stub.sql + supabase/schema.sql loaded. It also serves the website files.
//
//   cd studio/dev && npm install && node devserver.mjs
//   open http://localhost:8787/studio/?dev=1
//
// Env: PORT (8787), DATABASE_URL (postgres://postgres@localhost:54322/studio_test?host=/tmp)

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../..');
const FILES = process.env.STORAGE_DIR || path.join(here, '.storage');
const PORT = +(process.env.PORT || 8787);
const SECRET = 'local-dev-secret';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres@/studio_test?host=/tmp&port=54322' });
pool.on('error', (e) => console.error('pg pool:', e.message));
const refreshTokens = new Map();

const b64u = (b) => Buffer.from(b).toString('base64url');
function signJwt(payload) {
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function verifyJwt(token) {
  const [h, b, s] = String(token || '').split('.');
  if (!s) return null;
  const good = crypto.createHmac('sha256', SECRET).update(`${h}.${b}`).digest('base64url');
  if (good !== s) return null;
  const p = JSON.parse(Buffer.from(b, 'base64url').toString());
  return p.exp * 1000 > Date.now() ? p : null;
}
function session(user) {
  const now = Math.floor(Date.now() / 1000);
  const expires_in = +(process.env.TOKEN_TTL || 3600);
  const refresh = crypto.randomBytes(16).toString('hex');
  refreshTokens.set(refresh, user);
  return {
    access_token: signJwt({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + expires_in }),
    token_type: 'bearer', expires_in, expires_at: now + expires_in, refresh_token: refresh,
    user: { id: user.id, email: user.email, aud: 'authenticated', role: 'authenticated' },
  };
}

function send(res, status, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body);
  res.writeHead(status, {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,PATCH,OPTIONS',
    ...(isBuf || body == null ? {} : { 'content-type': 'application/json' }),
    ...headers,
  });
  res.end(body == null ? undefined : isBuf ? body : JSON.stringify(body));
}
const readBody = (req) => new Promise((ok, fail) => {
  const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => ok(Buffer.concat(chunks))); req.on('error', fail);
});

// Runs fn(client) as the caller's Postgres role with the JWT claims set, like PostgREST.
async function asCaller(req, fn) {
  const auth = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const claims = verifyJwt(auth);
  if (auth && !claims && auth.split('.').length === 3) {
    const e = new Error('JWT expired'); e.status = 401; e.code = 'PGRST301'; throw e;
  }
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(`set local role ${claims?.role === 'service_role' ? 'service_role' : claims ? 'authenticated' : 'anon'}`);
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims || { role: 'anon' })]);
    const out = await fn(client, claims);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally { client.release(); }
}
function pgError(res, e) {
  const status = e.status || (e.code === '42501' ? (e.message.includes('permission denied') ? 401 : 403) : e.code === 'P0002' ? 404 : 400);
  send(res, status, { code: e.code, message: e.message, details: e.detail || null, hint: e.hint || null });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

if (process.argv.includes('--print-service-key')) { console.log(signJwt({ role: 'service_role', iat: 0, exp: 4102444800 })); process.exit(0); }
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = decodeURIComponent(url.pathname);
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (process.env.DELAY) await new Promise((r) => setTimeout(r, +process.env.DELAY));
  try {
    // ------------------------------------------------------------- auth
    if (p === '/auth/v1/token' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString() || '{}');
      if (url.searchParams.get('grant_type') === 'password') {
        const { rows } = await pool.query(
          'select id, email from auth.users where lower(email) = lower($1) and encrypted_password = crypt($2, encrypted_password)',
          [body.email || '', body.password || '']);
        if (!rows[0]) return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        return send(res, 200, session(rows[0]));
      }
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        const user = refreshTokens.get(body.refresh_token);
        if (!user) return send(res, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
        refreshTokens.delete(body.refresh_token);
        return send(res, 200, session(user));
      }
    }
    if (p === '/auth/v1/logout') return send(res, 204, null);
    if (p === '/auth/v1/recover' && req.method === 'POST') {   // no email here: the link is printed instead
      const body = JSON.parse((await readBody(req)).toString() || '{}');
      if (/@outside\.test$/.test(body.email)) return send(res, 400, { code: 400, error_code: 'email_address_not_authorized', msg: 'Email address not authorized' });
      const { rows } = await pool.query('select id, email from auth.users where lower(email) = lower($1)', [body.email || '']);
      if (rows[0]) console.log('RESET ' + (url.searchParams.get('redirect_to') || '') + '#access_token=' + session(rows[0]).access_token + '&type=recovery');
      return send(res, 200, {});
    }
    if (p === '/auth/v1/user') {
      const c = verifyJwt((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
      if (c && req.method === 'PUT') {
        const body = JSON.parse((await readBody(req)).toString() || '{}');
        const { rows } = await pool.query('select encrypted_password = crypt($2, encrypted_password) as same from auth.users where id = $1', [c.sub, body.password]);
        if (rows[0]?.same) return send(res, 422, { code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' });
        await pool.query("update auth.users set encrypted_password = crypt($2, gen_salt('bf')) where id = $1", [c.sub, body.password]);
      }
      return c ? send(res, 200, { id: c.sub, email: c.email }) : send(res, 401, { msg: 'invalid JWT' });
    }

    // ------------------------------------------------------------- rpc
    const rpc = p.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
    if (rpc && req.method === 'POST') {
      if (!req.headers.apikey) return send(res, 401, { message: 'No API key found in request' });
      const args = JSON.parse((await readBody(req)).toString() || '{}');
      const keys = Object.keys(args);
      if (keys.some((k) => !/^[a-z_]+$/.test(k))) return send(res, 400, { message: 'bad argument name' });
      const call = `public.${rpc[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})`;
      // arrays of plain values go in as Postgres arrays (as PostgREST does for array parameters); objects as JSON
      const vals = keys.map((k) => Array.isArray(args[k]) && args[k].length && args[k].every((x) => x === null || typeof x !== 'object') ? args[k]
        : (args[k] !== null && typeof args[k] === 'object') ? JSON.stringify(args[k]) : args[k]);
      const out = await asCaller(req, (c) => c.query(`select to_json(${call}) as r`, vals));
      return send(res, 200, out.rows[0].r);
    }

    // ------------------------------------------------------------- storage
    const signOne = (bucket, name) => {
      const token = crypto.createHmac('sha256', SECRET).update(`${bucket}/${name}`).digest('base64url');
      return `/object/sign/${bucket}/${name}?token=${token}`;
    };
    let m;
    if ((m = p.match(/^\/storage\/v1\/object\/sign\/([^/]+)$/)) && req.method === 'POST') {
      const { paths = [] } = JSON.parse((await readBody(req)).toString() || '{}');
      const out = await asCaller(req, async (c) => {
        const { rows } = await c.query('select name from storage.objects where bucket_id = $1 and name = any($2)', [m[1], paths]);
        const ok = new Set(rows.map((r) => r.name));
        return paths.map((n) => ok.has(n) ? { path: n, signedURL: signOne(m[1], n), error: null } : { path: n, signedURL: null, error: 'Either the object does not exist or you do not have access to it' });
      });
      return send(res, 200, out);
    }
    if ((m = p.match(/^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/)) && req.method === 'GET') {
      const want = signOne(m[1], m[2]).split('token=')[1];
      if (url.searchParams.get('token') !== want) return send(res, 400, { error: 'InvalidSignature' });
      const file = path.join(FILES, m[1], m[2]);
      if (!fs.existsSync(file)) return send(res, 404, { error: 'not_found' });
      const meta = JSON.parse(fs.readFileSync(file + '.meta', 'utf8'));
      return send(res, 200, fs.readFileSync(file), { 'content-type': meta.type, 'cache-control': 'max-age=3600' });
    }
    // service key downloads, like Supabase's GET /storage/v1/object/<bucket>/<path> (used by the backup job)
    if ((m = p.match(/^\/storage\/v1\/object\/(?!sign\/)([^/]+)\/(.+)$/)) && req.method === 'GET') {
      const claims = verifyJwt((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
      if (claims?.role !== 'service_role') return send(res, 400, { error: 'not_found' });
      const file = path.join(FILES, m[1], m[2]);
      if (!fs.existsSync(file)) return send(res, 404, { error: 'not_found' });
      return send(res, 200, fs.readFileSync(file), { 'content-type': JSON.parse(fs.readFileSync(file + '.meta', 'utf8')).type });
    }
    if ((m = p.match(/^\/storage\/v1\/object\/([^/]+)\/(.+)$/)) && (req.method === 'POST' || req.method === 'PUT')) {
      const data = await readBody(req);
      const [bucket, name] = [m[1], m[2]];
      if (name.includes('..')) return send(res, 400, { error: 'bad path' });
      const row = await asCaller(req, async (c) => {
        const r = await c.query('insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, $3, $4) returning id',
          [bucket, name, null, JSON.stringify({ size: data.length, mimetype: req.headers['content-type'] })]);
        return r.rows[0];
      });
      const file = path.join(FILES, bucket, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
      fs.writeFileSync(file + '.meta', JSON.stringify({ type: req.headers['content-type'] }));
      return send(res, 200, { Key: `${bucket}/${name}`, Id: row.id });
    }
    if ((m = p.match(/^\/storage\/v1\/object\/([^/]+)$/)) && req.method === 'DELETE') {
      const { prefixes = [] } = JSON.parse((await readBody(req)).toString() || '{}');
      const out = await asCaller(req, async (c) => {
        const r = await c.query('delete from storage.objects where bucket_id = $1 and name = any($2) returning name', [m[1], prefixes]);
        return r.rows;
      });
      for (const r of out) { const f = path.join(FILES, m[1], r.name); fs.rmSync(f, { force: true }); fs.rmSync(f + '.meta', { force: true }); }
      return send(res, 200, out.map((r) => ({ name: r.name })));
    }

    // ------------------------------------------------------------- static site
    if (req.method === 'GET' || req.method === 'HEAD') {
      let file = path.join(ROOT, p);
      if (!file.startsWith(ROOT)) return send(res, 403, { error: 'forbidden' });
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) return send(res, 404, Buffer.from('Not found'), { 'content-type': 'text/plain' });
      return send(res, 200, fs.readFileSync(file), { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    }
    send(res, 404, { message: 'not found' });
  } catch (e) {
    if (e.code || e.status) return pgError(res, e);
    console.error(e);
    send(res, 500, { message: String(e.message || e) });
  }
});
server.listen(PORT, () => console.log(`Studio dev server: http://localhost:${PORT}/studio/?dev=1`));
