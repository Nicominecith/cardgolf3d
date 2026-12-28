import { getStore } from '@netlify/blobs';
const TW_CID = 's0ksdxmpxljqt3ij8cpxs5c0awvtpy';
const store = (name) => getStore({ name, consistency: 'strong' });
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const pub = ({ id, name, elo, wins, losses, draws, games }) => ({ id, name, elo, wins, losses, draws, games });

async function twitchUser(req) {
  const token = (req.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  const r = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: `OAuth ${token}` } });
  if (!r.ok) return null;
  const u = await r.json();
  return u.user_id && u.client_id === TW_CID ? { id: String(u.user_id), name: String(u.login).slice(0, 25) } : null;
}

export default async (req) => {
  try {
    const profiles = store('schach-twitch-profiles');
    if (req.method === 'GET') {
      const { blobs } = await profiles.list();
      const rows = await Promise.all(blobs.map(({ key }) => profiles.get(key, { type: 'json' })));
      return json({ leaderboard: rows.filter(Boolean).map(pub).sort((a, b) => b.elo - a.elo).slice(0, 100) });
    }
    if (req.method !== 'POST') return json({ error: 'Methode nicht erlaubt' }, 405);
    const user = await twitchUser(req);
    if (!user) return json({ error: 'Bitte mit Twitch anmelden.' }, 401);
    const body = await req.json();
    const account = (await profiles.get(user.id, { type: 'json' })) || { elo: 800, wins: 0, losses: 0, draws: 0, games: 0 };
    Object.assign(account, user);
    let delta;
    if (body.action === 'result') {
      const { matchId, outcome } = body;
      if (!/^[a-f0-9]{24}$/.test(matchId || '') || !['win', 'loss', 'draw'].includes(outcome)) return json({ error: 'Ungültiges Spielergebnis.' }, 400);
      const results = store('schach-twitch-results');
      const key = `${user.id}-${matchId}`;
      if (await results.get(key)) return json({ profile: pub(account), duplicate: true });
      const opp = Math.max(100, Math.min(4000, Number(body.opponentElo) || 800));
      const score = outcome === 'win' ? 1 : outcome === 'loss' ? 0 : 0.5;
      delta = Math.round(32 * (score - 1 / (1 + 10 ** ((opp - account.elo) / 400))));
      account.elo = Math.max(100, account.elo + delta);
      account[{ win: 'wins', loss: 'losses', draw: 'draws' }[outcome]]++;
      account.games++;
      await results.setJSON(key, { outcome, delta, at: Date.now() });
    }
    await profiles.setJSON(user.id, account);
    return json({ profile: pub(account), delta });
  } catch (error) {
    console.error('Ranked function error:', error);
    return json({ error: 'Ranked-Dienst gerade nicht verfügbar.' }, 500);
  }
};
