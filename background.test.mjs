// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';

let data = {};
let page;
let onMessage;
const event = { addListener() {} };
globalThis.chrome = {
  storage: { local: {
    get: async () => structuredClone(data),
    set: async (v) => { Object.assign(data, structuredClone(v)); },
    remove: async (k) => { for (const key of [k].flat()) delete data[key]; },
    setAccessLevel() {},
  } },
  runtime: { getURL: (p) => `chrome-extension://x/${p}`, onMessage: { addListener: (f) => { onMessage = f; } }, onStartup: event },
  tabs: { sendMessage: async () => page },
  identity: {
    getRedirectURL: () => 'https://x.chromiumapp.org/',
    launchWebAuthFlow: async ({ url }) => {
      if (refusal) throw new Error('Authorization page could not be loaded.');
      return `https://x.chromiumapp.org/?code=c&state=${new URL(url).searchParams.get('state')}`;
    },
  },
};
const { pick, change } = await import('./extension/background.js');

const message = (msg, sender = { url: 'chrome-extension://x/popup.html' }) => new Promise((done) => { onMessage(msg, sender, done); });
const watch = (p) => { page = p; return message({ type: 'watched' }, { tab: { id: 1 } }); };
const clover = { show: 'clover', title: 'Black Clover Season 2', jp: 'Black Clover 2nd Season', episode: 13 };
const results = [
  { id: 1, title: 'Black Clover' },
  { id: 2, title: 'Black Clover 2nd Season', alternative_titles: { en: 'Black Clover Season 2', synonyms: [] } },
];

// A tiny MyAnimeList: the token "old" has expired.
let patches;
let online;
let refusal;
let mine;
function reset(state = {}) {
  data = { clientId: 'id', ...state };
  patches = [];
  online = true;
  refusal = undefined;
  mine = undefined;
}
globalThis.fetch = async (url, { method, body, headers } = {}) => {
  if (!online) throw new Error('offline');
  if (url.includes('/authorize?')) return Response.json(refusal, { status: 401 });
  if (url.endsWith('/token')) return Response.json({ access_token: 'new', refresh_token: 'r2' });
  if (headers.Authorization !== 'Bearer new') return new Response('', { status: 401 });
  if (method === 'PATCH') { patches.push([url, String(body)]); return Response.json({}); }
  if (url.includes('/anime?')) return Response.json({ data: results.map((node) => ({ node })) });
  return Response.json({ id: 2, title: 'Black Clover 2nd Season', num_episodes: 24, my_list_status: mine });
};
const sent = [['https://api.myanimelist.net/v2/anime/2/my_list_status', 'status=watching&num_watched_episodes=13']];

test('pick only accepts a certain match', () => {
  assert.equal(pick(clover, results).id, 2);
  assert.equal(pick({ title: 'Black Clover Season 2' }, results).id, 2);
  assert.equal(pick({ title: 'Black Clover Movie' }, results), undefined);
});

test('change only moves forward', () => {
  const at = (status, n) => ({ num_episodes: 12, my_list_status: { status, num_episodes_watched: n } });
  assert.equal(change(5, at('watching', 5)), undefined);
  assert.equal(change(5, at('completed', 12)), undefined);
  assert.deepEqual(change(6, at('on_hold', 5)), { status: 'watching', num_watched_episodes: 6 });
  assert.deepEqual(change(12, { num_episodes: 12 }), { status: 'completed', num_watched_episodes: 12 });
  assert.equal(change(12, { num_episodes: 0 }).status, 'watching');
});

test('logged out: saved here, then sent after login', async () => {
  reset();
  await watch(clover);
  assert.equal(data.pending.clover.episode, 13);
  await message({ type: 'login' });
  assert.deepEqual(patches, sent);
  assert.deepEqual(data.pending, {});
});

test('logged in: sent at once, renewing an expired token', async () => {
  reset({ auth: { access: 'old', refresh: 'r1' } });
  await watch(clover);
  assert.deepEqual(patches, sent);
  assert.deepEqual(data.auth, { access: 'new', refresh: 'r2' });
});

test('offline: kept with the login, then sent', async () => {
  reset({ auth: { access: 'new', refresh: 'r' } });
  online = false;
  await watch(clover);
  assert.equal(data.pending.clover.error, 'offline');
  assert.ok(data.auth);
  online = true;
  await message({ type: 'sync' });
  assert.deepEqual(patches, sent);
});

test('unclear show: asks, then remembers the answer', async () => {
  reset({ auth: { access: 'new', refresh: 'r' } });
  await watch({ ...clover, title: 'BC', jp: undefined });
  assert.equal(data.pending.clover.choices.length, 2);
  assert.deepEqual(patches, []);
  await message({ type: 'choose', show: 'clover', id: 2 });
  assert.deepEqual(patches, sent);
  assert.equal(data.ids.clover, 2);
});

test('login works when the popup is open in a tab', async () => {
  reset();
  await message({ type: 'login' }, { url: 'chrome-extension://x/popup.html', tab: { id: 5 } });
  assert.ok(data.auth);
});

test('refused login says why', async () => {
  reset();
  refusal = { error: 'invalid_client', message: 'Client authentication failed' };
  await message({ type: 'login' });
  assert.match(data.login.error, /does not recognise this Client ID/);
  refusal = { error: 'invalid_request', message: 'Bad redirect' };
  await message({ type: 'login' });
  assert.match(data.login.error, /Bad redirect.*App Redirect URL/);
});

test('ignores specials and pages without an episode', async () => {
  reset();
  await watch({ ...clover, episode: 12.5 });
  await watch({ ...clover, episode: NaN });
  assert.equal(data.pending, undefined);
});
