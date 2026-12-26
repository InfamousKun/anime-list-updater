// Runs on anisuge.tv: tells the background script which episode is open.
chrome.runtime.onMessage.addListener((_msg, _sender, reply) => {
  const heading = document.querySelector('h1.title');
  reply({
    show: location.pathname.split('/')[2],
    title: heading?.textContent.trim(),
    jp: heading?.dataset.jp?.trim(), // usually the main title on MyAnimeList
    episode: Number(document.querySelector('a[data-slug].active')?.dataset.slug
      ?? /\/ep-([\d.]+)/.exec(location.pathname)?.[1]),
  });
});
