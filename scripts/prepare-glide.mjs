import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Glide has no custom HTML-shell hook. Patch only its generated CLI, and only
// emit this shell for decks using our loader. Works for both serve and build.
export function injectLoader(cli, bootstrap) {
  const marker = '/* fec2026-loader-shell */';
  const existing = /\$\{\/\* fec2026-loader-shell \*\/[\s\S]*?\/\* end-fec2026-loader-shell \*\/\}\n?/;
  const expression = '${' + marker + ' opts.md.includes("./styles/loader.mjs") ? ' +
    JSON.stringify(bootstrap) + ' : "" /* end-fec2026-loader-shell */}';
  if (existing.test(cli)) return cli.replace(existing, () => expression);
  const anchor = '  <body>\n';
  if (cli.split(anchor).length !== 2) throw Error('Glide HTML template changed; cannot install the startup mask.');
  return cli.replace(anchor, () => anchor + expression);
}

// Hatena Bookmark reads the page owner from static HTML, so it must be in <head>.
export const AUTHOR_LINK = '<link rel="author" href="https://www.hatena.ne.jp/amagitakayosi/" />';

export function injectHead(cli, head) {
  const existing = /\$\{\/\* fec2026-head \*\/[\s\S]*?\/\* end-fec2026-head \*\/\}/;
  const expression = '${/* fec2026-head */ opts.md.includes("./styles/loader.mjs") ? ' +
    JSON.stringify('\n    ' + head) + ' : "" /* end-fec2026-head */}';
  if (existing.test(cli)) return cli.replace(existing, () => expression);
  const anchor = '\n  </head>\n';
  if (cli.split(anchor).length !== 2) throw Error('Glide HTML template changed; cannot add head tags.');
  return cli.replace(anchor, () => expression + anchor);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2];
  if (!path) throw Error('Usage: node scripts/prepare-glide.mjs /path/to/glide/dist/cli.js');
  const bootstrap = await readFile(new URL('../styles/loader-bootstrap.html', import.meta.url), 'utf8');
  const cli = await readFile(path, 'utf8');
  await writeFile(path, injectHead(injectLoader(cli, bootstrap), AUTHOR_LINK));
}
