#!/usr/bin/env node
// A local static server. Editing and saving still happen in the browser.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.yaml': 'text/plain; charset=utf-8',
  '.yml': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf'
};

function inside(root, filename) {
  const relative = path.relative(root, filename);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

/** Return an unstarted server, so tests and small local tools can choose a port. */
export async function createDevServer({ root = projectRoot } = {}) {
  const directory = await realpath(root);
  if (!(await stat(directory)).isDirectory()) throw new Error('Choose a folder to serve.');

  return createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const reply = (status, message) => {
      response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(request.method === 'HEAD' ? undefined : message);
    };
    try {
      const host = new URL(`http://${request.headers.host || ''}`).hostname;
      if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) return reply(403, 'This server is for local use.');
      if (!['GET', 'HEAD'].includes(request.method)) {
        response.setHeader('Allow', 'GET, HEAD');
        return reply(405, 'This is a static server. Save drafts in Workbench.');
      }
      const requestPath = decodeURIComponent((request.url || '/').split(/[?#]/, 1)[0]);
      const parts = requestPath.split('/').filter(Boolean);
      if (!requestPath.startsWith('/') || requestPath.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(requestPath) || parts.some(part => part === '..')) return reply(403, 'Path is outside this project.');
      if (parts.some(part => part.startsWith('.'))) return reply(404, 'Not found.');

      let filename = await realpath(path.join(directory, ...parts));
      if (!inside(directory, filename)) return reply(403, 'Path is outside this project.');
      let information = await stat(filename);
      if (information.isDirectory()) {
        if (!requestPath.endsWith('/')) {
          const query = (request.url || '').includes('?') ? (request.url || '').slice((request.url || '').indexOf('?')) : '';
          response.writeHead(308, { Location: `${requestPath.split('/').map(encodeURIComponent).join('/')}/${query}` });
          return response.end();
        }
        filename = await realpath(path.join(filename, 'index.html'));
        if (!inside(directory, filename)) return reply(403, 'Path is outside this project.');
        information = await stat(filename);
      }
      if (!information.isFile()) return reply(404, 'Not found.');
      response.writeHead(200, {
        'Content-Type': contentTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream',
        'Content-Length': information.size
      });
      if (request.method === 'HEAD') return response.end();
      const stream = createReadStream(filename);
      stream.on('error', () => response.destroy());
      response.on('close', () => stream.destroy());
      stream.pipe(response);
    } catch (error) {
      if (response.headersSent) return response.destroy();
      if (['ENOENT', 'ENOTDIR'].includes(error.code)) return reply(404, 'Not found.');
      if (error instanceof URIError || error instanceof TypeError) return reply(400, 'Invalid request.');
      reply(500, 'Unable to read this file.');
    }
  });
}

export function devOptions(argv, root = projectRoot) {
  const options = { root, port: 8000 };
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === '--help' || flag === '-h') return { help: true };
    const value = argv[++index];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}. Use --help.`);
    if (flag === '--port') {
      if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) throw new Error('Port must be a number from 1 to 65535.');
      options.port = Number(value);
    } else if (flag === '--dir') {
      const destination = path.resolve(root, value);
      const relative = path.relative(root, destination);
      if (!inside(root, destination) || relative.split(path.sep).some(part => part.startsWith('.'))) throw new Error('Choose a folder inside this project, such as dist.');
      options.root = destination;
    } else throw new Error(`Unknown option: ${flag}. Use --help.`);
  }
  return options;
}

async function main() {
  const options = devOptions(process.argv.slice(2));
  if (options.help) {
    console.log('Usage: npm run dev -- [--port 8000] [--dir dist]');
    return;
  }
  const server = await createDevServer(options);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, '127.0.0.1', resolve);
  });
  console.log(`Website:   http://localhost:${options.port}/`);
  console.log(`Workbench: http://localhost:${options.port}/knott/`);
  console.log('Serving local files. Saves remain browser drafts. Press Ctrl+C to stop.');
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error.code === 'EADDRINUSE' ? 'That port is in use. Try npm run dev -- --port 8001.' : `Local server: ${error.message}`);
    process.exitCode = 1;
  });
}
