// Knott's support destination, separate from the repository holding site content.
// A fork may keep this upstream destination, replace it, or set it to null.
export const project = Object.freeze({
  repository: 'https://github.com/haakmal/knott'
});

export function issueUrl(repository = project.repository) {
  if (typeof repository !== 'string' || !repository.trim()) return null;
  try {
    const url = new URL(repository.trim());
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port || url.username || url.password || url.search || url.hash) return null;
    const parts = url.pathname.replace(/\/$/, '').split('/').slice(1);
    if (parts.length !== 2 || parts.some(part => !/^[A-Za-z0-9_.-]+$/.test(part))) return null;
    parts[1] = parts[1].replace(/\.git$/, '');
    if (!parts[1]) return null;
    return `${url.origin}/${parts.map(encodeURIComponent).join('/')}/issues/new/choose`;
  } catch { return null; }
}
