'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const read = (name) => fs.readFileSync(path.join(root, 'src', name), 'utf8');

const meta = `// ==UserScript==
// @name         Discord Spammer
// @namespace    https://github.com/ezurinho/discord-spammer
// @version      ${pkg.version}
// @description  Queue and send chat messages from a small panel. Dry run is on by default.
// @author       ezurinho
// @match        https://discord.com/channels/*
// @match        https://ptb.discord.com/channels/*
// @match        https://canary.discord.com/channels/*
// @run-at       document-idle
// @grant        GM.xmlHttpRequest
// @connect      api.github.com
// @homepageURL  https://github.com/ezurinho/discord-spammer
// @supportURL   https://github.com/ezurinho/discord-spammer/issues
// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js
// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js
// @license      MIT
// ==/UserScript==`;

const banner = `/*
 * Discord Spammer ${pkg.version}
 * made by ezur
 * MIT. No tokens. One on-demand GitHub release check. The page DOM otherwise.
 */`;

const output = `${meta}
${banner}
(function () {
  'use strict';
${read('core.js')}
${read('doctor.js')}
${read('ui.js')}
${read('boot.js')}
})();
`;

const target = path.join(root, 'discord-spammer.user.js');

if (process.argv.includes('--check')) {
  if (!fs.existsSync(target)) {
    console.error('build: discord-spammer.user.js is missing. Run npm run build.');
    process.exit(1);
  }
  const current = fs.readFileSync(target, 'utf8');
  if (current !== output) {
    console.error('build: discord-spammer.user.js is stale. Run npm run build.');
    process.exit(1);
  }
  console.log('build: discord-spammer.user.js is current at ' + pkg.version + '.');
  process.exit(0);
}

fs.writeFileSync(target, output);
console.log('built discord-spammer.user.js ' + pkg.version);
