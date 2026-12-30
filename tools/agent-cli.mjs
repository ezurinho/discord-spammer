#!/usr/bin/env node
// Repo agent CLI. It imports the same core that ships in the userscript
// (src/agent.js) and keeps the memory in .agent/memory.json.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const agent = require('../src/agent.js');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.DS_AGENT_ROOT ? path.resolve(process.env.DS_AGENT_ROOT) : path.resolve(here, '..');
const args = process.argv.slice(2);
const command = args.find((arg) => !arg.startsWith('-')) || 'run';
const dryRun = args.includes('--dry-run');
const asJson = args.includes('--json');

function env() {
  return agent.nodeEnv({ root });
}

function printStatus(summary) {
  console.log(summary.report_line);
  console.log('wins ' + summary.wins + ' · tries ' + summary.tries + ' · hit rate ' + Math.round(summary.hit_rate * 100) + '%');
  const kinds = Object.keys(summary.per_kind || {});
  if (!kinds.length) console.log('no actions learned yet');
  for (const kind of kinds) {
    const stat = summary.per_kind[kind];
    const conf = stat.confidence_label || 'none';
    const confPct = Math.round((stat.confidence || 0) * 100);
    const recent = Math.round((stat.weighted_rate != null ? stat.weighted_rate : stat.rate) * 100);
    console.log('  ' + kind + ': ' + stat.wins + ' wins / ' + stat.losses + ' losses (' + Math.round(stat.rate * 100) + '%) · confidence ' + conf + ' (' + confPct + '%) · recent ' + recent + '% · streak ' + (stat.streak || 0) + (stat.last ? ' · last ' + stat.last : ''));
    const contexts = stat.contexts || {};
    for (const ctx of Object.keys(contexts)) {
      const row = contexts[ctx];
      const ctxRecent = Math.round((row.weighted_rate != null ? row.weighted_rate : row.rate) * 100);
      console.log('    context ' + ctx + ': ' + row.wins + ' wins / ' + row.losses + ' losses · recent ' + ctxRecent + '% · streak ' + (row.streak || 0) + (row.last ? ' · last ' + row.last : ''));
    }
  }
  if (summary.blocked && summary.blocked.length) {
    for (const item of summary.blocked) {
      console.log('  blocked: ' + item.kind + ' (' + item.context + ') after ' + item.failures + ' failures since ' + (item.since || '?') + (item.retry_at ? ' · retry after ' + item.retry_at : ''));
    }
  } else {
    console.log('blocked: none');
  }
}

function resetMemory() {
  const file = path.join(root, '.agent', 'memory.json');
  if (!fs.existsSync(file)) {
    console.log('agent: no memory file to archive.');
    return;
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let archive = path.join(root, '.agent', 'memory.archive-' + stamp + '.json');
  for (let n = 2; fs.existsSync(archive); n += 1) {
    archive = path.join(root, '.agent', 'memory.archive-' + stamp + '-' + n + '.json');
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(file, archive);
  fs.writeFileSync(file, JSON.stringify(agent.makeMemory(), null, 2) + '\n', 'utf8');
  console.log('agent: archived memory to ' + path.relative(root, archive).replace(/\\/g, '/') + ' and started fresh.');
}

function main() {
  if (command === 'run') {
    const report = agent.run_cycle({ env: env(), dryRun, root });
    if (asJson) console.log(JSON.stringify(report, null, 2));
    else console.log(report.report_line);
    return;
  }
  if (command === 'status') {
    const summary = agent.status({ env: env() });
    if (asJson) console.log(JSON.stringify(summary, null, 2));
    else printStatus(summary);
    return;
  }
  if (command === 'reset-memory') {
    resetMemory();
    return;
  }
  console.error('agent: unknown command "' + command + '". Use run, status or reset-memory.');
  process.exitCode = 1;
}

try {
  main();
} catch (error) {
  console.error('agent: ' + (error && error.message ? error.message : String(error)));
  process.exitCode = 1;
}
