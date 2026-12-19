import { getStore } from '@netlify/blobs';

const store = () => getStore({ name: 'cardgolf3d-friends', consistency: 'strong' });
const TW_CID = 's0ksdxmpxljqt3ij8cpxs5c0awvtpy';
const MAX_FRIENDS = 100, MAX_REQ = 50;
const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST, OPTIONS' };
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: H });
const fail = (m, s = 400) => json({ ok: false, error: m }, s);

async function identity(req) {
  const token = (req.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  try {
    const r = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: `OAuth ${token}` } });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u.user_id || u.client_id !== TW_CID) return null;
    return { id: String(u.user_id), login: String(u.login || '').toLowerCase() };
  } catch { return null; }
}

const getU = id => store().get('u_' + id, { type: 'json' });
const putU = u => store().setJSON('u_' + u.id, u);
const txt = (v, n) => String(v ?? '').replace(/[<>"'`\\]/g, '').trim().slice(0, n);
const idOk = v => (/^[A-Za-z0-9_\-]{1,40}$/.test(String(v ?? '')) ? String(v) : '');
const num = v => Math.max(0, Math.min(0xffffff, Number.parseInt(v ?? 0, 10) || 0));

function cleanProfile(p, login) {
  p = p && typeof p === 'object' ? p : {};
  const b = p.ball && typeof p.ball === 'object' ? p.ball : {};
  return { name: txt(p.name, 20) || login, ball: { id: idOk(b.id) || 'white', color: num(b.color), glow: !!b.glow, metal: !!b.metal }, club: idOk(p.club), trail: idOk(p.trail) };
}
const pub = (u, room) => ({ id: u.id, name: u.name || u.login, login: u.login, ball: u.ball, club: u.club || '', trail: u.trail || '', seen: u.seen || 0, room: room ? (u.room || '') : '' });

async function view(ids, room) {
  const us = await Promise.all(ids.map(getU));
  return us.filter(Boolean).map(u => pub(u, room));
}
async function state(me) {
  const [friends, inc, out] = await Promise.all([view(me.friends, true), view(me.inc, false), view(me.out, false)]);
  return { ok: true, me: pub(me, false), friends, inc, out };
}
const drop = (arr, id) => { const i = arr.indexOf(id); if (i >= 0) arr.splice(i, 1); };
const link = (a, b) => { for (const [x, y] of [[a, b], [b, a]]) { drop(x.inc, y.id); drop(x.out, y.id); if (!x.friends.includes(y.id)) x.friends.push(y.id); } };

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
  if (req.method !== 'POST') return fail('POST erforderlich.', 405);
  const who = await identity(req);
  if (!who) return fail('login', 401);
  let body; try { body = await req.json(); } catch { return fail('Ungültige Anfrage.'); }
  const id = who.id;
  let me = await getU(id);
  const isNew = !me;
  if (!me) me = { id, login: who.login, name: who.login, friends: [], inc: [], out: [], seen: 0, room: '', ball: { id: 'white', color: 0xffffff }, club: '', trail: '' };
  for (const k of ['friends', 'inc', 'out']) if (!Array.isArray(me[k])) me[k] = [];
  const loginChanged = me.login !== who.login; me.login = who.login;
  const action = String(body.action || '');

  if (action === 'sync') {
    if (body.profile) Object.assign(me, cleanProfile(body.profile, who.login));
    const rc = String(body.room || '').toUpperCase();
    me.room = body.showRoom !== false && /^[A-Z0-9]{4,8}$/.test(rc) ? rc : '';
    me.seen = Date.now();
    await putU(me);
    if (isNew || loginChanged) await store().set('l_' + who.login, id);
    return json(await state(me));
  }

  const other = async (oid) => { oid = String(oid || ''); if (!/^\d{1,20}$/.test(oid) || oid === id) return null; return getU(oid); };

  if (action === 'request') {
    const login = String(body.login || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '').slice(0, 30);
    if (!login) return fail('notfound', 404);
    const lid = await store().get('l_' + login);
    if (!lid) return fail('notfound', 404);
    if (lid === id) return fail('self');
    const them = await getU(lid);
    if (!them) return fail('notfound', 404);
    for (const k of ['friends', 'inc', 'out']) if (!Array.isArray(them[k])) them[k] = [];
    if (me.friends.includes(lid)) return fail('already');
    let result = 'sent';
    if (me.inc.includes(lid)) { link(me, them); result = 'friends'; }
    else if (!me.out.includes(lid)) {
      if (me.out.length >= MAX_REQ || them.inc.length >= MAX_REQ) return fail('limit');
      me.out.push(lid); them.inc.push(id);
    }
    if (me.friends.length > MAX_FRIENDS || them.friends.length > MAX_FRIENDS) return fail('limit');
    await Promise.all([putU(me), putU(them)]);
    return json({ ...(await state(me)), result });
  }

  const them = await other(body.id);
  if (!them) return fail('notfound', 404);
  for (const k of ['friends', 'inc', 'out']) if (!Array.isArray(them[k])) them[k] = [];

  if (action === 'accept') {
    if (!me.inc.includes(them.id)) return fail('notfound', 404);
    if (me.friends.length >= MAX_FRIENDS || them.friends.length >= MAX_FRIENDS) return fail('limit');
    link(me, them);
  } else if (action === 'decline') { drop(me.inc, them.id); drop(them.out, id); }
  else if (action === 'cancel') { drop(me.out, them.id); drop(them.inc, id); }
  else if (action === 'remove') { drop(me.friends, them.id); drop(them.friends, id); }
  else return fail('Unbekannte Aktion.');
  await Promise.all([putU(me), putU(them)]);
  return json(await state(me));
};
