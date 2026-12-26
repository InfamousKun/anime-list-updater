const API = 'https://api.myanimelist.net/v2';
const OAUTH = 'https://myanimelist.net/v1/oauth2';
const store = chrome.storage.local;

const normal = (s) => (s ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// The search result that is certainly this show, or undefined when it is a guess.
export function pick(item, results) {
  const wanted = [item.jp, item.title].map(normal).filter(Boolean);
  const main = results.filter((a) => normal(a.title) === wanted[0]);
  if (main.length === 1) return main[0];
  const any = results.filter((a) => {
    const { en, ja, synonyms = [] } = a.alternative_titles ?? {};
    return [a.title, en, ja, ...synonyms].some((name) => name && wanted.includes(normal(name)));
  });
  return any.length === 1 ? any[0] : undefined;
}

// What to change on the list. Never lowers a count or touches a completed show.
export function change(episode, { num_episodes: total, my_list_status: mine }) {
  if (mine?.is_rewatching || mine?.status === 'completed' || mine?.num_episodes_watched >= episode) return;
  return { status: episode === total ? 'completed' : 'watching', num_watched_episodes: episode };
}

// Storage changes run one at a time so that two tabs cannot overwrite each other.
let last = Promise.resolve();
const queued = (job) => (last = last.then(job, job));

class LoggedOut extends Error {}

async function requestToken(params) {
  const { clientId } = await store.get('clientId');
  const res = await fetch(`${OAUTH}/token`, {
    method: 'POST',
    body: new URLSearchParams({ client_id: clientId, ...params }),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 400 || res.status === 401) throw new LoggedOut();
  if (!res.ok) throw new Error(`MyAnimeList answered ${res.status}`);
  const { access_token: access, refresh_token: refresh } = await res.json();
  await store.set({ auth: { access, refresh } });
  return access;
}

async function api(path, options) {
  const { auth } = await store.get('auth');
  if (!auth) throw new LoggedOut();
  const call = (token) => fetch(API + path, {
    ...options, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000),
  });
  let res = await call(auth.access);
  if (res.status === 401) {
    res = await call(await requestToken({ grant_type: 'refresh_token', refresh_token: auth.refresh }));
  }
  if (!res.ok) throw new Error(`MyAnimeList answered ${res.status}`);
  return res.json();
}

// Chrome opens no window and gives no reason when MyAnimeList refuses the request, so ask again.
async function refusal(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) }).catch(() => {});
  if (!res || res.ok) return;
  const { error, message } = await res.json().catch(() => ({}));
  if (error === 'invalid_client') return 'MyAnimeList does not recognise this Client ID. Copy it again from the API settings page.';
  return `MyAnimeList refused the login (${message ?? res.status}). Check that the App Redirect URL there is exactly the one below.`;
}

async function login() {
  const { clientId } = await store.get('clientId');
  const verifier = crypto.randomUUID() + crypto.randomUUID();
  const state = crypto.randomUUID();
  const redirect = chrome.identity.getRedirectURL();
  // MyAnimeList only supports the "plain" method, where the challenge is the verifier.
  const url = `${OAUTH}/authorize?${new URLSearchParams({
    response_type: 'code', client_id: clientId, state, redirect_uri: redirect,
    code_challenge: verifier, code_challenge_method: 'plain',
  })}`;
  const back = new URL(await chrome.identity.launchWebAuthFlow({ interactive: true, url })
    .catch(async (e) => { throw new Error(await refusal(url) ?? e.message); }));
  const code = back.searchParams.get('code');
  if (!code || back.searchParams.get('state') !== state) throw new Error('MyAnimeList did not confirm the login.');
  await requestToken({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect });
}

// Sends one saved episode. Returns the message to show, or choices when the show is unclear.
async function send(key, item, ids) {
  let id = ids[key];
  if (!id) {
    const query = new URLSearchParams({
      q: (item.jp || item.title).slice(0, 64), limit: 10, nsfw: true, fields: 'alternative_titles',
    });
    const results = (await api(`/anime?${query}`)).data.map((d) => d.node);
    id = pick(item, results)?.id;
    if (!id) return { choices: results.slice(0, 5).map(({ id, title }) => ({ id, title })) };
  }
  const anime = await api(`/anime/${id}?fields=num_episodes,my_list_status`);
  if (anime.num_episodes && item.episode > anime.num_episodes) {
    throw new Error(`${anime.title} has only ${anime.num_episodes} episodes on MyAnimeList.`);
  }
  const body = change(item.episode, anime);
  if (body) await api(`/anime/${id}/my_list_status`, { method: 'PATCH', body: new URLSearchParams(body) });
  ids[key] = id;
  return { done: `${anime.title}: ${body ? `episode ${item.episode} saved` : 'already up to date'}` };
}

export async function sync() {
  const { pending = {}, ids = {} } = await store.get(['pending', 'ids']);
  for (const [key, item] of Object.entries(pending)) {
    try {
      const { done, choices } = await send(key, item, ids);
      if (done) {
        delete pending[key];
        await store.set({ pending, ids, done });
        continue;
      }
      item.choices = choices;
      item.error = 'Which show is this on MyAnimeList?';
    } catch (e) {
      if (e instanceof LoggedOut) {
        await store.remove('auth');
        return;
      }
      item.error = e.message;
    }
    await store.set({ pending });
  }
}

async function watched(tabId) {
  const { show, title, jp, episode } = await chrome.tabs.sendMessage(tabId, {}, { frameId: 0 });
  // Specials such as 12.5 have no place in MyAnimeList's episode count.
  if (!show || !title || !Number.isInteger(episode) || episode < 1) return;
  await queued(async () => {
    const { pending = {} } = await store.get('pending');
    pending[show] = { title, jp, episode: Math.max(episode, pending[show]?.episode ?? 0) };
    await store.set({ pending });
    await sync();
  });
}

const actions = {
  login: async () => {
    await store.set({ login: { busy: true } });
    try {
      await login();
    } catch (e) {
      await store.set({ login: { error: e instanceof LoggedOut ? 'MyAnimeList refused this Client ID. Its App Type must be "other".' : e.message } });
      return;
    }
    await store.remove('login');
    await queued(sync);
  },
  sync: () => queued(sync),
  choose: ({ show, id }) => queued(async () => {
    const { ids = {} } = await store.get('ids');
    await store.set({ ids: { ...ids, [show]: id } });
    await sync();
  }),
  forget: ({ show }) => queued(async () => {
    const { pending = {}, ids = {} } = await store.get(['pending', 'ids']);
    delete pending[show];
    delete ids[show];
    await store.set({ pending, ids });
  }),
};

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const popup = sender.url?.startsWith(chrome.runtime.getURL('')); // web pages may only report an episode
  const job = popup ? actions[msg.type]?.(msg) : msg.type === 'watched' && watched(sender.tab.id);
  if (!job) return;
  job.catch(console.error).finally(() => reply()); // the open reply keeps this worker alive
  return true;
});
chrome.runtime.onStartup.addListener(() => queued(sync));
store.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }); // web page scripts cannot read the login
