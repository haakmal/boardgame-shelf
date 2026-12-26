// Stable HTML entry point. Release numbers belong to the theme, not the homepage.
// Keep the render-blocking initial stylesheet applied during the refresh.
export async function refreshStylesheet(stylesheet, href, doc, {timeout=15000}={}) {
  if (new URL(stylesheet.getAttribute('href'), doc.baseURI).href === href) return;
  const next = stylesheet.cloneNode(false);
  next.removeAttribute('id');
  next.setAttribute('href', href);
  await new Promise((resolve,reject)=>{
    let timer;
    const finish = error => {
      clearTimeout(timer);
      next.removeEventListener('load',loaded);next.removeEventListener('error',failed);
      if(error){next.remove();reject(error);return;}
      const id=stylesheet.id;stylesheet.remove();if(id)next.id=id;resolve();
    };
    const loaded=()=>finish(),failed=()=>finish(new Error('The updated theme stylesheet could not be loaded.'));
    next.addEventListener('load',loaded);next.addEventListener('error',failed);
    timer=setTimeout(()=>finish(new Error('The updated theme stylesheet took too long to load.')),timeout);
    stylesheet.after(next);
  });
}

export async function bootBoardgames({
  document: doc = globalThis.document,
  moduleURL = import.meta.url,
  fetcher = (...args) => globalThis.fetch(...args),
  loadModule = url => import(url),
  storage,
  now = Date.now,
  loadStyle = refreshStylesheet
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
    // Published pages are coherent build snapshots. Skip the network release
    // probe when Knott has already pinned this exact theme and preloaded it.
    const pinned = doc.querySelector('meta[name="knott-theme-startup"]')?.getAttribute('content');
    let version;
    if (typeof pinned === 'string' && /^boardgames-[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(pinned)) version = pinned;
    else {
      const releaseURL = new URL('release.json', theme);
      releaseURL.searchParams.set('check', String(now()));
      const response = await fetcher(releaseURL.href, {cache: 'no-store'});
      if (!response.ok) throw new Error(`The theme release file could not be loaded (HTTP ${response.status}).`);
      const release = await response.json();
      if (typeof release?.version !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(release.version)) throw new Error('The theme release file has no valid version.');
      version = `boardgames-${release.version}`;
    }
    const stylesheet = doc.querySelector('#theme-style');
    let styleURL, styleTask = Promise.resolve(null);
    if (stylesheet) {
      // Keep an authored stylesheet path and any unrelated query parameters.
      styleURL = new URL(stylesheet.getAttribute('href') || 'style.css', doc.baseURI || base.href);
      styleURL.searchParams.set('v', version);
      styleTask = Promise.resolve().then(() => loadStyle(stylesheet, styleURL.href, doc)).then(() => null, error => error);
    }
    const appURL = new URL(pinned === version ? 'assets/app.js' : 'app.js', theme);
    appURL.searchParams.set('v', version);
    // Import and initialise while the replacement stylesheet downloads. The
    // existing render-blocking stylesheet stays in place until the swap succeeds.
    const [, styleError] = await Promise.all([loadModule(appURL.href), styleTask]);
    if (styleError) console.warn('Boardgames: keeping the initial stylesheet.', styleError);
    return {ok: true, version, appURL: appURL.href, styleURL: styleURL?.href, ...(styleError ? {styleError} : {})};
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
