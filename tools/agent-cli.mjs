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
const testsIndex = args.indexOf('--tests-json');
const testsFile = testsIndex !== -1 ? args[testsIndex + 1] : '';

function readTestsFile() {
  if (!testsFile) return null;
  const file = path.resolve(root, testsFile);
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error('could not read the tests file ' + testsFile + ': ' + (error && error.message ? error.message : String(error)));
  }
  try {
    return JSON.parse(text);
  } catch (_) {
    throw new Error('the tests file ' + testsFile + ' is not valid JSON.');
  }
}

function env() {
  return agent.nodeEnv({ root });
}

function printStatus(summary) {
  console.log(summary.report_line);
  console.log('wins ' + summary.wins + ' · tries ' + summary.tries + ' · hit rate ' + Math.round(summary.hit_rate * 100) + '%');
  const recent = summary.recent || { window: 0, tries: 0, wins: 0, losses: 0, hit_rate: 0, trend: 'flat' };
  console.log('recent ' + recent.window + ': ' + Math.round((recent.hit_rate || 0) * 100) + '% (' + recent.wins + '/' + recent.tries + ') · trend ' + (recent.trend || 'flat'));
  const kinds = Object.keys(summary.per_kind || {});
  if (!kinds.length) console.log('no actions learned yet');
  for (const kind of kinds) {
    const stat = summary.per_kind[kind];
    const conf = stat.confidence_label || 'none';
    const confPct = Math.round((stat.confidence || 0) * 100);
    const recentRate = Math.round((stat.weighted_rate != null ? stat.weighted_rate : stat.rate) * 100);
    console.log('  ' + kind + ': ' + stat.wins + ' wins / ' + stat.losses + ' losses (' + Math.round(stat.rate * 100) + '%) · confidence ' + conf + ' (' + confPct + '%) · recent ' + recentRate + '% · streak ' + (stat.streak || 0) + ' · win streak ' + (stat.win_streak || 0) + ' · best win streak ' + (stat.best_win_streak || 0) + ' · trend ' + (stat.trend || 'flat') + ' · fast ' + Math.round((stat.fast_rate != null ? stat.fast_rate : stat.weighted_rate) * 100) + '%' + (stat.last ? ' · last ' + stat.last : ''));
    const contexts = stat.contexts || {};
    for (const ctx of Object.keys(contexts)) {
      const row = contexts[ctx];
      const ctxRecent = Math.round((row.weighted_rate != null ? row.weighted_rate : row.rate) * 100);
      const ctxConf = row.confidence_label || 'none';
      const ctxConfPct = Math.round((row.confidence || 0) * 100);
      console.log('    context ' + ctx + ': ' + row.wins + ' wins / ' + row.losses + ' losses · recent ' + ctxRecent + '% · streak ' + (row.streak || 0) + ' · confidence ' + ctxConf + ' (' + ctxConfPct + '%) · trend ' + (row.trend || 'flat') + ' · win streak ' + (row.win_streak || 0) + ' · best win streak ' + (row.best_win_streak || 0) + ' · fast ' + Math.round((row.fast_rate != null ? row.fast_rate : row.weighted_rate) * 100) + '%' + (row.last ? ' · last ' + row.last : ''));
    }
  }
  if (summary.blocked && summary.blocked.length) {
    for (const item of summary.blocked) {
      const hours = Math.round((item.cooldown_ms || summary.cooldown_ms || 0) / (60 * 60 * 1000));
      const last = item.last_detail ? ' · last: ' + String(item.last_detail).slice(0, 80) : '';
      console.log('  blocked: ' + item.kind + ' (' + item.context + ') after ' + item.failures + ' failures since ' + (item.since || '?') + (item.retry_at ? ' · retry after ' + item.retry_at : '') + (hours ? ' · ' + hours + 'h cooldown' : '') + last);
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
    const opts = { env: env(), dryRun, root };
    const tests = readTestsFile();
    if (tests) opts.tests = tests;
    const report = agent.run_cycle(opts);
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
