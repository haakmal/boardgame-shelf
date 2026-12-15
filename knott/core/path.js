export function safePath(path) {
  if (typeof path !== 'string' || !path || path.startsWith('/') || path.includes('\\') || /[%?#\x00-\x1f]/.test(path) || path.split('/').some(part => !part || part === '..' || part === '.') || /^[a-z]+:/i.test(path)) throw new Error('Use a relative repository path without .., encoded path segments or query strings.');
  return path;
}
