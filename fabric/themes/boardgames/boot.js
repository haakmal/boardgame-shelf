// Stable HTML entry point. Release numbers belong to the theme, not the homepage.
export async function bootBoardgames({
  document: doc = globalThis.document,
  moduleURL = import.meta.url,
  fetcher = (...args) => globalThis.fetch(...args),
  loadModule = url => import(url),
  storage,
  now = Date.now
} = {}) {
  const theme = new URL('./', moduleURL), base = new URL('../../../', theme);
  let mode = 'auto';
  try {
    if (storage === undefined) storage = globalThis.localStorage;
    const saved = storage?.getItem(`knott:boardgames:appearance:${base.href}`);
    if (['auto', 'light', 'dark'].includes(saved)) mode = saved;
  } catch { /* Appearance still works when browser storage is unavailable. */ }
  doc.documentElement.setAttribute('data-bg-mode', mode);

  try {
    const releaseURL = new URL('release.json', theme);
    // Only this tiny manifest gets a unique URL; assets remain cached per release.
    releaseURL.searchParams.set('check', String(now()));
    const response = await fetcher(releaseURL.href, {cache: 'no-store'});
    if (!response.ok) throw new Error(`The theme release file could not be loaded (HTTP ${response.status}).`);
    const release = await response.json();
    if (typeof release?.version !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(release.version)) {
      throw new Error('The theme release file has no valid version.');
    }
    const version = `boardgames-${release.version}`;
    const stylesheet = doc.querySelector('#theme-style');
    let styleURL;
    if (stylesheet) {
      // Keep an authored stylesheet path and any unrelated query parameters.
      styleURL = new URL(stylesheet.getAttribute('href') || 'style.css', doc.baseURI || base.href);
      styleURL.searchParams.set('v', version);
      stylesheet.setAttribute('href', styleURL.href);
    }
    const appURL = new URL('app.js', theme);
    appURL.searchParams.set('v', version);
    await loadModule(appURL.href);
    return {ok: true, version, appURL: appURL.href, styleURL: styleURL?.href};
  } catch (error) {
    const status = doc.querySelector('[data-bg-status]');
    if (status) {
      status.textContent = `Could not load the shelf. ${error.message} Reload to try again.`;
      status.setAttribute('role', 'alert');
    }
    const fallback = doc.querySelector('[data-bg-static]');
    if (fallback) {
      fallback.hidden = false;
      for (const note of fallback.querySelectorAll('.bg-note')) {
        if (/^Loading games?(?:…|\.{3})$/.test(note.textContent.trim())) note.remove();
      }
    }
    return {ok: false, error};
  }
}

if (typeof document !== 'undefined' && document.querySelector('[data-bg-page]')) {
  bootBoardgames();
}
