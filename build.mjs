// Bundles everything (code, styles, fonts) into one index.html that opens by double-click.
import { build } from 'esbuild';
import { readFileSync as read, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/game.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, legalComments: 'eof', loader: { '.jpg': 'dataurl', '.png': 'dataurl' } });
const font = p => `data:font/woff2;base64,${read(`node_modules/@fontsource/${p}-normal.woff2`).toString('base64')}`;
const css = read('src/style.css', 'utf8').replace('F600', () => font('barlow-condensed/files/barlow-condensed-latin-600')).replace('F800', () => font('barlow-condensed/files/barlow-condensed-latin-800')).replace('B500', () => font('barlow/files/barlow-latin-500'));
const html = read('src/index.html', 'utf8').replace('<head>', () => `<head>\n<!-- Player heads: Microsoft Rocketbox Avatar Library\n${read('src/assets/ROCKETBOX-LICENSE.txt', 'utf8').trim()}\n-->`).replace('/*CSS*/', () => css).replace('/*JS*/', () => r.outputFiles[0].text);
writeFileSync('index.html', html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
