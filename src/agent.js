(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DS_AGENT = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // The repo agent keeps the repo healthy without an LLM. The same loop runs
  // in the Node CLI and in the panel: OBSERVE, DECIDE, ACT, LEARN.
  const MEMORY_VERSION = 1;
  const HISTORY_MAX = 200;
  const BLOCKED_AFTER = 2;
  const BLOCKED_COOLDOWN_MS = 24 * 60 * 60 * 1000;
  const MAX_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
  const RECENCY_ALPHA = 0.35;
  const RECENCY_HALF_LIFE_MS = 7 * 24 * 60 * 60 * 1000;
  const STREAK_PENALTY = 0.2;
  const EXPLORE_AFTER_TRIES = 5;
  const EXPLORE_AFTER_FAILURE_TRIES = 3;
  const LOW_CONFIDENCE_TRIES = 3;
  const FAST_RECENCY_ALPHA = 0.6;
  const FAST_RECENT_WINDOW = 5;
  const SINGLE_TRY_AFTER_TRIES = 8;
  const MEDIUM_TRY_AFTER_TRIES = 12;
  const MEDIUM_CONFIDENCE_MIN_TRIES = 3;
  const MEDIUM_CONFIDENCE_MAX_TRIES = 8;
  const MEDIUM_FAST_MIN = 0.75;
  const MEDIUM_SCORE_RATIO = 0.5;
  const CONFIDENCE_PRIOR = 4;
  const RECENT_WINDOW = 10;
  const TREND_MARGIN = 0.05;
  const MEMORY_FILE = '.agent/memory.json';
  const OBSERVATION_FILE = '.agent/observation.json';
  const BROWSER_MEMORY_KEY = 'ds.agent.v1';
  const BROWSER_OBSERVATION_KEY = 'ds.agent.obs.v1';
  const TEST_COMMAND = 'node --test tests/*.test.js';
  const TEST_CONCURRENCY = 2;
  const REPO = 'ezurinho/discord-spammer';

  // The npm scripts every checkout needs. The agent adds any that are missing
  // or that point at the wrong command.
  const REQUIRED_SCRIPTS = {
    build: 'node tools/build.js',
    agent: 'node tools/agent-cli.mjs run',
    'agent:status': 'node tools/agent-cli.mjs status',
    test: 'node --test tests/*.test.js',
    check: 'node tools/build.js --check && node --check discord-spammer.user.js && node --test tests/*.test.js',
  };

  const TITLES = {
    sync_versions: 'Sync the version files',
    repair_memory: 'Repair the agent memory',
    rebuild_bundle: 'Rebuild the userscript bundle',
    refresh_checksums: 'Refresh the SHA-256 checksums',
    fix_docs_index: 'Fix the README docs list',
    prune_docs_index: 'Prune stale README docs entries',
    fix_readme_agent_section: 'Add the Repo agent section to the README',
    sync_readme_test_count: 'Sync the README test count',
    sync_package_scripts: 'Sync the npm scripts',
    create_research_note: 'Create the round research note',
    create_round_note: 'Create the round note',
    create_changelog_entry: 'Create the changelog entry',
    create_security_policy: 'Create the security policy',
    create_license: 'Create the license file',
    create_contributing: 'Create the contributing guide',
    fix_gitignore: 'Fix the .gitignore file',
    fix_readme_license: 'Fix the README license section',
    fix_readme_install: 'Fix the README install steps',
    fix_package_engines: 'Set the Node engine in package.json',
    fix_package_metadata: 'Fix the package metadata',
    create_dependabot_config: 'Create the Dependabot config',
    create_ci_workflow: 'Create the CI workflow',
    clean_temp_files: 'Clean leftover agent temp files',
    prune_blocks: 'Prune expired agent blocks',
    save_observation: 'Save the latest observation snapshot',
  };

  // The workflow the agent writes when the repo has no CI file that runs the
  // full check. It matches .github/workflows/check.yml in this repo.
  const CI_WORKFLOW_LINES = [
    'name: check',
    '',
    'on:',
    '  push:',
    '    branches: [main]',
    '  pull_request:',
    '  workflow_dispatch:',
    '',
    'permissions:',
    '  contents: read',
    '',
    '# A newer push to the same branch makes the older run moot.',
    'concurrency:',
    '  group: check-${{ github.ref }}',
    '  cancel-in-progress: true',
    '',
    'jobs:',
    '  check:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 10',
    '    steps:',
    '      # Tags are mutable: a moved v4 tag runs new code with this repo\'s token.',
    '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
    '        with:',
    '          persist-credentials: false',
    '      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0',
    '        with:',
    '          node-version: 22',
    '      - name: Verify the checked-in checksum',
    '        # The in-panel updater compares the release against this file.',
    '        run: sha256sum -c SHA256SUMS.txt',
    '      - run: npm run check',
  ];
  const CI_WORKFLOW_YAML = CI_WORKFLOW_LINES.join('\n') + '\n';

  // The security policy the agent writes when SECURITY.md is missing or does
  // not say how to report a vulnerability.
  const SECURITY_POLICY_MARKERS = [
    '## Supported versions',
    '## Reporting a vulnerability',
    'Report a vulnerability',
    '## What the script touches',
  ];
  const SECURITY_POLICY_MD = [
    '# Security Policy',
    '',
    '## Supported versions',
    '',
    'Only the newest userscript build is supported. Tampermonkey updates it from',
    '`@updateURL`; an older copy does not receive fixes.',
    '',
    '## Reporting a vulnerability',
    '',
    'Use GitHub private vulnerability reporting:',
    '',
    '1. Open the **Security** tab.',
    '2. Choose **Report a vulnerability**.',
    '3. Include the script version from the panel, the browser and Tampermonkey',
    '   version, and the smallest reproduction you have.',
    '',
    'Do not open a public issue for a vulnerability. Never paste a live Discord',
    'token, a channel ID tied to a private server, or a screenshot that shows one.',
    '',
    '## What the script touches',
    '',
    '- It reads the `authorization` header that Discord Web already sends, keeps the',
    '  token in page `localStorage`, and uses it for the sends you start.',
    '- It writes only its own keys (`ds.*`) and its own panel node.',
    '- It sends messages only after you press **Start**, and dry run is on by default.',
    '- It never loads a remote script at runtime. The only network reads are the',
    '  release check and the GitHub API for the latest tag.',
    '',
  ].join('\n');

  // The MIT license the agent writes when LICENSE is missing or weak.
  const LICENSE_MARKERS = ['MIT License', 'Permission is hereby granted', 'THE SOFTWARE IS PROVIDED "AS IS"'];
  const LICENSE_MD = [
    'MIT License',
    '',
    'Copyright (c) 2026 ezurinho',
    '',
    'Permission is hereby granted, free of charge, to any person obtaining a copy',
    'of this software and associated documentation files (the "Software"), to deal',
    'in the Software without restriction, including without limitation the rights',
    'to use, copy, modify, merge, publish, distribute, sublicense, and/or sell',
    'copies of the Software, and to permit persons to whom the Software is',
    'furnished to do so, subject to the following conditions:',
    '',
    'The above copyright notice and this permission notice shall be included in all',
    'copies or substantial portions of the Software.',
    '',
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
    'IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,',
    'FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE',
    'AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER',
    'LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,',
    'OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE',
    'SOFTWARE.',
    '',
  ].join('\n');

  // The contributing guide the agent writes when CONTRIBUTING.md is missing or weak.
  const CONTRIBUTING_MARKERS = ['## Setup', '## Tests', '## Pull requests', 'npm test', 'node tools/agent-cli.mjs run', 'npm run build'];
  const CONTRIBUTING_MD = [
    '# Contributing',
    '',
    'Thanks for helping improve Discord Spammer. Small, focused changes are best.',
    '',
    '## Setup',
    '',
    '1. Install Node.js 22 or newer.',
    '2. Clone the repo and open its folder.',
    '3. Run `npm test` to check the current state.',
    '',
    'There are no npm dependencies to install.',
    '',
    '## Tests',
    '',
    '- `npm test` runs the full test suite.',
    '- `npm run build` rebuilds `discord-spammer.user.js`, `discord-spammer.meta.js` and `SHA256SUMS.txt`.',
    '- `node tools/agent-cli.mjs run` runs one repo agent cycle.',
    '- `node tools/agent-cli.mjs status` shows the repo agent memory summary.',
    '- Keep tests, docs, comments and UI text in simple English.',
    '',
    '## Pull requests',
    '',
    '1. Keep one change per pull request and say what it fixes.',
    '2. Run `npm test` and `npm run build` before you push.',
    '3. Do not commit logs, temp files, `node_modules` or built files you did not rebuild.',
    '4. Never paste a live Discord token or a private channel ID in an issue or a pull request.',
    '',
  ].join('\n');

  // Lines every .gitignore needs so agent temp files and logs stay out of git.
  const GITIGNORE_LINES = ['node_modules/', '.agent/*.tmp-*', '*.log'];

  // The Dependabot config the agent writes when the file is missing or weak.
  const DEPENDABOT_YAML = [
    'version: 2',
    'updates:',
    '  - package-ecosystem: "npm"',
    '    directory: "/"',
    '    schedule:',
    '      interval: "weekly"',
    '    open-pull-requests-limit: 5',
    '',
  ].join('\n');

  // The README license section the agent writes when the section is missing or weak.
  const README_LICENSE_MD = [
    '## License',
    '',
    'MIT. See [LICENSE](LICENSE).',
    '',
    'Made by [ezurinho](https://github.com/ezurinho).',
    '',
  ].join('\n');

  // The README install steps the agent writes when the section is missing or weak.
  const README_INSTALL_MD = [
    '## Install',
    '',
    '1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome, Edge, Firefox, or another browser that supports userscripts.',
    '2. Open the [raw userscript](https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js). Tampermonkey opens the install page.',
    '3. Open `https://discord.com/channels/` in the same browser. Any Discord page works; the target channel can stay closed.',
    '4. The panel sits at the bottom right. Press `Alt+Shift+S` if it is hidden.',
    '',
  ].join('\n');

  function readmeLicenseSection(readme) {
    const text = String(readme || '');
    const match = /^## License\s*$/m.exec(text);
    if (!match) return '';
    const rest = text.slice(match.index + match[0].length);
    const next = rest.search(/\n## /);
    return text.slice(match.index, next === -1 ? text.length : match.index + match[0].length + next);
  }

  function readmeLicenseCheck(readme) {
    const text = String(readme || '');
    if (!/^## License\s*$/m.test(text)) return { ok: false, detail: 'README.md is missing: ## License' };
    const section = readmeLicenseSection(text);
    const missing = ['MIT', 'LICENSE'].filter((part) => section.indexOf(part) === -1);
    return missing.length
      ? { ok: false, detail: 'README.md license section is missing: ' + missing.join(', ') + '.' }
      : { ok: true, detail: 'README.md has the MIT license section.' };
  }

  function readmeInstallSection(readme) {
    const text = String(readme || '');
    const match = /^## Install\s*$/m.exec(text);
    if (!match) return '';
    const rest = text.slice(match.index + match[0].length);
    const next = rest.search(/\n## /);
    return text.slice(match.index, next === -1 ? text.length : match.index + match[0].length + next);
  }

  function readmeInstallCheck(readme) {
    const text = String(readme || '');
    if (!/^## Install\s*$/m.test(text)) return { ok: false, detail: 'README.md is missing: ## Install' };
    const section = readmeInstallSection(text);
    const missing = ['Tampermonkey', 'discord-spammer.user.js'].filter((part) => section.indexOf(part) === -1);
    return missing.length
      ? { ok: false, detail: 'README.md install section is missing: ' + missing.join(', ') + '.' }
      : { ok: true, detail: 'README.md has the install steps.' };
  }

  function packageEnginesCheck(pkg) {
    const node = pkg && pkg.engines && typeof pkg.engines === 'object' ? String(pkg.engines.node || '') : '';
    if (!node) return { ok: false, detail: 'package.json has no engines.node.' };
    const match = /(\d+)/.exec(node);
    const major = match ? Number(match[1]) : 0;
    return major >= 22
      ? { ok: true, detail: 'package.json asks for Node 22 or newer.' }
      : { ok: false, detail: 'package.json engines.node must be 22 or newer.' };
  }

  function packageMetadataCheck(pkg) {
    const license = pkg && typeof pkg.license === 'string' ? pkg.license.trim() : '';
    const missing = [];
    if (license !== 'MIT') missing.push('MIT license');
    if (!pkg || pkg.private !== true) missing.push('"private": true');
    return missing.length
      ? { ok: false, detail: 'package.json needs: ' + missing.join(', ') + '.' }
      : { ok: true, detail: 'package.json has the MIT license and is private.' };
  }

  function dependabotCheck(text) {
    if (text == null) return { ok: false, detail: '.github/dependabot.yml is missing.' };
    if (String(text).trim().length < 40) return { ok: false, detail: '.github/dependabot.yml is too short.' };
    const issues = [];
    if (!/^\s*version:\s*2\s*$/m.test(text)) issues.push('version 2');
    if (!/package-ecosystem:\s*["']?npm["']?/i.test(text)) issues.push('npm ecosystem');
    if (!/directory:\s*["']?\/["']?/.test(text)) issues.push('root directory');
    if (!/interval:\s*["']?weekly["']?/i.test(text)) issues.push('weekly schedule');
    return issues.length
      ? { ok: false, detail: '.github/dependabot.yml is missing: ' + issues.join(', ') + '.' }
      : { ok: true, detail: '.github/dependabot.yml checks npm weekly.' };
  }

  function contributingCheck(text) {
    if (text == null) return { ok: false, detail: 'CONTRIBUTING.md is missing.' };
    if (String(text).trim().length < 40) return { ok: false, detail: 'CONTRIBUTING.md is too short.' };
    const missing = CONTRIBUTING_MARKERS.filter((marker) => String(text).indexOf(marker) === -1);
    return missing.length
      ? { ok: false, detail: 'CONTRIBUTING.md is missing: ' + missing.join(', ') + '.' }
      : { ok: true, detail: 'CONTRIBUTING.md has the contributor guide.' };
  }

  function gitignoreCheck(text) {
    if (text == null) return { ok: false, missing: GITIGNORE_LINES.slice(), detail: '.gitignore is missing.' };
    const lines = String(text).split('\n').map((line) => line.trim());
    const missing = GITIGNORE_LINES.filter((line) => lines.indexOf(line) === -1);
    return missing.length
      ? { ok: false, missing, detail: '.gitignore is missing: ' + missing.join(', ') + '.' }
      : { ok: true, missing: [], detail: '.gitignore ignores node_modules/, agent temp files and logs.' };
  }

  // Words that are Spanish and not English. The list is used on the copy a
  // user or a contributor reads. Short words that English shares stay out.
  const SPANISH_WORDS = [
    'para', 'por', 'una', 'uno', 'como', 'pero', 'más', 'también', 'desde',
    'hasta', 'cuando', 'donde', 'todos', 'esta', 'este', 'esto', 'muy',
    'sobre', 'entre', 'cada', 'otro', 'otra', 'puede', 'hacer', 'tiene',
    'usar', 'archivo', 'versión', 'código', 'prueba', 'captura', 'ventana',
    'navegador', 'ajuste', 'botón', 'mensaje', 'enviar', 'cola', 'hora',
    'día', 'hoy', 'ahora', 'aquí', 'allí', 'porque', 'siempre', 'nunca',
    'nada', 'algo', 'mucho', 'poco', 'bien', 'ejecuta', 'abre', 'cierra',
    'guarda', 'carga', 'lista', 'nuevo', 'nueva', 'hecho', 'funciona',
    'los', 'las', 'está', 'están', 'tambien', 'despues', 'aqui', 'alli',
  ];
  const ACCENT_RE = /[áéíóúüñ¿¡]/i;

  const README_AGENT_SECTION = [
    '## Repo agent',
    '',
    'Discord Spammer has a small repo agent that keeps the repo healthy. It does not use an LLM and it is not a chat bot. It runs the same loop on every repo:',
    '',
    '1. **Observe**: read the version, build state, checksums, docs list with descriptions, stale docs entries, npm scripts, README truth, README license section, README install steps, Node engine, package metadata, English check, memory file and memory history match, observation snapshot, research note, round note, changelog entry, security policy, license file, contributing guide, .gitignore lines, Dependabot config, leftover temp files, expired blocks, unit tests, the last CI state and the git state in one command. Each file is read once per observation, tests run with at most two files at a time to keep CPU use lower, repeated observations reuse the saved test result when the files did not change, and a CI result is reused while the git head stays the same.',
    '2. **Decide**: rank safe actions with a context-aware, recency-weighted success rate for each action kind and context. Older results fade with a 7 day half-life, and a failure streak lowers the score. Blocked actions (two failures in a row) wait for a cooldown that doubles on each failed retry, from 24 hours up to 7 days; when the top action is blocked the agent tries the next one. When the top action has a recent failure or a falling trend and another unblocked action with a base of 0.6 or more has a better learned rate, the agent tries the healthier action first. When the top action was already tried 5 or more times, or 3 or more times after a recent failure, the agent tries an untried lower action once; after 5 tries on the top action it also gives a low-confidence action (2 tries) one try when its score is close enough; after 8 tries on the top action it gives a one-try action with a past success and a base of 0.55 or more one more try (`single_try_action`). After 12 tries on the top action it gives a medium-confidence action (3 to 7 tries, base 0.6 or more, fast rate 0.75 or more, and score at least 50% of the top score) one try when it is not blocked (`medium_confidence_action`).',
    '3. **Act**: apply one action for real, like syncing the version files, rebuilding the bundle, refreshing the checksums, fixing the README docs list or a missing description, fixing the README license section, fixing the README install steps, setting the Node engine, fixing the package metadata, creating the Dependabot config, pruning stale docs entries, syncing the npm scripts, creating or updating a research note, round note, changelog entry, security policy, license file or contributing guide, fixing the .gitignore file, creating a missing or weak CI workflow, repairing memory stats that do not match the history, cleaning leftover temp files, pruning expired blocks or saving the latest observation snapshot. Actions are safe and idempotent.',
    '4. **Learn**: save every result in `.agent/memory.json`. The plain rate for each kind is `(wins + 1) / (wins + losses + 2)`, and the score also uses a recency-weighted rate with context awareness, so good actions rank higher over time and recent results matter more. A success resets the failure streak, clears a block and grows the win streak. `status` shows the confidence, the context stats, the recent window, the fast rate (alpha 0.6 over the newest 5 outcomes), the loss and win streaks, the best win streak and the trend for each kind, plus the last error for each blocked entry. Ties break by confidence, win streak and best win streak. When `status` gets a `now` clock, its recent and fast rates fade with the same 7 day half-life as the decision score.',
    '',
    'The CHECK tab shows one line: `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`. The panel keeps its own copy in browser storage.',
    '',
    'Run it from the repo root:',
    '',
    '```sh',
    'node tools/agent-cli.mjs run             # one cycle',
    'node tools/agent-cli.mjs run --dry-run   # observe and decide only',
    'node tools/agent-cli.mjs run --json      # one cycle as JSON',
    'node tools/agent-cli.mjs run --tests-json result.json  # reuse a saved test result',
    'node tools/agent-cli.mjs status          # memory summary',
    'node tools/agent-cli.mjs reset-memory    # archive memory and start fresh',
    '```',
    '',
    'Memory lives in `.agent/memory.json` and the last saved observation in `.agent/observation.json`. Example report line:',
    '',
    '`agent: Fix the README docs list · hit rate 75% (3/4) · 0 blocked`',
  ].join('\n');

  function toInt(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  function makeMemory() {
    return { version: MEMORY_VERSION, stats: {}, blocked: [], history: [] };
  }

  function normalizeMemory(raw) {
    let source = raw;
    if (typeof source === 'string') {
      try { source = JSON.parse(source); } catch (_) { source = null; }
    }
    if (!source || typeof source !== 'object' || Array.isArray(source)) return makeMemory();
    const out = makeMemory();
    if (source.stats && typeof source.stats === 'object' && !Array.isArray(source.stats)) {
      for (const kind of Object.keys(source.stats)) {
        const stat = source.stats[kind];
        if (!stat || typeof stat !== 'object') continue;
        const wins = toInt(stat.wins);
        const losses = toInt(stat.losses);
        const tries = Math.max(toInt(stat.tries), wins + losses);
        out.stats[kind] = {
          wins,
          losses,
          tries,
          last: typeof stat.last === 'string' ? stat.last : '',
        };
      }
    }
    if (Array.isArray(source.history)) {
      const entries = [];
      for (const item of source.history) {
        if (!item || typeof item !== 'object') continue;
        if (typeof item.kind !== 'string' || !item.kind) continue;
        entries.push({
          ts: typeof item.ts === 'string' ? item.ts : '',
          kind: item.kind,
          context: typeof item.context === 'string' ? item.context : '',
          score: Number.isFinite(Number(item.score)) ? Number(item.score) : 0,
          ok: item.ok === true,
          detail: typeof item.detail === 'string' ? item.detail : '',
        });
      }
      out.history = entries.slice(-HISTORY_MAX);
    }
    if (Array.isArray(source.blocked)) {
      const seen = {};
      for (const item of source.blocked) {
        if (!item || typeof item !== 'object') continue;
        if (typeof item.kind !== 'string' || !item.kind) continue;
        if (typeof item.context !== 'string') continue;
        const key = item.kind + '\u0000' + item.context;
        if (seen[key]) continue;
        seen[key] = true;
        out.blocked.push({
          kind: item.kind,
          context: item.context,
          failures: Math.max(BLOCKED_AFTER, toInt(item.failures)),
          since: typeof item.since === 'string' ? item.since : '',
        });
      }
    }
    return out;
  }

  function memoryValid(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, detail: 'Memory is not a JSON object.' };
    }
    if (raw.version !== MEMORY_VERSION) {
      return { ok: false, detail: 'Memory version must be ' + MEMORY_VERSION + '.' };
    }
    if (!raw.stats || typeof raw.stats !== 'object' || Array.isArray(raw.stats)) {
      return { ok: false, detail: 'Memory stats must be an object.' };
    }
    if (!Array.isArray(raw.blocked)) return { ok: false, detail: 'Memory blocked must be a list.' };
    if (!Array.isArray(raw.history)) return { ok: false, detail: 'Memory history must be a list.' };
    if (raw.history.length > HISTORY_MAX) {
      return { ok: false, detail: 'Memory history is over ' + HISTORY_MAX + ' entries.' };
    }
    for (const entry of raw.history) {
      if (!entry || typeof entry !== 'object' || typeof entry.kind !== 'string' || typeof entry.context !== 'string' || typeof entry.ok !== 'boolean') {
        return { ok: false, detail: 'Memory history has a bad entry.' };
      }
    }
    for (const item of raw.blocked) {
      if (!item || typeof item !== 'object' || typeof item.kind !== 'string' || typeof item.context !== 'string' || !(Number(item.failures) >= BLOCKED_AFTER)) {
        return { ok: false, detail: 'Memory blocked has a bad entry.' };
      }
    }
    for (const kind of Object.keys(raw.stats)) {
      const stat = raw.stats[kind];
      if (!stat || typeof stat !== 'object' || !Number.isFinite(stat.wins) || !Number.isFinite(stat.losses) || !Number.isFinite(stat.tries)) {
        return { ok: false, detail: 'Memory stats for ' + kind + ' are bad.' };
      }
    }
    return {
      ok: true,
      detail: raw.history.length + ' history entries · ' + Object.keys(raw.stats).length + ' kinds · ' + raw.blocked.length + ' blocked',
    };
  }

  function totalWins(memory) {
    const m = normalizeMemory(memory);
    return Object.keys(m.stats).reduce((sum, kind) => sum + m.stats[kind].wins, 0);
  }

  function totalTries(memory) {
    const m = normalizeMemory(memory);
    return Object.keys(m.stats).reduce((sum, kind) => sum + m.stats[kind].tries, 0);
  }

  // Laplace prior: starts at 0.5 and moves with every real outcome.
  function rate(memory, kind) {
    const m = normalizeMemory(memory);
    const stat = m.stats[kind] || { wins: 0, losses: 0, tries: 0, last: '' };
    return (stat.wins + 1) / (stat.wins + stat.losses + 2);
  }

  function hitRate(memory) {
    const tries = totalTries(memory);
    return tries > 0 ? totalWins(memory) / tries : 0;
  }

  // An outcome older than the half-life moves the rate less. When no clock is
  // given the plain alpha is used, so saved reports stay the same.
  function decayAlpha(entry, now, alpha) {
    if (!now) return alpha;
    const at = Date.parse(now);
    const ts = Date.parse(entry && entry.ts);
    if (!Number.isFinite(at) || !Number.isFinite(ts)) return alpha;
    const age = Math.max(0, at - ts);
    return alpha * Math.pow(0.5, age / RECENCY_HALF_LIFE_MS);
  }

  // Exponential moving average over the saved outcomes, oldest first. It
  // starts at the 0.5 prior and reacts faster than the plain Laplace rate.
  function emaRate(entries, now, alpha) {
    const step = alpha == null ? RECENCY_ALPHA : alpha;
    let value = 0.5;
    for (const entry of entries) {
      value += decayAlpha(entry, now, step) * ((entry.ok ? 1 : 0) - value);
    }
    return value;
  }

  // Context-aware recency-weighted rate used to rank candidates. It falls back
  // to the Laplace rate when a kind has stats but no history yet. When a clock
  // is passed, old outcomes fade with a 7 day half-life.
  function learnedRate(memory, kind, context, now) {
    const m = normalizeMemory(memory);
    const kindEntries = m.history.filter((entry) => entry.kind === kind);
    const base = kindEntries.length ? emaRate(kindEntries, now) : rate(m, kind);
    if (context == null || context === '') return base;
    const ctxEntries = kindEntries.filter((entry) => entry.context === context);
    if (!ctxEntries.length) return base;
    const ctx = emaRate(ctxEntries, now);
    const weight = ctxEntries.length / (ctxEntries.length + 2);
    return weight * ctx + (1 - weight) * base;
  }

  // Faster recency rate over the newest outcomes. It reacts faster than the
  // 7 day learned rate and feeds status and the single-try exploration rule.
  function fastRate(memory, kind, context, now) {
    const m = normalizeMemory(memory);
    const kindEntries = m.history.filter((entry) => entry.kind === kind);
    if (!kindEntries.length) return rate(m, kind);
    const recent = kindEntries.slice(-FAST_RECENT_WINDOW);
    const base = emaRate(recent, now, FAST_RECENCY_ALPHA);
    if (context == null || context === '') return base;
    const ctxEntries = recent.filter((entry) => entry.context === context);
    if (!ctxEntries.length) return base;
    const ctx = emaRate(ctxEntries, now, FAST_RECENCY_ALPHA);
    const weight = ctxEntries.length / (ctxEntries.length + 1);
    return weight * ctx + (1 - weight) * base;
  }

  function kindTries(memory, kind) {
    const m = normalizeMemory(memory);
    return m.stats[kind] ? m.stats[kind].tries : 0;
  }

  // A well tried action gets an untried lower action tried once. After a
  // recent failure or a falling trend the agent explores sooner.
  function exploreThreshold(memory, kind) {
    const m = normalizeMemory(memory);
    const entries = m.history.filter((entry) => entry.kind === kind);
    if (streak(m, kind) >= 1) return EXPLORE_AFTER_FAILURE_TRIES;
    if (entries.length && recentFromEntries(entries).trend === 'down') return EXPLORE_AFTER_FAILURE_TRIES;
    return EXPLORE_AFTER_TRIES;
  }

  // A blocked action waits 24 hours, then 48, 96 and so on, capped at 7 days.
  function cooldownFor(failures) {
    const n = Math.max(BLOCKED_AFTER, toInt(failures));
    const steps = Math.min(n - BLOCKED_AFTER, 8);
    return Math.min(MAX_COOLDOWN_MS, BLOCKED_COOLDOWN_MS * Math.pow(2, steps));
  }

  // Blocked entries whose cooldown is over. The action is retryable again, so
  // the stale block is only memory noise.
  function expiredBlocks(memory, now) {
    const m = normalizeMemory(memory);
    const at = Date.parse(now || new Date().toISOString());
    if (!Number.isFinite(at)) return [];
    return m.blocked.filter((item) => {
      const since = Date.parse(item.since);
      if (!Number.isFinite(since)) return false;
      return at - since >= cooldownFor(item.failures);
    });
  }

  // Recent outcomes for a list of history entries, oldest first. The trend
  // compares the newer half with the older half of the window.
  function recentFromEntries(entries, size) {
    const limit = Math.max(2, toInt(size) || RECENT_WINDOW);
    const rows = Array.isArray(entries) ? entries.slice(-limit) : [];
    const wins = rows.filter((entry) => entry.ok).length;
    const losses = rows.length - wins;
    const half = Math.ceil(rows.length / 2);
    const newer = rows.slice(rows.length - half);
    const older = rows.slice(0, rows.length - half);
    const rateOf = (list) => (list.length ? list.filter((entry) => entry.ok).length / list.length : 0);
    let trend = 'flat';
    if (rows.length >= 2 && older.length) {
      const delta = rateOf(newer) - rateOf(older);
      if (delta > TREND_MARGIN) trend = 'up';
      else if (delta < -TREND_MARGIN) trend = 'down';
    }
    return {
      window: limit,
      tries: rows.length,
      wins,
      losses,
      hit_rate: rows.length ? wins / rows.length : 0,
      trend,
    };
  }

  function recentStats(memory, size) {
    return recentFromEntries(normalizeMemory(memory).history, size);
  }

  // The saved stats must agree with the history: tries equal wins + losses,
  // no history kind is missing from stats, and a block matches the trailing
  // failures when the history is complete.
  function memoryConsistency(memory) {
    const m = normalizeMemory(memory);
    const issues = [];
    const historyCounts = {};
    for (const entry of m.history) {
      const row = historyCounts[entry.kind] || { wins: 0, losses: 0 };
      if (entry.ok) row.wins += 1;
      else row.losses += 1;
      historyCounts[entry.kind] = row;
    }
    for (const kind of Object.keys(m.stats).sort()) {
      const stat = m.stats[kind];
      if (stat.wins + stat.losses !== stat.tries) issues.push(kind + ': tries do not match wins + losses');
      const row = historyCounts[kind];
      if (row) {
        if (stat.wins < row.wins) issues.push(kind + ': wins are lower than history');
        if (stat.losses < row.losses) issues.push(kind + ': losses are lower than history');
      }
    }
    for (const kind of Object.keys(historyCounts).sort()) {
      if (!m.stats[kind]) issues.push(kind + ': history has entries but stats are missing');
    }
    if (m.history.length < HISTORY_MAX) {
      for (const item of m.blocked) {
        const hasRows = m.history.some((entry) => entry.kind === item.kind && entry.context === item.context);
        if (!hasRows) continue;
        const live = streak(m, item.kind, item.context);
        if (live < BLOCKED_AFTER) issues.push(item.kind + '/' + item.context + ': block has no failure streak');
        else if (item.failures !== live) issues.push(item.kind + '/' + item.context + ': block failures do not match history');
      }
    }
    return {
      ok: issues.length === 0,
      issues,
      detail: issues.length ? issues.length + ' memory issue(s): ' + issues[0] : 'Memory stats and history match.',
    };
  }

  // Rebuild stats from the history when they disagree, and drop blocks that
  // the history no longer supports. Safe to run twice.
  function repairMemoryData(memory) {
    const m = normalizeMemory(memory);
    const historyCounts = {};
    for (const entry of m.history) {
      const row = historyCounts[entry.kind] || { wins: 0, losses: 0, last: '' };
      if (entry.ok) row.wins += 1;
      else row.losses += 1;
      if (entry.ts && entry.ts > row.last) row.last = entry.ts;
      historyCounts[entry.kind] = row;
    }
    const kinds = {};
    for (const kind of Object.keys(m.stats)) kinds[kind] = true;
    for (const kind of Object.keys(historyCounts)) kinds[kind] = true;
    const stats = {};
    for (const kind of Object.keys(kinds).sort()) {
      const stat = m.stats[kind] || { wins: 0, losses: 0, tries: 0, last: '' };
      const row = historyCounts[kind] || { wins: 0, losses: 0, last: '' };
      const wins = Math.max(stat.wins, row.wins);
      let losses = Math.max(stat.losses, row.losses);
      let tries = Math.max(stat.tries, wins + losses);
      if (tries > wins + losses) losses = tries - wins;
      tries = Math.max(tries, wins + losses);
      const statAt = Date.parse(stat.last);
      const last = row.last || (Number.isFinite(statAt) ? stat.last : '');
      if (tries === 0 && wins === 0 && losses === 0 && !last) continue;
      stats[kind] = { wins, losses, tries, last };
    }
    const blocked = [];
    for (const item of m.blocked) {
      if (m.history.length < HISTORY_MAX) {
        const hasRows = m.history.some((entry) => entry.kind === item.kind && entry.context === item.context);
        if (hasRows) {
          const live = streak(m, item.kind, item.context);
          if (live < BLOCKED_AFTER) continue;
          blocked.push({ kind: item.kind, context: item.context, failures: live, since: item.since });
          continue;
        }
      }
      blocked.push({ kind: item.kind, context: item.context, failures: item.failures, since: item.since });
    }
    return { version: MEMORY_VERSION, stats, blocked, history: m.history };
  }

  // Wins, losses and streak for each context a kind ran in, built from history.
  function contextStats(memory, kind, now) {
    const m = normalizeMemory(memory);
    const at = now ? String(now) : '';
    const entries = m.history.filter((entry) => entry.kind === kind);
    const names = [];
    for (const entry of entries) {
      if (entry.context && names.indexOf(entry.context) === -1) names.push(entry.context);
    }
    names.sort();
    const out = {};
    for (const ctx of names) {
      const rows = entries.filter((entry) => entry.context === ctx);
      const wins = rows.filter((entry) => entry.ok).length;
      const losses = rows.length - wins;
      const conf = confidence(rows.length);
      out[ctx] = {
        wins,
        losses,
        tries: rows.length,
        rate: (wins + 1) / (wins + losses + 2),
        weighted_rate: emaRate(rows, at),
        fast_rate: fastRate(m, kind, ctx, at),
        confidence: conf.value,
        confidence_label: conf.label,
        streak: streak(m, kind, ctx),
        win_streak: winStreak(m, kind, ctx),
        best_win_streak: longestWinStreak(m, kind, ctx),
        trend: recentFromEntries(rows).trend,
        recent: recentFromEntries(rows),
        last: rows.length ? rows[rows.length - 1].ts : '',
      };
    }
    return out;
  }

  // Consecutive failures at the end of the history for a kind (and context).
  // A success ends the streak, so it resets to zero.
  function streak(memory, kind, context) {
    const m = normalizeMemory(memory);
    let count = 0;
    for (let i = m.history.length - 1; i >= 0; i -= 1) {
      const entry = m.history[i];
      if (entry.kind !== kind) continue;
      if (context != null && context !== '' && entry.context !== context) continue;
      if (entry.ok) break;
      count += 1;
    }
    return count;
  }

  // Consecutive successes at the end of the history for a kind (and context).
  function winStreak(memory, kind, context) {
    const m = normalizeMemory(memory);
    let count = 0;
    for (let i = m.history.length - 1; i >= 0; i -= 1) {
      const entry = m.history[i];
      if (entry.kind !== kind) continue;
      if (context != null && context !== '' && entry.context !== context) continue;
      if (!entry.ok) break;
      count += 1;
    }
    return count;
  }

  // Longest run of successes in the history for a kind (and context).
  function longestWinStreak(memory, kind, context) {
    const m = normalizeMemory(memory);
    let best = 0;
    let run = 0;
    for (const entry of m.history) {
      if (entry.kind !== kind) continue;
      if (context != null && context !== '' && entry.context !== context) continue;
      if (entry.ok) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    return best;
  }

  function confidence(tries) {
    const n = toInt(tries);
    const value = n / (n + CONFIDENCE_PRIOR);
    const label = n === 0 ? 'none' : n < 3 ? 'low' : n < 8 ? 'medium' : 'high';
    return { value, label };
  }

  function cooldownLeft(memory, kind, context, now) {
    const m = normalizeMemory(memory);
    const item = m.blocked.find((entry) => entry.kind === kind && entry.context === context);
    if (!item) return 0;
    const wait = cooldownFor(item.failures);
    if (!now) return wait;
    const since = Date.parse(item.since);
    const at = Date.parse(now);
    if (!Number.isFinite(since) || !Number.isFinite(at)) return wait;
    return Math.max(0, wait - (at - since));
  }

  function retryAt(item) {
    const since = Date.parse(item && item.since);
    if (!Number.isFinite(since)) return '';
    return new Date(since + cooldownFor(item && item.failures)).toISOString();
  }

  function titleFor(kind) {
    return TITLES[kind] || String(kind || 'action');
  }

  function lastFailure(memory, kind, context) {
    const m = normalizeMemory(memory);
    for (let i = m.history.length - 1; i >= 0; i -= 1) {
      const entry = m.history[i];
      if (entry.kind === kind && entry.context === context && !entry.ok) return entry;
    }
    return null;
  }

  function reportLine(title, memory) {
    const m = normalizeMemory(memory);
    const wins = totalWins(m);
    const tries = totalTries(m);
    const pct = tries > 0 ? Math.round((wins / tries) * 100) : 0;
    return 'agent: ' + (title || 'nothing to do') + ' · hit rate ' + pct + '% (' + wins + '/' + tries + ') · ' + m.blocked.length + ' blocked';
  }

  function summary(memory, options) {
    const m = normalizeMemory(memory);
    const now = options && options.now ? String(options.now) : '';
    const wins = totalWins(m);
    const tries = totalTries(m);
    const perKind = {};
    for (const kind of Object.keys(m.stats).sort()) {
      const stat = m.stats[kind];
      const conf = confidence(stat.tries);
      const kindEntries = m.history.filter((entry) => entry.kind === kind);
      perKind[kind] = {
        wins: stat.wins,
        losses: stat.losses,
        tries: stat.tries,
        rate: rate(m, kind),
        weighted_rate: learnedRate(m, kind, null, now),
        fast_rate: fastRate(m, kind, null, now),
        confidence: conf.value,
        confidence_label: conf.label,
        streak: streak(m, kind),
        win_streak: winStreak(m, kind),
        best_win_streak: longestWinStreak(m, kind),
        trend: recentFromEntries(kindEntries).trend,
        recent: recentFromEntries(kindEntries),
        contexts: contextStats(m, kind, now),
        last: stat.last || '',
      };
    }
    const last = m.history.length ? m.history[m.history.length - 1] : null;
    const out = {
      version: MEMORY_VERSION,
      hit_rate: tries > 0 ? wins / tries : 0,
      wins,
      tries,
      per_kind: perKind,
      blocked: m.blocked.map((item) => {
        const failed = lastFailure(m, item.kind, item.context);
        return {
          kind: item.kind,
          context: item.context,
          failures: item.failures,
          since: item.since,
          cooldown_ms: cooldownFor(item.failures),
          retry_at: retryAt(item),
          last_detail: failed ? String(failed.detail || '') : '',
          last_failed_at: failed ? String(failed.ts || '') : '',
        };
      }),
      cooldown_ms: BLOCKED_COOLDOWN_MS,
      max_cooldown_ms: MAX_COOLDOWN_MS,
      recent: recentStats(m),
      recency_alpha: RECENCY_ALPHA,
      recency_half_life_ms: RECENCY_HALF_LIFE_MS,
      fast_recency_alpha: FAST_RECENCY_ALPHA,
      fast_recent_window: FAST_RECENT_WINDOW,
      streak_penalty: STREAK_PENALTY,
      explore_after_tries: EXPLORE_AFTER_TRIES,
      single_try_after_tries: SINGLE_TRY_AFTER_TRIES,
      medium_try_after_tries: MEDIUM_TRY_AFTER_TRIES,
      medium_confidence_min_tries: MEDIUM_CONFIDENCE_MIN_TRIES,
      medium_confidence_max_tries: MEDIUM_CONFIDENCE_MAX_TRIES,
      medium_fast_min: MEDIUM_FAST_MIN,
      medium_score_ratio: MEDIUM_SCORE_RATIO,
      time_aware: Boolean(now),
      last: last ? Object.assign({}, last) : null,
      history_count: m.history.length,
    };
    out.report_line = reportLine(last ? titleFor(last.kind) : 'waiting for the first run', m);
    return out;
  }

  function isBlocked(memory, kind, context, now) {
    const m = normalizeMemory(memory);
    const item = m.blocked.find((entry) => entry.kind === kind && entry.context === context);
    if (!item) return false;
    if (!now) return true;
    return cooldownLeft(m, kind, context, now) > 0;
  }

  // A saved CI result stays good while the local git head is the same and the
  // run is no longer in flight, so repeated cycles skip the gh call.
  function cachedCi(savedObservation, git) {
    const saved = savedObservation && savedObservation.ci;
    if (!saved || typeof saved !== 'object' || !saved.workflow) return null;
    const head = String(git && git.head || '');
    if (!head || saved.local_head !== head) return null;
    const status = String(saved.status || '');
    if (!status || status === 'unknown' || status === 'in_progress' || status === 'queued' || status === 'waiting' || status === 'pending') return null;
    return Object.assign({}, saved);
  }

  // A CI workflow should run with read-only permissions, pinned actions and
  // no saved checkout credentials.
  function workflowIssues(text) {
    const lines = String(text || '').split('\n');
    const issues = [];
    const permissions = lines.some((line) => /^\s*permissions:\s*$/.test(line));
    const readOnly = lines.some((line) => /^\s*contents:\s*read\s*$/.test(line));
    if (!permissions || !readOnly) issues.push('no read-only permissions');
    const uses = lines.filter((line) => /^\s*(?:-\s*)?uses:/.test(line));
    const pinned = uses.every((line) => {
      const value = line.replace(/#.*$/, '').replace(/^\s*(?:-\s*)?uses:\s*/, '').trim();
      return /^[^@\s]+@[0-9a-f]{40}$/i.test(value);
    });
    if (uses.length && !pinned) issues.push('actions are not pinned to commit SHAs');
    if (!lines.some((line) => /^\s*persist-credentials:\s*false\s*$/.test(line))) {
      issues.push('checkout keeps credentials');
    }
    return issues;
  }

  // One git command gives the head, branch, ahead, behind and dirty state.
  function parseGitStatusV2(stdout) {
    const lines = String(stdout || '').split('\n').filter((line) => line.trim() !== '');
    const out = { head: '', branch: '', dirty: false, dirty_files: 0, ahead: 0, behind: 0 };
    for (const line of lines) {
      if (line.indexOf('# branch.oid ') === 0) {
        const oid = line.slice('# branch.oid '.length).trim();
        if (/^[0-9a-f]{4,}$/i.test(oid)) out.head = oid.slice(0, 7);
      } else if (line.indexOf('# branch.head ') === 0) {
        const name = line.slice('# branch.head '.length).trim();
        out.branch = name === '(detached)' ? 'HEAD' : name;
      } else if (line.indexOf('# branch.ab ') === 0) {
        const match = /\+(\d+)\s+-(\d+)/.exec(line);
        if (match) {
          out.ahead = Number(match[1]);
          out.behind = Number(match[2]);
        }
      } else if (line.charAt(0) !== '#') {
        out.dirty = true;
        out.dirty_files += 1;
      }
    }
    return out;
  }

  function resolveMemory(options) {
    if (options && options.stats && options.blocked && options.history) return normalizeMemory(options);
    if (options && options.memory) return normalizeMemory(options.memory);
    try {
      const env = getEnv(options || {});
      return normalizeMemory(env.loadMemory() || makeMemory());
    } catch (_) {
      return makeMemory();
    }
  }

  function decide(observation, options) {
    const obs = observation || {};
    const memory = resolveMemory(options);
    const now = options && options.now ? String(options.now) : '';
    const checks = {};
    for (const check of Array.isArray(obs.checks) ? obs.checks : []) {
      if (check && check.name) checks[check.name] = check;
    }
    const raw = [];
    function add(kind, context, reason, base, expected) {
      const id = kind + ':' + context;
      const existing = raw.find((item) => item.id === id);
      if (existing) {
        if (base > existing.base) {
          existing.base = base;
          existing.reason = String(reason || '');
          existing.expected = expected;
        }
        return;
      }
      raw.push({
        id,
        kind,
        context,
        title: titleFor(kind),
        reason: String(reason || ''),
        base,
        expected,
      });
    }
    if (checks.version_sync && !checks.version_sync.ok) {
      add('sync_versions', 'versions', checks.version_sync.detail, 0.95, 'package-lock.json and src/ui.js match package.json');
    }
    if (checks.memory_valid && !checks.memory_valid.ok) {
      add('repair_memory', 'memory', checks.memory_valid.detail, 0.9, '.agent/memory.json matches the schema');
    }
    if (checks.memory_consistent && !checks.memory_consistent.ok) {
      add('repair_memory', 'memory', checks.memory_consistent.detail, 0.86, '.agent/memory.json stats and history match');
    }
    if (checks.bundle_current && !checks.bundle_current.ok) {
      add('rebuild_bundle', 'bundle', checks.bundle_current.detail, 0.88, 'discord-spammer.user.js, discord-spammer.meta.js and SHA256SUMS.txt are current');
    }
    if (checks.checksums && !checks.checksums.ok) {
      add('refresh_checksums', 'checksums', checks.checksums.detail, 0.84, 'SHA256SUMS.txt matches the built files');
    }
    if (checks.docs_index && !checks.docs_index.ok) {
      add('fix_docs_index', 'readme', checks.docs_index.detail, 0.72, 'every docs/ROUND*.md and docs/research/round-*.md file is listed in README.md');
    }
    if (checks.docs_stale && !checks.docs_stale.ok) {
      add('prune_docs_index', 'readme', checks.docs_stale.detail, 0.6, 'every docs list line in README.md points to a real file');
    }
    if (checks.readme_agent && !checks.readme_agent.ok) {
      add('fix_readme_agent_section', 'readme', checks.readme_agent.detail, 0.68, 'README.md has the Repo agent section with the loop, CLI commands and memory path');
    }
    if (checks.readme_test_count && !checks.readme_test_count.ok) {
      add('sync_readme_test_count', 'readme', checks.readme_test_count.detail, 0.64, 'README.md shows the real unit test count');
    }
    if (checks.package_scripts && !checks.package_scripts.ok) {
      add('sync_package_scripts', 'package', checks.package_scripts.detail, 0.56, 'package.json has the core npm scripts');
    }
    if (checks.research_note && !checks.research_note.ok) {
      add('create_research_note', 'docs', checks.research_note.detail, 0.7, 'docs/research/round-<version>.md exists with real notes');
    }
    if (checks.round_note && !checks.round_note.ok) {
      add('create_round_note', 'docs', checks.round_note.detail, 0.66, 'docs/ROUND<N>.md exists for the current version');
    }
    if (checks.changelog_entry && !checks.changelog_entry.ok) {
      add('create_changelog_entry', 'changelog', checks.changelog_entry.detail, 0.64, 'CHANGELOG.md has a dated entry with a bullet for the current version');
    }
    if (checks.security_policy && !checks.security_policy.ok) {
      add('create_security_policy', 'security', checks.security_policy.detail, 0.74, 'SECURITY.md has the security policy');
    }
    if (checks.license_file && !checks.license_file.ok) {
      add('create_license', 'license', checks.license_file.detail, 0.76, 'LICENSE has the MIT license');
    }
    if (checks.contributing_guide && !checks.contributing_guide.ok) {
      add('create_contributing', 'contributing', checks.contributing_guide.detail, 0.7, 'CONTRIBUTING.md has setup steps, test commands and pull request notes');
    }
    if (checks.gitignore && !checks.gitignore.ok) {
      add('fix_gitignore', 'gitignore', checks.gitignore.detail, 0.62, '.gitignore ignores node_modules/, agent temp files and logs');
    }
    if (checks.readme_license && !checks.readme_license.ok) {
      add('fix_readme_license', 'license', checks.readme_license.detail, 0.66, 'README.md has a License section that names MIT and links LICENSE');
    }
    if (checks.readme_install && !checks.readme_install.ok) {
      add('fix_readme_install', 'readme', checks.readme_install.detail, 0.65, 'README.md has install steps for Tampermonkey and the userscript');
    }
    if (checks.package_engines && !checks.package_engines.ok) {
      add('fix_package_engines', 'package', checks.package_engines.detail, 0.6, 'package.json asks for Node 22 or newer');
    }
    if (checks.package_metadata && !checks.package_metadata.ok) {
      add('fix_package_metadata', 'package', checks.package_metadata.detail, 0.62, 'package.json has the MIT license and is private');
    }
    if (checks.dependabot_config && !checks.dependabot_config.ok) {
      add('create_dependabot_config', 'dependabot', checks.dependabot_config.detail, 0.57, '.github/dependabot.yml checks npm weekly');
    }
    if (checks.ci_workflow && !checks.ci_workflow.ok) {
      add('create_ci_workflow', 'workflow', checks.ci_workflow.detail, 0.58, '.github/workflows/check.yml runs npm run check');
    }
    if (checks.agent_clean && !checks.agent_clean.ok) {
      add('clean_temp_files', 'agent', checks.agent_clean.detail, 0.5, 'no leftover .agent/*.tmp-* files');
    }
    if (checks.blocks_fresh && !checks.blocks_fresh.ok) {
      const expired = expiredBlocks(memory, now || new Date().toISOString());
      const needed = raw.some((candidate) => expired.some((item) => item.kind === candidate.kind && item.context === candidate.context));
      if (expired.length && !needed) add('prune_blocks', 'memory', checks.blocks_fresh.detail, 0.42, 'no expired blocks in .agent/memory.json');
    }
    const observationReason = checks.observation_current && !checks.observation_current.ok
      ? checks.observation_current.detail
      : 'Keep the latest real repo observation for the next cycle.';
    add('save_observation', 'observation', observationReason, 0.3, OBSERVATION_FILE + ' matches the current observation');
    const candidates = raw.map((candidate) => {
      const learned = learnedRate(memory, candidate.kind, candidate.context, now || null);
      const left = cooldownLeft(memory, candidate.kind, candidate.context, now || null);
      const fails = streak(memory, candidate.kind, candidate.context);
      const conf = confidence(kindTries(memory, candidate.kind));
      return Object.assign({}, candidate, {
        score: candidate.base * (0.25 + 0.75 * learned) / (1 + STREAK_PENALTY * fails),
        learned_rate: learned,
        fast_rate: fastRate(memory, candidate.kind, candidate.context, now || null),
        confidence: conf.value,
        confidence_label: conf.label,
        streak: fails,
        win_streak: winStreak(memory, candidate.kind, candidate.context),
        best_win_streak: longestWinStreak(memory, candidate.kind, candidate.context),
        blocked: left > 0,
        cooldown_left_ms: left,
      });
    });
    candidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.base !== a.base) return b.base - a.base;
      if (b.confidence !== a.confidence) return b.confidence - a.confidence;
      if (b.win_streak !== a.win_streak) return b.win_streak - a.win_streak;
      if (b.best_win_streak !== a.best_win_streak) return b.best_win_streak - a.best_win_streak;
      if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1;
      return a.context < b.context ? -1 : a.context > b.context ? 1 : 0;
    });
    return candidates;
  }

  function applyLearn(memory, candidate, result, ts) {
    const m = normalizeMemory(memory);
    const kind = String(candidate && candidate.kind || 'unknown');
    const context = String(candidate && candidate.context || '');
    const ok = Boolean(result && result.ok);
    const detail = String(result && result.detail != null ? result.detail : (ok ? 'Done.' : 'Failed.')).slice(0, 300);
    const score = Math.round((Number(candidate && candidate.score) || 0) * 10000) / 10000;
    const stat = m.stats[kind] || { wins: 0, losses: 0, tries: 0, last: '' };
    stat.tries += 1;
    if (ok) stat.wins += 1;
    else stat.losses += 1;
    stat.last = ts;
    m.stats[kind] = stat;
    m.history.push({ ts, kind, context, score, ok, detail });
    if (m.history.length > HISTORY_MAX) m.history = m.history.slice(-HISTORY_MAX);
    if (ok) {
      m.blocked = m.blocked.filter((item) => !(item.kind === kind && item.context === context));
    } else {
      let streak = 0;
      for (let i = m.history.length - 1; i >= 0; i -= 1) {
        const entry = m.history[i];
        if (entry.kind !== kind || entry.context !== context) continue;
        if (entry.ok) break;
        streak += 1;
      }
      if (streak >= BLOCKED_AFTER) {
        const existing = m.blocked.find((item) => item.kind === kind && item.context === context);
        if (existing) {
          existing.failures = streak;
          existing.since = ts;
        } else {
          m.blocked.push({ kind, context, failures: streak, since: ts });
        }
      }
    }
    return m;
  }

  function learn(candidate, result, options) {
    const opts = options || {};
    const env = getEnv(opts);
    const memory = normalizeMemory(opts.memory || env.loadMemory() || makeMemory());
    const ts = opts.now || new Date().toISOString();
    const next = applyLearn(memory, candidate, result, ts);
    let persisted = true;
    if (opts.persist !== false) persisted = env.saveMemory(next) !== false;
    const out = summary(next);
    out.persisted = persisted;
    return out;
  }

  function run_cycle(options) {
    const opts = options || {};
    const env = getEnv(opts);
    const now = opts.now || new Date().toISOString();
    const observation = observe(opts);
    let memory = normalizeMemory(env.loadMemory() || makeMemory());
    const candidates = decide(observation, { memory, now });
    const skippedBlocked = candidates
      .filter((candidate) => isBlocked(memory, candidate.kind, candidate.context, now))
      .map((candidate) => candidate.id);
    let chosenIndex = candidates.findIndex((candidate) => !isBlocked(memory, candidate.kind, candidate.context, now));
    let chosen = chosenIndex >= 0 ? Object.assign({}, candidates[chosenIndex]) : null;
    let explored = false;
    let exploreReason = '';
    if (chosen && chosenIndex > 0) {
      explored = true;
      exploreReason = 'blocked_top';
    }
    const chosenEntries = chosen ? memory.history.filter((entry) => entry.kind === chosen.kind) : [];
    const falling = chosenEntries.length > 0 && recentFromEntries(chosenEntries).trend === 'down';
    if (chosen && !explored && (streak(memory, chosen.kind, chosen.context) >= 1 || falling)) {
      const healthierIndex = candidates.findIndex((candidate, i) => i !== chosenIndex
        && !isBlocked(memory, candidate.kind, candidate.context, now)
        && candidate.base >= 0.6
        && candidate.learned_rate > chosen.learned_rate);
      if (healthierIndex >= 0) {
        chosenIndex = healthierIndex;
        chosen = Object.assign({}, candidates[healthierIndex]);
        explored = true;
        exploreReason = 'healthier_action';
      }
    }
    const exploreThresholdValue = chosen ? exploreThreshold(memory, chosen.kind) : 0;
    if (chosen && !explored && kindTries(memory, chosen.kind) >= exploreThresholdValue) {
      const untriedIndex = candidates.findIndex((candidate, i) => i > chosenIndex
        && !isBlocked(memory, candidate.kind, candidate.context, now)
        && kindTries(memory, candidate.kind) === 0);
      if (untriedIndex > chosenIndex) {
        chosenIndex = untriedIndex;
        chosen = Object.assign({}, candidates[untriedIndex]);
        explored = true;
        exploreReason = 'untried_action';
      }
    }
    if (chosen && !explored && kindTries(memory, chosen.kind) >= EXPLORE_AFTER_TRIES) {
      const lowIndex = candidates.findIndex((candidate, i) => i !== chosenIndex
        && !isBlocked(memory, candidate.kind, candidate.context, now)
        && candidate.base >= 0.6
        && kindTries(memory, candidate.kind) >= 2
        && kindTries(memory, candidate.kind) < LOW_CONFIDENCE_TRIES
        && candidate.score >= chosen.score * 0.6);
      if (lowIndex >= 0) {
        chosenIndex = lowIndex;
        chosen = Object.assign({}, candidates[lowIndex]);
        explored = true;
        exploreReason = 'low_confidence_action';
      }
    }
    if (chosen && !explored && kindTries(memory, chosen.kind) >= SINGLE_TRY_AFTER_TRIES) {
      const singleIndex = candidates.findIndex((candidate, i) => i !== chosenIndex
        && !isBlocked(memory, candidate.kind, candidate.context, now)
        && candidate.base >= 0.55
        && kindTries(memory, candidate.kind) === 1
        && candidate.fast_rate >= 0.5
        && candidate.score >= chosen.score * 0.5);
      if (singleIndex >= 0) {
        chosenIndex = singleIndex;
        chosen = Object.assign({}, candidates[singleIndex]);
        explored = true;
        exploreReason = 'single_try_action';
      }
    }
    if (chosen && !explored && kindTries(memory, chosen.kind) >= MEDIUM_TRY_AFTER_TRIES) {
      const mediumIndex = candidates.findIndex((candidate, i) => i !== chosenIndex
        && !isBlocked(memory, candidate.kind, candidate.context, now)
        && candidate.base >= 0.6
        && kindTries(memory, candidate.kind) >= MEDIUM_CONFIDENCE_MIN_TRIES
        && kindTries(memory, candidate.kind) < MEDIUM_CONFIDENCE_MAX_TRIES
        && candidate.fast_rate >= MEDIUM_FAST_MIN
        && candidate.score >= chosen.score * MEDIUM_SCORE_RATIO);
      if (mediumIndex >= 0) {
        chosenIndex = mediumIndex;
        chosen = Object.assign({}, candidates[mediumIndex]);
        explored = true;
        exploreReason = 'medium_confidence_action';
      }
    }
    if (chosen) chosen = Object.assign(chosen, { explored, explore_reason: exploreReason, explore_threshold: exploreThresholdValue });
    const memoryPart = (mem) => ({
      hit_rate: mem.hit_rate,
      wins: mem.wins,
      tries: mem.tries,
      per_kind: mem.per_kind,
      blocked: mem.blocked,
    });
    if (opts.dryRun) {
      const mem = summary(memory);
      return {
        observation,
        candidates,
        chosen,
        result: null,
        memory: memoryPart(mem),
        report_line: reportLine(chosen ? chosen.title : 'nothing to do', memory),
        dry_run: true,
        explored,
        explore_reason: exploreReason,
        explore_threshold: exploreThresholdValue,
        skipped_blocked: skippedBlocked,
      };
    }
    let result = null;
    if (chosen) {
      result = act(chosen, Object.assign({}, opts, { observation }));
      memory = normalizeMemory(env.loadMemory() || memory);
      learn(chosen, result, { env, memory, now: opts.now, persist: true });
      memory = normalizeMemory(env.loadMemory() || memory);
    }
    const mem = summary(memory);
    return {
      observation,
      candidates,
      chosen,
      result,
      memory: memoryPart(mem),
      report_line: reportLine(chosen ? chosen.title : 'nothing to do', memory),
      explored,
      explore_reason: exploreReason,
      explore_threshold: exploreThresholdValue,
      skipped_blocked: skippedBlocked,
    };
  }

  function observe(options) {
    return getEnv(options || {}).observe(options || {});
  }

  function act(candidate, options) {
    return getEnv(options || {}).act(candidate, options || {});
  }

  function status(options) {
    const opts = options || {};
    const env = getEnv(opts);
    const memory = normalizeMemory(opts.memory || env.loadMemory() || makeMemory());
    return summary(memory, { now: opts.now });
  }

  // --- shared checks -------------------------------------------------------

  function uiVersion(text) {
    const match = /const VERSION = '([^']+)';/.exec(String(text || ''));
    return match ? match[1] : '';
  }

  function compareVersions(left, right) {
    const a = String(left || '').replace(/^v/i, '').split(/[.+-]/).map((part) => parseInt(part, 10)).filter((n) => Number.isFinite(n));
    const b = String(right || '').replace(/^v/i, '').split(/[.+-]/).map((part) => parseInt(part, 10)).filter((n) => Number.isFinite(n));
    const size = Math.max(a.length, b.length);
    for (let i = 0; i < size; i += 1) {
      const x = a[i] || 0;
      const y = b[i] || 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }

  function englishHits(text, withAccents) {
    const hits = [];
    const wordRe = new RegExp('(?<![A-Za-z])(' + SPANISH_WORDS.join('|') + ')(?![A-Za-z])', 'gi');
    const lines = String(text || '').split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      wordRe.lastIndex = 0;
      let match;
      while ((match = wordRe.exec(line))) {
        hits.push('line ' + (i + 1) + ': ' + match[1].toLowerCase());
        if (hits.length >= 20) return hits;
      }
      if (withAccents && ACCENT_RE.test(line)) {
        hits.push('line ' + (i + 1) + ': accented text');
        if (hits.length >= 20) return hits;
      }
    }
    return hits;
  }

  function readmeAgentSection(readme) {
    const text = String(readme || '');
    const start = text.indexOf('## Repo agent');
    if (start === -1) return '';
    const rest = text.slice(start + '## Repo agent'.length);
    const next = rest.search(/\n## /);
    return text.slice(start, next === -1 ? text.length : start + '## Repo agent'.length + next);
  }

  function readmeAgentCheck(readme) {
    const text = String(readme || '');
    if (text.indexOf('## Repo agent') === -1) return { ok: false, detail: 'README.md is missing: ## Repo agent' };
    const section = readmeAgentSection(text);
    const needed = ['node tools/agent-cli.mjs run', '.agent/memory.json', 'hit rate', '--tests-json'];
    const missing = needed.filter((part) => section.indexOf(part) === -1);
    return {
      ok: missing.length === 0,
      detail: missing.length ? 'README.md is missing: ' + missing.join(', ') : 'README.md has the Repo agent section.',
    };
  }

  function readmeTestCountCheck(readme, tests) {
    const match = /npm test\s+#\s+(\d+) tests, no dependencies/.exec(String(readme || ''));
    if (!match) return { ok: false, detail: 'README.md has no npm test count line.' };
    const total = tests && Number(tests.total) ? Number(tests.total) : 0;
    if (!total) return { ok: true, detail: 'No test result to compare.' };
    const ok = Number(match[1]) === total;
    return {
      ok,
      detail: ok ? 'README.md shows ' + total + ' tests.' : 'README.md says ' + match[1] + ' tests, real count is ' + total + '.',
    };
  }

  // The current CHANGELOG entry needs a dated heading and at least one bullet.
  function changelogEntryCheck(changelog, version) {
    const v = String(version || '');
    const text = String(changelog || '');
    if (!v) return { ok: false, detail: 'No version to check in CHANGELOG.md.' };
    const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const lines = text.split('\n');
    const headingRe = new RegExp('^## ' + esc + '(?:\\s+-\\s+(\\d{4}-\\d{2}-\\d{2}))?\\s*$');
    let idx = -1;
    let date = '';
    for (let i = 0; i < lines.length; i += 1) {
      const match = headingRe.exec(lines[i]);
      if (match) {
        idx = i;
        date = match[1] || '';
        break;
      }
    }
    if (idx === -1) return { ok: false, detail: 'CHANGELOG.md has no ' + v + ' entry.' };
    if (!date || !Number.isFinite(Date.parse(date))) return { ok: false, detail: 'CHANGELOG.md ' + v + ' entry needs a date.' };
    let hasBullet = false;
    for (let i = idx + 1; i < lines.length; i += 1) {
      if (/^## /.test(lines[i])) break;
      if (/^- \S/.test(lines[i])) {
        hasBullet = true;
        break;
      }
    }
    if (!hasBullet) return { ok: false, detail: 'CHANGELOG.md ' + v + ' entry has no bullet.' };
    return { ok: true, detail: 'CHANGELOG.md has the ' + v + ' entry.' };
  }

  function docsVersionCheck(readme, changelog, verify, version, researchExists) {
    const v = String(version || '');
    const missing = [];
    if (!v) missing.push('version');
    else {
      if (!new RegExp('^## ' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' ', 'm').test(String(changelog || ''))) missing.push('CHANGELOG.md heading');
      if (String(readme || '').indexOf(v) === -1) missing.push('README.md version');
      if (String(verify || '').indexOf('(' + v + ')') === -1) missing.push('docs/VERIFY.md heading');
      if (!researchExists) missing.push('docs/research/round-' + v + '.md');
    }
    return {
      ok: missing.length === 0,
      detail: missing.length ? 'Missing: ' + missing.join(', ') : 'Docs agree on ' + v + '.',
    };
  }

  function sameObservation(left, right) {
    if (!left || !right) return false;
    return JSON.stringify(Object.assign({}, left, { timestamp: '' })) === JSON.stringify(Object.assign({}, right, { timestamp: '' }));
  }

  function cleanTests(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    return {
      total: toInt(source.total),
      passed: toInt(source.passed),
      failed: toInt(source.failed),
      skipped: toInt(source.skipped),
      command: String(source.command || TEST_COMMAND),
    };
  }

  // --- Node environment ----------------------------------------------------

  let nodeCache = null;

  function nodeModules() {
    if (nodeCache) return nodeCache;
    if (typeof require !== 'function') return null;
    try {
      nodeCache = {
        fs: require('node:fs'),
        path: require('node:path'),
        crypto: require('node:crypto'),
        cp: require('node:child_process'),
      };
      return nodeCache;
    } catch (_) {
      return null;
    }
  }

  function nodeEnv(options) {
    const opts = options || {};
    const mods = nodeModules();
    if (!mods) throw new Error('Node modules are not available.');
    const fs = mods.fs;
    const path = mods.path;
    const crypto = mods.crypto;
    const cp = mods.cp;
    const baseDir = typeof __dirname === 'string' ? path.resolve(__dirname, '..') : process.cwd();
    const root = path.resolve(opts.root || baseDir);
    const join = (rel) => path.join(root, rel);
    const read = (rel) => {
      try { return fs.readFileSync(join(rel), 'utf8'); } catch (_) { return null; }
    };
    const exists = (rel) => {
      try { return fs.existsSync(join(rel)); } catch (_) { return false; }
    };
    const list = (rel) => {
      try { return fs.readdirSync(join(rel)); } catch (_) { return []; }
    };
    const readJson = (rel) => {
      const text = read(rel);
      if (text == null) return null;
      try { return JSON.parse(text); } catch (_) { return null; }
    };
    const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');

    function writeAtomic(rel, text) {
      try {
        const target = join(rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const tmp = target + '.tmp-' + process.pid + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
        fs.writeFileSync(tmp, text, 'utf8');
        try {
          fs.renameSync(tmp, target);
        } catch (_) {
          fs.writeFileSync(target, text, 'utf8');
          try { fs.unlinkSync(tmp); } catch (_e) { /* temp file is gone or left for the OS */ }
        }
        return true;
      } catch (_) {
        return false;
      }
    }

    function memoryState() {
      const text = read(MEMORY_FILE);
      if (text == null) return { exists: false, valid: true, raw: null, memory: null, detail: 'No memory file yet.' };
      let raw;
      try {
        raw = JSON.parse(text);
      } catch (_) {
        return { exists: true, valid: false, raw: null, memory: null, detail: 'Memory is not valid JSON.' };
      }
      const check = memoryValid(raw);
      return {
        exists: true,
        valid: check.ok,
        raw,
        memory: check.ok ? normalizeMemory(raw) : null,
        detail: check.detail,
      };
    }

    function loadMemory() {
      const state = memoryState();
      return state.exists && state.valid ? state.memory : null;
    }

    function saveMemory(memory) {
      return writeAtomic(MEMORY_FILE, JSON.stringify(normalizeMemory(memory), null, 2) + '\n');
    }

    function loadObservation() {
      const text = read(OBSERVATION_FILE);
      if (text == null) return null;
      try { return JSON.parse(text); } catch (_) { return null; }
    }

    function saveObservation(observation) {
      return writeAtomic(OBSERVATION_FILE, JSON.stringify(observation, null, 2) + '\n');
    }

    function testsFingerprint(reader) {
      const scan = typeof reader === 'function' ? reader : read;
      const files = [];
      for (const name of list('tests')) {
        if (/\.test\.js$/.test(name)) files.push('tests/' + name);
      }
      for (const name of list('src')) {
        if (/\.js$/.test(name)) files.push('src/' + name);
      }
      for (const name of list('tools')) {
        if (/\.(?:js|mjs)$/.test(name)) files.push('tools/' + name);
      }
      for (const name of list('docs')) {
        if (/^ROUND\d+\.md$/.test(name)) files.push('docs/' + name);
      }
      for (const name of list('docs/research')) {
        if (/^round-.*\.md$/.test(name)) files.push('docs/research/' + name);
      }
      for (const name of list('.github/workflows')) {
        if (/\.ya?ml$/.test(name)) files.push('.github/workflows/' + name);
      }
      for (const name of [
        'package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SECURITY.md',
        'docs/VERIFY.md', 'discord-spammer.user.js', 'discord-spammer.meta.js', 'SHA256SUMS.txt',
      ]) files.push(name);
      const parts = files.sort().map((rel) => {
        const text = scan(rel);
        return rel + ':' + sha256(text == null ? '<missing>' : text);
      });
      return sha256(parts.join('\n'));
    }

    function listTempFiles() {
      return list('.agent').filter((name) => /\.tmp-/.test(name)).sort();
    }

    function researchNoteCheck(version, reader) {
      const scan = typeof reader === 'function' ? reader : read;
      const rel = 'docs/research/round-' + version + '.md';
      const text = scan(rel);
      if (text == null) return { ok: false, detail: rel + ' is missing.' };
      if (text.trim().length < 40) return { ok: false, detail: rel + ' is too short.' };
      for (const marker of ['## Sources', '## Notes']) {
        if (text.indexOf(marker) === -1) return { ok: false, detail: rel + ' is missing ' + marker + '.' };
      }
      if (text.indexOf(version) === -1) return { ok: false, detail: rel + ' does not mention ' + version + '.' };
      return { ok: true, detail: rel + ' is present.' };
    }

    function docsStaleCheck(readme) {
      const stale = [];
      for (const line of String(readme || '').split('\n')) {
        const match = /^- `(docs\/ROUND\d+\.md|docs\/research\/round-.*\.md)`:/ .exec(line);
        if (match && !exists(match[1])) stale.push(match[1]);
      }
      return {
        ok: stale.length === 0,
        stale,
        detail: stale.length
          ? stale.length + ' stale docs listed: ' + stale.slice(0, 4).join(', ') + (stale.length > 4 ? '...' : '')
          : 'No stale docs listed.',
      };
    }

    function packageScriptsCheck(pkg) {
      const scripts = pkg && pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
      const missing = Object.keys(REQUIRED_SCRIPTS).filter((name) => scripts[name] !== REQUIRED_SCRIPTS[name]);
      return {
        ok: missing.length === 0,
        missing,
        detail: missing.length ? 'package.json scripts need: ' + missing.join(', ') + '.' : 'All core npm scripts are set.',
      };
    }

    function readGit(o) {
      const base = { head: '', branch: '', dirty: false, dirty_files: 0, ahead: 0, behind: 0, detail: 'No git checkout.' };
      if ((o && o.git === false) || !exists('.git')) return base;
      const status = runTool('git', ['status', '--porcelain=v2', '--branch'], { timeout: 15000 });
      if (status.error || status.status !== 0) {
        base.detail = 'Git status is not available.';
        return base;
      }
      const parsed = parseGitStatusV2(status.stdout);
      base.head = parsed.head;
      base.branch = parsed.branch;
      base.dirty = parsed.dirty;
      base.dirty_files = parsed.dirty_files;
      base.ahead = parsed.ahead;
      base.behind = parsed.behind;
      base.detail = (base.branch || 'detached')
        + (base.head ? ' at ' + base.head : '')
        + (base.dirty ? ' · dirty' : ' · clean')
        + (base.ahead ? ' · ahead ' + base.ahead : '')
        + (base.behind ? ' · behind ' + base.behind : '');
      return base;
    }

    function observationCurrentCheck(saved, version, fingerprint) {
      if (!saved || typeof saved !== 'object') return { ok: false, detail: 'No saved observation yet.' };
      if (String(saved.version || '') !== String(version || '')) {
        return { ok: false, detail: 'Saved observation is for ' + (saved.version || 'unknown') + '.' };
      }
      if (saved.tests_signature !== fingerprint) {
        return { ok: false, detail: 'Saved observation is older than the current files.' };
      }
      return { ok: true, detail: 'Observation matches ' + version + '.' };
    }

    function roundForVersion(version, reader) {
      const scan = typeof reader === 'function' ? reader : read;
      const files = list('docs').filter((name) => /^ROUND\d+\.md$/.test(name));
      let max = 0;
      let maxText = '';
      for (const name of files) {
        const n = Number((name.match(/ROUND(\d+)/) || [])[1] || 0);
        const text = scan('docs/' + name) || '';
        if (n > max) {
          max = n;
          maxText = text;
        }
        if (text.indexOf('(' + version + ')') !== -1) return n;
      }
      if (max > 0 && !/\(\d+\.\d+(?:\.\d+)?\)/.test(maxText)) return max;
      return max + 1;
    }

    function roundNoteCheck(version, reader) {
      const scan = typeof reader === 'function' ? reader : read;
      const round = roundForVersion(version, scan);
      const rel = 'docs/ROUND' + round + '.md';
      const text = scan(rel);
      if (text == null) return { ok: false, round, rel, detail: rel + ' is missing.' };
      if (text.trim().length < 40) return { ok: false, round, rel, detail: rel + ' is too short.' };
      if (text.indexOf(version) === -1) return { ok: false, round, rel, detail: rel + ' does not mention ' + version + '.' };
      return { ok: true, round, rel, detail: rel + ' is present.' };
    }

    function markObservationCurrent(observation) {
      const copy = Object.assign({}, observation);
      const pkg = readJson('package.json') || {};
      const ok = String(copy.version || '') === String(pkg.version || '') && copy.tests_signature === testsFingerprint();
      if (Array.isArray(copy.checks)) {
        copy.checks = copy.checks.map((check) => {
          if (!check || check.name !== 'observation_current') return check;
          return { name: 'observation_current', ok, detail: ok ? 'Observation matches ' + copy.version + '.' : (check.detail || 'Observation is stale.') };
        });
        copy.checks_ok = copy.checks.filter((check) => check && check.ok).length;
        copy.checks_failed = copy.checks.filter((check) => check && !check.ok).length;
      }
      return copy;
    }

    function runNode(args, runOpts) {
      const ro = runOpts || {};
      return cp.spawnSync(process.execPath, args, {
        cwd: root,
        encoding: 'utf8',
        windowsHide: true,
        timeout: ro.timeout || 120000,
        maxBuffer: 32 * 1024 * 1024,
        env: Object.assign({}, process.env, ro.env || {}),
      });
    }

    function runTool(cmd, args, runOpts) {
      const ro = runOpts || {};
      return cp.spawnSync(cmd, args, {
        cwd: root,
        encoding: 'utf8',
        windowsHide: true,
        timeout: ro.timeout || 5000,
        maxBuffer: 8 * 1024 * 1024,
      });
    }

    let buildModule = null;
    let buildLoaded = false;
    function buildTools() {
      if (buildLoaded) return buildModule;
      buildLoaded = true;
      try {
        const loaded = require('../tools/build.js');
        if (loaded && typeof loaded.check === 'function' && typeof loaded.write === 'function' && typeof loaded.compute === 'function') {
          buildModule = loaded;
        }
      } catch (_) {
        buildModule = null;
      }
      return buildModule;
    }

    function runTests() {
      const files = list('tests').filter((name) => /\.test\.js$/.test(name)).sort().map((name) => path.join('tests', name));
      if (!files.length) {
        return { total: 0, passed: 0, failed: 1, skipped: 0, command: TEST_COMMAND, error: 'No test files found.', failures: [] };
      }
      const result = runNode(['--test', '--test-concurrency=' + TEST_CONCURRENCY, ...files], { timeout: 180000, env: { NODE_OPTIONS: '' } });
      const out = String(result.stdout || '') + '\n' + String(result.stderr || '');
      const pick = (name) => {
        const match = new RegExp('(?:ℹ|#)\\s*' + name + '\\s+(\\d+)').exec(out);
        return match ? Number(match[1]) : 0;
      };
      const total = pick('tests');
      const passed = pick('pass');
      const failed = pick('fail');
      const skipped = pick('skipped') + pick('cancelled') + pick('todo');
      const failures = [];
      for (const line of out.split('\n')) {
        const clean = line.replace(/\u001b\[[0-9;]*m/g, '').trim();
        if (/^(?:✖|not ok \d+ -) /.test(clean) && failures.length < 10) failures.push(clean.slice(0, 200));
      }
      if (result.error || (result.status !== 0 && total === 0)) {
        return {
          total,
          passed,
          failed: failed || 1,
          skipped,
          command: TEST_COMMAND,
          error: result.error ? result.error.message : 'The test runner exited with ' + result.status + '.',
          failures,
        };
      }
      return { total, passed, failed, skipped, command: TEST_COMMAND, failures };
    }

    function docsIndex(readme) {
      const roundFiles = list('docs').filter((name) => /^ROUND\d+\.md$/.test(name)).sort((a, b) => {
        const na = Number((a.match(/ROUND(\d+)/) || [])[1] || 0);
        const nb = Number((b.match(/ROUND(\d+)/) || [])[1] || 0);
        return na - nb;
      });
      const researchFiles = list('docs/research').filter((name) => /^round-.*\.md$/.test(name)).sort((a, b) => {
        return compareVersions((a.match(/^round-(.+)\.md$/) || [])[1] || '', (b.match(/^round-(.+)\.md$/) || [])[1] || '');
      });
      const all = roundFiles.map((name) => 'docs/' + name).concat(researchFiles.map((name) => 'docs/research/' + name));
      const missing = all.filter((rel) => String(readme || '').indexOf(rel) === -1);
      const lines = String(readme || '').split('\n');
      const blank = [];
      for (const rel of all) {
        const prefix = '- `' + rel + '`:';
        const line = lines.find((row) => row.indexOf(prefix) === 0);
        if (line && line.slice(prefix.length).trim() === '') blank.push(rel);
      }
      if (missing.length) {
        return {
          ok: false,
          missing,
          blank,
          detail: missing.length + ' docs not listed: ' + missing.slice(0, 4).join(', ') + (missing.length > 4 ? '...' : ''),
        };
      }
      if (blank.length) {
        return {
          ok: false,
          missing,
          blank,
          detail: blank.length + ' docs lines need a description: ' + blank.slice(0, 4).join(', ') + (blank.length > 4 ? '...' : ''),
        };
      }
      return { ok: true, missing, blank, detail: all.length + ' docs listed' };
    }

    function englishCheck(reader) {
      const scan = typeof reader === 'function' ? reader : read;
      const prose = ['README.md', 'CHANGELOG.md', 'SECURITY.md', 'CONTRIBUTING.md'];
      const walkDocs = (dir) => {
        for (const entry of list(dir)) {
          const rel = dir + '/' + entry;
          let stat = null;
          try { stat = fs.statSync(join(rel)); } catch (_) { stat = null; }
          if (stat && stat.isDirectory()) {
            if (entry !== 'renders') walkDocs(rel);
          } else if (/\.md$/.test(entry)) {
            prose.push(rel);
          }
        }
      };
      walkDocs('docs');
      if (exists('.github/dependabot.yml')) prose.push('.github/dependabot.yml');
      for (const name of list('.github/workflows')) {
        if (/\.ya?ml$/.test(name)) prose.push('.github/workflows/' + name);
      }
      const code = [];
      for (const name of list('src')) {
        if (/\.js$/.test(name) && name !== 'agent.js') code.push('src/' + name);
      }
      for (const name of list('tools')) {
        if (/\.(?:js|mjs)$/.test(name)) code.push('tools/' + name);
      }
      const hits = [];
      let scanned = 0;
      for (const rel of prose) {
        const text = scan(rel);
        if (text == null) continue;
        scanned += 1;
        for (const hit of englishHits(text, true)) hits.push(rel + ': ' + hit);
      }
      for (const rel of code) {
        const text = scan(rel);
        if (text == null) continue;
        scanned += 1;
        for (const hit of englishHits(text, false)) hits.push(rel + ': ' + hit);
      }
      return {
        ok: hits.length === 0,
        detail: hits.length ? hits.length + ' hit(s): ' + hits[0] : scanned + ' files clean',
      };
    }

    function readCi(workflowFiles, git, savedObservation) {
      const base = {
        workflow: workflowFiles.length > 0,
        workflowFiles,
        status: 'unknown',
        conclusion: '',
        runId: null,
        headSha: '',
        url: '',
        local_head: String(git && git.head || ''),
        detail: 'No CI run checked.',
      };
      if (opts.ci === false || process.env.NODE_TEST_CONTEXT || process.env.DS_AGENT_CI === '0') return base;
      const cached = cachedCi(savedObservation, git);
      if (cached) return cached;
      const result = runTool('gh', ['run', 'list', '--repo', REPO, '--limit', '1', '--json', 'status,conclusion,headSha,databaseId,url'], { timeout: 2500 });
      if (result.error || result.status !== 0) {
        base.detail = result.error ? result.error.message : ((String(result.stderr || '').trim() || 'gh is not available.'));
        return base;
      }
      try {
        const runs = JSON.parse(String(result.stdout || '[]'));
        if (Array.isArray(runs) && runs[0]) {
          const run = runs[0];
          base.status = run.conclusion || run.status || 'unknown';
          base.conclusion = run.conclusion || '';
          base.runId = run.databaseId || null;
          base.headSha = run.headSha || '';
          base.url = run.url || '';
          base.detail = 'Last run: ' + base.status + (base.headSha ? ' at ' + base.headSha.slice(0, 7) : '') + '.';
        }
      } catch (_) {
        base.detail = 'Could not read the gh output.';
      }
      return base;
    }

    function observe(observeOpts) {
      const o = observeOpts || {};
      const cache = new Map();
      const readOnce = (rel) => {
        if (!cache.has(rel)) cache.set(rel, read(rel));
        return cache.get(rel);
      };
      const readJsonOnce = (rel) => {
        const text = readOnce(rel);
        if (text == null) return null;
        try { return JSON.parse(text); } catch (_) { return null; }
      };
      const pkg = readJsonOnce('package.json') || {};
      const lock = readJsonOnce('package-lock.json');
      const version = String(pkg.version || '');
      const uiText = readOnce('src/ui.js') || '';
      const uiVer = uiVersion(uiText);
      const metaText = readOnce('discord-spammer.meta.js');
      const builtText = readOnce('discord-spammer.user.js');
      const sumsText = readOnce('SHA256SUMS.txt');
      const readme = readOnce('README.md') || '';
      const changelog = readOnce('CHANGELOG.md') || '';
      const verify = readOnce('docs/VERIFY.md') || '';
      const savedObservation = loadObservation();
      const fingerprint = testsFingerprint(readOnce);

      let tests;
      let testFailures = [];
      if (o.tests && typeof o.tests === 'object') {
        tests = cleanTests(o.tests);
      } else if (o.freshTests) {
        const run = runTests();
        tests = cleanTests(run);
        testFailures = Array.isArray(run.failures) ? run.failures : [];
        if (run.error) testFailures = [run.error].concat(testFailures);
      } else if (o.runTests === false || process.env.NODE_TEST_CONTEXT || process.env.DS_AGENT_SKIP_TESTS === '1') {
        tests = savedObservation && savedObservation.tests
          ? cleanTests(savedObservation.tests)
          : { total: 0, passed: 0, failed: 0, skipped: 0, command: TEST_COMMAND };
      } else if (savedObservation && savedObservation.tests
        && toInt(savedObservation.tests.total) > 0 && toInt(savedObservation.tests.failed) === 0
        && savedObservation.tests_signature === fingerprint) {
        tests = cleanTests(savedObservation.tests);
      } else {
        const run = runTests();
        tests = cleanTests(run);
        testFailures = Array.isArray(run.failures) ? run.failures : [];
        if (run.error) testFailures = [run.error].concat(testFailures);
      }

      let buildOk = false;
      let buildDetail = '';
      const build = buildTools();
      if (build) {
        try {
          const result = build.check(root);
          buildOk = Boolean(result && result.ok);
          buildDetail = String(result && result.detail || (buildOk ? 'Build is current.' : 'Build check failed.'));
        } catch (error) {
          buildOk = false;
          buildDetail = error && error.message ? error.message : 'Build check failed.';
        }
      } else {
        const buildRun = runNode(['tools/build.js', '--check'], { timeout: 30000 });
        buildOk = !buildRun.error && buildRun.status === 0;
        buildDetail = (String(buildRun.stdout || '') + String(buildRun.stderr || '')).trim()
          || (buildOk ? 'Build is current.' : 'Build check failed.');
      }

      const lockVer = lock ? String(lock.version || '') : '';
      const lockRootVer = lock && lock.packages && lock.packages[''] ? String(lock.packages[''].version || '') : '';
      const versionOk = Boolean(version) && uiVer === version && lockVer === version && lockRootVer === version;
      const versionDetail = 'package.json ' + (version || '?')
        + ' · ui.js ' + (uiVer || '?')
        + ' · package-lock.json ' + (lockVer || '?')
        + (lockRootVer && lockRootVer !== lockVer ? ' (root ' + lockRootVer + ')' : '');

      let checksums = { ok: false, detail: 'The built files are missing.' };
      if (builtText != null && metaText != null && sumsText != null) {
        const expected = sha256(builtText) + '  discord-spammer.user.js\n' + sha256(metaText) + '  discord-spammer.meta.js\n';
        checksums = expected === sumsText
          ? { ok: true, detail: '2 of 2 files match.' }
          : { ok: false, detail: 'SHA256SUMS.txt does not match the built files.' };
      } else if (sumsText == null) {
        checksums = { ok: false, detail: 'SHA256SUMS.txt is missing.' };
      }

      const index = docsIndex(readme);
      const stale = docsStaleCheck(readme);
      const agentSection = readmeAgentCheck(readme);
      const testCount = readmeTestCountCheck(readme, tests);
      const scripts = packageScriptsCheck(pkg);
      const english = englishCheck(readOnce);
      const docsVersion = docsVersionCheck(readme, changelog, verify, version, exists('docs/research/round-' + version + '.md'));
      const changelogEntry = changelogEntryCheck(changelog, version);
      const research = researchNoteCheck(version, readOnce);
      const roundNote = roundNoteCheck(version, readOnce);
      const securityText = readOnce('SECURITY.md');
      let security;
      if (securityText == null) security = { ok: false, detail: 'SECURITY.md is missing.' };
      else if (securityText.trim().length < 40) security = { ok: false, detail: 'SECURITY.md is too short.' };
      else {
        const missingSecurity = SECURITY_POLICY_MARKERS.filter((marker) => securityText.indexOf(marker) === -1);
        security = missingSecurity.length
          ? { ok: false, detail: 'SECURITY.md is missing: ' + missingSecurity.join(', ') + '.' }
          : { ok: true, detail: 'SECURITY.md has the security policy.' };
      }
      const licenseText = readOnce('LICENSE');
      let license;
      if (licenseText == null) license = { ok: false, detail: 'LICENSE is missing.' };
      else if (licenseText.trim().length < 40) license = { ok: false, detail: 'LICENSE is too short.' };
      else {
        const missingLicense = LICENSE_MARKERS.filter((marker) => licenseText.indexOf(marker) === -1);
        license = missingLicense.length
          ? { ok: false, detail: 'LICENSE is missing: ' + missingLicense.join(', ') + '.' }
          : { ok: true, detail: 'LICENSE has the MIT license.' };
      }
      const contributing = contributingCheck(readOnce('CONTRIBUTING.md'));
      const gitignore = gitignoreCheck(readOnce('.gitignore'));
      const readmeLicense = readmeLicenseCheck(readme);
      const readmeInstall = readmeInstallCheck(readme);
      const packageEngines = packageEnginesCheck(pkg);
      const packageMetadata = packageMetadataCheck(pkg);
      const dependabot = dependabotCheck(readOnce('.github/dependabot.yml'));
      const observationCurrent = observationCurrentCheck(savedObservation, version, fingerprint);
      const tempFiles = listTempFiles();
      const memState = memoryState();
      const consistency = !memState.exists
        ? { ok: true, detail: 'Memory stats and history match.' }
        : memState.valid
          ? memoryConsistency(memState.memory)
          : { ok: false, detail: 'Memory is not valid, so it cannot match the history.' };
      const now = o.now || new Date().toISOString();
      const expired = expiredBlocks(memState.exists && memState.valid ? memState.memory : null, now);
      const workflowFiles = list('.github/workflows').filter((name) => /\.ya?ml$/.test(name)).map((name) => '.github/workflows/' + name);
      const workflowRunsCheck = workflowFiles.filter((rel) => String(readOnce(rel) || '').indexOf('npm run check') !== -1);
      const workflowReady = workflowRunsCheck.filter((rel) => workflowIssues(readOnce(rel)).length === 0);
      const git = readGit(o);
      const ci = readCi(workflowFiles, git, savedObservation);

      const checks = [
        { name: 'version_sync', ok: versionOk, detail: versionDetail },
        { name: 'bundle_current', ok: buildOk, detail: buildDetail },
        { name: 'checksums', ok: checksums.ok, detail: checksums.detail },
        { name: 'docs_index', ok: index.ok, detail: index.detail },
        { name: 'docs_stale', ok: stale.ok, detail: stale.detail },
        { name: 'readme_agent', ok: agentSection.ok, detail: agentSection.detail },
        { name: 'readme_test_count', ok: testCount.ok, detail: testCount.detail },
        { name: 'package_scripts', ok: scripts.ok, detail: scripts.detail },
        { name: 'english', ok: english.ok, detail: english.detail },
        { name: 'docs_version', ok: docsVersion.ok, detail: docsVersion.detail },
        { name: 'changelog_entry', ok: changelogEntry.ok, detail: changelogEntry.detail },
        { name: 'research_note', ok: research.ok, detail: research.detail },
        { name: 'round_note', ok: roundNote.ok, detail: roundNote.detail },
        { name: 'security_policy', ok: security.ok, detail: security.detail },
        { name: 'license_file', ok: license.ok, detail: license.detail },
        { name: 'contributing_guide', ok: contributing.ok, detail: contributing.detail },
        { name: 'gitignore', ok: gitignore.ok, detail: gitignore.detail },
        { name: 'readme_license', ok: readmeLicense.ok, detail: readmeLicense.detail },
        { name: 'readme_install', ok: readmeInstall.ok, detail: readmeInstall.detail },
        { name: 'package_engines', ok: packageEngines.ok, detail: packageEngines.detail },
        { name: 'package_metadata', ok: packageMetadata.ok, detail: packageMetadata.detail },
        { name: 'observation_current', ok: observationCurrent.ok, detail: observationCurrent.detail },
        { name: 'agent_clean', ok: tempFiles.length === 0, detail: tempFiles.length ? tempFiles.length + ' temp file(s) left in .agent.' : 'No temp files in .agent.' },
        { name: 'blocks_fresh', ok: expired.length === 0, detail: expired.length ? expired.length + ' expired block(s) in memory.' : 'No expired blocks in memory.' },
        { name: 'memory_valid', ok: !memState.exists || memState.valid, detail: (!memState.exists || memState.valid) ? 'Memory matches the schema.' : memState.detail },
        { name: 'memory_consistent', ok: consistency.ok, detail: consistency.detail },
        {
          name: 'unit_tests',
          ok: tests.failed === 0,
          detail: tests.total
            ? tests.passed + '/' + tests.total + ' passed' + (tests.failed ? ', ' + tests.failed + ' failed' : '') + (tests.skipped ? ', ' + tests.skipped + ' skipped' : '')
            : 'No test result yet.',
        },
        {
          name: 'ci_workflow',
          ok: workflowReady.length > 0,
          detail: workflowReady.length
            ? workflowReady.join(', ') + ' runs npm run check.'
            : (workflowFiles.length
              ? (workflowRunsCheck.length
                ? workflowRunsCheck[0] + ' is not hardened: ' + workflowIssues(readOnce(workflowRunsCheck[0])).join(', ') + '.'
                : workflowFiles.join(', ') + ' does not run npm run check.')
              : 'No workflow file.'),
        },
        { name: 'dependabot_config', ok: dependabot.ok, detail: dependabot.detail },
      ];

      const errors = [];
      const memory = memState.exists && memState.valid ? memState.memory : makeMemory();
      for (let i = memory.history.length - 1; i >= 0 && errors.length < 10; i -= 1) {
        const entry = memory.history[i];
        if (!entry.ok) errors.push(entry.kind + ' (' + entry.context + '): ' + entry.detail);
      }
      for (const line of testFailures) {
        if (errors.length < 10) errors.push(line);
      }

      const depValues = Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {}, pkg.optionalDependencies || {}, pkg.peerDependencies || {});
      const depNames = Object.keys(depValues);
      const deps = {
        total: depNames.length,
        missing: depNames.length > 0 && !exists('package-lock.json') ? depNames.length : 0,
        outdated: 0,
        pinned: depNames.filter((name) => /^\d/.test(String(depValues[name]))).length,
      };

      const checksOk = checks.filter((check) => check.ok).length;
      return {
        version,
        tests,
        checks,
        checks_ok: checksOk,
        checks_failed: checks.length - checksOk,
        ci,
        git,
        errors: errors.slice(0, 10),
        deps,
        timestamp: new Date().toISOString(),
        tests_signature: fingerprint,
      };
    }

    function snapshotNoteLines(rel, heading, version, observation) {
      const obs = observation || {};
      const tests = obs.tests ? obs.tests : {};
      const testLine = tests.total ? (tests.passed || 0) + '/' + tests.total + ' passed' : 'not recorded yet';
      const checks = Array.isArray(obs.checks) ? obs.checks : [];
      const okCount = checks.filter((check) => check && check.ok).length;
      const date = String(obs.timestamp || new Date().toISOString()).slice(0, 10);
      return [
        heading,
        '',
        'Date: ' + date + '.',
        '',
        'This note was created by the repo agent because `' + rel + '` was missing or too short.',
        '',
        '## Repo snapshot',
        '',
        '- Version: ' + version,
        '- Unit tests: ' + testLine,
        '- Checks passing: ' + okCount + '/' + checks.length,
        '- Observation: ' + (obs.timestamp || 'unknown'),
        '',
        '## Sources',
        '',
        '- Repository files and checks observed by the repo agent.',
        '- Shared repo agent spec (`agent_spec.md`, 2026-12-29).',
        '',
        '## Notes',
        '',
        '- Generated from the latest observation by the repo agent.',
        '',
      ];
    }

    function docDescription(rel) {
      const text = read(rel) || '';
      const heading = (text.split('\n')[0] || '').replace(/^#\s*/, '').trim();
      if (rel.indexOf('docs/research/') === 0) {
        const match = rel.match(/round-(.+)\.md$/);
        return 'sources and notes behind ' + (match ? match[1] : 'this round') + '.';
      }
      const numMatch = heading.match(/^Round\s+(\d+)/i);
      const number = numMatch ? numMatch[1] : ((rel.match(/ROUND(\d+)/) || [])[1] || '');
      let rest = heading.replace(/^Round\s+\d+\s*/i, '').replace(/^[-—:]\s*/, '').trim();
      rest = rest.replace(/\s*\(v?[\d.]+\)\s*$/, '').trim();
      if (!rest || /^research$/i.test(rest)) return 'sources and notes for round ' + number + '.';
      const lower = /^[A-Z][a-z]/.test(rest) ? rest[0].toLowerCase() + rest.slice(1) : rest;
      return 'sources and decisions for ' + lower + '.';
    }

    function mergeDocBlock(lines, files, describe, blockRe) {
      const wanted = files.map((file) => {
        const prefix = '- `' + file.rel + '`:';
        const existing = lines.find((line) => line.indexOf(prefix) === 0 && line.slice(prefix.length).trim() !== '');
        return { key: file.key, line: existing || ('- `' + file.rel + '`: ' + describe(file.rel)) };
      });
      wanted.sort((a, b) => {
        if (typeof a.key === 'number' && typeof b.key === 'number') return a.key - b.key;
        if (typeof a.key === 'number') return -1;
        if (typeof b.key === 'number') return 1;
        return compareVersions(a.key, b.key);
      });
      const blockLines = wanted.map((item) => item.line);
      const idxs = [];
      lines.forEach((line, i) => { if (blockRe.test(line)) idxs.push(i); });
      if (!idxs.length) {
        const anchor = lines.findIndex((line) => line.indexOf('- `docs/VERIFY.md`') === 0);
        lines.splice(anchor >= 0 ? anchor : lines.length, 0, ...blockLines);
        return lines;
      }
      const first = idxs[0];
      const remove = new Set(idxs);
      const kept = [];
      for (let i = 0; i < lines.length; i += 1) {
        if (i === first) kept.push(...blockLines);
        if (!remove.has(i)) kept.push(lines[i]);
      }
      lines.length = 0;
      for (const line of kept) lines.push(line);
      return lines;
    }

    function buildDocsIndex(readme) {
      const roundFiles = list('docs')
        .filter((name) => /^ROUND\d+\.md$/.test(name))
        .map((name) => ({ rel: 'docs/' + name, key: Number((name.match(/ROUND(\d+)/) || [])[1] || 0) }));
      const researchFiles = list('docs/research')
        .filter((name) => /^round-.*\.md$/.test(name))
        .map((name) => ({ rel: 'docs/research/' + name, key: (name.match(/^round-(.+)\.md$/) || [])[1] || '' }));
      let lines = String(readme || '').split('\n');
      lines = mergeDocBlock(lines, roundFiles, docDescription, /^- `docs\/ROUND\d+\.md`:/);
      lines = mergeDocBlock(lines, researchFiles, docDescription, /^- `docs\/research\/round-.*\.md`:/);
      return lines.join('\n');
    }

    function insertAgentSection(readme) {
      if (String(readme).indexOf('## Repo agent') !== -1) return readme;
      const block = README_AGENT_SECTION + '\n\n';
      const dev = readme.indexOf('\n## Development');
      if (dev !== -1) return readme.slice(0, dev + 1) + block + readme.slice(dev + 1);
      const license = readme.indexOf('\n## License');
      if (license !== -1) return readme.slice(0, license + 1) + block + readme.slice(license + 1);
      return readme.replace(/\s*$/, '') + '\n\n' + README_AGENT_SECTION + '\n';
    }

    function act(candidate, actOpts) {
      const o = actOpts || {};
      const kind = String(candidate && candidate.kind || '');
      const dryRun = Boolean(o.dryRun);
      try {
        if (kind === 'sync_versions') {
          const pkg = readJson('package.json') || {};
          const version = String(pkg.version || '');
          if (!version) return { ok: false, changed: false, detail: 'package.json has no version.' };
          const changedFiles = [];
          const uiText = read('src/ui.js');
          let nextUi = uiText;
          if (uiText != null) {
            if (!/const VERSION = '[^']+';/.test(uiText)) return { ok: false, changed: false, detail: 'src/ui.js has no VERSION line.' };
            nextUi = uiText.replace(/const VERSION = '[^']+';/, "const VERSION = '" + version + "';");
            if (nextUi !== uiText) changedFiles.push('src/ui.js');
          }
          const lockText = read('package-lock.json');
          let nextLock = lockText;
          if (lockText != null) {
            let lock = null;
            try { lock = JSON.parse(lockText); } catch (_) { lock = null; }
            if (lock) {
              let touched = false;
              if (lock.version !== version) { lock.version = version; touched = true; }
              if (lock.packages && lock.packages[''] && lock.packages[''].version !== version) {
                lock.packages[''].version = version;
                touched = true;
              }
              if (touched) {
                nextLock = JSON.stringify(lock, null, 2) + '\n';
                changedFiles.push('package-lock.json');
              }
            }
          }
          if (!changedFiles.length) return { ok: true, changed: false, detail: 'Version files already match ' + version + '.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would sync ' + changedFiles.join(' and ') + ' to ' + version + '.' };
          let ok = true;
          if (changedFiles.indexOf('src/ui.js') !== -1) ok = writeAtomic('src/ui.js', nextUi) && ok;
          if (changedFiles.indexOf('package-lock.json') !== -1) ok = writeAtomic('package-lock.json', nextLock) && ok;
          return ok
            ? { ok: true, changed: true, detail: 'Synced ' + changedFiles.join(' and ') + ' to ' + version + '.' }
            : { ok: false, changed: false, detail: 'Could not write the version files.' };
        }
        if (kind === 'repair_memory') {
          const state = memoryState();
          if (!state.exists) return { ok: true, changed: false, detail: 'No memory file yet.' };
          if (state.valid && memoryConsistency(state.memory).ok) {
            return { ok: true, changed: false, detail: 'Memory already matches the schema.' };
          }
          const next = repairMemoryData(state.raw || makeMemory());
          if (dryRun) return { ok: true, changed: true, detail: 'Would repair ' + MEMORY_FILE + '.' };
          const ok = saveMemory(next);
          return ok
            ? { ok: true, changed: true, detail: 'Repaired ' + MEMORY_FILE + '.' }
            : { ok: false, changed: false, detail: 'Could not write ' + MEMORY_FILE + '.' };
        }
        if (kind === 'rebuild_bundle') {
          const files = ['discord-spammer.user.js', 'discord-spammer.meta.js', 'SHA256SUMS.txt'];
          const before = files.map((file) => read(file));
          const tools = buildTools();
          if (tools) {
            if (tools.check(root).ok) return { ok: true, changed: false, detail: 'The built bundle is already current.' };
            if (dryRun) return { ok: true, changed: true, detail: 'Would rebuild the userscript bundle.' };
            try {
              tools.write(root);
            } catch (error) {
              return { ok: false, changed: false, detail: String(error && error.message || 'Build failed.').slice(0, 240) };
            }
            const after = files.map((file) => read(file));
            const changed = files.some((file, i) => before[i] !== after[i]);
            return { ok: true, changed, detail: changed ? 'Rebuilt the userscript bundle.' : 'The build ran and the files stayed the same.' };
          }
          const check = runNode(['tools/build.js', '--check'], { timeout: 30000 });
          if (!check.error && check.status === 0) return { ok: true, changed: false, detail: 'The built bundle is already current.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would rebuild the userscript bundle.' };
          const build = runNode(['tools/build.js'], { timeout: 60000 });
          if (build.error || build.status !== 0) {
            const reason = (String(build.stderr || build.stdout || '').trim() || (build.error ? build.error.message : 'Build failed.')).slice(0, 240);
            return { ok: false, changed: false, detail: reason };
          }
          const after = files.map((file) => read(file));
          const changed = files.some((file, i) => before[i] !== after[i]);
          return { ok: true, changed, detail: changed ? 'Rebuilt the userscript bundle.' : 'The build ran and the files stayed the same.' };
        }
        if (kind === 'refresh_checksums') {
          const builtText = read('discord-spammer.user.js');
          const metaText = read('discord-spammer.meta.js');
          if (builtText == null || metaText == null) return { ok: false, changed: false, detail: 'The built files are missing. Run the build first.' };
          const expected = sha256(builtText) + '  discord-spammer.user.js\n' + sha256(metaText) + '  discord-spammer.meta.js\n';
          const current = read('SHA256SUMS.txt');
          if (current === expected) return { ok: true, changed: false, detail: 'SHA256SUMS.txt already matches the built files.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would refresh SHA256SUMS.txt.' };
          const ok = writeAtomic('SHA256SUMS.txt', expected);
          return ok
            ? { ok: true, changed: true, detail: 'Refreshed SHA256SUMS.txt.' }
            : { ok: false, changed: false, detail: 'Could not write SHA256SUMS.txt.' };
        }
        if (kind === 'fix_docs_index') {
          const readme = read('README.md');
          if (readme == null) return { ok: false, changed: false, detail: 'README.md is missing.' };
          const index = docsIndex(readme);
          if (index.ok) return { ok: true, changed: false, detail: 'The README docs list is already complete.' };
          const next = buildDocsIndex(readme);
          if (next === readme) return { ok: true, changed: false, detail: 'The README docs list is already complete.' };
          const missingCount = index.missing.length;
          const blankCount = index.blank ? index.blank.length : 0;
          const total = missingCount + blankCount;
          const dryWhat = missingCount && !blankCount
            ? 'add ' + missingCount + ' docs to the README list'
            : (!missingCount ? 'fix ' + blankCount + ' docs descriptions in the README list' : 'fix ' + total + ' docs lines in the README list');
          if (dryRun) return { ok: true, changed: true, detail: 'Would ' + dryWhat + '.' };
          const doneWhat = missingCount && !blankCount
            ? 'Added ' + missingCount + ' docs to the README list.'
            : (!missingCount ? 'Fixed ' + blankCount + ' docs descriptions in the README list.' : 'Fixed ' + total + ' docs lines in the README list.');
          const ok = writeAtomic('README.md', next);
          return ok
            ? { ok: true, changed: true, detail: doneWhat }
            : { ok: false, changed: false, detail: 'Could not write README.md.' };
        }
        if (kind === 'prune_docs_index') {
          const readme = read('README.md');
          if (readme == null) return { ok: false, changed: false, detail: 'README.md is missing.' };
          const stale = docsStaleCheck(readme);
          if (stale.ok) return { ok: true, changed: false, detail: 'The README docs list has no stale entries.' };
          const next = readme.split('\n').filter((line) => {
            const match = /^- `(docs\/ROUND\d+\.md|docs\/research\/round-.*\.md)`:/ .exec(line);
            return !(match && stale.stale.indexOf(match[1]) !== -1);
          }).join('\n');
          if (dryRun) return { ok: true, changed: true, detail: 'Would remove ' + stale.stale.length + ' stale docs from the README list.' };
          const ok = writeAtomic('README.md', next);
          return ok
            ? { ok: true, changed: true, detail: 'Removed ' + stale.stale.length + ' stale docs from the README list.' }
            : { ok: false, changed: false, detail: 'Could not write README.md.' };
        }
        if (kind === 'fix_readme_agent_section') {
          const readme = read('README.md');
          if (readme == null) return { ok: false, changed: false, detail: 'README.md is missing.' };
          if (readmeAgentCheck(readme).ok) return { ok: true, changed: false, detail: 'README.md already has the Repo agent section.' };
          const start = readme.indexOf('## Repo agent');
          const hasSection = start !== -1;
          if (dryRun) {
            return {
              ok: true,
              changed: true,
              detail: (hasSection ? 'Would update the Repo agent section in README.md.' : 'Would add the Repo agent section to README.md.'),
            };
          }
          let next;
          if (!hasSection) next = insertAgentSection(readme);
          else {
            const rest = readme.slice(start + '## Repo agent'.length);
            const nextHeading = rest.search(/\n## /);
            next = nextHeading === -1
              ? readme.slice(0, start) + README_AGENT_SECTION + '\n'
              : readme.slice(0, start) + README_AGENT_SECTION + '\n' + rest.slice(nextHeading);
          }
          const ok = writeAtomic('README.md', next);
          return ok
            ? { ok: true, changed: true, detail: (hasSection ? 'Updated the Repo agent section in README.md.' : 'Added the Repo agent section to README.md.') }
            : { ok: false, changed: false, detail: 'Could not write README.md.' };
        }
        if (kind === 'sync_readme_test_count') {
          const readme = read('README.md');
          if (readme == null) return { ok: false, changed: false, detail: 'README.md is missing.' };
          const re = /(npm test\s+#\s+)(\d+)( tests, no dependencies)/;
          const match = re.exec(readme);
          if (!match) return { ok: false, changed: false, detail: 'README.md has no npm test count line.' };
          const observation = o.observation || loadObservation();
          const total = observation && observation.tests ? toInt(observation.tests.total) : 0;
          if (!total) return { ok: false, changed: false, detail: 'No test result is available to sync from.' };
          if (Number(match[2]) === total) return { ok: true, changed: false, detail: 'README.md already shows ' + total + ' tests.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would set the README test count to ' + total + '.' };
          const next = readme.replace(re, (whole, pre, oldCount, post) => pre + total + post);
          const ok = writeAtomic('README.md', next);
          return ok
            ? { ok: true, changed: true, detail: 'Updated the README test count to ' + total + '.' }
            : { ok: false, changed: false, detail: 'Could not write README.md.' };
        }
        if (kind === 'sync_package_scripts') {
          const pkg = readJson('package.json');
          if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return { ok: false, changed: false, detail: 'package.json is not valid JSON.' };
          const check = packageScriptsCheck(pkg);
          if (check.ok) return { ok: true, changed: false, detail: 'All core npm scripts are set.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would sync ' + check.missing.length + ' npm script(s) in package.json.' };
          if (!pkg.scripts || typeof pkg.scripts !== 'object' || Array.isArray(pkg.scripts)) pkg.scripts = {};
          for (const name of check.missing) pkg.scripts[name] = REQUIRED_SCRIPTS[name];
          const ok = writeAtomic('package.json', JSON.stringify(pkg, null, 2) + '\n');
          return ok
            ? { ok: true, changed: true, detail: 'Synced ' + check.missing.length + ' npm script(s) in package.json.' }
            : { ok: false, changed: false, detail: 'Could not write package.json.' };
        }
        if (kind === 'clean_temp_files') {
          const files = listTempFiles();
          if (!files.length) return { ok: true, changed: false, detail: 'No temp files in .agent.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would remove ' + files.length + ' temp file(s) from .agent.' };
          let removed = 0;
          for (const name of files) {
            try {
              fs.unlinkSync(join('.agent/' + name));
              removed += 1;
            } catch (_) { /* leave the file for the next run */ }
          }
          if (removed !== files.length) {
            return { ok: false, changed: removed > 0, detail: 'Removed ' + removed + ' of ' + files.length + ' temp files.' };
          }
          return { ok: true, changed: true, detail: 'Removed ' + removed + ' temp file(s) from .agent.' };
        }
        if (kind === 'prune_blocks') {
          const state = memoryState();
          if (!state.exists || !state.memory) return { ok: true, changed: false, detail: 'No memory file to prune.' };
          const now = o.now || new Date().toISOString();
          const expired = expiredBlocks(state.memory, now);
          if (!expired.length) return { ok: true, changed: false, detail: 'No expired blocks in memory.' };
          const next = normalizeMemory(state.memory);
          next.blocked = next.blocked.filter((item) => !expired.some((e) => e.kind === item.kind && e.context === item.context));
          if (dryRun) return { ok: true, changed: true, detail: 'Would remove ' + expired.length + ' expired block(s) from memory.' };
          const ok = saveMemory(next);
          return ok
            ? { ok: true, changed: true, detail: 'Removed ' + expired.length + ' expired block(s) from memory.' }
            : { ok: false, changed: false, detail: 'Could not write ' + MEMORY_FILE + '.' };
        }
        if (kind === 'create_research_note') {
          const pkg = readJson('package.json') || {};
          const version = String(pkg.version || '');
          if (!version) return { ok: false, changed: false, detail: 'package.json has no version.' };
          const rel = 'docs/research/round-' + version + '.md';
          const current = read(rel);
          const complete = current != null && current.trim().length >= 40
            && current.indexOf('## Sources') !== -1 && current.indexOf('## Notes') !== -1
            && current.indexOf(version) !== -1;
          if (complete) return { ok: true, changed: false, detail: rel + ' already exists.' };
          if (dryRun) return { ok: true, changed: true, detail: (current == null ? 'Would create ' : 'Would update ') + rel + '.' };
          const round = roundForVersion(version);
          const observation = o.observation || observe(o);
          const lines = snapshotNoteLines(rel, '# Round ' + round + ' research - ' + version, version, observation);
          const ok = writeAtomic(rel, lines.join('\n'));
          return ok
            ? { ok: true, changed: true, detail: (current == null ? 'Created ' : 'Updated ') + rel + '.' }
            : { ok: false, changed: false, detail: 'Could not write ' + rel + '.' };
        }
        if (kind === 'create_round_note') {
          const pkg = readJson('package.json') || {};
          const version = String(pkg.version || '');
          if (!version) return { ok: false, changed: false, detail: 'package.json has no version.' };
          const round = roundForVersion(version);
          const rel = 'docs/ROUND' + round + '.md';
          const current = read(rel);
          const complete = current != null && current.trim().length >= 40 && current.indexOf(version) !== -1;
          if (complete) return { ok: true, changed: false, detail: rel + ' already exists.' };
          if (dryRun) return { ok: true, changed: true, detail: (current == null ? 'Would create ' : 'Would update ') + rel + '.' };
          const observation = o.observation || observe(o);
          const lines = snapshotNoteLines(rel, '# Round ' + round + ' - repo agent update (' + version + ')', version, observation);
          const ok = writeAtomic(rel, lines.join('\n'));
          return ok
            ? { ok: true, changed: true, detail: (current == null ? 'Created ' : 'Updated ') + rel + '.' }
            : { ok: false, changed: false, detail: 'Could not write ' + rel + '.' };
        }
        if (kind === 'create_changelog_entry') {
          const pkg = readJson('package.json') || {};
          const version = String(pkg.version || '');
          if (!version) return { ok: false, changed: false, detail: 'package.json has no version.' };
          const text = read('CHANGELOG.md');
          if (text == null) return { ok: false, changed: false, detail: 'CHANGELOG.md is missing.' };
          const check = changelogEntryCheck(text, version);
          if (check.ok) return { ok: true, changed: false, detail: 'CHANGELOG.md already has the ' + version + ' entry.' };
          const esc = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const headingRe = new RegExp('^## ' + esc + '(?:\\s+-\\s+.*)?\\s*$');
          const lines = text.split('\n');
          const hasHeading = lines.some((line) => headingRe.test(line));
          if (dryRun) {
            return {
              ok: true,
              changed: true,
              detail: (hasHeading ? 'Would fix the ' : 'Would add the ') + version + ' changelog entry.',
            };
          }
          const date = new Date().toISOString().slice(0, 10);
          const idx = lines.findIndex((line) => headingRe.test(line));
          if (idx === -1) {
            const firstHeading = lines.findIndex((line) => /^## /.test(line));
            const entry = ['## ' + version + ' - ' + date, '', '- Version ' + version + '.', ''];
            if (firstHeading === -1) {
              while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
              lines.push('', ...entry);
            } else {
              lines.splice(firstHeading, 0, ...entry);
            }
          } else {
            if (!/^## .+ - \d{4}-\d{2}-\d{2}\s*$/.test(lines[idx])) {
              lines[idx] = '## ' + version + ' - ' + date;
            }
            let hasBullet = false;
            for (let i = idx + 1; i < lines.length; i += 1) {
              if (/^## /.test(lines[i])) break;
              if (/^- \S/.test(lines[i])) {
                hasBullet = true;
                break;
              }
            }
            if (!hasBullet) {
              let at = idx + 1;
              while (at < lines.length && lines[at].trim() === '') at += 1;
              lines.splice(at, 0, '- Version ' + version + '.');
              if (at + 1 < lines.length && lines[at + 1].trim() !== '' && !/^## /.test(lines[at + 1])) {
                lines.splice(at + 1, 0, '');
              }
            }
          }
          const ok = writeAtomic('CHANGELOG.md', lines.join('\n'));
          return ok
            ? { ok: true, changed: true, detail: (hasHeading ? 'Fixed the ' : 'Added the ') + version + ' changelog entry.' }
            : { ok: false, changed: false, detail: 'Could not write CHANGELOG.md.' };
        }
        if (kind === 'create_license') {
          const current = read('LICENSE');
          const complete = current != null && current.trim().length >= 40
            && LICENSE_MARKERS.every((marker) => current.indexOf(marker) !== -1);
          if (complete) return { ok: true, changed: false, detail: 'LICENSE already has the MIT license.' };
          if (dryRun) return { ok: true, changed: true, detail: (current == null ? 'Would create ' : 'Would update ') + 'LICENSE.' };
          const ok = writeAtomic('LICENSE', LICENSE_MD);
          return ok
            ? { ok: true, changed: true, detail: (current == null ? 'Created ' : 'Updated ') + 'LICENSE.' }
            : { ok: false, changed: false, detail: 'Could not write LICENSE.' };
        }
        if (kind === 'create_contributing') {
          const current = read('CONTRIBUTING.md');
          if (contributingCheck(current).ok) return { ok: true, changed: false, detail: 'CONTRIBUTING.md already has the contributor guide.' };
          if (dryRun) return { ok: true, changed: true, detail: (current == null ? 'Would create ' : 'Would update ') + 'CONTRIBUTING.md.' };
          const ok = writeAtomic('CONTRIBUTING.md', CONTRIBUTING_MD);
          return ok
            ? { ok: true, changed: true, detail: (current == null ? 'Created ' : 'Updated ') + 'CONTRIBUTING.md.' }
            : { ok: false, changed: false, detail: 'Could not write CONTRIBUTING.md.' };
        }
        if (kind === 'fix_readme_license') {
          const current = read('README.md');
          if (current == null) return { ok: false, changed: false, detail: 'README.md is missing.' };
          if (readmeLicenseCheck(current).ok) return { ok: true, changed: false, detail: 'README.md already has the MIT license section.' };
          const match = /^## License\s*$/m.exec(current);
          const hasSection = Boolean(match);
          if (dryRun) return { ok: true, changed: true, detail: hasSection ? 'Would fix the README license section.' : 'Would add the README license section.' };
          let next;
          if (hasSection) {
            const start = match.index;
            const rest = current.slice(start + match[0].length);
            const nextIdx = rest.search(/\n## /);
            const end = nextIdx === -1 ? current.length : start + match[0].length + nextIdx;
            const before = current.slice(0, start);
            const after = current.slice(end);
            const tail = after === '' ? '\n' : (after.startsWith('\n') ? after : '\n' + after);
            next = before + README_LICENSE_MD.replace(/\n$/, '') + tail;
          } else {
            next = current.replace(/\s+$/, '') + '\n\n' + README_LICENSE_MD;
          }
          const ok = writeAtomic('README.md', next);
          return ok
            ? { ok: true, changed: true, detail: hasSection ? 'Fixed the README license section.' : 'Added the README license section.' }
            : { ok: false, changed: false, detail: 'Could not write README.md.' };
        }
        if (kind === 'fix_readme_install') {
          const current = read('README.md');
          if (current == null) return { ok: false, changed: false, detail: 'README.md is missing.' };
          if (readmeInstallCheck(current).ok) return { ok: true, changed: false, detail: 'README.md already has the install steps.' };
          const match = /^## Install\s*$/m.exec(current);
          const hasSection = Boolean(match);
          if (dryRun) return { ok: true, changed: true, detail: hasSection ? 'Would fix the README install steps.' : 'Would add the README install steps.' };
          let next;
          if (hasSection) {
            const start = match.index;
            const rest = current.slice(start + match[0].length);
            const nextIdx = rest.search(/\n## /);
            const end = nextIdx === -1 ? current.length : start + match[0].length + nextIdx;
            const before = current.slice(0, start).replace(/\s+$/, '');
            const after = current.slice(end).replace(/^\n+/, '');
            next = before + '\n\n' + README_INSTALL_MD.replace(/\n$/, '') + (after ? '\n\n' + after : '\n');
          } else {
            const anchors = ['## Updates', '## License'];
            let at = -1;
            for (const anchor of anchors) {
              const idx = current.indexOf('\n' + anchor + '\n');
              if (idx !== -1) { at = idx + 1; break; }
            }
            next = at !== -1
              ? current.slice(0, at).replace(/\s+$/, '') + '\n\n' + README_INSTALL_MD + '\n' + current.slice(at)
              : current.replace(/\s+$/, '') + '\n\n' + README_INSTALL_MD;
          }
          const ok = writeAtomic('README.md', next);
          return ok
            ? { ok: true, changed: true, detail: hasSection ? 'Fixed the README install steps.' : 'Added the README install steps.' }
            : { ok: false, changed: false, detail: 'Could not write README.md.' };
        }
        if (kind === 'fix_package_engines') {
          const current = readJson('package.json');
          if (!current || typeof current !== 'object') return { ok: false, changed: false, detail: 'package.json is missing or bad.' };
          if (packageEnginesCheck(current).ok) return { ok: true, changed: false, detail: 'package.json already asks for Node 22 or newer.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would set engines.node to >=22.' };
          const next = Object.assign({}, current, { engines: Object.assign({}, current.engines || {}, { node: '>=22' }) });
          const ok = writeAtomic('package.json', JSON.stringify(next, null, 2) + '\n');
          return ok
            ? { ok: true, changed: true, detail: 'Set engines.node to >=22.' }
            : { ok: false, changed: false, detail: 'Could not write package.json.' };
        }
        if (kind === 'fix_package_metadata') {
          const current = readJson('package.json');
          if (!current || typeof current !== 'object') return { ok: false, changed: false, detail: 'package.json is missing or bad.' };
          if (packageMetadataCheck(current).ok) return { ok: true, changed: false, detail: 'package.json already has the MIT license and is private.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would set the package metadata.' };
          const next = Object.assign({}, current, { license: 'MIT', private: true });
          const ok = writeAtomic('package.json', JSON.stringify(next, null, 2) + '\n');
          return ok
            ? { ok: true, changed: true, detail: 'Set the package metadata.' }
            : { ok: false, changed: false, detail: 'Could not write package.json.' };
        }
        if (kind === 'fix_gitignore') {
          const current = read('.gitignore');
          const check = gitignoreCheck(current);
          if (check.ok) return { ok: true, changed: false, detail: '.gitignore already ignores node_modules/, agent temp files and logs.' };
          const missing = check.missing;
          const lines = missing.length === 1 ? '1 line' : missing.length + ' lines';
          if (dryRun) {
            return { ok: true, changed: true, detail: current == null ? 'Would create .gitignore.' : 'Would add ' + lines + ' to .gitignore.' };
          }
          const base = current == null ? '' : current;
          const sep = base === '' || base.endsWith('\n') ? '' : '\n';
          const ok = writeAtomic('.gitignore', base + sep + missing.join('\n') + '\n');
          return ok
            ? { ok: true, changed: true, detail: current == null ? 'Created .gitignore.' : 'Added ' + lines + ' to .gitignore.' }
            : { ok: false, changed: false, detail: 'Could not write .gitignore.' };
        }
        if (kind === 'create_security_policy') {
          const current = read('SECURITY.md');
          const complete = current != null && current.trim().length >= 40
            && SECURITY_POLICY_MARKERS.every((marker) => current.indexOf(marker) !== -1);
          if (complete) return { ok: true, changed: false, detail: 'SECURITY.md already has the security policy.' };
          if (dryRun) return { ok: true, changed: true, detail: (current == null ? 'Would create ' : 'Would update ') + 'SECURITY.md.' };
          const ok = writeAtomic('SECURITY.md', SECURITY_POLICY_MD);
          return ok
            ? { ok: true, changed: true, detail: (current == null ? 'Created ' : 'Updated ') + 'SECURITY.md.' }
            : { ok: false, changed: false, detail: 'Could not write SECURITY.md.' };
        }
        if (kind === 'create_ci_workflow') {
          const workflowFiles = list('.github/workflows').filter((name) => /\.ya?ml$/.test(name)).map((name) => '.github/workflows/' + name);
          const ready = workflowFiles.some((rel) => {
            const text = String(read(rel) || '');
            return text.indexOf('npm run check') !== -1 && workflowIssues(text).length === 0;
          });
          if (ready) return { ok: true, changed: false, detail: 'A CI workflow already runs npm run check.' };
          const rel = '.github/workflows/check.yml';
          if (dryRun) return { ok: true, changed: true, detail: 'Would create ' + rel + '.' };
          const ok = writeAtomic(rel, CI_WORKFLOW_YAML);
          return ok
            ? { ok: true, changed: true, detail: 'Created ' + rel + '.' }
            : { ok: false, changed: false, detail: 'Could not write ' + rel + '.' };
        }
        if (kind === 'create_dependabot_config') {
          const current = read('.github/dependabot.yml');
          if (dependabotCheck(current).ok) return { ok: true, changed: false, detail: '.github/dependabot.yml already checks npm weekly.' };
          if (dryRun) return { ok: true, changed: true, detail: (current == null ? 'Would create ' : 'Would update ') + '.github/dependabot.yml.' };
          const ok = writeAtomic('.github/dependabot.yml', DEPENDABOT_YAML);
          return ok
            ? { ok: true, changed: true, detail: (current == null ? 'Created ' : 'Updated ') + '.github/dependabot.yml.' }
            : { ok: false, changed: false, detail: 'Could not write .github/dependabot.yml.' };
        }
        if (kind === 'save_observation') {
          const observation = markObservationCurrent(o.observation || observe(o));
          const saved = loadObservation();
          if (sameObservation(saved, observation)) return { ok: true, changed: false, detail: 'The observation snapshot is already current.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would save ' + OBSERVATION_FILE + '.' };
          const ok = saveObservation(observation);
          return ok
            ? { ok: true, changed: true, detail: 'Saved ' + OBSERVATION_FILE + '.' }
            : { ok: false, changed: false, detail: 'Could not write ' + OBSERVATION_FILE + '.' };
        }
        return { ok: false, changed: false, detail: 'Unknown action: ' + kind };
      } catch (error) {
        return { ok: false, changed: false, detail: error && error.message ? error.message : 'Action failed.' };
      }
    }

    return {
      mode: 'node',
      root,
      loadMemory,
      saveMemory,
      loadObservation,
      saveObservation,
      memoryState,
      testsFingerprint,
      observe,
      act,
    };
  }

  // --- browser environment (panel) -----------------------------------------

  function detectBrowserVersion(doc) {
    try {
      if (!doc) return '';
      const sub = doc.querySelector('#discord-spammer-host .shell .sub');
      const match = /v(\d+(?:\.\d+){1,3})/.exec(String(sub && sub.textContent || ''));
      return match ? match[1] : '';
    } catch (_) {
      return '';
    }
  }

  function browserEnv(options) {
    const opts = options || {};
    const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const doc = opts.document || (typeof document !== 'undefined' ? document : null);
    const version = String(opts.version || detectBrowserVersion(doc) || '');
    const get = (key) => {
      if (!storage) return null;
      try { return storage.getItem(key); } catch (_) { return null; }
    };
    const set = (key, value) => {
      if (!storage) return false;
      try { storage.setItem(key, value); return true; } catch (_) { return false; }
    };

    function memoryState() {
      const text = get(BROWSER_MEMORY_KEY);
      if (text == null) return { exists: false, valid: true, raw: null, memory: null, detail: 'No browser memory yet.' };
      let raw;
      try { raw = JSON.parse(text); } catch (_) {
        return { exists: true, valid: false, raw: null, memory: null, detail: 'Browser memory is not valid JSON.' };
      }
      const check = memoryValid(raw);
      return { exists: true, valid: check.ok, raw, memory: check.ok ? normalizeMemory(raw) : null, detail: check.detail };
    }

    function loadMemory() {
      const state = memoryState();
      return state.exists && state.valid ? state.memory : null;
    }

    function saveMemory(memory) {
      return set(BROWSER_MEMORY_KEY, JSON.stringify(normalizeMemory(memory)));
    }

    function loadObservation() {
      const text = get(BROWSER_OBSERVATION_KEY);
      if (text == null) return null;
      try { return JSON.parse(text); } catch (_) { return null; }
    }

    function observe() {
      const state = memoryState();
      const host = doc ? doc.querySelector('#discord-spammer-host .shell') : null;
      let storageOk = false;
      if (storage) {
        try {
          storage.setItem('ds.agent.probe', '1');
          storageOk = storage.getItem('ds.agent.probe') === '1';
          storage.removeItem('ds.agent.probe');
        } catch (_) { storageOk = false; }
      }
      const text = host ? String(host.textContent || '') : '';
      const versionShown = Boolean(host && version && text.indexOf('v' + version) !== -1);
      const panelHits = host ? englishHits(text, true) : [];
      const consistency = !state.exists
        ? { ok: true, detail: 'Memory stats and history match.' }
        : state.valid
          ? memoryConsistency(state.memory)
          : { ok: false, detail: 'Browser memory is not valid, so it cannot match the history.' };
      const checks = [
        { name: 'panel_mount', ok: Boolean(host), detail: host ? 'Panel shell is mounted.' : 'Panel shell is not mounted.' },
        { name: 'storage_ready', ok: storageOk, detail: storageOk ? 'Browser storage works.' : 'Browser storage is not available.' },
        { name: 'memory_valid', ok: !state.exists || state.valid, detail: (!state.exists || state.valid) ? 'Memory matches the schema.' : state.detail },
        { name: 'memory_consistent', ok: consistency.ok, detail: consistency.detail },
        { name: 'version_shown', ok: versionShown, detail: versionShown ? 'Panel header shows v' + version + '.' : 'Panel header does not show v' + version + '.' },
        { name: 'english_panel', ok: panelHits.length === 0, detail: panelHits.length ? panelHits[0] : 'Panel text is clean.' },
      ];
      const saved = loadObservation();
      const tests = saved && saved.tests ? cleanTests(saved.tests) : { total: 0, passed: 0, failed: 0, skipped: 0, command: TEST_COMMAND };
      const memory = state.exists && state.valid ? state.memory : makeMemory();
      const errors = [];
      for (let i = memory.history.length - 1; i >= 0 && errors.length < 10; i -= 1) {
        const entry = memory.history[i];
        if (!entry.ok) errors.push(entry.kind + ' (' + entry.context + '): ' + entry.detail);
      }
      return {
        version,
        tests,
        checks,
        ci: { workflow: false, workflowFiles: [], status: 'unknown', conclusion: '', runId: null, headSha: '', url: '', detail: 'CI state is not available in the browser.' },
        errors: errors.slice(0, 10),
        deps: { total: 0, missing: 0, outdated: 0, pinned: 0 },
        timestamp: new Date().toISOString(),
      };
    }

    function act(candidate, actOpts) {
      const o = actOpts || {};
      const kind = String(candidate && candidate.kind || '');
      const dryRun = Boolean(o.dryRun);
      try {
        if (kind === 'repair_memory') {
          const state = memoryState();
          if (!state.exists) return { ok: true, changed: false, detail: 'No browser memory yet.' };
          if (state.valid && memoryConsistency(state.memory).ok) {
            return { ok: true, changed: false, detail: 'Browser memory already matches the schema.' };
          }
          const next = repairMemoryData(state.raw || makeMemory());
          if (dryRun) return { ok: true, changed: true, detail: 'Would repair the browser agent memory.' };
          const ok = saveMemory(next);
          return ok
            ? { ok: true, changed: true, detail: 'Repaired the browser agent memory.' }
            : { ok: false, changed: false, detail: 'Could not write browser storage.' };
        }
        if (kind === 'save_observation') {
          const observation = o.observation || observe(o);
          const saved = loadObservation();
          if (sameObservation(saved, observation)) return { ok: true, changed: false, detail: 'The observation snapshot is already current.' };
          if (dryRun) return { ok: true, changed: true, detail: 'Would save the latest observation snapshot.' };
          const ok = set(BROWSER_OBSERVATION_KEY, JSON.stringify(observation));
          return ok
            ? { ok: true, changed: true, detail: 'Saved the latest observation snapshot.' }
            : { ok: false, changed: false, detail: 'Could not write browser storage.' };
        }
        return { ok: false, changed: false, detail: 'Run this action from the repo CLI: node tools/agent-cli.mjs run.' };
      } catch (error) {
        return { ok: false, changed: false, detail: error && error.message ? error.message : 'Action failed.' };
      }
    }

    return {
      mode: 'browser',
      version,
      loadMemory,
      saveMemory,
      loadObservation,
      memoryState,
      observe,
      act,
    };
  }

  // In-memory environment for tests: no disk, no browser.
  function memoryEnv(initial, options) {
    const opts = options || {};
    let memory = initial ? normalizeMemory(initial) : null;
    let savedCount = 0;
    let observation = opts.observation || null;
    const observeImpl = opts.observe || function () {
      return observation || {
        version: '',
        tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: TEST_COMMAND },
        checks: [],
        ci: { status: 'unknown' },
        errors: [],
        deps: { missing: 0, outdated: 0, pinned: 0 },
        timestamp: new Date().toISOString(),
      };
    };
    const actImpl = opts.act || function () { return { ok: true, changed: false, detail: 'Done.' }; };
    return {
      mode: 'memory',
      loadMemory() { return memory ? JSON.parse(JSON.stringify(memory)) : null; },
      saveMemory(next) {
        memory = JSON.parse(JSON.stringify(normalizeMemory(next)));
        savedCount += 1;
        return true;
      },
      observe(o) { return observeImpl(o); },
      act(candidate, o) { return actImpl(candidate, o); },
      setObservation(value) { observation = value; },
      get saved() { return savedCount; },
      get memory() { return memory ? JSON.parse(JSON.stringify(memory)) : null; },
    };
  }

  function getEnv(options) {
    if (options && options.env) return options.env;
    if (nodeModules()) return nodeEnv(options || {});
    if (typeof window !== 'undefined' && typeof document !== 'undefined') return browserEnv(options || {});
    throw new Error('No environment is available for the repo agent.');
  }

  return {
    observe,
    decide,
    act,
    learn,
    run_cycle,
    status,
    rate,
    hitRate,
    learnedRate,
    kindTries,
    exploreThreshold,
    expiredBlocks,
    contextStats,
    streak,
    winStreak,
    longestWinStreak,
    confidence,
    cooldownFor,
    cooldownLeft,
    recentFromEntries,
    recentStats,
    memoryConsistency,
    repairMemoryData,
    cachedCi,
    workflowIssues,
    parseGitStatusV2,
    lastFailure,
    reportLine,
    summary,
    makeMemory,
    normalizeMemory,
    memoryValid,
    applyLearn,
    isBlocked,
    titleFor,
    nodeEnv,
    browserEnv,
    memoryEnv,
    uiVersion,
    compareVersions,
    changelogEntryCheck,
    MEMORY_VERSION,
    HISTORY_MAX,
    BLOCKED_AFTER,
    BLOCKED_COOLDOWN_MS,
    MAX_COOLDOWN_MS,
    RECENCY_ALPHA,
    RECENCY_HALF_LIFE_MS,
    STREAK_PENALTY,
    EXPLORE_AFTER_TRIES,
    EXPLORE_AFTER_FAILURE_TRIES,
    CONFIDENCE_PRIOR,
    RECENT_WINDOW,
    TREND_MARGIN,
    CI_WORKFLOW_YAML,
    SECURITY_POLICY_MD,
    SECURITY_POLICY_MARKERS,
    LICENSE_MD,
    LICENSE_MARKERS,
    CONTRIBUTING_MD,
    CONTRIBUTING_MARKERS,
    GITIGNORE_LINES,
    README_LICENSE_MD,
    README_INSTALL_MD,
    DEPENDABOT_YAML,
    LOW_CONFIDENCE_TRIES,
    FAST_RECENCY_ALPHA,
    FAST_RECENT_WINDOW,
    SINGLE_TRY_AFTER_TRIES,
    MEDIUM_TRY_AFTER_TRIES,
    MEDIUM_CONFIDENCE_MIN_TRIES,
    MEDIUM_CONFIDENCE_MAX_TRIES,
    MEDIUM_FAST_MIN,
    MEDIUM_SCORE_RATIO,
    contributingCheck,
    gitignoreCheck,
    readmeLicenseCheck,
    readmeInstallSection,
    readmeInstallCheck,
    packageEnginesCheck,
    packageMetadataCheck,
    dependabotCheck,
    fastRate,
    REQUIRED_SCRIPTS,
    MEMORY_FILE,
    OBSERVATION_FILE,
    BROWSER_MEMORY_KEY,
    BROWSER_OBSERVATION_KEY,
    TEST_COMMAND,
    TEST_CONCURRENCY,
    REPO,
    README_AGENT_SECTION,
  };
});
