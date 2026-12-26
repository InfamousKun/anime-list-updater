const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;

function button(text, message) {
  const b = document.createElement('button');
  b.textContent = text;
  b.addEventListener('click', () => chrome.runtime.sendMessage(message));
  return b;
}

function row([show, { title, episode, error, choices }]) {
  const li = document.createElement('li');
  const name = document.createElement('strong');
  name.textContent = `${title}, episode ${episode}`;
  const note = document.createElement('p');
  note.textContent = error ?? 'Saved here, waiting to be sent.';
  li.append(name, note,
    ...(choices ?? []).map(({ id, title }) => button(title, { type: 'choose', show, id })),
    button('Discard', { type: 'forget', show }));
  return li;
}

async function render() {
  const { auth, pending = {}, done, login } = await store.get(['auth', 'pending', 'done', 'login']);
  $('status').textContent = auth
    ? done ?? 'Logged in. Watch something on anisuge.tv.'
    : login?.error ?? (login?.busy && 'Opening MyAnimeList. Finish logging in there.') ?? 'Log in to update your list. Episodes you watch are saved here until then.';
  $('status').classList.toggle('error', !auth && Boolean(login?.error));
  $('setup').hidden = Boolean(auth);
  $('logout').hidden = !auth;
  $('pending').replaceChildren(...Object.entries(pending).map(row));
}

$('setup').addEventListener('submit', async (e) => {
  e.preventDefault();
  await store.set({ clientId: $('clientId').value.trim() });
  chrome.runtime.sendMessage({ type: 'login' });
});
$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText($('redirect').value);
  $('copy').textContent = 'Copied';
});
$('logout').addEventListener('click', () => store.remove(['auth', 'done']));
chrome.storage.onChanged.addListener(render);

$('redirect').value = chrome.identity.getRedirectURL();
store.get('clientId').then(({ clientId = '' }) => { $('clientId').value = clientId; });
render();
chrome.runtime.sendMessage({ type: 'sync' }); // retry anything that failed earlier
