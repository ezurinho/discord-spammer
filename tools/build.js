'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const read = (name) => fs.readFileSync(path.join(root, 'src', name), 'utf8').replace(/\r\n?/g, '\n');

// Git on Windows checks text out with CRLF when core.autocrlf is on, while the
// stored blob is LF. Normalising both sides keeps --check honest there: a
// fresh clone used to fail the build check before a single line changed.
const normalEnds = (text) => text.replace(/\r\n?/g, '\n');

// The panel CSS is a large part of the userscript. It ships minified: the
// build keeps one copy of each rule and drops comments and indentation. The
// source in src/ui.js stays readable.
function minifyCss(source) {
  return source.replace(/<style>([\s\S]*?)<\/style>/g, (whole, css) => {
    const small = css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*([{}:;,>])\s*/g, '$1')
      .replace(/;}/g, '}')
      .trim();
    return '<style>' + small + '</style>';
  });
}

const meta = `// ==UserScript==
// @name         Discord Spammer
// @namespace    https://github.com/ezurinho/discord-spammer
// @version      ${pkg.version}
// @description  Queue and send by channel ID and token. Dry run is on by default.
// @author       ezurinho
// @match        https://discord.com/channels/*
// @match        https://*.discord.com/channels/*
// @match        https://ptb.discord.com/channels/*
// @match        https://canary.discord.com/channels/*
// @run-at       document-start
// @grant        GM.xmlHttpRequest
// @connect      api.github.com
// @connect      raw.githubusercontent.com
// @homepageURL  https://github.com/ezurinho/discord-spammer
// @supportURL   https://github.com/ezurinho/discord-spammer/issues
// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js
// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js
// @license      MIT
// ==/UserScript==`;

const banner = `/*
 * Discord Spammer ${pkg.version}
 * made by ezur
 * MIT. The token stays in this browser and is never logged.
 */`;

// The built file keeps one newline per source line but no indentation and no
// blank lines. The template literal below is HTML; browsers collapse that
// whitespace, and the CSS is already minified.
function compact(source) {
  return source
    .split('\n')
    .map((line) => line.replace(/^[ \t]+/, ''))
    .filter((line) => line.trim() !== '')
    .join('\n');
}

const output = compact(`${meta}
${banner}
(function () {
  'use strict';
  ${read('core.js')}
${read('token.js')}
${read('presets.js')}
${read('doctor.js')}
${read('api.js')}
${minifyCss(read('ui-shell.js'))}
${minifyCss(read('ui.js'))}
${read('boot.js')}
})();
`);

const target = path.join(root, 'discord-spammer.user.js');

if (process.argv.includes('--check')) {
  if (!fs.existsSync(target)) {
    console.error('build: discord-spammer.user.js is missing. Run npm run build.');
    process.exit(1);
  }
  const current = normalEnds(fs.readFileSync(target, 'utf8'));
  if (current !== output) {
    console.error('build: discord-spammer.user.js is stale. Run npm run build.');
    process.exit(1);
  }
  console.log('build: discord-spammer.user.js is current at ' + pkg.version + '.');
  process.exit(0);
}

fs.writeFileSync(target, output);
console.log('built discord-spammer.user.js ' + pkg.version);
