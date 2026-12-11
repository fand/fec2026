import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { injectLoader, injectHead, AUTHOR_LINK } from '../scripts/prepare-glide.mjs';

const cli = 'return `<!doctype html>\n  <body>\n<script src="./glide.js"></script>\n</body>`;';
const md = 'scripts:\n  - ./styles/loader.mjs';
const bootstrap = await readFile(new URL('../styles/loader-bootstrap.html', import.meta.url), 'utf8');

test('the mask precedes Glide itself, regardless of the initial slide hash', () => {
  const render = new Function('opts', injectLoader(cli, bootstrap));
  const html = render({ md });
  assert.ok(html.indexOf('mask.showPopover()') < html.indexOf('src="./glide.js"'));
  assert.ok(html.includes("has('print')"));
  assert.equal(render({ md: '# Other deck' }), new Function('opts', cli)({ md: '# Other deck' }));
});

test('reapplying updates the shell without duplicating it or evaluating embedded JS', () => {
  const once = injectLoader(cli, bootstrap);
  assert.equal(injectLoader(once, bootstrap), once);
  const replacement = '<script>const example = `literal ${value}`;</script>';
  const html = new Function('opts', injectLoader(once, replacement))({ md });
  assert.ok(html.includes(replacement));
  assert.equal(html.includes('mask.showPopover()'), false);
});

test('fails clearly when the upstream template changes', () => {
  assert.throws(() => injectLoader('unknown template', bootstrap), /template changed/);
});

test('adds the author link to <head> once', () => {
  const headCli = 'return `<head>\n    <title>x</title>\n  </head>\n  <body>\n</body>`;';
  const once = injectHead(headCli, AUTHOR_LINK);
  assert.equal(injectHead(once, AUTHOR_LINK), once);
  const html = new Function('opts', once)({ md });
  assert.ok(html.indexOf(AUTHOR_LINK) < html.indexOf('</head>'));
  assert.equal(new Function('opts', once)({ md: '# Other deck' }), new Function('opts', headCli)({ md: '# Other deck' }));
});
