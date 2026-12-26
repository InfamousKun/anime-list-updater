// Runs inside anisuge.tv's video player frame; page.js supplies the title.
// These players are also embedded on other sites; only report for anisuge.tv.
if ([...location.ancestorOrigins].at(-1) === 'https://anisuge.tv') {
  let reported;
  // Media events do not bubble, so listen in the capture phase.
  document.addEventListener('timeupdate', ({ target: video }) => {
    // Adverts are short; live streams report an endless or absurdly long duration.
    if (!(video.duration > 120 && video.duration < 1e6)) return;
    if (video.currentTime < video.duration * 0.8 || reported === video.currentSrc) return;
    reported = video.currentSrc;
    chrome.runtime.sendMessage({ type: 'watched' });
  }, true);
}
