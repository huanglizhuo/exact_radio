// Inline the shared renderer so the bundled Android frame works offline.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const app = new URL('../airwave/', import.meta.url);
const build = await Bun.build({
  entrypoints: [fileURLToPath(new URL('android-globe.ts', app))],
  target: 'browser', format: 'iife', minify: true,
});
if (!build.success) throw new AggregateError(build.logs, 'Android globe bundle failed');
const script = (await build.outputs[0].text()).replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,canvas{width:100%;height:100%;margin:0;display:block;overflow:hidden;touch-action:none;user-select:none}</style><canvas></canvas><script>${script}</script>`;
const target = new URL('assets/android-globe.html', app);
if (await readFile(target, 'utf8').catch(() => '') !== html) await writeFile(target, html);
