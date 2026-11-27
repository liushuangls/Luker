import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import getWebpackServeMiddleware from '../src/middleware/webpack-serve.js';

const middleware = getWebpackServeMiddleware();
await middleware.runWebpackCompiler({ forceDist: true, pruneCache: true });

// An installed PWA can reload its HTML while retaining older module URLs.
// Map the reply stream's module imports together, including imports made by extensions.
const publicRoot = new URL('../public/', import.meta.url);
const streamModules = [
    'script.js',
    'scripts/openai.js',
    'scripts/lib/protocol-parser/index.js',
    'scripts/lib/protocol-parser/parsers/gemini.js',
    'scripts/lib/protocol-parser/parsers/gemini-function-arguments.js',
];
const imports = {};
for (const path of streamModules) {
    const bytes = await readFile(new URL(path, publicRoot));
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    imports['/' + path] = '/' + path + '?v=' + hash;
}
const indexUrl = new URL('index.html', publicRoot);
const html = await readFile(indexUrl, 'utf8');
const marker = '<!-- docker-stream-module-imports -->';
if (!html.includes(marker)) throw new Error('Missing stream import map marker in public/index.html');
await writeFile(indexUrl, html.replace(marker, '<script type="importmap">' + JSON.stringify({ imports }) + '</script>'));
