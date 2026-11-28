import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import getWebpackServeMiddleware from '../src/middleware/webpack-serve.js';

const middleware = getWebpackServeMiddleware();
await middleware.runWebpackCompiler({ forceDist: true, pruneCache: true });

// A PWA may reload the HTML while retaining the previous release's modules.
// Pin the built-in scripts by content, including imports made by extensions.
const publicRoot = fileURLToPath(new URL('../public/', import.meta.url));
const modules = ['script.js'];
for (const entry of await readdir(join(publicRoot, 'scripts'), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
    const path = relative(publicRoot, join(entry.parentPath, entry.name));
    if (!path.startsWith('scripts/extensions/third-party/')) modules.push(path);
}
const imports = {};
for (const path of modules.sort()) {
    const bytes = await readFile(join(publicRoot, path));
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    imports['/' + path] = '/' + path + '?v=' + hash;
}
const indexUrl = join(publicRoot, 'index.html');
const html = await readFile(indexUrl, 'utf8');
const marker = '<!-- docker-stream-module-imports -->';
if (!html.includes(marker)) throw new Error('Missing stream import map marker in public/index.html');
// Module script tags do not consult import maps. Use the exact same URLs so
// imports of their entry points share one module instance.
const index = html.replace(/(<script type="module" src=")([^"]+)(")/g,
    (tag, before, path, after) => imports['/' + path] ? before + imports['/' + path] + after : tag);
await writeFile(indexUrl, index.replace(marker, '<script type="importmap">' + JSON.stringify({ imports }) + '</script>'));
