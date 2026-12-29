/** Home-screen apps have no reload button and keep an old page open, so the menu has one, and it says when a newer game is online. */
export function setUpdates(button: HTMLButtonElement, badge: HTMLElement, note: HTMLElement, save: () => void) {
  const script = (html: string) => /assets\/index-[\w-]+\.js/.exec(html)?.[0], mine = script(document.head.innerHTML + document.body.innerHTML);
  const latest = async () => { const r = await fetch(`./?check=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw new Error(String(r.status)); return script(await r.text()); };
  let last = 0;
  const check = async () => {
    if (document.hidden || Date.now() - last < 60000) return; last = Date.now();
    try { const now = await latest(); if (mine && now && now !== mine) { button.textContent = 'Get new version'; note.textContent = 'A newer version is ready.'; badge.classList.add('new'); } } catch { /* offline: try again later */ }
  };
  void check(); document.addEventListener('visibilitychange', () => void check()); setInterval(() => void check(), 300000);
  button.addEventListener('click', async () => {
    const label = button.textContent; button.disabled = true; button.textContent = 'Refreshing…'; save();
    try {
      await latest();      // no internet: keep playing instead of landing on an error page
      const files = new Set(performance.getEntriesByType('resource').map(e => e.name.split('?')[0]).filter(u => u.startsWith(location.origin) && u.includes('/world/')));
      await Promise.all([...files].map(u => fetch(u, { cache: 'no-cache' }).then(r => r.arrayBuffer())));      // map files keep their names, so ask for fresh ones
      location.replace(`./?r=${Date.now()}`);
    } catch { button.disabled = false; button.textContent = label; note.textContent = 'No internet. Try again when you are connected.'; }
  });
}
