import { getStore } from '@netlify/blobs';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

const profiles = getStore({ name: 'schach-ranked-profiles', consistency: 'strong' });
const results = getStore({ name: 'schach-ranked-results', consistency: 'strong' });
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const hash = (value) => createHash('sha256').update(value).digest('hex');
const cleanName = (value) => String(value || '').trim().replace(/[^\p{L}\p{N}_ -]/gu, '').slice(0, 20);

async function getAccount(id, token) {
  if (!/^[a-f0-9]{24}$/.test(id || '') || typeof token !== 'string' || token.length < 32) return null;
  const account = await profiles.get(`account:${id}`, { type: 'json' });
  if (!account?.tokenHash) return null;
  const expected = Buffer.from(account.tokenHash, 'hex');
  const provided = Buffer.from(hash(token), 'hex');
  return expected.length === provided.length && timingSafeEqual(expected, provided) ? account : null;
}

export default async (req) => {
  try {
    if (req.method === 'GET') {
      const url = new URL(req.url);
      if (url.searchParams.get('action') !== 'leaderboard') return json({ error: 'Unbekannte Anfrage' }, 400);
      const listed = await profiles.list({ prefix: 'account:' });
      const rows = await Promise.all(listed.blobs.map(({ key }) => profiles.get(key, { type: 'json' })));
      const leaderboard = rows.filter(Boolean).map(({ id, name, elo, wins, losses, draws, games }) => ({ id, name, elo, wins, losses, draws, games }))
        .sort((a, b) => b.elo - a.elo || a.name.localeCompare(b.name)).slice(0, 100);
      return json({ leaderboard });
    }
    if (req.method !== 'POST') return json({ error: 'Methode nicht erlaubt' }, 405);
    const body = await req.json();
    if (body.action === 'register') {
      const name = cleanName(body.name);
      if (name.length < 2) return json({ error: 'Name muss mindestens 2 Zeichen haben.' }, 400);
      const id = randomBytes(12).toString('hex');
      const token = randomBytes(32).toString('hex');
      const account = { id, name, elo: 800, wins: 0, losses: 0, draws: 0, games: 0, tokenHash: hash(token), createdAt: Date.now() };
      await profiles.setJSON(`account:${id}`, account, { onlyIfNew: true });
      return json({ profile: { id, name, elo: 800, wins: 0, losses: 0, draws: 0, games: 0 }, token }, 201);
    }
    const account = await getAccount(body.id, body.token);
    if (!account) return json({ error: 'Profil-Anmeldung ungültig. Bitte neu anmelden.' }, 401);
    if (body.action === 'profile') {
      if (body.name !== undefined) {
        const name = cleanName(body.name);
        if (name.length < 2) return json({ error: 'Name muss mindestens 2 Zeichen haben.' }, 400);
        account.name = name;
        await profiles.setJSON(`account:${account.id}`, account);
      }
      return json({ profile: publicProfile(account) });
    }
    if (body.action === 'result') {
      const { matchId, outcome } = body;
      if (!/^[a-f0-9]{24}$/.test(matchId || '') || !['win', 'loss', 'draw'].includes(outcome)) return json({ error: 'Ungültiges Spielergebnis.' }, 400);
      const resultKey = `result:${account.id}:${matchId}`;
      if (await results.get(resultKey)) return json({ profile: publicProfile(account), duplicate: true });
      const opponentElo = Math.max(100, Math.min(4000, Number(body.opponentElo) || 800));
      const expected = 1 / (1 + 10 ** ((opponentElo - account.elo) / 400));
      const score = outcome === 'win' ? 1 : outcome === 'loss' ? 0 : 0.5;
      const delta = Math.round(32 * (score - expected));
      account.elo = Math.max(100, account.elo + delta);
      account[outcome === 'win' ? 'wins' : outcome === 'loss' ? 'losses' : 'draws']++;
      account.games++;
      await profiles.setJSON(`account:${account.id}`, account);
      await results.setJSON(resultKey, { id: account.id, matchId, outcome, delta, at: Date.now() });
      return json({ profile: publicProfile(account), delta });
    }
    return json({ error: 'Unbekannte Anfrage' }, 400);
  } catch (error) {
    console.error('Ranked function error:', error);
    return json({ error: 'Ranked-Dienst gerade nicht verfügbar.' }, 500);
  }
};

function publicProfile({ id, name, elo, wins, losses, draws, games }) { return { id, name, elo, wins, losses, draws, games }; }
