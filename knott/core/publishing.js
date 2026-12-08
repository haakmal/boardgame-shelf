// Bounded, cancellable status reads. Never writes or retries a commit.
export function monitorPublication(repository, sha, {
  workflow = 'knott-publish.yml', onChange = () => {}, interval = 5000, attempts = 24,
  schedule = (fn, ms) => setTimeout(fn, ms), cancel = timer => clearTimeout(timer)
} = {}) {
  let stopped = false, timer, checks = 0;
  const fallback = { sha, state: 'check', label: 'Saved to Git — check publishing', url: repository.workflowUrl(workflow) };
  async function check() {
    if (stopped) return;
    let result;
    try { result = await repository.publication(sha, { workflow }); }
    catch (error) {
      result = { ...fallback, detail: error.status === 401 || error.status === 403 || error.status === 404
        ? 'Publishing status is unavailable. Check Actions read permission and the workflow in GitHub.'
        : 'Publishing status could not be read. Open the workflow or check again.' };
    }
    if (stopped) return;
    checks += 1;
    const pending = result.state === 'waiting' || result.state === 'publishing';
    if (pending && checks >= attempts) result = { ...fallback, url: result.url };
    onChange(result);
    if (pending && checks < attempts) timer = schedule(check, interval);
  }
  const ready = check();
  return { ready, stop() { stopped = true; if (timer !== undefined) cancel(timer); } };
}
