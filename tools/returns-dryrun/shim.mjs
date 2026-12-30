// سيرفر محلي بيقلّد REST والـStorage بتوع Supabase فوق returns_dry — عشان الـEdge Function والصفحة يتجربوا
// من أولهم لآخرهم من غير ما نلمس الحي. للتجربة بس. الاستخدام: node shim.mjs <port>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const pg = createRequire(process.env.NODE_PKGS || import.meta.url)('pg');
const PORT = Number(process.argv[2] || 5599), KEY = process.env.SHIM_KEY || 'local-service-key';
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'shim-'));
const pool = new pg.Pool({ database: 'returns_dry' });
const tokens = new Map();
const LIM = { size: 52428800, mimes: ['image/jpeg', 'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'] };
const read = (q) => new Promise((r) => { const c = []; q.on('data', (x) => c.push(x)); q.on('end', () => r(Buffer.concat(c))); });
const svc = (q) => q.headers.authorization === 'Bearer ' + KEY;
http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'); const p = decodeURIComponent(u.pathname);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const out = (c, b, h) => { s.writeHead(c, { ...cors, 'content-type': 'application/json', ...h }); s.end(Buffer.isBuffer(b) ? b : JSON.stringify(b)); };
  try {
    if (q.method === 'OPTIONS') return out(200, {});
    const body = await read(q);
    let m;
    if (p === '/__q') {      // supabase-js المتقلّد (ef-supabase-stub.ts) — اسم الجدول والأعمدة بيتفحصوا والقيم parameters
      if (!svc(q)) return out(401, { message: 'no' });
      const b = JSON.parse(body.toString()), id = (x) => { if (!/^[a-z_][a-z0-9_]*$/.test(x)) throw new Error('bad ident ' + x); return x; };
      const pr = [], P = (v) => { pr.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v); return '$' + pr.length; };
      const c = await pool.connect();
      try {
        await c.query('begin'); await c.query('set local role service_role');
        if (b.op === 'rpc') {
          const k = Object.keys(b.a), set = (await c.query('select proretset r from pg_proc where proname=$1', [b.f])).rows[0]?.r;
          const r = await c.query(`select ${set ? '*' : 'x as r'} from public.${id(b.f)}(${k.map((x) => id(x) + ' => ' + P(b.a[x])).join(', ')}) x`, pr);
          await c.query('commit'); return out(200, { data: set ? r.rows : r.rows[0]?.r ?? null, error: null });
        }
        const cols = b.cols === '*' ? '*' : b.cols.split(',').map((x) => id(x.trim())).join(',');
        let sql; const wh = () => b.w.length ? ' where ' + b.w.map(([k, o, v]) => v === null ? `${id(k)} is null` : `${id(k)} = ${P(v)}`).join(' and ') : '';
        if (b.op === 'select') sql = b.count ? `select count(*)::int n from ${id(b.t)}${wh()}` : `select ${cols} from ${id(b.t)}${wh()}${b.limit ? ' limit ' + Number(b.limit) : ''}`;
        else if (b.op === 'update') { const k = Object.keys(b.v); sql = `update ${id(b.t)} set ${k.map((x) => id(x) + '=' + P(b.v[x])).join(',')}`; if (!b.w.length) throw new Error('update من غير where'); sql += wh() + ` returning ${cols}`; }
        else { const k = Object.keys(b.v); sql = `insert into ${id(b.t)} (${k.map(id).join(',')}) values (${k.map((x) => P(b.v[x])).join(',')})`; if (b.op === 'upsert') sql += ` on conflict (${b.on.split(',').map((x) => id(x.trim())).join(',')}) do update set ${k.map((x) => `${id(x)}=excluded.${id(x)}`).join(',')}`; }
        const r = await c.query(sql, pr); await c.query('commit');
        return out(200, { data: b.count ? null : b.one ? r.rows[0] ?? null : r.rows, count: b.count ? r.rows[0].n : null, error: null });
      } catch (e) { await c.query('rollback'); return out(400, { message: e.message }); } finally { c.release(); }
    }
    if ((m = p.match(/^\/rest\/v1\/rpc\/(\w+)$/))) {
      if (!svc(q)) return out(401, { message: 'no' });
      const a = JSON.parse(body.toString() || '{}'), k = Object.keys(a);
      const c = await pool.connect();
      try {
        await c.query('begin'); await c.query('set local role service_role');
        const r = await c.query(`select public.${m[1]}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, k.map((x) => a[x] && typeof a[x] === 'object' && !(x === 'p_done') ? JSON.stringify(a[x]) : a[x]));
        await c.query('commit'); return out(200, r.rows[0].r);
      } catch (e) { await c.query('rollback'); return out(400, { message: e.message }); } finally { c.release(); }
    }
    if ((m = p.match(/^\/storage\/v1\/object\/upload\/sign\/(return-media)\/(.+)$/))) {
      if (q.method === 'POST') { if (!svc(q)) return out(401, {}); const t = crypto.randomUUID(); tokens.set(t, m[2]); return out(200, { url: `/object/upload/sign/${m[1]}/${m[2]}?token=${t}` }); }
      if (q.method === 'PUT') {
        if (tokens.get(u.searchParams.get('token')) !== m[2]) return out(400, { error: 'InvalidJWT' });
        const mime = (q.headers['content-type'] || '').split(';')[0];
        if (body.length > LIM.size) return out(413, { error: 'Payload too large' });
        if (!LIM.mimes.includes(mime)) return out(415, { error: 'invalid_mime_type' });
        const r = await pool.query(`insert into storage.objects (bucket_id, name, metadata) values ('return-media', $1, $2) on conflict do nothing`, [m[2], JSON.stringify({ size: body.length, mimetype: mime })]);
        if (!r.rowCount) return out(409, { error: 'Duplicate' });
        const f = path.join(DIR, m[2].replaceAll('/', '_')); fs.writeFileSync(f, body); return out(200, { Key: m[2] });
      }
    }
    if ((m = p.match(/^\/storage\/v1\/object\/authenticated\/return-media\/(.+)$/))) {
      if (!svc(q)) return out(401, {});
      const f = path.join(DIR, m[1].replaceAll('/', '_')); if (!fs.existsSync(f)) return out(400, { error: 'not_found' });
      const b = fs.readFileSync(f), r = /bytes=(\d+)-(\d+)/.exec(q.headers.range || '');
      return r ? out(206, b.subarray(+r[1], +r[2] + 1), { 'content-type': 'application/octet-stream' }) : out(200, b);
    }
    if (p === '/storage/v1/object/return-media' && q.method === 'DELETE') {
      if (!svc(q)) return out(401, {});
      const { prefixes } = JSON.parse(body.toString()); await pool.query(`delete from storage.objects where name = any($1)`, [prefixes]); return out(200, prefixes);
    }
    out(404, { error: 'nope ' + p });
  } catch (e) { out(500, { error: String(e) }); }
}).listen(PORT, '127.0.0.1', () => console.log('shim on', PORT));
