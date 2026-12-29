'use strict';

// The panel frame: the flat stylesheet and the markup that never changes.
// ui.js owns state and paint. This module owns the shell for both mounts.
const DS_UI_SHELL = (function () {
  function render(version) {
    return `
      <style>
        :host { all: initial; display: block; }
        * { box-sizing: border-box; }
        .shell {
          width: 404px;
          max-width: calc(100vw - 28px);
          max-height: calc(100vh - 8px);
          overflow-x: hidden;
          overflow-y: auto;
          color: var(--ink);
          background: var(--paper);
          border: 1px solid var(--line-strong);
          border-radius: 14px;
          font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
          font-size: 13px;
          line-height: 1.4;
          color-scheme: dark;
          animation: ds-in .18s cubic-bezier(.2,.8,.2,1) both;
        }
        .shell[data-theme="paper"] { color-scheme: light; }
        .shell[data-theme="night"] {
          color-scheme: dark;
          --paper: #171a18;
          --card: #1e2220;
          --soft: #242925;
          --ink: #edf2ec;
          --muted: #9ca59d;
          --line: #333a35;
          --line-strong: #485149;
          --accent: #63d69b;
          --on-accent: #0b1a11;
          --warn: #e6ad63;
          --bad: #ef8b80;
          --track: #2a302c;
        }
        .shell[data-theme="paper"] {
          color-scheme: light;
          --paper: #f2efe6;
          --card: #fffdf7;
          --soft: #e9e4d8;
          --ink: #1b201c;
          --muted: #656b62;
          --line: #d9d3c5;
          --line-strong: #bdb6a6;
          --accent: #2f6b4f;
          --on-accent: #f8fff9;
          --warn: #9e5d22;
          --bad: #a13e34;
          --track: #ded9cc;
        }
        /* RGB: a dark skin whose accent, frame and title follow one animated hue. */
        .shell[data-theme="rgb"] {
          color-scheme: dark;
          --paper: #171a18;
          --card: #1e2220;
          --soft: #242925;
          --ink: #edf2ec;
          --muted: #9ca59d;
          --line: hsl(var(--ds-hue, 160) 24% 28%);
          --line-strong: hsl(var(--ds-hue, 160) 42% 44%);
          --accent: hsl(var(--ds-hue, 160) 86% 62%);
          --on-accent: #08130d;
          --warn: #e6ad63;
          --bad: #ef8b80;
          --track: #2a302c;
          border-color: hsl(var(--ds-hue, 160) 86% 62%);
          animation: ds-in .18s cubic-bezier(.2,.8,.2,1) both, ds-rgb-hue 12s linear infinite;
        }
        .shell[data-theme="rgb"] .name { color: hsl(var(--ds-hue, 160) 88% 74%); }
        .shell[data-theme="rgb"] .logo { background: hsl(var(--ds-hue, 160) 86% 62%); }
        /* The dark palette is the base: no light frame before the script runs. */
        .shell {
          --paper: #171a18;
          --card: #1e2220;
          --soft: #242925;
          --ink: #edf2ec;
          --muted: #9ca59d;
          --line: #333a35;
          --line-strong: #485149;
          --accent: #63d69b;
          --on-accent: #0b1a11;
          --warn: #e6ad63;
          --bad: #ef8b80;
          --track: #2a302c;
        }
        .shell[data-minimized="true"] .content { display: none; }
        .shell[data-minimized="true"] .bar { border-bottom: 0; }
        .bar {
          position: sticky;
          top: 0;
          z-index: 4;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 11px 11px 11px 13px;
          background: var(--card);
          border-bottom: 1px solid var(--line);
          cursor: grab;
          user-select: none;
        }
        .bar:active { cursor: grabbing; }
        .brand { display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1; }
        .logo {
          width: 30px; height: 30px; flex: 0 0 30px;
          display: grid; place-items: center;
          background: var(--accent); color: var(--on-accent);
          border-radius: 8px;
          font: 800 10px/1 ui-monospace, monospace; letter-spacing: .03em;
        }
        .logo svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
        .name { font: 700 13px/1.2 Georgia, "Times New Roman", serif; letter-spacing: .04em; white-space: nowrap; }
        .name em { font: 600 9px/1 ui-monospace, monospace; color: var(--muted); letter-spacing: 0; }
        .sub { color: var(--muted); font-size: 10px; letter-spacing: .04em; }
        .sub .by { color: var(--accent); font-weight: 600; }
        .mini { display: none; margin-left: 6px; color: var(--muted); font: 600 11px ui-monospace, monospace; }
        .shell[data-minimized="true"] .mini { display: inline; }
        .top-actions { display: flex; gap: 4px; }
        .icon {
          width: 29px; height: 29px; border: 1px solid transparent; border-radius: 7px;
          background: transparent; color: var(--muted); font: inherit; font-size: 15px;
          cursor: pointer; display: grid; place-items: center;
        }
        .icon:hover { border-color: var(--line); color: var(--ink); background: var(--soft); }
        .bar-button {
          min-height: 28px; border: 1px solid var(--line); border-radius: 6px;
          background: var(--card); color: var(--muted); padding: 0 7px;
          font: 700 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .04em; cursor: pointer;
        }
        .bar-button:hover { background: var(--soft); color: var(--ink); }
        .bar-button[aria-pressed="true"] { color: var(--accent); border-color: var(--line-strong); }
        /* Simple mode keeps the essentials; advanced adds the analytics strips. */
        .shell[data-ui-mode="simple"] .cadence,
        .shell[data-ui-mode="simple"] .pace,
        .shell[data-ui-mode="simple"] .runway,
        .shell[data-ui-mode="simple"] .readiness { display: none; }
        .shell[data-ui-mode="simple"] .field-group[data-advanced] { display: none; }
        .shell[data-ui-mode="advanced"] .mode-note { display: none; }
        .mode-note { margin: 0 0 10px; color: var(--muted); font: 600 10px/1.45 "Segoe UI", system-ui, sans-serif; }
        .shell[data-ui-mode="advanced"] .content { animation: ds-mode-in 180ms ease-out both; }
        @keyframes ds-mode-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .shell[data-ui-mode="advanced"] .content { animation: none; } }
        .content { padding: 14px; }
        .sr-only {
          position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
          overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
        }
        .status-card {
          background: var(--card); border: 1px solid var(--line); border-radius: 10px;
          padding: 10px 11px 9px;
        }
        .status-head {
          display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px;
          padding-bottom: 7px; border-bottom: 1px solid var(--line);
        }
        .status-head span { font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .13em; color: var(--muted); }
        .status-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--muted); }
        .receipt {
          border: 1px solid var(--line); border-left: 3px solid var(--accent);
          border-radius: 8px; background: var(--card); padding: 9px 10px 8px; margin: 0 0 9px;
        }
        .receipt[hidden] { display: none; }
        .receipt[data-state="warn"] { border-left-color: var(--warn); }
        .receipt-head { display: flex; align-items: baseline; gap: 8px; }
        .receipt-head span { font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .12em; color: var(--muted); }
        .receipt-head b { margin-left: auto; font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .06em; color: var(--accent); }
        .receipt[data-state="warn"] .receipt-head b { color: var(--warn); }
        .receipt-summary { margin: 4px 0 6px; font: 700 12px/1.3 "Segoe UI", system-ui, sans-serif; color: var(--ink); }
        .receipt-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
        .receipt-grid div { border-left: 2px solid var(--line); padding-left: 6px; min-width: 0; }
        .receipt-grid span { display: block; font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; color: var(--muted); }
        .receipt-grid b { display: block; margin-top: 1px; font: 700 11px ui-monospace, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .receipt-actions { display: flex; gap: 5px; margin-top: 7px; }
        .receipt-actions button {
          border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: 5px;
          padding: 4px 7px; min-height: 26px; font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .receipt-actions button:hover { background: var(--soft); }
        .receipt-actions button.danger { color: var(--bad); }
        .receipt-note { margin: 5px 0 0; color: var(--muted); font-size: 8px; line-height: 1.35; }
        .preflight {
          margin: 0 0 8px; padding: 8px 9px; border: 1px solid var(--line);
          border-left: 2px solid var(--muted); border-radius: 8px; background: var(--card);
        }
        .preflight[data-state="ready"] { border-left-color: var(--accent); }
        .preflight[data-state="check"] { border-left-color: var(--warn); }
        .preflight-head { display: flex; align-items: baseline; gap: 8px; }
        .preflight-head span { font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .1em; color: var(--muted); text-transform: lowercase; }
        .preflight-head b { margin-left: auto; font: 700 10px ui-monospace, monospace; color: var(--ink); text-transform: lowercase; }
        .preflight[data-state="ready"] .preflight-head b { color: var(--accent); }
        .preflight[data-state="check"] .preflight-head b { color: var(--warn); }
        .preflight-detail { margin: 5px 0 0; color: var(--muted); font-size: 10px; line-height: 1.4; }
        .preflight-fixes { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
        .preflight-fixes[hidden] { display: none; }
        .preflight-fixes button {
          border: 1px solid var(--line); background: var(--card); color: var(--ink);
          border-radius: 5px; padding: 4px 8px; min-height: 24px;
          font: 600 9px "Segoe UI", system-ui, sans-serif; text-transform: lowercase; cursor: pointer;
          transition: color 140ms ease-out, background 140ms ease-out, transform 140ms ease-out;
        }
        .preflight-fixes button:hover { background: var(--soft); color: var(--accent); }
        .preflight-fixes button:active { transform: translateY(1px); }
        .history {
          margin: 0 0 8px; padding: 8px 9px; border: 1px solid var(--line);
          border-left: 2px solid var(--accent); border-radius: 8px; background: var(--card);
        }
        .history[hidden] { display: none; }
        .history-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 7px; }
        .history-head span { font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .12em; color: var(--muted); text-transform: lowercase; }
        .history-head b { font: 700 9px ui-monospace, monospace; font-variant-numeric: tabular-nums; color: var(--accent); }
        .history-head button {
          margin-left: auto; border: 1px solid var(--line); background: transparent; color: var(--muted);
          border-radius: 5px; padding: 3px 7px; min-height: 24px;
          font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
          transition: color 140ms ease-out, transform 140ms ease-out, border-color 140ms ease-out;
        }
        .history-head button:hover { color: var(--ink); border-color: var(--muted); transform: translateY(-1px); }
        .history-head button + button { margin-left: 0; }
        .history-head button:active { transform: translateY(0) scale(.97); }
        .history-head button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .history-summary { margin: 4px 0 0; color: var(--muted); font: 600 9px/1.35 ui-monospace, monospace; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
        .history-summary[hidden] { display: none; }
        .history-list { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 3px; }
        .history-list li {
          display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
          font: 600 10px/1.35 ui-monospace, monospace; font-variant-numeric: tabular-nums; color: var(--ink);
        }
        .history-list li[data-state="warn"] { color: var(--warn); }
        .history-note { margin: 5px 0 0; color: var(--muted); font-size: 8px; line-height: 1.35; }
        @media (prefers-reduced-motion: reduce) {
          .history-head button { transition: none; }
          .history-head button:hover, .history-head button:active { transform: none; }
        }
        .readiness {
          display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
          border: 1px solid var(--line); border-radius: 8px; background: var(--card);
          margin: 0 0 7px; overflow: hidden;
        }
        .ready-step {
          min-width: 0; min-height: 44px; border: 0; border-right: 1px solid var(--line);
          background: transparent; color: var(--ink); text-align: left;
          padding: 6px 7px; cursor: pointer; font: inherit;
        }
        .ready-step:last-child { border-right: 0; }
        .ready-step:hover { background: var(--soft); }
        .ready-step span { display: block; color: var(--muted); font: 8px ui-monospace, monospace; letter-spacing: .06em; }
        .ready-step b { display: block; margin-top: 1px; font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; }
        .ready-step em {
          display: block; margin-top: 1px; color: var(--muted); font: 600 10px/1.2 ui-monospace, monospace;
          font-style: normal; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .ready-step.ok em { color: var(--accent); }
        .ready-step.bad em { color: var(--bad); }
        .status-line { display: flex; align-items: center; gap: 6px; min-width: 0; }
        .dot { width: 7px; height: 7px; flex: 0 0 7px; border-radius: 50%; background: var(--muted); }
        .dot.running { background: var(--accent); animation: ds-pulse 1.3s ease-in-out infinite; }
        .dot.paused { background: var(--warn); }
        .dot.done { background: var(--accent); }
        .dot.error { background: var(--bad); }
        .state { font-size: 10px; font-weight: 800; letter-spacing: .12em; }
        .tag {
          font-size: 9px; font-weight: 800; letter-spacing: .08em; padding: 2px 5px;
          border: 1px solid var(--line); border-radius: 4px; color: var(--muted);
        }
        .tag.live { color: var(--bad); border-color: var(--bad); }
        .chan { margin-left: auto; color: var(--muted); font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 44%; }
        .count-row { display: flex; align-items: baseline; gap: 6px; margin-top: 7px; }
        .count { font: 800 40px/1 Georgia, "Times New Roman", serif; letter-spacing: -.03em; }
        .of { color: var(--muted); font: 600 12px ui-monospace, monospace; }
        .eta { margin-left: auto; color: var(--muted); font-size: 10px; text-align: right; max-width: 45%; }
        .track { height: 4px; background: var(--track); border-radius: 2px; margin: 8px 0 9px; overflow: hidden; }
        .track i { display: block; height: 100%; width: 100%; background: var(--accent); transform: scaleX(0); transform-origin: left center; transition: transform .18s ease; }
        .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
        .metrics div { border-left: 2px solid var(--line); padding-left: 7px; }
        .metrics span { display: block; font-size: 9px; font-weight: 800; letter-spacing: .1em; color: var(--muted); }
        .metrics b { display: block; font: 700 12px ui-monospace, monospace; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .gap-range { margin: 6px 0 0; color: var(--muted); font: 600 9px/1.4 ui-monospace, monospace; }
        .dry-run { margin: 2px 0 0; color: var(--muted); font: 600 9px/1.4 ui-monospace, monospace; }
        .run-mix { margin: 2px 0 0; color: var(--muted); font: 600 9px/1.4 ui-monospace, monospace; }
        .run-mix.bucket[data-state="ok"] { color: var(--accent); }
        .run-mix.bucket[data-state="empty"] { color: var(--bad); }
        .timeline { margin: 2px 0 0; color: var(--muted); font: 600 9px/1.4 ui-monospace, monospace; }
        .start-line { margin: 2px 0 0; color: var(--accent); font: 600 9px/1.4 ui-monospace, monospace; }
        .start-line[hidden] { display: none; }
        .transport { display: grid; grid-template-columns: 1.15fr 1fr 1fr; gap: 6px; margin: 9px 0 7px; }
        .mode-row { display: flex; align-items: center; gap: 6px; margin-top: 7px; padding-top: 7px; border-top: 1px solid var(--line); }
        .mode-row > span { font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .mode-options { display: flex; gap: 3px; }
        .mode-option {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          border-radius: 4px; font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .05em;
          padding: 4px 7px; min-height: 24px; cursor: pointer;
        }
        .mode-option[aria-pressed="true"] { border-color: var(--accent); color: var(--ink); background: var(--soft); }
        .mode-option.rage[aria-pressed="true"] { border-color: var(--bad); color: var(--bad); }
        .mode-hint { margin-left: auto; color: var(--muted); font: 8px ui-monospace, monospace; text-align: right; }
        .budget {
          display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
          border: 1px solid var(--line); border-radius: 6px; background: var(--card);
          margin: 8px 0 0; overflow: hidden;
        }
        .budget > div { min-width: 0; padding: 6px 7px; border-right: 1px solid var(--line); }
        .budget > div:last-child { border-right: 0; }
        .budget span { display: block; color: var(--muted); font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .1em; }
        .budget b { display: block; margin-top: 1px; font: 700 17px/1.1 ui-monospace, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .budget-state { margin: 5px 0 0; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .budget-state b { color: var(--ink); font-weight: 700; }
        .budget[data-state="fits"] .budget-state b { color: var(--accent); }
        .budget[data-state="hot"] .budget-state b { color: var(--warn); }
        .budget[data-state="over"] .budget-state b { color: var(--bad); }
        .nextup { border-top: 1px solid var(--line); margin-top: 8px; padding-top: 7px; }
        .nextup-head { display: flex; align-items: baseline; gap: 7px; }
        .nextup-head span { font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .12em; color: var(--muted); }
        .nextup-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--ink); }
        .nextup-text { margin: 4px 0 0; font: 600 11px/1.4 ui-monospace, monospace; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .nextup-meta { margin: 2px 0 0; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .nextup[data-state="empty"] .nextup-text { color: var(--muted); font-weight: 400; }
        .cadence { border: 1px solid var(--line); border-radius: 8px; background: var(--card); padding: 6px 8px 5px; margin: 0 0 9px; }
        .cadence-head { display: flex; align-items: baseline; gap: 7px; }
        .cadence-head span { font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .cadence-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--muted); }
        .cadence-bars { display: flex; align-items: flex-end; gap: 3px; height: 30px; margin-top: 4px; border-bottom: 1px solid var(--line); padding-bottom: 2px; }
        .cadence-bars i { flex: 1; min-width: 3px; background: var(--accent); border-radius: 1px 1px 0 0; }
        .cadence-bars i.empty { background: var(--track); height: 3px; }
        .cadence-bars.hot i { background: var(--bad); }
        .cadence-axis { display: flex; align-items: baseline; gap: 6px; color: var(--muted); font: 8px ui-monospace, monospace; margin-top: 3px; }
        .cadence-axis b { margin-left: auto; font-weight: 600; }
        .runway { border: 1px solid var(--line); border-radius: 8px; background: var(--card); padding: 7px 8px 6px; margin: 0 0 9px; }
        .runway-head { display: flex; align-items: baseline; gap: 7px; }
        .runway-head span { font-size: 8px; font-weight: 800; letter-spacing: .12em; color: var(--muted); }
        .runway-head b { margin-left: auto; font: 600 9px ui-monospace, monospace; color: var(--ink); }
        .runway-track {
          position: relative; height: 25px; margin: 6px 1px 2px;
          border-bottom: 1px solid var(--line);
          background: none;
        }
        .runway-tick {
          position: absolute; bottom: 2px; width: 2px; height: 11px;
          background: var(--accent); border-radius: 1px 1px 0 0;
        }
        .runway-tick.break { height: 18px; width: 3px; background: var(--warn); }
        .runway-track.empty { background: none; }
        .runway-track.empty::after { content: "No sends planned"; position: absolute; left: 0; bottom: 5px; color: var(--muted); font: 9px ui-monospace, monospace; }
        .runway-axis { display: flex; justify-content: space-between; gap: 6px; color: var(--muted); font: 8px ui-monospace, monospace; margin-top: 3px; }
        .runway-detail { color: var(--muted); font-size: 9px; line-height: 1.35; margin: 4px 0 0; }
        .btn {
          min-height: 33px; border: 1px solid var(--line-strong); border-radius: 7px;
          background: var(--card); color: var(--ink); font: 700 11px "Segoe UI", system-ui, sans-serif;
          cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 5px;
        }
        .btn svg { width: 12px; height: 12px; fill: currentColor; }
        .btn:hover:not(:disabled) { background: var(--soft); }
        .btn:disabled { opacity: .4; cursor: default; }
        .btn.primary { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
        .btn.primary:hover:not(:disabled) { filter: brightness(1.08); background: var(--accent); }
        .btn.danger { color: var(--bad); border-color: color-mix(in srgb, var(--bad) 45%, var(--line)); }
        .notice {
          border: 1px solid var(--warn); border-left-width: 3px; color: var(--ink);
          background: var(--card); border-radius: 6px; padding: 7px 8px; margin-bottom: 9px;
          font-size: 11px;
        }
        .notice.bad { border-color: var(--bad); }
        .notice[hidden] { display: none; }
        .api-box { border: 1px solid var(--line); border-radius: 8px; background: var(--card); padding: 8px; margin-bottom: 10px; }
        .api-head { display: flex; justify-content: space-between; color: var(--muted); font-size: 9px; font-weight: 800; letter-spacing: .08em; margin-bottom: 6px; }
        .seg.api-mode { grid-template-columns: 1fr 1fr; margin: 0 0 8px; }
        .api-fields[hidden] { display: none; }
        .api-actions button[hidden], .token-row button[hidden] { display: none; }
        .recent-channels { display: flex; flex-wrap: wrap; gap: 4px; margin: -4px 0 8px; }
        .recent-channels[hidden] { display: none; }
        .recent-channels button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          border-radius: 5px; padding: 4px 8px; min-height: 24px; max-width: 100%;
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer;
          font: 600 9px "Segoe UI", system-ui, sans-serif; transition: color .14s ease, background .14s ease, transform .14s ease;
        }
        .recent-channels button:hover { color: var(--ink); background: var(--soft); }
        .recent-channels button:active { transform: translateY(1px); }
        .recent-channels button[aria-pressed="true"] { color: var(--ink); border-color: var(--line-strong); background: var(--soft); }
        @media (prefers-reduced-motion: reduce) { .recent-channels button { transition: none; } }
        .token-state { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .token-state.ok { color: var(--accent); }
        .token-state.bad { color: var(--bad); }
        .token-state button {
          margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line); background: var(--card);
          color: var(--ink); border-radius: 4px; padding: 3px 5px; min-height: 24px; font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .token-state button:hover { background: var(--soft); }
        .update-bar {
          display: flex; align-items: center; flex-wrap: wrap; gap: 7px; border: 1px solid var(--accent);
          border-left-width: 3px; background: var(--card); border-radius: 6px; padding: 7px 8px; margin-bottom: 9px;
          font-size: 10px;
        }
        .update-bar[hidden] { display: none; }
        .update-bar span { min-width: 0; }
        .update-bar b { display: block; font-size: 10px; }
        .update-bar small { display: block; color: var(--muted); font-size: 8px; }
        .update-bar a {
          margin-left: auto; flex: 0 0 auto; color: var(--on-accent); background: var(--accent);
          border-radius: 4px; padding: 4px 6px; min-height: 24px; display: inline-flex; align-items: center; font-weight: 700; text-decoration: none;
        }
        .update-bar .update-acts { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; }
        .update-bar .update-acts a { margin-left: 0; }
        .update-bar button {
          flex: 0 0 auto; border: 1px solid var(--line-strong); background: var(--card); color: var(--ink);
          border-radius: 4px; padding: 4px 6px; min-height: 24px; font: 700 10px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .update-bar button:hover:not(:disabled) { background: var(--soft); }
        .update-bar button:disabled { opacity: .5; cursor: default; }
        .preset-head { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 7px; }
        .preset-head b { display: block; font-size: 12px; }
        .preset-head small { display: block; color: var(--muted); font-size: 9px; margin-top: 1px; }
        .preset-head button {
          margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line-strong); background: var(--card);
          color: var(--ink); border-radius: 5px; padding: 5px 7px; min-height: 24px; font: 700 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .preset-head button:hover:not(:disabled) { background: var(--soft); }
        .preset-head button:disabled { opacity: .4; }
        .preset-group { margin: 0 0 9px; }
        .preset-group > span { display: block; color: var(--muted); font-size: 8px; font-weight: 800; letter-spacing: .1em; margin-bottom: 4px; }
        .preset-find { display: flex; align-items: flex-end; gap: 8px; margin-bottom: 9px; }
        .preset-find .field { flex: 1; min-width: 0; margin-bottom: 0; }
        .preset-find > span { flex: 0 0 auto; color: var(--muted); font: 9px ui-monospace, monospace; padding-bottom: 7px; }
        .preset-grid { display: grid; grid-template-columns: 1fr; gap: 5px; }
        .preset {
          display: block; width: 100%; min-width: 0; text-align: left;
          border: 1px solid var(--line); border-radius: 5px;
          background: var(--card); color: var(--ink); padding: 7px 8px; cursor: pointer;
        }
        .preset:hover { border-color: var(--line-strong); background: var(--soft); }
        .preset b { display: flex; align-items: baseline; gap: 6px; color: var(--muted); font-size: 9px; font-weight: 700; margin-bottom: 3px; }
        .preset b span { margin-left: auto; font-weight: 500; font-size: 8px; letter-spacing: 0; }
        .preset code, .preset pre {
          display: block; margin: 0; color: var(--ink); font: 10px/1.5 ui-monospace, "SFMono-Regular", Consolas, monospace;
          white-space: pre; overflow-x: auto; overflow-y: hidden; max-width: 100%;
        }
        .preset pre { max-height: none; }
        .preset-empty { border: 1px dashed var(--line-strong); border-radius: 5px; color: var(--muted); font-size: 10px; padding: 12px 8px; text-align: center; margin: 0; }
        .preset-empty[hidden] { display: none; }
        .preset-note { color: var(--muted); font-size: 8px; line-height: 1.4; margin: 7px 0 0; }
        .token-row { display: flex; gap: 4px; margin-top: 4px; }
        .token-row input { flex: 1; min-width: 0; margin-top: 0; }
        .token-row button, .api-actions button {
          border: 1px solid var(--line); background: var(--card); color: var(--ink);
          border-radius: 5px; font: 600 10px "Segoe UI", system-ui, sans-serif; padding: 5px 7px; min-height: 26px; cursor: pointer;
        }
        .token-row button:hover, .api-actions button:hover { background: var(--soft); }
        .api-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin: 2px 0 6px; }
        .api-name { margin: 0; font-size: 10px; color: var(--muted); }
        .api-name.ok { color: var(--accent); }
        .api-name.bad { color: var(--bad); }
        .api-user { margin: 0 0 6px; font-size: 10px; color: var(--muted); }
        .api-user.ok { color: var(--accent); }
        .api-user.warn { color: var(--warn); }
        .api-user.bad { color: var(--bad); }
        .api-user[hidden] { display: none; }
        .channel-pick { margin: 0 0 8px; }
        .channel-pick[hidden] { display: none; }
        .channel-pick input, .channel-pick select { width: 100%; }
        .channel-pick input { margin-bottom: 5px; }
        .channel-pick-hint { margin: 4px 0 0; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .channel-pick-hint[hidden] { display: none; }
        .thread-box { margin: 8px 0 0; padding: 8px; border: 1px solid var(--line); border-radius: 8px; background: var(--soft); }
        .thread-box[hidden] { display: none; }
        .thread-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 6px; font-size: 10px; color: var(--muted); }
        .thread-head span { color: var(--ink); font-weight: 700; letter-spacing: .04em; text-transform: lowercase; }
        .thread-head small { text-align: right; }
        .thread-box .field { margin-bottom: 6px; }
        .thread-box .field[hidden] { display: none; }
        .thread-box button { width: 100%; min-height: 30px; padding: 0 10px; font: inherit; font-size: 10px; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-radius: 7px; cursor: pointer; }
        .thread-box button:hover { background: var(--soft); }
        .thread-box button:disabled { opacity: .6; cursor: default; }
        .api-note { margin: 5px 0 0; font-size: 9px; color: var(--muted); }
        .slowmode-match {
          display: flex; align-items: center; gap: 8px; margin: 2px 0 9px; padding: 7px 9px;
          border: 1px solid var(--warn); border-radius: 7px; background: var(--card);
          color: var(--muted); font-size: 11px; line-height: 1.35;
        }
        .slowmode-match[hidden] { display: none; }
        .slowmode-match span { flex: 1; min-width: 0; }
        .slowmode-match b { color: var(--ink); font-weight: 700; }
        .slowmode-match button {
          flex: 0 0 auto; min-height: 28px; border: 1px solid var(--line-strong);
          background: var(--soft); color: var(--ink); border-radius: 6px; padding: 4px 9px;
          font: 700 10px "Segoe UI", system-ui, sans-serif; text-transform: lowercase;
          cursor: pointer; transition: background .16s ease, transform .16s ease;
        }
        .slowmode-match button:hover { background: var(--card); transform: translateY(-1px); }
        @media (prefers-reduced-motion: reduce) { .slowmode-match button { transition: none; } }
        .tabs { display: grid; grid-template-columns: repeat(5, 1fr); border-bottom: 1px solid var(--line); gap: 2px; }
        .tab {
          width: 100%; min-height: 38px; border: 0; border-bottom: 2px solid transparent;
          background: transparent; color: var(--muted);
          font: 700 10px "Segoe UI", system-ui, sans-serif; letter-spacing: .06em;
          padding: 8px 4px 7px; cursor: pointer;
        }
        .tab:hover { color: var(--ink); background: var(--soft); }
        .tab[aria-selected="true"] { color: var(--ink); border-bottom-color: var(--accent); }
        .pane { padding-top: 10px; }
        .pane[hidden] { display: none; }
        .field { display: block; color: var(--muted); font-size: 9px; font-weight: 800; letter-spacing: .08em; margin-bottom: 8px; }
        .field[hidden] { display: none; }
        .field > span { float: right; font-weight: 500; letter-spacing: 0; color: var(--muted); text-transform: none; }
        .field, .field > span, label.field { user-select: text; -webkit-user-select: text; }
        #apiChannel, #apiToken, #messages, #variables {
          user-select: text; -webkit-user-select: text; pointer-events: auto; cursor: text;
        }
        .field select { display: block; width: 100%; min-width: 0; max-width: 100%; margin-top: 4px; }
        textarea, input[type="number"], input[type="text"], input[type="password"], input[type="search"] {
          display: block; width: 100%; margin-top: 4px; border: 1px solid var(--line);
          border-radius: 6px; background: var(--card); color: var(--ink);
          font: 12px/1.45 ui-monospace, "SFMono-Regular", Consolas, monospace; padding: 7px 8px;
        }
        textarea { resize: vertical; min-height: 96px; max-height: 190px; }
        textarea.vars-box { min-height: 48px; max-height: 120px; }
        textarea:focus, input:focus, button:focus-visible {
          outline: 2px solid var(--accent); outline-offset: 1px;
        }
        input[type="number"] { height: 29px; }
        .meta-row { display: flex; justify-content: space-between; color: var(--muted); font: 10px ui-monospace, monospace; margin: -3px 0 7px; }
        .tpl-row { margin: 0 0 8px; }
        .tpl-tools { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px; align-items: center; margin-top: 3px; }
        .tpl-tools select { min-width: 0; height: 26px; padding: 0 6px; font: inherit; font-size: 10px; color: inherit; background: transparent; border: 1px solid var(--line); border-radius: 6px; }
        .tpl-tools button, .tpl-io button { height: 26px; padding: 0 8px; font: inherit; font-size: 10px; cursor: pointer; color: var(--muted); background: transparent; border: 1px solid var(--line); border-radius: 6px; transition: transform 160ms ease, opacity 160ms ease; }
        .tpl-tools button:hover, .tpl-io button:hover { color: inherit; transform: translateY(-1px); }
        .tpl-tools button:active, .tpl-io button:active { transform: translateY(0) scale(.98); }
        .tpl-io { display: flex; flex-wrap: wrap; gap: 5px; justify-content: flex-end; margin-top: 4px; }
        .tpl-line { margin: 4px 0 0; color: var(--muted); font: 600 9px/1.4 ui-monospace, monospace; }
        @media (prefers-reduced-motion: reduce) { .tpl-tools button, .tpl-io button { transition: none; } }
        .attach-box { border: 1px solid var(--line); border-radius: 6px; background: var(--card); margin: 0 0 9px; padding: 7px 8px; }
        .attach-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 5px; font-size: 10px; color: var(--muted); }
        .attach-head span { color: var(--ink); font-weight: 700; letter-spacing: .04em; text-transform: lowercase; }
        .attach-head small { text-align: right; }
        .attach-row { display: flex; gap: 6px; align-items: center; }
        .attach-row input[type="file"] { flex: 1; min-width: 0; font-size: 10px; color: var(--muted); }
        .attach-row button { flex: 0 0 auto; min-height: 26px; padding: 0 8px; font: inherit; font-size: 10px; color: var(--muted); background: transparent; border: 1px solid var(--line); border-radius: 6px; cursor: pointer; }
        .attach-row button:hover { color: inherit; background: var(--soft); }
        .attach-row button[hidden] { display: none; }
        .attach-list { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 4px; }
        .attach-list li { display: block; padding: 4px 6px; border: 1px solid var(--line); border-radius: 6px; background: var(--soft); font-size: 10px; }
        .attach-main { display: flex; align-items: center; gap: 6px; }
        .attach-alt { width: 100%; margin: 4px 0 0; min-height: 24px; padding: 2px 6px; font: inherit; font-size: 10px; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-radius: 5px; }
        .attach-alt::placeholder { color: var(--muted); }
        .attach-alt:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        .attach-spoiler { display: inline-flex; align-items: center; gap: 3px; flex: 0 0 auto; font-size: 9px; color: var(--muted); cursor: pointer; }
        .attach-spoiler input { width: 12px; height: 12px; margin: 0; accent-color: var(--accent); }
        .format-row { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 5px; }
        .format-row button { min-height: 24px; padding: 0 7px; font: inherit; font-size: 10px; color: var(--muted); background: transparent; border: 1px solid var(--line); border-radius: 5px; cursor: pointer; }
        .format-row button:hover { color: var(--ink); background: var(--soft); }
        .format-row button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        .attach-list .attach-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink); }
        .attach-list .attach-size { color: var(--muted); font: 600 9px ui-monospace, monospace; }
        .attach-list button { flex: 0 0 auto; min-height: 22px; padding: 0 6px; font: inherit; font-size: 9px; color: var(--bad); background: transparent; border: 1px solid var(--line); border-radius: 5px; cursor: pointer; }
        .attach-list button:hover { background: var(--card); }
        .attach-box.dragging { border-color: var(--accent); background: var(--soft); }
        .attach-box.dragging .attach-head span { color: var(--accent); }
        .attach-thumb { width: 26px; height: 26px; flex: 0 0 auto; object-fit: cover; border: 1px solid var(--line); border-radius: 4px; background: var(--card); }
        .attach-kind { width: 26px; height: 26px; flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--line); border-radius: 4px; background: var(--card); color: var(--muted); font: 700 8px ui-monospace, monospace; letter-spacing: .02em; }
        .poll-box { border: 1px solid var(--line); border-radius: 6px; background: var(--card); margin: 0 0 9px; }
        .poll-box summary { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 7px 8px; cursor: pointer; list-style: none; font-size: 10px; color: var(--muted); }
        .poll-box summary::-webkit-details-marker { display: none; }
        .poll-box summary span { color: var(--ink); font-weight: 700; letter-spacing: .04em; text-transform: lowercase; }
        .poll-box summary span::before { content: '▸ '; color: var(--muted); }
        .poll-box[open] summary span::before { content: '▾ '; }
        .poll-box summary small { text-align: right; }
        .poll-box[data-state="on"] summary small { color: var(--accent); }
        .poll-box[data-state="bad"] summary small { color: var(--bad); }
        .poll-box summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
        .poll-body { padding: 0 8px 8px; display: grid; gap: 7px; }
        .poll-body .field { margin-bottom: 0; }
        .poll-body textarea { min-height: 58px; max-height: 120px; }
        .fold-filter { display: flex; align-items: center; gap: 5px; margin: 0 0 8px; }
        .fold-filter[hidden] { display: none; }
        .fold-filter input { flex: 1; min-width: 0; margin-top: 0; }
        .fold-filter button {
          border: 1px solid var(--line); background: var(--card); color: var(--ink);
          border-radius: 5px; font: 600 10px "Segoe UI", system-ui, sans-serif; padding: 5px 7px; min-height: 26px; cursor: pointer;
        }
        .fold-filter button:hover { background: var(--soft); }
        .fold-filter-note { font-size: 10px; color: var(--muted); white-space: nowrap; }
        .embed-box.fold-off { display: none; }
        .embed-box { border: 1px solid var(--line); border-radius: 6px; background: var(--card); margin: 0 0 9px; }
        .embed-box summary { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 7px 8px; cursor: pointer; list-style: none; font-size: 10px; color: var(--muted); }
        .embed-box summary::-webkit-details-marker { display: none; }
        .embed-box summary span { color: var(--ink); font-weight: 700; letter-spacing: .04em; text-transform: lowercase; }
        .embed-box summary span::before { content: '▸ '; color: var(--muted); }
        .embed-box[open] summary span::before { content: '▾ '; }
        .embed-box summary small { text-align: right; }
        .embed-box[data-state="on"] summary small { color: var(--accent); }
        .embed-box[data-state="bad"] summary small { color: var(--bad); }
        .embed-box summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
        .embed-body { padding: 0 8px 8px; display: grid; gap: 7px; }
        .embed-body .field { margin-bottom: 0; }
        .embed-body textarea { min-height: 58px; max-height: 120px; }
        .embed-preview { display: flex; gap: 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--soft); padding: 8px; overflow: hidden; }
        .embed-preview[hidden] { display: none; }
        .embed-color-bar { width: 4px; border-radius: 2px; background: var(--line); flex: none; }
        .embed-preview-body { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'title thumb' 'desc thumb' 'fields thumb' 'footer thumb'; gap: 3px 8px; min-width: 0; flex: 1; }
        .embed-preview-body b { grid-area: title; font-size: 11px; color: var(--ink); overflow-wrap: anywhere; }
        .embed-preview-body p { grid-area: desc; margin: 0; font-size: 10px; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
        .embed-preview-fields { grid-area: fields; font-size: 9px; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
        .embed-preview-fields[hidden] { display: none; }
        .embed-preview-footer { grid-area: footer; display: flex; align-items: center; gap: 4px; min-width: 0; }
        .embed-preview-footer[hidden] { display: none; }
        .embed-preview-footer small { font-size: 9px; color: var(--muted); overflow-wrap: anywhere; }
        .embed-preview-footer small[hidden] { display: none; }
        .embed-preview-icon { width: 14px; height: 14px; object-fit: cover; border-radius: 3px; flex: none; }
        .embed-preview-icon[hidden] { display: none; }
        .embed-preview-thumb { grid-area: thumb; align-self: start; width: 44px; height: 44px; object-fit: cover; border-radius: 4px; }
        .embed-preview-thumb[hidden] { display: none; }
        .embed-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 5px; }
        .embed-actions button { font: inherit; font-size: 10px; color: var(--muted); background: transparent; border: 1px solid var(--line); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
        .embed-actions button:hover { color: var(--ink); border-color: var(--muted); }
        .embed-actions button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .embed-fields { display: grid; gap: 5px; }
        .embed-fields[hidden] { display: none; }
        .embed-fields-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 10px; color: var(--muted); }
        .embed-fields-head span { color: var(--ink); font-weight: 700; letter-spacing: .04em; text-transform: lowercase; }
        .embed-fields-list { display: grid; gap: 5px; }
        .embed-field-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px; border: 1px solid var(--line); border-radius: 5px; background: var(--soft); padding: 5px; }
        .embed-field-row input[type="text"] { width: 100%; min-width: 0; margin: 0; min-height: 28px; padding: 4px 6px; font-size: 10px; }
        .embed-field-row button { font: inherit; font-size: 12px; line-height: 1; color: var(--muted); background: transparent; border: 1px solid var(--line); border-radius: 4px; padding: 4px 7px; cursor: pointer; }
        .embed-field-row button:hover { color: var(--bad); border-color: var(--bad); }
        .embed-field-row button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .embed-field-row [data-embed-field="value"] { grid-column: 1 / -1; }
        .embed-inline { grid-column: 1 / -1; display: inline-flex; align-items: center; gap: 5px; font-size: 9px; color: var(--muted); cursor: pointer; }
        .embed-inline input { width: 12px; height: 12px; margin: 0; accent-color: var(--accent); }
        .embed-fields > button { justify-self: start; font: inherit; font-size: 10px; color: var(--muted); background: transparent; border: 1px solid var(--line); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
        .embed-fields > button:hover { color: var(--ink); border-color: var(--muted); }
        .embed-fields > button:disabled { opacity: .45; cursor: not-allowed; }
        .embed-fields > button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .button-row [data-button-field="url"] { grid-column: 1 / -1; }
        .buttons-preview { display: flex; flex-wrap: wrap; gap: 5px; }
        .buttons-preview span { display: inline-flex; align-items: center; min-height: 24px; max-width: 100%; padding: 0 10px; border: 1px solid var(--line); border-radius: 4px; background: var(--soft); color: var(--ink); font-size: 10px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .theme-preview { display: flex; align-items: center; justify-content: center; min-height: 44px; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
        .theme-preview[hidden] { display: none; }
        .theme-preview span { font-size: 10px; font-weight: 700; color: #fff; text-shadow: 0 1px 2px rgba(0, 0, 0, .45); }
        .theme-preview[data-base="2"] span { color: #111; text-shadow: none; }
        .card-preview { display: flex; gap: 0; border: 1px solid var(--line); border-radius: 6px; background: var(--soft); overflow: hidden; }
        .card-preview[hidden] { display: none; }
        .card-preview-bar { flex: 0 0 4px; background: var(--accent); }
        .card-preview-body { flex: 1; min-width: 0; padding: 8px 10px; }
        .card-preview-body b { display: block; font-size: 9px; font-weight: 700; letter-spacing: .06em; text-transform: lowercase; color: var(--muted); margin-bottom: 3px; }
        .card-preview-body p { margin: 0; font-size: 11px; color: var(--ink); white-space: pre-wrap; overflow-wrap: anywhere; }
        .card-preview-body img { display: block; margin-top: 6px; max-width: 100%; max-height: 120px; border-radius: 4px; object-fit: cover; }
        .card-preview-body img[hidden] { display: none; }
        .card-preview-body small { display: block; margin-top: 6px; font-size: 9px; color: var(--muted); }
        .card-preview-head { display: flex; align-items: flex-start; gap: 8px; }
        .card-preview-head p { flex: 1; min-width: 0; }
        .card-preview-thumb { width: 42px; height: 42px; max-width: 42px; max-height: 42px; flex: none; margin-top: 0; border-radius: 4px; object-fit: cover; }
        .card-preview-items { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
        .card-preview-items[hidden] { display: none; }
        .card-preview-items span { display: inline-flex; align-items: center; min-height: 20px; max-width: 100%; padding: 0 7px; border: 1px solid var(--line); border-radius: 4px; background: var(--card); color: var(--muted); font-size: 9px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .card-collapse-row [data-card-collapse="text"] { grid-column: 1 / -1; }
        .card-overflow-row [data-card-overflow="url"], .card-overflow-row [data-card-overflow="group"] { grid-column: 1 / -1; }
        .card-preview[data-spoiler="true"] .card-preview-body p,
        .card-preview[data-spoiler="true"] .card-preview-body img { filter: blur(4px); }
        .edit-file-row b { align-self: center; font-size: 10px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .edit-file-row [data-edit-file="description"] { grid-column: 1 / -1; }
        .tag-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px; }
        .tag-row[hidden] { display: none; }
        .tag-row button { font: inherit; font-size: 10px; color: var(--muted); background: transparent; border: 1px solid var(--line); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
        .tag-row button:hover { color: var(--ink); border-color: var(--muted); }
        .tag-row button:disabled { opacity: .6; cursor: default; }
        .tag-row button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .tag-row button[aria-pressed="true"] { color: var(--accent); border-color: var(--accent); background: var(--card); }
        .tag-note { font-size: 9px; color: var(--muted); }
        .tag-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
        .tag-chips[hidden] { display: none; }
        .tag-chip { font: inherit; font-size: 9px; color: var(--muted); background: var(--soft); border: 1px solid var(--line); border-radius: 999px; padding: 2px 8px; cursor: pointer; }
        .tag-chip:hover { color: var(--ink); border-color: var(--muted); }
        .tag-chip[aria-pressed="true"] { color: var(--accent); border-color: var(--accent); background: var(--card); }
        .tag-chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .forward-box { margin: 8px 0 0; }
        .pin-list { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; min-width: 0; }
        .pin-list[hidden] { display: none; }
        .pin-row { display: flex; align-items: center; gap: 6px; padding: 5px 6px; border: 1px solid var(--line); border-radius: 6px; background: var(--soft); }
        .pin-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
        .pin-main b { font-size: 10px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .pin-main span { font-size: 10px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .pin-main small { font-size: 9px; color: var(--muted); }
        .pin-row button { flex: 0 0 auto; min-height: 24px; padding: 0 7px; font: inherit; font-size: 9px; color: var(--muted); background: transparent; border: 1px solid var(--line); border-radius: 6px; cursor: pointer; }
        .pin-row button:hover { color: inherit; background: var(--card); }
        .pin-row button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .pin-row button[data-armed="1"] { color: var(--bad); border-color: var(--bad); }
        .pin-row button:disabled { opacity: .6; cursor: default; }
        .pin-row[hidden] { display: none; }
        .channel-info-row { align-items: flex-start; }
        .channel-info-main span { white-space: normal; overflow: visible; text-overflow: clip; }
        .widget-image { display: block; max-width: 100%; height: auto; margin-top: 8px; border-radius: 8px; }
        .widget-image[hidden] { display: none; }
        .recent-pick { flex: 0 0 auto; width: 14px; height: 14px; margin: 0; accent-color: var(--accent); cursor: pointer; }
        .recent-actions { display: flex; gap: 4px; flex: 0 0 auto; }
        .embed-time { margin: 0; }
        .queue-board { border: 1px solid var(--line); border-radius: 6px; background: var(--card); margin: 0 0 9px; }
        .queue-head { display: flex; align-items: baseline; gap: 7px; padding: 6px 8px 5px; border-bottom: 1px solid var(--line); }
        .queue-head span { color: var(--muted); font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; }
        .queue-head b { margin-left: auto; color: var(--muted); font: 600 9px ui-monospace, monospace; }
        .queue-list { list-style: none; margin: 0; padding: 0; max-height: 96px; overflow: auto; }
        .queue-row { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto 38px auto; gap: 6px; align-items: baseline; padding: 4px 8px; border-bottom: 1px solid var(--line); }
        .queue-row:last-child { border-bottom: 0; }
        .queue-state { font: 700 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .04em; color: var(--muted); text-transform: lowercase; opacity: 0; transform: translateY(2px); transition: opacity .14s ease, transform .14s ease; }
        .queue-row[data-line-state] .queue-state { opacity: 1; transform: none; }
        .queue-row[data-line-state="sent"] .queue-state { color: var(--accent); }
        .queue-row[data-line-state="dry"] .queue-state { color: var(--muted); }
        .queue-row[data-line-state="failed"] .queue-state { color: var(--bad); }
        .queue-row[data-line-state="sending"] .queue-state { color: var(--warn); }
        .queue-row[data-line-state="skipped repeat"] .queue-state { color: var(--warn); }
        .queue-actions { display: inline-flex; align-items: baseline; gap: 1px; }
        .queue-move { border: 0; background: none; color: var(--muted); cursor: pointer; font: 600 11px/1 ui-monospace, monospace; padding: 2px 2px; border-radius: 4px; min-height: 20px; min-width: 14px; text-align: center; transition: color .14s ease, background .14s ease, transform .14s ease; }
        .queue-move:hover { color: var(--accent); background: var(--soft); }
        .queue-move:active { transform: scale(.92); }
        .queue-move:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        @media (prefers-reduced-motion: reduce) { .queue-move, .queue-del { transition: none; } }
        .queue-del { border: 0; background: none; color: var(--muted); cursor: pointer; font: 600 12px/1 ui-monospace, monospace; padding: 2px 3px; border-radius: 4px; min-height: 20px; transition: color .14s ease, background .14s ease, transform .14s ease; }
        .queue-del:hover { color: var(--bad); background: var(--soft); }
        .queue-del:active { transform: scale(.92); }
        .queue-del:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        .queue-tools { display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 8px; border-top: 1px solid var(--line); }
        .queue-tools button { border: 1px solid var(--line); background: var(--card); color: var(--muted); border-radius: 5px; padding: 4px 8px; min-height: 24px; font: 600 9px "Segoe UI", system-ui, sans-serif; text-transform: lowercase; cursor: pointer; transition: color .14s ease, background .14s ease, transform .14s ease; }
        .queue-tools button:hover { color: var(--ink); background: var(--soft); }
        .queue-tools button:active { transform: translateY(1px); }
        .queue-filter { display: flex; align-items: center; gap: 5px; padding: 5px 8px; border-bottom: 1px solid var(--line); }
        .queue-filter input { flex: 1 1 auto; min-width: 0; min-height: 26px; font: 600 10px "Segoe UI", system-ui, sans-serif; }
        .queue-filter button { border: 1px solid var(--line); background: var(--card); color: var(--muted); border-radius: 5px; padding: 4px 8px; min-height: 24px; font: 600 9px "Segoe UI", system-ui, sans-serif; text-transform: lowercase; cursor: pointer; transition: color .14s ease, background .14s ease, transform .14s ease; }
        .queue-filter button:hover { color: var(--ink); background: var(--soft); }
        .queue-filter button:active { transform: translateY(1px); }
        .queue-filter button[hidden] { display: none; }
        @media (prefers-reduced-motion: reduce) { .queue-del, .queue-tools button, .queue-filter button { transition: none; } }
        @media (prefers-reduced-motion: reduce) { .preflight-fixes button { transition: none; } .preflight-fixes button:active { transform: none; } }
        .draft-save { display: flex; gap: 5px; padding: 0 8px 6px; }
        .draft-save input {
          flex: 1 1 auto; min-width: 0; min-height: 28px; border: 1px solid var(--line);
          background: var(--bg); color: var(--ink); border-radius: 5px; padding: 4px 7px;
          font: 600 10px "Segoe UI", system-ui, sans-serif;
        }
        .draft-save input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        .draft-save button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          border-radius: 5px; padding: 4px 8px; min-height: 28px;
          font: 600 10px "Segoe UI", system-ui, sans-serif; cursor: pointer;
          transition: color 140ms ease-out, transform 140ms ease-out, border-color 140ms ease-out;
        }
        .draft-save button:hover { color: var(--ink); background: var(--soft); border-color: var(--muted); transform: translateY(-1px); }
        .draft-save button:active { transform: translateY(0) scale(.97); }
        .tpl-row .tpl-save { padding: 5px 0 0; }
        .drafts { border-top: 1px solid var(--line); padding: 6px 8px; }
        .drafts[hidden] { display: none; }
        .drafts-head { display: flex; align-items: baseline; gap: 7px; }
        .drafts-head span { color: var(--muted); font: 800 8px "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; }
        .drafts-head b { margin-left: auto; color: var(--muted); font: 600 9px ui-monospace, monospace; }
        .draft-list { list-style: none; margin: 5px 0 0; padding: 0; display: grid; gap: 4px; }
        .draft-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; gap: 5px; align-items: center; }
        .draft-row b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 700 10px "Segoe UI", system-ui, sans-serif; }
        .draft-row small { color: var(--muted); font: 600 9px ui-monospace, monospace; white-space: nowrap; }
        .draft-row button {
          border: 1px solid var(--line); background: transparent; color: var(--muted);
          border-radius: 4px; padding: 3px 6px; min-height: 24px; cursor: pointer;
          font: 600 9px "Segoe UI", system-ui, sans-serif;
          transition: color 140ms ease-out, transform 140ms ease-out, border-color 140ms ease-out;
        }
        .draft-row button:hover { color: var(--ink); border-color: var(--muted); transform: translateY(-1px); }
        .draft-row button:active { transform: translateY(0) scale(.97); }
        .draft-row button:focus-visible, .draft-save button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        @media (prefers-reduced-motion: reduce) {
          .draft-save button, .draft-row button { transition: none; }
          .draft-save button:hover, .draft-save button:active, .draft-row button:hover, .draft-row button:active { transform: none; }
        }
        .queue-num { color: var(--muted); font: 600 8px ui-monospace, monospace; }
        .queue-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 10px/1.4 ui-monospace, monospace; }
        .queue-len { color: var(--muted); font: 600 9px ui-monospace, monospace; text-align: right; }
        .queue-row.long .queue-len { color: var(--warn); }
        .queue-row.long .queue-text { color: var(--warn); }
        .queue-empty { color: var(--muted); font-size: 9px; line-height: 1.4; margin: 0; padding: 7px 8px; }
        .queue-empty[hidden] { display: none; }
        .queue-error { color: var(--bad); font-size: 9px; line-height: 1.4; margin: 0; padding: 0 8px 6px; }
        .queue-error[hidden] { display: none; }
        .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .two > * { min-width: 0; }
        .seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; margin-top: 4px; float: none; }
        .seg button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          font: 600 9px "Segoe UI", system-ui, sans-serif; border-radius: 5px; padding: 5px 2px; min-height: 26px; cursor: pointer;
        }
        .seg button[aria-pressed="true"] { background: var(--soft); color: var(--ink); border-color: var(--line-strong); }
        .tokens { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin: 1px 0 9px; }
        .tokens > span { font-size: 8px; font-weight: 800; letter-spacing: .1em; color: var(--muted); margin-right: 2px; }
        .tokens button {
          border: 1px dashed var(--line-strong); background: transparent; color: var(--muted);
          border-radius: 4px; font: 9px ui-monospace, monospace; padding: 3px 5px; min-height: 24px; cursor: pointer;
        }
        .tokens button:hover { color: var(--ink); border-style: solid; }
        .preview {
          margin-top: 4px; height: 58px; overflow: hidden; border: 1px solid var(--line);
          border-radius: 6px; background: var(--card); padding: 4px 6px;
          font: 10px/1.5 ui-monospace, monospace; color: var(--muted);
        }
        .preview p { margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .preview b { color: var(--ink); font-weight: 600; }
        .switch { display: flex; align-items: center; gap: 7px; margin: 2px 0 9px; cursor: pointer; }
        .switch input { position: absolute; opacity: 0; width: 1px; height: 1px; }
        .switch i {
          width: 29px; height: 16px; flex: 0 0 29px; border-radius: 8px; background: var(--track);
          border: 1px solid var(--line-strong); position: relative;
        }
        .switch i::after {
          content: ""; position: absolute; width: 10px; height: 10px; left: 2px; top: 2px;
          border-radius: 50%; background: var(--muted);
          transition: transform .16s ease;
        }
        .switch input:checked + i { background: var(--accent); border-color: var(--accent); }
        .switch input:checked + i::after { transform: translateX(13px); background: var(--on-accent); }
        .switch input:focus-visible + i { outline: 2px solid var(--accent); outline-offset: 2px; }
        .switch b { display: block; font-size: 11px; color: var(--ink); }
        .switch small { display: block; font-size: 9px; color: var(--muted); }
        .theme-row { display: flex; align-items: center; gap: 6px; border-top: 1px solid var(--line); padding-top: 9px; margin-top: 2px; }
        .theme-row span { font-size: 9px; font-weight: 800; letter-spacing: .08em; color: var(--muted); margin-right: auto; }
        /* One toggle for the whole panel. It names the theme it will switch to. */
        .theme-row .bar-button { min-height: 26px; padding: 0 9px; text-transform: lowercase; }
        /* Themes panel: three skins in one row, the rgb swatch slides its own
           rainbow with a transform, so the preview really cycles. */
        .themes { border-top: 1px solid var(--line); padding-top: 9px; margin-top: 2px; }
        .themes-head { display: flex; align-items: center; gap: 6px; margin-bottom: 7px; }
        .themes-head span { font-size: 9px; font-weight: 800; letter-spacing: .08em; color: var(--muted); margin-right: auto; text-transform: lowercase; }
        .themes-head .bar-button { min-height: 26px; padding: 0 9px; text-transform: lowercase; }
        .theme-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
        .swatch {
          display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-width: 0;
          border: 1px solid var(--line); border-radius: 7px; background: var(--card);
          color: var(--muted); padding: 6px 7px; min-height: 48px; cursor: pointer; text-align: left;
          font: 600 9px "Segoe UI", system-ui, sans-serif;
          transition: transform .16s ease, background .16s ease, border-color .16s ease;
        }
        .swatch:hover { background: var(--soft); color: var(--ink); transform: translateY(-1px); }
        .swatch:active { transform: translateY(0) scale(.98); }
        .swatch[aria-pressed="true"] { border-color: var(--accent); background: var(--soft); }
        .swatch b { font-size: 10px; font-weight: 700; color: var(--ink); }
        .swatch small { font-size: 8px; color: var(--muted); line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
        .swatch .sw { position: relative; display: block; width: 20px; height: 11px; border-radius: 4px; border: 1px solid var(--line-strong); overflow: hidden; }
        .swatch .sw-night { background: #171a18; border-color: #485149; }
        .swatch .sw-night::after { content: ""; position: absolute; inset: 2px; border-radius: 2px; background: #63d69b; }
        .swatch .sw-paper { background: #f2efe6; border-color: #bdb6a6; }
        .swatch .sw-paper::after { content: ""; position: absolute; inset: 2px; border-radius: 2px; background: #2f6b4f; }
        .swatch .sw-rgb { border-color: transparent; }
        .swatch .sw-rgb em {
          position: absolute; top: 0; left: 0; bottom: 0; width: 300%;
          background: linear-gradient(90deg, hsl(0 86% 62%), hsl(60 86% 62%), hsl(120 86% 62%), hsl(180 86% 62%), hsl(240 86% 62%), hsl(300 86% 62%), hsl(360 86% 62%));
          animation: ds-rgb-slide 2.4s linear infinite;
        }
        @keyframes ds-rgb-slide { from { transform: translateX(0); } to { transform: translateX(-66.6667%); } }
        @media (prefers-reduced-motion: reduce) {
          .swatch, .swatch .sw-rgb em { transition: none; animation: none; }
          .swatch:hover, .swatch:active { transform: none; }
        }
        .window-note { color: var(--muted); font-size: 10px; line-height: 1.4; margin: 0 0 9px; }
        .window-note.on { color: var(--ink); }
        .fineprint { color: var(--muted); font-size: 9px; line-height: 1.45; margin: 8px 0 0; border-left: 2px solid var(--line); padding-left: 7px; }
        /* Labels speak lowercase; state values keep their own case. */
        .status-head span, .metrics span, .mode-row > span, .theme-row span,
        .ready-step span, .field, .nextup-head span, .budget span { text-transform: lowercase; }
        .log-tools { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 7px; }
        .log-tools button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          border-radius: 5px; padding: 5px 7px; min-height: 24px; font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer;
        }
        .log-tools button:hover { color: var(--ink); background: var(--soft); }
        .log-filter { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-bottom: 7px; }
        .log-filter > span { font-size: 8px; font-weight: 800; letter-spacing: .1em; color: var(--muted); margin-right: 2px; text-transform: lowercase; }
        .log-filter button {
          border: 1px solid var(--line); background: var(--card); color: var(--muted);
          border-radius: 5px; padding: 4px 7px; min-height: 24px; font: 600 9px "Segoe UI", system-ui, sans-serif;
          text-transform: lowercase; cursor: pointer;
        }
        .log-filter button:hover { color: var(--ink); background: var(--soft); }
        .log-filter button[aria-pressed="true"] { background: var(--soft); color: var(--ink); border-color: var(--line-strong); }
        .log-filter b { margin-left: auto; color: var(--muted); font: 600 9px ui-monospace, monospace; font-variant-numeric: tabular-nums; }
        .log { list-style: none; margin: 0; padding: 0; max-height: 176px; overflow: auto; border-top: 1px solid var(--line); }
        .log li { display: grid; grid-template-columns: 36px 30px 1fr; gap: 5px; padding: 5px 1px; border-bottom: 1px solid var(--line); align-items: start; }
        .log time { color: var(--muted); font: 9px ui-monospace, monospace; padding-top: 1px; }
        .log b { font-size: 8px; letter-spacing: .05em; text-transform: uppercase; padding-top: 2px; }
        .log b.ok { color: var(--accent); }
        .log b.err { color: var(--bad); }
        .log b.warn { color: var(--warn); }
        .log p { margin: 0; font-size: 10px; overflow-wrap: anywhere; }
        .log .empty { display: block; color: var(--muted); padding: 10px 0; font-size: 10px; }
        .doctor-head { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 8px; }
        .doctor-head b { display: block; font-size: 12px; }
        .doctor-head small { display: block; color: var(--muted); font-size: 9px; margin-top: 1px; }
        .doctor-head button { margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line-strong); background: var(--card); color: var(--ink); border-radius: 5px; padding: 5px 7px; min-height: 24px; font: 700 9px "Segoe UI", system-ui, sans-serif; cursor: pointer; }
        .doctor-head button:hover:not(:disabled) { background: var(--soft); }
        .doctor-head button:disabled { opacity: .45; cursor: default; }
        .mount-switch { display: flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--card); padding: 6px 8px; margin: 0 0 7px; }
        .mount-switch b { display: block; font-size: 10px; }
        .mount-switch small { display: block; color: var(--muted); font-size: 9px; line-height: 1.35; }
        .mount-switch button { margin-left: auto; flex: 0 0 auto; border: 1px solid var(--line-strong); background: var(--card); color: var(--ink); border-radius: 5px; padding: 5px 7px; min-height: 24px; font: 700 9px "Segoe UI", system-ui, sans-serif; cursor: pointer; }
        .mount-switch button:hover { background: var(--soft); }
        .doctor-summary { border-left: 2px solid var(--accent); padding-left: 7px; color: var(--muted); font-size: 10px; margin: 0 0 5px; }
        .doctor-next { color: var(--ink); font-size: 9px; line-height: 1.4; margin: 0 0 7px; }
        .doctor-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
        .doc-row { display: grid; grid-template-columns: 31px minmax(0, 1fr) minmax(72px, 40%); gap: 6px; align-items: start; padding: 6px 1px; border-bottom: 1px solid var(--line); }
        .doc-flag { font: 800 8px ui-monospace, monospace; letter-spacing: .07em; border: 1px solid currentColor; border-radius: 3px; padding: 2px 2px; text-align: center; }
        .doc-flag.ok { color: var(--accent); }
        .doc-flag.warn { color: var(--warn); }
        .doc-flag.bad { color: var(--bad); }
        .doc-flag.info { color: var(--muted); }
        .doc-row b { display: block; font-size: 10px; font-weight: 700; }
        .doc-row small { display: block; color: var(--muted); font-size: 9px; line-height: 1.35; margin-top: 1px; }
        .doc-value { color: var(--ink); font: 600 9px/1.35 ui-monospace, monospace; overflow-wrap: anywhere; text-align: right; }
        .doctor-foot { color: var(--muted); font-size: 9px; line-height: 1.4; margin: 7px 0 0; }
        .agent-strip { position: relative; margin: 0 0 8px; padding: 8px 9px 8px 12px; border: 1px solid var(--line); border-radius: 7px; background: linear-gradient(135deg, var(--card), var(--soft)); overflow: hidden; }
        .agent-strip::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: repeating-linear-gradient(180deg, var(--accent) 0 4px, transparent 4px 7px); }
        .agent-head { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
        .agent-head span { font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .09em; color: var(--muted); }
        .agent-head button { margin-left: auto; border: 1px solid var(--line-strong); background: var(--card); color: var(--ink); border-radius: 999px; padding: 4px 9px; min-height: 24px; font: 700 9px "Segoe UI", system-ui, sans-serif; cursor: pointer; transition: background-color 160ms ease, transform 160ms ease; }
        .agent-head button:hover { background: var(--soft); transform: translateY(-1px); }
        .agent-head button:active { transform: translateY(0) scale(.98); }
        .agent-line { margin: 0; color: var(--ink); font: 600 10px/1.45 ui-monospace, Consolas, monospace; overflow-wrap: anywhere; }
        .shell[data-theme="paper"] .agent-strip { background: linear-gradient(135deg, #fffdf7 0%, #f6f1e4 100%); box-shadow: 0 1px 0 rgba(27, 32, 28, .06), inset 0 0 0 1px rgba(47, 107, 79, .05); }
        .shell[data-theme="paper"] .agent-head button { background: #2f6b4f; border-color: #2f6b4f; color: #f8fff9; }
        .shell[data-theme="paper"] .agent-head button:hover { background: #255840; }
        footer {
          display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line);
          margin-top: 10px; padding-top: 7px; color: var(--muted); font-size: 9px;
        }
        footer b { color: var(--ink); font-weight: 600; }
        footer span:last-child { margin-left: auto; font-family: ui-monospace, monospace; }
        @keyframes ds-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        @keyframes ds-rgb-hue { from { --ds-hue: 0; } to { --ds-hue: 360; } }
        @keyframes ds-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
        @media (max-width: 460px) {
          .shell { width: calc(100vw - 20px); }
          .content { padding: 10px; }
          .preset code, .preset pre { font-size: 9px; }
        }
        @media (max-width: 380px) {
          .content { padding: 9px; }
          .name { font-size: 12px; }
          .count { font-size: 34px; }
          .metrics b { font-size: 11px; }
          .receipt-grid { grid-template-columns: 1fr 1fr; }
          .receipt-actions { display: grid; grid-template-columns: 1fr 1fr; }
          .ready-step { padding: 6px 5px; }
          .ready-step b { font-size: 8px; }
          .ready-step em { font-size: 9px; }
          .two { grid-template-columns: 1fr; gap: 0; }
          .seg button { min-height: 28px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .shell, .dot { animation: none !important; }
          .track i, .switch i, .switch i::after, .queue-state { transition: none; }
        }
              .queue-repeats { margin: 5px 0 0; color: var(--warn); font: 600 10px/1.35 ui-monospace, monospace; }
        .queue-render { border-top: 1px solid var(--line); }
        .queue-render[hidden] { display: none; }
        .render-head { display: flex; align-items: baseline; gap: 7px; padding: 6px 8px 4px; color: var(--muted); font: 800 9px "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; }
        .render-head b { margin-left: auto; color: var(--muted); font: 600 9px ui-monospace, monospace; letter-spacing: 0; }
        .render-list { list-style: none; margin: 0; padding: 0 8px 4px; display: grid; gap: 3px; }
        .render-row { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; gap: 6px; align-items: baseline; }
        .render-row .r-num { color: var(--muted); font: 600 8px ui-monospace, monospace; }
        .render-row .r-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 10px/1.4 ui-monospace, monospace; color: var(--ink); }
        .render-row .r-len { color: var(--muted); font: 600 9px ui-monospace, monospace; text-align: right; }
        .render-row[data-flag="empty"] .r-text, .render-row[data-flag="empty"] .r-len { color: var(--bad); }
        .render-row[data-flag="long"] .r-text, .render-row[data-flag="long"] .r-len { color: var(--warn); }
        .render-row[data-flag="empty"] .r-text, .render-row[data-flag="long"] .r-text { font-style: italic; }
        .render-note { margin: 0 8px 7px; color: var(--muted); font: 600 9px/1.4 "Segoe UI", system-ui, sans-serif; }
        .render-stats { margin: 0 8px 7px; color: var(--fg, #e6e6ef); opacity: .82; font: 700 9px/1.4 ui-monospace, monospace; letter-spacing: .01em; }
        .render-sched { margin-top: -5px; opacity: .92; }
        .render-sched:not(:empty) { animation: sched-in 160ms ease-out both; }
        @keyframes sched-in { from { opacity: 0; transform: translateY(3px); } to { opacity: .92; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .render-sched:not(:empty) { animation: none; } }
        .render-tools { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 8px 7px; }
        .render-tools button { border: 1px solid var(--line); background: var(--card); color: var(--muted); border-radius: 5px; padding: 4px 8px; min-height: 24px; font: 600 9px "Segoe UI", system-ui, sans-serif; cursor: pointer; transition: color .14s ease, background .14s ease, transform .14s ease; }
        .render-tools button:hover { color: var(--ink); background: var(--soft); }
        .render-tools button:active { transform: translateY(1px); }
        .render-tools button[hidden] { display: none; }
        .render-row { animation: ds-row-in 140ms ease-out both; }
        @keyframes ds-row-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .render-tools button { transition: none; } .render-tools button:active { transform: none; } .render-row { animation: none; } }
        .queue-row .queue-text { font-size: 12px; }
        .ready-step em { font-weight: 700; letter-spacing: .02em; }

        /* ---------- hierarchy pass ----------------------------------------
         * One scale for the whole panel: 10 px lowercase labels, 14 px body,
         * 12 px numbers in tabular figures, 38 px controls. Cards get one
         * lighter surface, a 12 px radius and 14 px padding, so the column
         * reads top to bottom instead of as one dense block. Motion stays on
         * transform and opacity at 160 ms and stops under reduce-motion. */
        .shell { width: 420px; font-size: 14px; line-height: 1.45; border-radius: 16px; }
        .bar { padding: 13px 14px; gap: 12px; }
        .logo { width: 34px; height: 34px; flex-basis: 34px; border-radius: 10px; font-size: 11px; }
        .name { font-size: 15px; letter-spacing: .02em; }
        .name em { font-size: 10px; }
        .sub { font-size: 11px; }
        .bar-button { min-height: 30px; padding: 0 9px; font-size: 10px; border-radius: 8px; }
        .icon { width: 32px; height: 32px; border-radius: 9px; }
        .content { padding: 16px; }
        .status-card, .receipt, .history, .readiness, .api-box, .cadence, .pace, .runway,
        .budget, .preset, .queue-board, .doctor, .log-box { border-radius: 12px; }
        .status-card { padding: 13px 14px 12px; }
        .status-head { margin-bottom: 10px; padding-bottom: 9px; }
        .status-head span, .receipt-head span, .receipt-grid span, .metrics span,
        .mode-row > span, .runway-head span, .cadence-head span, .history-head span,
        .api-head, .ready-step span, .budget span, .field label, .set-lbl {
          font-size: 10px; font-weight: 600; letter-spacing: .02em; text-transform: lowercase;
        }
        .status-head b { font-size: 10px; }
        .state { font-size: 12px; letter-spacing: .04em; }
        .tag { font-size: 10px; padding: 3px 7px; border-radius: 6px; }
        .chan { font-size: 11px; }
        .count { font-size: 46px; }
        .of { font-size: 13px; }
        .metrics b, .budget b { font-size: 14px; font-variant-numeric: tabular-nums; }
        .receipt { padding: 12px 13px 11px; }
        .receipt-summary { font-size: 13px; }
        .receipt-grid { gap: 8px; }
        .receipt-grid div { padding-left: 8px; }
        .receipt-grid b { font-size: 12px; font-variant-numeric: tabular-nums; }
        .receipt-actions { gap: 7px; margin-top: 10px; }
        .receipt-actions button, .history-head button, .token-state button {
          min-height: 30px; padding: 5px 10px; font-size: 11px; border-radius: 7px;
          transition: transform 160ms ease, opacity 160ms ease, background-color 160ms ease;
        }
        .receipt-actions button.primary { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
        .receipt-actions button:hover, .history-head button:hover, .token-state button:hover { transform: translateY(-1px); }
        .receipt-actions button:active, .history-head button:active, .token-state button:active { transform: translateY(0) scale(.985); }
        .receipt-note, .history-note { font-size: 10px; }
        .history { padding: 11px 12px; }
        .history-list { gap: 5px; margin-top: 8px; }
        .history-list li { font-size: 11px; }
        .ready-step { min-height: 52px; padding: 8px 9px; }
        .ready-step b { font-size: 10px; letter-spacing: .02em; }
        .ready-step em { font-size: 11px; }
        .btn {
          min-height: 38px; font-size: 12px; border-radius: 9px;
          transition: transform 160ms ease, opacity 160ms ease, background-color 160ms ease;
        }
        .btn:hover:not(:disabled) { transform: translateY(-1px); }
        .btn:active:not(:disabled) { transform: translateY(0) scale(.985); }
        .notice { font-size: 12px; padding: 9px 10px; border-radius: 8px; }
        .api-box { padding: 11px 12px; }
        .api-head { margin-bottom: 8px; }
        .token-state { font-size: 11px; }
        .update-bar { padding: 9px 10px; font-size: 11px; border-radius: 8px; }
        .update-bar b { font-size: 11px; }
        .update-bar small { font-size: 10px; }
        .preset-head b { font-size: 13px; }
        .preset-head small { font-size: 10px; }
        .budget-state, .nextup-meta, .queue-meta, .runway-detail, .cadence-note, .pace-note {
          font-size: 11px; line-height: 1.4; color: var(--muted);
        }
        .nextup-text, .queue-row .queue-text { font-size: 13px; }
        .nextup-head b, .queue-head b { font-size: 11px; }
        .queue-board { padding: 11px 12px; }
        .budget { padding: 10px 11px; }
        .cadence, .pace, .runway { padding: 10px 11px; }
        footer { font-size: 10px; padding-top: 9px; margin-top: 12px; }
        @media (max-width: 460px) {
          .shell { width: calc(100vw - 20px); }
          .content { padding: 12px; }
          .bar { gap: 6px; padding: 10px 10px; }
          .bar-button { padding: 0 6px; }
          .name { font-size: 12px; letter-spacing: 0; }
          .name em { display: none; }
          .sub { display: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .receipt-actions button, .history-head button, .token-state button, .btn {
            transition: none;
          }
          .receipt-actions button:hover, .history-head button:hover, .token-state button:hover,
          .btn:hover:not(:disabled), .btn:active:not(:disabled) { transform: none; }
        }

        /* ---------- round 103: panel pass ---------------------------------
         * The header shows run progress as a thin line. The status card
         * changes its border with the run state. The plan lines sit in a
         * "plan details" fold. The setup hint shows in Simple mode while
         * the token or channel is missing. The notice stays at the bottom
         * of the panel so you can see it while you scroll. Time fields get
         * a dark box on Windows. */
        .shell, .shell[data-theme="night"] {
          --paper: #151816;
          --card: #1c211e;
          --soft: #242a26;
          --ink: #eef3ee;
          --muted: #a3aea5;
          --line: #303833;
          --line-strong: #47544b;
          --track: #2a312c;
        }
        .shell[data-theme="paper"] {
          --paper: #f2efe6;
          --card: #fffdf7;
          --soft: #e9e4d8;
          --ink: #1b201c;
          --muted: #5d635a;
          --line: #d9d3c5;
          --line-strong: #bdb6a6;
          --track: #ded9cc;
        }
        .shell[data-theme="rgb"] {
          --paper: #151816;
          --card: #1c211e;
          --soft: #242a26;
          --ink: #eef3ee;
          --muted: #a3aea5;
          --track: #2a312c;
        }
        .shell { scroll-padding-bottom: 72px; overscroll-behavior: contain; }
        .shell[data-minimized="true"] .notice { display: none; }
        .bar { padding: 12px 12px 12px 14px; gap: 10px; }
        .bar-progress {
          position: absolute; left: 0; right: 0; bottom: 0; height: 2px;
          background: var(--accent); transform: scaleX(0); transform-origin: left center;
          transition: transform .25s ease; pointer-events: none;
        }
        .shell[data-state="paused"] .bar-progress { background: var(--warn); }
        .shell[data-state="error"] .bar-progress { background: var(--bad); }
        .sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 11px; letter-spacing: .02em; }
        .brand > div { min-width: 0; }
        .name { letter-spacing: .01em; overflow: hidden; text-overflow: ellipsis; }
        .top-actions { flex: 0 0 auto; }
        .bar-button {
          min-height: 30px; padding: 0 9px; border-radius: 8px; border-color: var(--line);
          background: transparent; color: var(--muted); font-weight: 600; font-size: 10px; letter-spacing: .02em;
          transition: color .14s ease, background .14s ease, border-color .14s ease, transform .14s ease;
        }
        .bar-button:hover { background: var(--soft); color: var(--ink); border-color: var(--line-strong); }
        .bar-button:active { transform: translateY(1px); }
        .bar-button[aria-pressed="true"] {
          color: var(--accent); border-color: color-mix(in srgb, var(--accent) 45%, var(--line));
          background: color-mix(in srgb, var(--accent) 10%, transparent);
        }
        .status-card {
          position: relative; padding: 14px 14px 12px;
          transition: border-color .2s ease, box-shadow .2s ease;
        }
        .shell[data-state="running"] .status-card,
        .shell[data-state="waiting"] .status-card,
        .shell[data-state="window"] .status-card {
          border-color: color-mix(in srgb, var(--accent) 50%, var(--line));
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 16%, transparent), 0 16px 36px -24px var(--accent);
        }
        .shell[data-state="paused"] .status-card { border-color: color-mix(in srgb, var(--warn) 55%, var(--line)); }
        .shell[data-state="error"] .status-card { border-color: color-mix(in srgb, var(--bad) 55%, var(--line)); }
        .shell[data-state="done"] .status-card { border-color: color-mix(in srgb, var(--accent) 38%, var(--line)); }
        .shell[data-state="running"] .state,
        .shell[data-state="waiting"] .state,
        .shell[data-state="window"] .state,
        .shell[data-state="done"] .state { color: var(--accent); }
        .shell[data-state="paused"] .state { color: var(--warn); }
        .shell[data-state="error"] .state { color: var(--bad); }
        .status-head { margin-bottom: 10px; padding-bottom: 9px; }
        .status-head span, .status-head b { letter-spacing: .04em; }
        .count-row { align-items: baseline; gap: 8px; margin-top: 8px; }
        .count { font-size: 48px; line-height: .9; font-variant-numeric: tabular-nums; }
        .of { font-size: 13px; }
        .eta { font-size: 11px; line-height: 1.35; }
        .track { height: 6px; border-radius: 999px; margin: 10px 0; }
        .track i { border-radius: 999px; }
        .shell[data-state="running"] .track i { box-shadow: 0 0 12px -2px var(--accent); }
        .mode-row { margin-top: 8px; padding-top: 9px; }
        .mode-option {
          min-height: 28px; padding: 4px 10px; font-size: 10px; border-radius: 6px;
          transition: color .14s ease, background .14s ease, border-color .14s ease;
        }
        .mode-option:hover { color: var(--ink); border-color: var(--line-strong); }
        .mode-hint { font-size: 10px; }
        .budget { margin-top: 9px; border-radius: 10px; }
        .budget > div { padding: 8px 9px; }
        .budget span { font-size: 10px; letter-spacing: .03em; }
        .budget b { font-size: 15px; }
        .budget-state { margin-top: 6px; font-size: 11px; }
        .nextup { margin-top: 10px; padding-top: 9px; }
        .nextup-head span { font-size: 10px; letter-spacing: .04em; }
        .nextup-head b { font-size: 11px; }
        .nextup-text { margin-top: 5px; font-size: 13px; line-height: 1.45; }
        .nextup-meta { margin-top: 3px; font-size: 11px; }
        .metrics { gap: 6px; margin-top: 10px; }
        .metrics div { padding-left: 8px; }
        .metrics span { font-size: 10px; letter-spacing: .03em; }
        .metrics b { font-size: 14px; margin-top: 2px; }
        .plan-more { margin-top: 10px; padding-top: 9px; border-top: 1px dashed var(--line); }
        .plan-more summary {
          display: flex; align-items: center; gap: 7px; cursor: pointer; list-style: none;
          color: var(--muted); font: 600 10px "Segoe UI", system-ui, sans-serif;
          letter-spacing: .04em; text-transform: lowercase; user-select: none;
        }
        .plan-more summary::-webkit-details-marker { display: none; }
        .plan-more summary::before {
          content: ""; width: 0; height: 0; flex: 0 0 auto;
          border-left: 4px solid currentColor; border-top: 3.5px solid transparent; border-bottom: 3.5px solid transparent;
          transform-origin: 2px 50%; transition: transform .14s ease;
        }
        .plan-more[open] summary::before { transform: rotate(90deg); }
        .plan-more summary:hover { color: var(--ink); }
        .plan-more summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
        .plan-lines { margin-top: 8px; display: grid; gap: 3px; }
        .plan-lines p, .status-card > .run-mix, .status-card > .start-line {
          margin: 0; font: 600 11px/1.45 ui-monospace, "SFMono-Regular", Consolas, monospace;
          color: var(--muted); overflow-wrap: anywhere;
        }
        .status-card > .run-mix, .status-card > .start-line { margin-top: 6px; }
        .status-card > .start-line { color: var(--accent); }
        .status-card > .run-mix.storm { color: var(--warn); }
        .status-card > .run-mix.bucket[data-state="ok"] { color: var(--accent); }
        .status-card > .run-mix.bucket[data-state="empty"] { color: var(--bad); }
        .setup-hint {
          display: block; width: 100%; margin: 8px 0 0; padding: 6px 9px; text-align: left;
          border: 1px solid color-mix(in srgb, var(--warn) 45%, var(--line)); border-radius: 8px;
          background: color-mix(in srgb, var(--warn) 10%, transparent); color: var(--warn);
          font: 600 11px/1.35 "Segoe UI", system-ui, sans-serif; cursor: pointer;
          transition: background .14s ease, border-color .14s ease;
        }
        .setup-hint:hover { background: color-mix(in srgb, var(--warn) 16%, transparent); border-color: var(--warn); }
        .setup-hint[hidden] { display: none; }
        .setup-hint:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .shell[data-ui-mode="advanced"] .setup-hint { display: none; }
        .readiness { margin: 0 0 9px; border-radius: 10px; }
        .ready-step { min-height: 50px; padding: 8px 10px; transition: background .14s ease; }
        .ready-step span { font-size: 10px; letter-spacing: .02em; }
        .ready-step b { font-size: 10px; letter-spacing: .03em; }
        .ready-step em { font-size: 11px; }
        .ready-step em::before {
          content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%;
          background: currentColor; margin-right: 5px; vertical-align: 1px;
        }
        .preflight { margin: 0 0 9px; padding: 10px 11px; border-radius: 10px; }
        .preflight-head span { font-size: 10px; letter-spacing: .04em; }
        .preflight-head b { font-size: 11px; }
        .preflight-detail { margin-top: 5px; font-size: 11px; line-height: 1.45; }
        .preflight-fixes { margin-top: 7px; gap: 5px; }
        .preflight-fixes button { min-height: 28px; padding: 4px 9px; font-size: 10px; border-radius: 6px; }
        .transport { gap: 8px; margin: 10px 0 9px; }
        .btn { min-height: 40px; font-size: 12.5px; border-radius: 10px; }
        .btn.primary { box-shadow: inset 0 1px 0 rgba(255, 255, 255, .22), 0 10px 20px -14px var(--accent); }
        .tabs { gap: 0; }
        .tab {
          position: relative; min-height: 40px; font-size: 10px; letter-spacing: .08em;
          padding: 9px 4px 8px; transition: color .14s ease, background .14s ease;
        }
        .tab-badge {
          display: inline-grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px;
          margin-left: 5px; border-radius: 999px; vertical-align: 1px;
          background: color-mix(in srgb, var(--bad) 20%, transparent); color: var(--bad);
          border: 1px solid color-mix(in srgb, var(--bad) 40%, transparent);
          font: 700 9px/1 ui-monospace, monospace;
        }
        .tab-badge[hidden] { display: none; }
        .pane { padding-top: 12px; }
        .field { font-size: 10px; letter-spacing: .03em; margin-bottom: 10px; }
        .field > span { font-size: 10px; }
        textarea, input[type="number"], input[type="text"], input[type="password"], input[type="search"], input[type="time"], select {
          border-radius: 8px; border-color: var(--line); background: var(--card); color: var(--ink);
          font: 12.5px/1.45 ui-monospace, "SFMono-Regular", Consolas, monospace;
          padding: 8px 9px; min-height: 34px;
          transition: border-color .14s ease, box-shadow .14s ease;
        }
        input[type="time"] {
          display: block; width: 100%; margin-top: 4px; height: 34px;
          color-scheme: dark; background-color: var(--card); color: var(--ink);
        }
        .shell[data-theme="paper"] input[type="time"] { color-scheme: light; }
        input[type="time"]::-webkit-calendar-picker-indicator { opacity: .7; cursor: pointer; }
        .shell[data-theme="night"] input[type="time"]::-webkit-calendar-picker-indicator,
        .shell[data-theme="rgb"] input[type="time"]::-webkit-calendar-picker-indicator { filter: invert(.82); }
        textarea:hover, input:hover, select:hover { border-color: var(--line-strong); }
        textarea:focus, input:focus, select:focus, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        input[type="number"] { height: 34px; }
        textarea { min-height: 104px; }
        .meta-row { font-size: 11px; margin: -4px 0 9px; }
        .field-group { margin: 0 0 12px; }
        .group-head {
          display: flex; align-items: center; gap: 8px; margin: 0 0 9px;
          padding-top: 10px; border-top: 1px solid var(--line);
        }
        .field-group:first-child .group-head { padding-top: 0; border-top: 0; }
        .group-head span {
          color: var(--muted); font: 600 10px "Segoe UI", system-ui, sans-serif;
          letter-spacing: .04em; text-transform: lowercase;
        }
        .group-head::after { content: ""; flex: 1; height: 1px; background: var(--line); opacity: .6; }
        .switch { margin: 0 0 10px; gap: 9px; }
        .switch b { font-size: 12px; font-weight: 600; }
        .switch small { font-size: 10px; line-height: 1.4; margin-top: 1px; }
        .switch i { width: 32px; height: 18px; flex-basis: 32px; border-radius: 999px; }
        .switch i::after { width: 12px; height: 12px; left: 2px; top: 2px; }
        .switch input:checked + i::after { transform: translateX(14px); }
        .tpl-tools { gap: 6px; margin-top: 4px; }
        .tpl-tools select { height: 34px; min-height: 34px; padding: 0 8px; font-size: 11px; background: var(--card); border-radius: 8px; }
        .tpl-tools button, .tpl-io button { height: 34px; font-size: 10px; border-radius: 8px; }
        .tpl-io { gap: 6px; margin-top: 5px; }
        .tpl-line { font-size: 10px; }
        .queue-board { padding: 0; overflow: hidden; border-radius: 12px; }
        .queue-head { padding: 9px 11px 8px; }
        .queue-head span { font-size: 10px; letter-spacing: .04em; }
        .queue-head b { font-size: 11px; }
        .queue-filter { padding: 7px 11px; }
        .queue-filter input { min-height: 30px; font-size: 11px; }
        .queue-list { max-height: 140px; }
        .queue-row { padding: 5px 11px; align-items: center; transition: background .12s ease; }
        .queue-row:hover { background: var(--soft); }
        .queue-num { font-size: 10px; }
        .queue-text { font-size: 12.5px; }
        .queue-len { font-size: 10px; }
        .queue-state {
          font-size: 10px; font-weight: 700; letter-spacing: .01em; text-transform: lowercase;
          padding: 1px 6px; border-radius: 999px; border: 1px solid transparent; line-height: 1.5;
        }
        .queue-row[data-line-state="sent"] .queue-state {
          color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent);
          border-color: color-mix(in srgb, var(--accent) 32%, transparent);
        }
        .queue-row[data-line-state="dry"] .queue-state {
          color: var(--muted); background: color-mix(in srgb, var(--muted) 12%, transparent);
          border-color: var(--line);
        }
        .queue-row[data-line-state="failed"] .queue-state {
          color: var(--bad); background: color-mix(in srgb, var(--bad) 14%, transparent);
          border-color: color-mix(in srgb, var(--bad) 34%, transparent);
        }
        .queue-row[data-line-state="sending"] .queue-state,
        .queue-row[data-line-state="skipped repeat"] .queue-state {
          color: var(--warn); background: color-mix(in srgb, var(--warn) 14%, transparent);
          border-color: color-mix(in srgb, var(--warn) 34%, transparent);
        }
        .queue-tools { padding: 7px 11px; gap: 5px; }
        .queue-tools button, .queue-filter button { min-height: 28px; padding: 4px 9px; font-size: 10px; border-radius: 6px; }
        .queue-empty { font-size: 11px; padding: 9px 11px; }
        .queue-error { font-size: 11px; padding: 0 11px 8px; }
        .queue-repeats { font-size: 11px; margin: 6px 0 0; padding: 0 11px; }
        .render-head { padding: 8px 11px 5px; font-size: 10px; }
        .render-head b { font-size: 11px; }
        .render-list { padding: 0 11px 5px; gap: 4px; }
        .render-row .r-num { font-size: 10px; }
        .render-row .r-text { font-size: 11.5px; }
        .render-row .r-len { font-size: 10px; }
        .render-note, .render-stats { margin-left: 11px; margin-right: 11px; font-size: 10.5px; }
        .render-tools { padding: 0 11px 9px; gap: 5px; }
        .render-tools button { min-height: 28px; padding: 4px 9px; font-size: 10px; border-radius: 6px; }
        .draft-save { padding: 0 11px 8px; }
        .draft-save input { min-height: 32px; font-size: 11px; border-radius: 7px; }
        .draft-save button { min-height: 32px; font-size: 10px; border-radius: 7px; }
        .drafts { padding: 8px 11px; }
        .drafts-head span { font-size: 10px; }
        .drafts-head b { font-size: 11px; }
        .draft-row b { font-size: 11px; }
        .draft-row small { font-size: 10px; }
        .draft-row button { min-height: 28px; font-size: 10px; }
        .seg button { min-height: 32px; font-size: 10px; border-radius: 7px; }
        .tokens > span { font-size: 10px; }
        .tokens button { min-height: 28px; font-size: 10px; padding: 3px 7px; border-radius: 6px; }
        .tokens button:hover { background: var(--soft); }
        .api-box { padding: 12px 13px; border-radius: 12px; margin: 12px 0 0; }
        .api-head { font-size: 10px; letter-spacing: .04em; margin-bottom: 9px; }
        .token-state { font-size: 11px; margin-bottom: 7px; }
        .token-row button, .api-actions button { min-height: 32px; font-size: 11px; border-radius: 7px; }
        .api-actions { gap: 6px; margin: 6px 0 7px; }
        .api-name { font-size: 11px; }
        .api-user { font-size: 11px; }
        .thread-box { padding: 10px; }
        .thread-box button { min-height: 32px; font-size: 11px; }
        .api-note { font-size: 10px; line-height: 1.45; }
        .recent-channels { margin: -2px 0 9px; gap: 5px; }
        .recent-channels button { min-height: 28px; font-size: 10px; border-radius: 6px; }
        .log-tools { gap: 5px; margin-bottom: 8px; }
        .log-tools button { min-height: 30px; padding: 5px 9px; font-size: 10px; border-radius: 6px; }
        .log-filter { gap: 5px; margin-bottom: 8px; }
        .log-filter > span { font-size: 10px; }
        .log-filter button { min-height: 28px; padding: 4px 8px; font-size: 10px; border-radius: 6px; }
        .log-filter b { font-size: 10px; }
        .log { max-height: 220px; }
        .log li { grid-template-columns: 40px 38px 1fr; gap: 6px; padding: 7px 2px; }
        .log time { font-size: 10px; }
        .log b { font-size: 10px; letter-spacing: .02em; }
        .log p { font-size: 11.5px; line-height: 1.45; }
        .log .empty { font-size: 11px; }
        .doctor-head b { font-size: 13px; }
        .doctor-head small { font-size: 10px; }
        .doctor-head button { min-height: 30px; font-size: 10px; border-radius: 6px; }
        .mount-switch { padding: 8px 10px; border-radius: 8px; }
        .mount-switch b { font-size: 11px; }
        .mount-switch small { font-size: 10px; }
        .mount-switch button { min-height: 30px; font-size: 10px; border-radius: 6px; }
        .doctor-summary { font-size: 11px; }
        .doctor-next { font-size: 10.5px; }
        .doc-row { grid-template-columns: 38px minmax(0, 1fr) minmax(72px, 40%); gap: 7px; padding: 7px 1px; }
        .doc-flag { font-size: 9px; padding: 2px 3px; }
        .doc-row b { font-size: 11px; }
        .doc-row small { font-size: 10px; line-height: 1.4; }
        .doc-value { font-size: 10px; }
        .doctor-foot { font-size: 10px; }
        .agent-strip { padding: 9px 11px 9px 14px; border-radius: 8px; }
        .agent-head span { font-size: 10px; }
        .agent-head button { min-height: 30px; font-size: 10px; padding: 5px 11px; }
        .agent-line { font-size: 11px; }
        .preset-head b { font-size: 13px; }
        .preset-head small { font-size: 10px; }
        .preset-head button { min-height: 30px; font-size: 10px; border-radius: 6px; }
        .preset-find > span { font-size: 10px; }
        .preset { border-radius: 8px; padding: 8px 10px; }
        .preset b { font-size: 10px; }
        .preset code, .preset pre { font-size: 11px; }
        .preset-empty { font-size: 11px; }
        .preset-note { font-size: 10px; }
        .receipt { padding: 12px 13px 11px; }
        .receipt-head span, .receipt-head b { font-size: 10px; }
        .receipt-summary { font-size: 13px; }
        .receipt-grid span { font-size: 10px; }
        .receipt-grid b { font-size: 12px; }
        .receipt-actions button { min-height: 32px; font-size: 11px; border-radius: 7px; }
        .receipt-note { font-size: 10px; }
        .history { padding: 11px 12px; }
        .history-head span, .history-head b { font-size: 10px; }
        .history-head button { min-height: 30px; font-size: 10px; border-radius: 6px; }
        .history-list li { font-size: 11px; }
        .history-note { font-size: 10px; }
        .cadence-head span, .runway-head span { font-size: 10px; letter-spacing: .04em; }
        .cadence-head b, .runway-head b { font-size: 11px; }
        .cadence-axis, .runway-axis { font-size: 10px; }
        .runway-detail { font-size: 11px; }
        .slowmode-match { padding: 9px 10px; border-radius: 9px; font-size: 11px; }
        .slowmode-match button { min-height: 30px; font-size: 10px; border-radius: 7px; }
        .window-note { font-size: 11px; margin: 0 0 10px; }
        .fineprint { font-size: 10px; line-height: 1.5; }
        .update-bar { padding: 10px 11px; font-size: 11px; border-radius: 10px; }
        .update-bar b { font-size: 11px; }
        .update-bar small { font-size: 10px; }
        .update-bar a, .update-bar button { min-height: 28px; font-size: 10px; border-radius: 6px; }
        footer { font-size: 10px; padding-top: 10px; margin-top: 12px; gap: 8px; }
        .notice {
          position: sticky; bottom: 10px; z-index: 6;
          margin: 0 12px 12px; padding: 10px 12px; border-radius: 10px;
          border: 1px solid var(--warn); border-left-width: 3px;
          background: var(--card); color: var(--ink); font-size: 12px; line-height: 1.4;
          box-shadow: 0 12px 30px -10px rgba(0, 0, 0, .55), 0 2px 6px rgba(0, 0, 0, .25);
          animation: ds-toast-in .18s cubic-bezier(.2, .8, .2, 1) both;
        }
        .notice.bad { border-color: var(--bad); }
        .notice[hidden] { display: none; }
        @keyframes ds-toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        @media (max-width: 460px) {
          .shell { width: calc(100vw - 20px); }
          .content { padding: 12px; }
          .bar { padding: 10px 9px; gap: 5px; }
          .brand { gap: 7px; }
          .logo { width: 30px; height: 30px; flex-basis: 30px; border-radius: 9px; font-size: 10px; }
          .name { font-size: 11px; letter-spacing: 0; }
          .bar-button { padding: 0 6px; min-height: 28px; font-size: 9px; }
          .top-actions { gap: 3px; }
          .sub { display: none; }
          .count { font-size: 42px; }
          .notice { margin: 0 8px 8px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .bar-progress, .status-card, .queue-row, .tab, .bar-button, .mode-option,
          textarea, input, select, .ready-step { transition: none; }
          .notice { animation: none; }
          .bar-button:active { transform: none; }
        }
        /* Round 105: find and replace, undo, and the Discord look preview. */
        .queue-tools button[hidden] { display: none; }
        .queue-tools button[aria-pressed="true"] { color: var(--accent); border-color: var(--line-strong); }
        .queue-replace { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 5px; padding: 7px 11px; border-top: 1px solid var(--line); }
        .queue-replace[hidden] { display: none; }
        .queue-replace input[type="search"], .queue-replace input[type="text"] { width: 100%; min-width: 0; margin-top: 0; min-height: 30px; padding: 5px 7px; font: 600 11px "Segoe UI", system-ui, sans-serif; }
        .queue-replace button { border: 1px solid var(--line); background: var(--card); color: var(--muted); border-radius: 6px; padding: 4px 9px; min-height: 30px; font: 600 10px "Segoe UI", system-ui, sans-serif; text-transform: lowercase; cursor: pointer; transition: color .14s ease, background .14s ease, transform .14s ease; }
        .queue-replace button:hover:not(:disabled) { color: var(--ink); background: var(--soft); }
        .queue-replace button:active:not(:disabled) { transform: translateY(1px); }
        .queue-replace button:disabled { opacity: .45; cursor: default; }
        .queue-replace button[aria-pressed="true"] { color: var(--accent); border-color: var(--line-strong); }
        .queue-replace button[data-act="replaceCase"] { text-transform: none; }
        .replace-hint { align-self: center; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font: 600 10px ui-monospace, monospace; }
        .render-tools button[aria-pressed="true"] { color: var(--accent); border-color: var(--line-strong); }
        .render-row[data-format="discord"] { align-items: start; }
        .render-row[data-format="discord"] .r-text { white-space: normal; overflow: visible; text-overflow: clip; font: 11.5px/1.45 "Segoe UI", system-ui, sans-serif; overflow-wrap: anywhere; }
        .md-line, .md-head, .md-sub, .md-quote, .md-item, .md-pre { display: block; }
        .md-b { font-weight: 700; }
        .md-i { font-style: italic; }
        .md-u { text-decoration: underline; }
        .md-s { text-decoration: line-through; }
        .md-u.md-s { text-decoration: underline line-through; }
        .md-code { font: 10.5px/1.35 ui-monospace, monospace; background: var(--soft); border: 1px solid var(--line); border-radius: 4px; padding: 0 3px; }
        .md-sp { background: var(--line-strong); color: transparent; border-radius: 3px; padding: 0 2px; }
        .md-sp:hover { background: var(--soft); color: var(--ink); }
        .md-link { color: var(--accent); text-decoration: underline; }
        .md-pre { margin: 2px 0; padding: 4px 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--soft); font: 10.5px/1.4 ui-monospace, monospace; color: var(--ink); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 96px; overflow: auto; }
        .md-quote { margin: 1px 0; padding-left: 6px; border-left: 3px solid var(--line-strong); color: var(--muted); }
        .md-head { font-weight: 700; color: var(--ink); }
        .md-h1 { font-size: 14px; }
        .md-h2 { font-size: 13px; }
        .md-h3 { font-size: 12px; }
        .md-sub { font-size: 10px; color: var(--muted); }
        .md-bullet { color: var(--muted); }
        @media (prefers-reduced-motion: reduce) { .queue-replace button { transition: none; } .queue-replace button:active:not(:disabled) { transform: none; } }
      </style>
      <div class="shell" data-theme="night" data-minimized="false" role="region" aria-label="Discord Spammer panel">
        <header class="bar" data-drag>
          <div class="brand">
            <span class="logo" aria-hidden="true">DS</span>
            <div>
              <div class="name">DISCORD SPAMMER<span class="mini" id="mini">0/0</span></div>
              <div class="sub">v${version} · <span class="by">made by ezur</span></div>
            </div>
          </div>
          <div class="top-actions">
            <button class="bar-button" data-act="uiMode" id="uiModeToggle" type="button" title="Switch Simple / Advanced" aria-label="Switch Simple or Advanced mode" aria-pressed="false">simple</button>
            <button class="bar-button" data-act="theme" type="button" title="Switch the theme" aria-label="Switch the theme">theme</button>
            <button class="bar-button" data-act="minimize" type="button" title="Minimize panel" aria-label="Minimize panel">hide</button>
          </div>
          <i class="bar-progress" id="barProgress" aria-hidden="true"></i>
        </header>
        <div class="content">
          <section class="status-card" aria-label="Run monitor">
            <span class="sr-only" id="announce" aria-live="polite"></span>
            <div class="status-head"><span>RUN MONITOR</span><b id="statusMode">SAFE MODE</b></div>
            <div class="status-line">
              <span class="dot" id="dot"></span>
              <span class="state" id="state">STANDBY</span>
              <span class="tag" id="dry">DRY RUN</span>
              <span class="chan" id="channel">no channel</span>
            </div>
            <button class="setup-hint" id="setupHint" type="button" hidden></button>
            <div class="count-row">
              <span class="count" id="sent">0</span>
              <span class="of">/ <b id="total">0</b> sent</span>
              <span class="eta" id="eta">ready when you are</span>
            </div>
            <div class="track" id="progressTrack" role="progressbar" aria-label="Run progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="progress"></i></div>
            <div class="mode-row">
              <span>MODE</span>
              <div class="mode-options" role="group" aria-label="Send mode">
                <button class="mode-option" data-pace="legit" type="button" aria-pressed="true">LEGIT</button>
                <button class="mode-option rage" data-pace="rage" type="button" aria-pressed="false">RAGE</button>
              </div>
              <span class="mode-hint" id="modeHint">3s delay</span>
            </div>
            <div class="budget" id="budget" data-state="empty" aria-label="Queue budget">
              <div><span>QUEUE</span><b id="budgetQueue">0</b></div>
              <div><span>RUN LIMIT</span><b id="budgetLimit">no limit</b></div>
              <div><span>PEAK/MIN</span><b id="budgetPeak">0</b></div>
            </div>
            <p class="budget-state" id="budgetState" aria-live="polite"><b id="budgetLabel">no queue</b> <span id="budgetDetail">Queue a message to see the plan.</span></p>
            <div class="nextup" id="nextUp" data-state="empty">
              <div class="nextup-head"><span>NEXT UP</span><b id="nextUpPass">no queue</b></div>
              <p class="nextup-text" id="nextUpText">Add one message per line.</p>
              <p class="nextup-meta" id="nextUpMeta">The preview never includes the token.</p>
            </div>
            <div class="metrics">
              <div><span>NEXT IN</span><b id="next">—</b></div>
              <div><span>GAP</span><b id="gap">3s</b></div>
              <div><span>RATE · 60S</span><b id="rate" title="Real sends in the last 60 seconds">—</b></div>
              <div><span>LEFT</span><b id="left">0</b></div>
            </div>
            <details class="plan-more" id="planMore">
              <summary><span>plan details</span></summary>
              <div class="plan-lines" id="planLines">
                <p class="gap-range" id="gapRange">gap 3s\u20134.3s</p>
                <p class="dry-run" id="dryRunLine">dry-run 1h</p>
                <p class="run-mix" id="runMix">mix</p>
                <p class="timeline" id="timeline">timeline</p>
              </div>
            </details>
            <p class="run-mix" id="nextSend" hidden></p>
            <p class="run-mix storm" id="storm" hidden></p>
            <p class="run-mix bucket" id="bucket" hidden></p>
            <p class="start-line" id="startLine" hidden></p>
          </section>
          <section class="receipt" id="receiptCard" hidden aria-labelledby="receiptTitle" role="status" aria-live="polite" aria-atomic="true">
            <div class="receipt-head"><span id="receiptTitle">RUN RECEIPT</span><b id="receiptHead">Complete</b></div>
            <p class="receipt-summary" id="receiptSummary"></p>
            <div class="receipt-grid">
              <div><span>SENT</span><b id="receiptSent">0</b></div>
              <div><span>FAILED</span><b id="receiptFailed">0</b></div>
              <div><span>AVG</span><b id="receiptRate">—</b></div>
              <div><span>ELAPSED</span><b id="receiptElapsed">0s</b></div>
            </div>
            <div class="receipt-actions">
              <button data-act="runAgain" type="button" class="primary">Run again</button>
              <button data-act="retryFailed" type="button" hidden>retry failed</button>
              <button data-act="deleteSent" type="button" class="danger" hidden>delete sent</button>
              <button data-act="copyReceipt" type="button">Copy receipt</button>
              <button data-act="dismissReceipt" type="button">Dismiss</button>
            </div>
            <p class="receipt-note" id="receiptNote">The receipt never includes the token.</p>
          </section>
          <section class="history" id="historyCard" hidden aria-labelledby="historyTitle">
            <div class="history-head">
              <span id="historyTitle">RECENT RUNS</span>
              <b id="historyCount">none yet</b>
              <button data-act="exportHistory" type="button">export csv</button>
              <button data-act="exportHistoryJson" type="button">export json</button>
              <button data-act="clearHistory" type="button">clear</button>
            </div>
            <p class="history-summary" id="historySummary" hidden></p>
            <ol class="history-list" id="historyList"></ol>
            <p class="history-note">The last five runs stay in this browser. No token is stored.</p>
          </section>
          <nav class="readiness" aria-label="Setup readiness">
            <button class="ready-step" data-goto="apiToken" type="button"><span>01</span><b>TOKEN</b><em id="readyToken">missing</em></button>
            <button class="ready-step" data-goto="apiChannel" type="button"><span>02</span><b>CHANNEL</b><em id="readyChannel">missing</em></button>
            <button class="ready-step" data-goto="messages" type="button"><span>03</span><b>QUEUE</b><em id="readyQueue">0 lines</em></button>
          </nav>
          <section class="preflight" id="preflightCard" data-state="empty" aria-labelledby="preflightTitle">
            <div class="preflight-head"><span id="preflightTitle">PREFLIGHT</span><b id="preflightState">no queue</b></div>
            <p class="preflight-detail" id="preflightDetail">Add one message to see the run plan.</p>
            <div class="preflight-fixes" id="preflightFixes" hidden></div>
          </section>
          <div class="transport">
            <button class="btn primary" data-act="start" type="button">Start</button>
            <button class="btn" data-act="pause" type="button" title="Pause or resume (Alt+Shift+P)" disabled>Pause</button>
            <button class="btn danger" data-act="stop" type="button" disabled>Stop</button>
          </div>
          <section class="cadence" aria-label="Send cadence">
            <div class="cadence-head"><span>CADENCE</span><b id="cadenceAvg">First sends fill this chart.</b></div>
            <div class="cadence-bars" id="cadenceBars" role="img" aria-label="No cadence data yet"></div>
            <div class="cadence-axis"><span>oldest</span><b id="cadencePeak">peak —</b><span>now</span></div>
            <p class="sr-only" id="cadenceData"></p>
          </section>
          <section class="cadence pace" aria-labelledby="paceTitle">
            <div class="cadence-head"><span id="paceTitle">PACE</span><b id="paceLabel">No sends in the last 60s.</b></div>
            <div class="cadence-bars" id="paceBars" role="img" aria-label="No pace data yet"></div>
            <div class="cadence-axis"><span>60s ago</span><b id="pacePlan">plan peak —</b><span>now</span></div>
            <p class="sr-only" id="paceData"></p>
          </section>
          <section class="runway" aria-labelledby="runwayTitle">
            <div class="runway-head"><span id="runwayTitle">RUNWAY</span><b id="runwayLabel">Queue a message.</b></div>
            <div class="runway-track empty" id="runwayTrack" role="img" aria-label="No runway yet"></div>
            <div class="runway-axis"><span>planned start</span><span id="runwayEnd">—</span></div>
            <p class="runway-detail" id="runwayDetail">The runway uses the current queue and timing.</p>
          </section>
          <div class="update-bar" id="updateBar" hidden>
            <span><b>Update available <span id="updateVersion"></span></b><small id="updateNote">Press Install to verify the SHA-256 and update.</small></span>
            <span class="update-acts"><button id="updateInstall" type="button">Install</button><a id="updateLink" href="#" target="_blank" rel="noopener noreferrer">Download</a></span>
          </div>
          <nav class="tabs" role="tablist" aria-label="Panel sections">
            <button class="tab" data-tab="compose" role="tab" aria-selected="true" tabindex="0" aria-controls="pane-compose" id="tab-compose">COMPOSE</button>
            <button class="tab" data-tab="timing" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-timing" id="tab-timing">TIMING</button>
            <button class="tab" data-tab="presets" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-presets" id="tab-presets">PRESETS</button>
            <button class="tab" data-tab="log" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-log" id="tab-log">LOG<span class="tab-badge" id="logBadge" hidden></span></button>
            <button class="tab" data-tab="check" role="tab" aria-selected="false" tabindex="-1" aria-controls="pane-check" id="tab-check">CHECK<span class="tab-badge" id="checkBadge" hidden></span></button>
          </nav>
          <div class="panes">
            <section class="pane" data-pane="compose" id="pane-compose" role="tabpanel" aria-labelledby="tab-compose">
              <label class="field" for="messages">MESSAGES <span>one per line · 50 max</span></label>
              <div class="format-row" role="toolbar" aria-label="Message formatting">
                <button type="button" data-format="bold" title="Bold (Ctrl+B)" aria-label="Bold"><b>B</b></button>
                <button type="button" data-format="italic" title="Italic (Ctrl+I)" aria-label="Italic"><i>I</i></button>
                <button type="button" data-format="code" title="Inline code" aria-label="Inline code">&lt;/&gt;</button>
                <button type="button" data-format="spoiler" title="Spoiler" aria-label="Spoiler">||</button>
                <button type="button" data-format="quote" title="Quote" aria-label="Quote">&gt;</button>
                <button type="button" data-format="link" title="Link" aria-label="Link">link</button>
              </div>
              <textarea id="messages" rows="5" spellcheck="false" placeholder="Hello chat.&#10;This is a test message."></textarea>
              <div class="meta-row"><span id="chars">0 chars</span><span id="queueCount">0 in queue</span></div>
              <div class="attach-box" id="attachBox" aria-labelledby="attachTitle" title="Drop files here or paste an image.">
                <div class="attach-head"><span id="attachTitle">ATTACHMENTS</span><small id="attachHint">optional · up to 10 files · 20 MiB each · 25 MiB total</small></div>
                <div class="attach-row">
                  <input id="attachFiles" type="file" multiple aria-label="Attach files">
                  <button data-act="clearAttachments" type="button" hidden>clear files</button>
                </div>
                <ul class="attach-list" id="attachList" aria-label="Attached files"></ul>
              </div>
              <label class="field" for="stickerIds">STICKERS <span>optional · up to 3 sticker IDs</span><input id="stickerIds" type="text" maxlength="200" autocomplete="off" spellcheck="false" placeholder="123456789012345678, 223456789012345678"></label>
              <div class="tag-row sticker-row">
                <button data-act="loadStickers" type="button">load stickers</button>
                <span class="tag-note" id="stickerNote">Load the server stickers with a saved token.</span>
              </div>
              <div class="tag-chips" id="stickerChips" role="group" aria-label="Server stickers" hidden></div>
              <details class="poll-box" id="emojiBox" data-token-only>
                <summary><span>EMOJIS</span><small id="emojiHint">optional · add a server emoji</small></summary>
                <div class="poll-body">
                  <div class="tag-row">
                    <button data-act="loadEmojis" type="button">load emojis</button>
                    <span class="tag-note" id="emojiNote">Load the server emojis with a saved token.</span>
                  </div>
                  <div class="tag-chips" id="emojiChips" role="group" aria-label="Server emojis" hidden></div>
                  <p class="api-note" id="emojiHelp">Click a chip to add its emoji to the message box at the cursor. Token mode only.</p>
                </div>
              </details>
              <details class="poll-box" id="pollBox">
                <summary><span>POLL</span><small id="pollHint">optional · question and 2 to 10 answers</small></summary>
                <div class="poll-body">
                  <label class="field" for="pollQuestion">QUESTION <span>max 300 chars</span><input id="pollQuestion" type="text" maxlength="300" autocomplete="off" spellcheck="false" placeholder="Ask a question"></label>
                  <label class="field" for="pollAnswers">ANSWERS <span>one per line · 2 to 10 · max 55 chars each</span><textarea id="pollAnswers" rows="3" spellcheck="false" placeholder="first answer&#10;second answer"></textarea></label>
                  <div class="two">
                    <label class="field" for="pollDuration">OPEN FOR <span>hours · 1 to 768</span><input id="pollDuration" type="number" min="1" max="768" step="1"></label>
                    <label class="switch"><input id="pollMulti" type="checkbox"><i></i><span><b>multi pick</b><small>Voters can pick more than one answer.</small></span></label>
                  </div>
                </div>
              </details>
              <details class="embed-box" id="embedBox">
                <summary><span>EMBED</span><small id="embedHint">optional · rich card with title and text</small></summary>
                <div class="embed-body">
                  <div class="two">
                    <label class="field" for="embedTitle">TITLE <span>max 256 chars</span><input id="embedTitle" type="text" maxlength="256" autocomplete="off" spellcheck="false" placeholder="Card title"></label>
                    <label class="field" for="embedColor">COLOR <span>hex like #63d69b</span><input id="embedColor" type="text" maxlength="7" autocomplete="off" spellcheck="false" placeholder="#63d69b"></label>
                  </div>
                  <label class="field" for="embedUrl">LINK <span>optional · http or https</span><input id="embedUrl" type="url" autocomplete="off" spellcheck="false" placeholder="https://example.com"></label>
                  <label class="field" for="embedDescription">TEXT <span>max 4096 chars</span><textarea id="embedDescription" rows="3" spellcheck="false" placeholder="Card text"></textarea></label>
                  <div class="two">
                    <label class="field" for="embedAuthor">AUTHOR <span>max 256 chars</span><input id="embedAuthor" type="text" maxlength="256" autocomplete="off" spellcheck="false" placeholder="Author name"></label>
                    <label class="field" for="embedFooter">FOOTER <span>max 2048 chars</span><input id="embedFooter" type="text" maxlength="2048" autocomplete="off" spellcheck="false" placeholder="Small text at the bottom"></label>
                  </div>
                  <div class="two">
                    <label class="field" for="embedAuthorUrl">AUTHOR URL <span>optional · http or https</span><input id="embedAuthorUrl" type="url" autocomplete="off" spellcheck="false" placeholder="https://example.com"></label>
                    <label class="field" for="embedAuthorIcon">AUTHOR ICON <span>http or attachment://name</span><input id="embedAuthorIcon" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
                  </div>
                  <label class="field" for="embedFooterIcon">FOOTER ICON <span>http or attachment://name</span><input id="embedFooterIcon" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
                  <div class="two">
                    <label class="field" for="embedImage">IMAGE <span>http or attachment://name</span><input id="embedImage" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
                    <label class="field" for="embedThumbnail">THUMBNAIL <span>http or attachment://name</span><input id="embedThumbnail" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
                  </div>
                  <div class="embed-fields">
                    <div class="embed-fields-head"><span>FIELDS</span><small id="embedFieldsHint">0 of 25 fields</small></div>
                    <div class="embed-fields-list" id="embedFieldsList"></div>
                    <button data-act="addEmbedField" type="button">add field</button>
                  </div>
                  <label class="switch embed-time"><input id="embedTimestamp" type="checkbox"><i></i><span><b>add time</b><small>Shows the send time in the footer.</small></span></label>
                  <div class="embed-preview" id="embedPreview" hidden aria-label="Embed preview">
                    <div class="embed-color-bar" id="embedColorBar"></div>
                    <div class="embed-preview-body">
                      <img class="embed-preview-thumb" id="embedPreviewThumb" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" hidden>
                      <b id="embedPreviewTitle" hidden></b>
                      <p id="embedPreviewDesc" hidden></p>
                      <div class="embed-preview-fields" id="embedPreviewFields" hidden></div>
                      <div class="embed-preview-footer" id="embedPreviewFooterWrap" hidden>
                        <img class="embed-preview-icon" id="embedPreviewAuthorIcon" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" hidden>
                        <img class="embed-preview-icon" id="embedPreviewFooterIcon" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" hidden>
                        <small id="embedPreviewFooter" hidden></small>
                      </div>
                    </div>
                  </div>
                  <div class="embed-actions"><button data-act="clearEmbed" type="button">clear embed</button></div>
                </div>
              </details>
              <details class="embed-box" id="buttonsBox">
                <summary><span>BUTTONS</span><small id="buttonsHint">optional · link buttons under the message</small></summary>
                <div class="embed-body">
                  <div class="embed-fields">
                    <div class="embed-fields-head"><span>LINK BUTTONS</span><small id="buttonsCount">0 of 5 buttons</small></div>
                    <div class="embed-fields-list" id="buttonsList"></div>
                    <div class="embed-actions">
                      <button data-act="addButton" type="button">add button</button>
                      <button data-act="clearButtons" type="button">clear buttons</button>
                    </div>
                  </div>
                  <div class="buttons-preview" id="buttonsPreview" hidden aria-label="Button preview"></div>
                </div>
              </details>
              <details class="embed-box" id="themeBox">
                <summary><span>THEME</span><small id="themeHint">optional · share a client theme</small></summary>
                <div class="embed-body">
                  <label class="field" for="themeColors">COLORS <span>1 to 5 hex colors · comma separated</span><input id="themeColors" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="#5865F2, #7258F2, #9858F2"></label>
                  <div class="two">
                    <label class="field" for="themeAngle">ANGLE <span>0 to 360</span><input id="themeAngle" type="number" min="0" max="360" step="1" value="0"></label>
                    <label class="field" for="themeMix">BASE MIX <span>0 to 100</span><input id="themeMix" type="number" min="0" max="100" step="1" value="58"></label>
                  </div>
                  <label class="field" for="themeBase">BASE THEME<select id="themeBase" aria-label="Theme base">
                    <option value="1">dark</option>
                    <option value="2">light</option>
                    <option value="3">darker</option>
                    <option value="4">midnight</option>
                  </select></label>
                  <div class="theme-preview" id="themePreview" hidden aria-label="Theme preview"><span>theme preview</span></div>
                  <div class="embed-actions"><button data-act="clearTheme" type="button">clear theme</button></div>
                </div>
              </details>
              <details class="embed-box" id="cardBox">
                <summary><span>CARD</span><small id="cardHint">optional · send as a components v2 card</small></summary>
                <div class="embed-body">
                  <label class="switch"><input id="cardOn" type="checkbox"><i></i><span><b>send as a card</b><small>Uses components v2. The message text becomes a card. No embeds, polls, stickers or themes.</small></span></label>
                  <label class="field" for="cardAccent">ACCENT <span>hex like #63d69b · optional</span><input id="cardAccent" type="text" maxlength="7" autocomplete="off" spellcheck="false" placeholder="#63d69b"></label>
                  <label class="field" for="cardImage">IMAGE <span>http or attachment://name · optional</span><input id="cardImage" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
                  <label class="switch"><input id="cardSpoiler" type="checkbox"><i></i><span><b>spoiler card</b><small>Blur the whole card until clicked.</small></span></label>
                  <div class="two">
                    <label class="field" for="cardThumb">THUMBNAIL <span>http or attachment://name · optional</span><input id="cardThumb" type="text" autocomplete="off" spellcheck="false" placeholder="https://... or attachment://pic.png"></label>
                    <label class="field" for="cardThumbSize">THUMBNAIL SIZE <span>small to large</span><select id="cardThumbSize"><option value="0">large responsive</option><option value="1">large</option><option value="2">medium responsive</option><option value="3">medium</option><option value="4">small</option></select></label>
                  </div>
                  <label class="switch"><input id="cardThumbSpoiler" type="checkbox"><i></i><span><b>spoiler thumbnail</b><small>Blur the thumbnail until clicked.</small></span></label>
                  <div class="embed-fields">
                    <div class="embed-fields-head"><span>COLLAPSIBLE ITEMS</span><small id="cardCollapsibleHint">0 of 10 items</small></div>
                    <div class="embed-fields-list" id="cardCollapsibleList"></div>
                    <button data-act="addCollapsible" type="button">add collapsible</button>
                  </div>
                  <div class="embed-fields">
                    <div class="embed-fields-head"><span>OVERFLOW MENU LINKS</span><small id="cardOverflowHint">0 of 8 links</small></div>
                    <div class="embed-fields-list" id="cardOverflowList"></div>
                    <button data-act="addOverflow" type="button">add overflow link</button>
                  </div>
                  <div class="card-preview" id="cardPreview" hidden aria-label="Card preview">
                    <div class="card-preview-bar" id="cardPreviewBar"></div>
                    <div class="card-preview-body">
                      <b>card preview</b>
                      <div class="card-preview-head">
                        <p id="cardPreviewText">Your message text shows here.</p>
                        <img class="card-preview-thumb" id="cardPreviewThumb" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" hidden>
                      </div>
                      <img id="cardPreviewImage" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" hidden>
                      <div class="card-preview-items" id="cardPreviewItems" hidden></div>
                      <small id="cardPreviewMeta"></small>
                    </div>
                  </div>
                  <div class="embed-actions"><button data-act="clearCard" type="button">clear card</button></div>
                </div>
              </details>
              <div class="tpl-row">
                <label class="field" for="templatePick">TEMPLATE <span>optional \u00b7 fills the queue with saved lines</span></label>
                <div class="tpl-tools">
                  <select id="templatePick" aria-label="Message template"><option value="">no template</option></select>
                  <button data-act="deleteTemplate" type="button">delete</button>
                </div>
                <div class="draft-save tpl-save">
                  <input id="templateName" type="text" maxlength="32" placeholder="template name" aria-label="Template name" spellcheck="false">
                  <button data-act="saveTemplate" type="button">save template</button>
                </div>
                <div class="tpl-io">
                  <button data-act="exportTemplates" type="button">export templates</button>
                  <button data-act="importTemplates" type="button">import templates</button>
                  <input id="templateImportFile" type="file" accept="application/json,.json" hidden>
                </div>
                <p class="tpl-line" id="templateLine">template none \u00b7 free text</p>
              </div>
              <label class="field" for="variables">VARIABLES <span>optional · name=value · 20 max</span></label>
              <textarea id="variables" class="vars-box" rows="2" spellcheck="false" placeholder="name=ezur&#10;greeting=hello {{name}}"></textarea>
              <div class="meta-row"><span id="varsCount">0 vars</span><span id="varsHint">use {{name}} in any message</span></div>
              <div class="queue-board" aria-labelledby="queueTitle">
                <div class="queue-head"><span id="queueTitle">QUEUE BOARD</span><b id="queueMeta">0 lines</b></div>
                <div class="queue-filter">
                  <input id="queueSearch" type="search" placeholder="filter lines" aria-label="Filter queue lines" autocomplete="off" spellcheck="false">
                  <button data-act="dropLong" type="button" hidden>drop over 1800</button>
                </div>
                <ol class="queue-list" id="queueBoard" aria-label="Queue lines"></ol>
                <div class="queue-render" id="previewBox" hidden aria-labelledby="previewTitle">
                  <div class="render-head"><span id="previewTitle">DRY-RUN PREVIEW</span><b id="previewMeta">0 lines</b></div>
                  <ol class="render-list" id="previewList" aria-label="Lines as they render"></ol>
                  <p class="render-note" id="previewNote"></p>
                  <p class="render-stats" id="queueStats"></p>
                  <p class="render-stats render-dup" id="queueDup" hidden></p>
                  <p class="render-stats" id="queueRead" hidden></p>
                  <p class="render-stats render-sched" id="queueSched"></p>
                  <div class="render-tools" id="previewTools">
                    <button data-act="refreshPreview" type="button">refresh preview</button>
                    <button data-act="copyPlan" type="button">copy plan</button>
                    <button data-act="formatPreview" type="button" aria-pressed="false" title="Show how the lines look on Discord">discord look</button>
                    <button data-act="dropEmpty" type="button" hidden>drop empty</button>
                    <button data-act="dropRenderedLong" type="button" hidden>drop over 2000</button>
                  </div>
                </div>
                <p class="queue-empty" id="queueEmpty">Add one message per line. The board shows each line and its length.</p>
                <p class="queue-repeats" id="queueRepeats" role="status" hidden></p>
                <p class="queue-error" id="queueError" hidden></p>
                <div class="queue-tools">
                  <button data-act="importQueue" type="button">import queue</button>
                  <button data-act="exportQueue" type="button">export queue</button>
                  <button data-act="dedupeQueue" type="button">dedupe queue</button>
                  <button data-act="reverseQueue" type="button">reverse queue</button>
                  <button data-act="shuffleQueue" type="button">shuffle queue</button>
                  <button data-act="toggleReplace" type="button" aria-expanded="false" aria-controls="replaceBox">find &amp; replace</button>
                  <button data-act="undoQueue" type="button" hidden>undo</button>
                  <button data-act="clearQueue" type="button">clear queue</button>
                  <button data-act="splitLong" type="button" hidden>split over 2000</button>
                  <input id="queueFile" type="file" accept=".txt,.csv,text/plain,text/csv" hidden>
                </div>
                <div class="queue-replace" id="replaceBox" hidden>
                  <input id="replaceFind" type="search" placeholder="find" aria-label="Find text in the queue" autocomplete="off" spellcheck="false">
                  <input id="replaceWith" type="text" placeholder="replace with" aria-label="Replace with text" autocomplete="off" spellcheck="false">
                  <button data-act="replaceCase" type="button" aria-pressed="false" title="Match case" aria-label="Match case">Aa</button>
                  <button data-act="replaceAll" type="button" disabled>replace all</button>
                  <span class="replace-hint" id="replaceHint" role="status" aria-live="polite">type to find</span>
                  <button data-act="closeReplace" type="button" title="Close find and replace" aria-label="Close find and replace">×</button>
                </div>
                <div class="draft-save">
                  <input id="draftName" type="text" maxlength="40" placeholder="draft name" aria-label="Draft name" spellcheck="false">
                  <button data-act="saveDraft" type="button">save draft</button>
                </div>
                <div class="drafts" id="draftsBox" hidden aria-labelledby="draftsTitle">
                  <div class="drafts-head"><span id="draftsTitle">DRAFTS</span><b id="draftsCount">0 kept</b></div>
                  <ol class="draft-list" id="draftList"></ol>
                </div>
              </div>
              <div class="two">
                <div class="field">ORDER
                  <div class="seg" role="group" aria-label="Message order">
                    <button data-mode="sequence" type="button">IN ORDER</button>
                    <button data-mode="shuffle" type="button">SHUFFLE</button>
                    <button data-mode="random" type="button">RANDOM</button>
                  </div>
                </div>
                <label class="field" for="repeat">REPEAT <span>0 = until Stop</span><input id="repeat" type="number" min="0" max="50" step="1"></label>
              </div>
              <div class="tokens">
                <span>INSERT</span>
                <button data-token="{n}" type="button">#n</button>
                <button data-token="{total}" type="button">total</button>
                <button data-token="{time}" type="button">time</button>
                <button data-token="{random}" type="button">4 digits</button>
                <button data-token="{random:1-6}" type="button" title="Random whole number from 1 to 6. Change the range like {random:1-100}.">range</button>
                <button data-token="{channel}" type="button" title="The channel this send goes to (#name, or channel ID when the name is not read yet)">channel</button>
                <button data-token="{channelid}" type="button" title="The numeric channel ID this send goes to">channel id</button>
                <button data-token="{pick:a|b|c}" type="button">pick</button>
                <button data-token="{{name}}" type="button" title="Custom variable from VARIABLES">variable</button>
                <button data-token="{a|b}" type="button" title="Pick one of the choices at random. Nest braces for more.">spintax</button>
              </div>
              <label class="field" for="maxSends">RUN LIMIT <span id="maxHint">legit cap 200</span><input id="maxSends" type="number" min="1" max="200" step="1"></label>
              <section class="api-box" id="apiBox" aria-labelledby="apiTitle">
                <div class="api-head"><span id="apiTitle">SEND BY API</span><span id="apiSub">Discord API v9</span></div>
                <div class="seg api-mode" role="group" aria-label="Send mode">
                  <button data-api-mode="token" type="button" aria-pressed="true">TOKEN</button>
                  <button data-api-mode="webhook" type="button" aria-pressed="false">WEBHOOK</button>
                </div>
                <div id="tokenFields" class="api-fields">
                  <label class="field" for="apiChannel">CHANNEL ID<input id="apiChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                  <div class="recent-channels" id="recentChannels" role="group" aria-label="Recent channels" hidden></div>
                  <div class="channel-pick" id="channelPickRow" hidden>
                    <input id="channelPickFilter" type="text" autocomplete="off" spellcheck="false" placeholder="filter channels" aria-label="Filter server channels">
                    <select id="guildChannelPick" aria-label="Server channels"></select>
                    <p class="channel-pick-hint" id="channelPickHint" hidden></p>
                  </div>
                  <label class="field" for="apiExtra">EXTRA CHANNELS <span>optional · rotates per send</span><input id="apiExtra" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="comma separated channel IDs"></label>
                  <label class="field" for="apiToken">TOKEN</label>
                  <p class="token-state" id="tokenState">No token detected. Paste one by hand or press Detect again.</p>
                  <div class="token-row">
                    <input id="apiToken" type="password" autocomplete="off" spellcheck="false" placeholder="Your Discord token">
                    <button data-act="showToken" type="button" aria-pressed="false">Show</button>
                  </div>
                  <p class="api-user" id="apiUser" hidden></p>
                </div>
                <div id="webhookFields" class="api-fields" hidden>
                  <label class="field" for="apiWebhook">WEBHOOK URL</label>
                  <p class="token-state" id="webhookState">No webhook saved. Paste the webhook URL from Discord.</p>
                  <div class="token-row">
                    <input id="apiWebhook" type="password" autocomplete="off" spellcheck="false" placeholder="https://discord.com/api/webhooks/...">
                    <button data-act="showWebhook" type="button" aria-pressed="false">Show</button>
                  </div>
                  <label class="field" for="webhookName">USERNAME <span>optional · overrides the webhook name</span><input id="webhookName" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="webhook name"></label>
                  <label class="field" for="webhookAvatar">AVATAR URL <span>optional</span><input id="webhookAvatar" type="url" maxlength="2048" autocomplete="off" spellcheck="false" placeholder="https://example.com/avatar.png"></label>
                  <div class="two">
                    <label class="field" for="webhookThreadName">THREAD NAME <span>optional · forum webhook</span><input id="webhookThreadName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="New post title"></label>
                    <label class="field" for="webhookTags">TAG IDS <span>optional · up to 5</span><input id="webhookTags" type="text" maxlength="200" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                  </div>
                  <div class="tag-row">
                    <button data-act="loadWebhookTags" type="button">load tags</button>
                    <span class="tag-note" id="webhookTagNote">Load the forum tags with a saved token.</span>
                  </div>
                  <div class="tag-chips" id="webhookTagChips" role="group" aria-label="Forum tags" hidden></div>
                  <p class="api-note" id="webhookThreadNote">A forum webhook with a thread name starts a new post. Tag IDs come from the forum channel.</p>
                </div>
                <div class="api-actions">
                  <button data-act="detect" data-token-only type="button">Detect again</button>
                  <button data-act="checkToken" data-token-only type="button">Check token</button>
                  <button data-act="checkChannel" data-token-only type="button">Check channel</button>
                  <button data-act="listChannels" data-token-only type="button">List channels</button>
                  <button data-act="useChannel" data-token-only type="button">Use open channel</button>
                  <button data-act="checkWebhook" data-webhook-only type="button" hidden>Check webhook</button>
                  <button data-act="clearApi" type="button">Clear saved</button>
                </div>
                <p class="api-name" id="apiName" aria-live="polite">Add a channel ID and a token.</p>
                <div class="pin-list channel-info-list" id="channelInfoList" role="group" aria-label="Channel info" data-token-only hidden></div>
                <div class="thread-box" id="threadBox" hidden>
                  <div class="thread-head"><span>new forum thread</span><small class="thread-hint">The first queue line starts the thread.</small></div>
                  <label class="field" for="threadName">THREAD NAME <span>1–100 chars · empty = first line</span><input id="threadName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="thread name"></label>
                  <label class="field" for="threadTag" id="threadTagField" hidden>TAG<select id="threadTag" aria-label="Forum tag"></select></label>
                  <label class="field" for="threadArchive">ARCHIVE AFTER<select id="threadArchive" aria-label="Thread archive time">
                    <option value="">server default</option>
                    <option value="60">1 hour</option>
                    <option value="1440">1 day</option>
                    <option value="4320">3 days</option>
                    <option value="10080">7 days</option>
                  </select></label>
                  <button data-act="createThread" type="button">create thread</button>
                </div>
                <div class="fold-filter" id="foldFilterRow" data-token-only>
                  <input id="foldFilter" type="text" autocomplete="off" spellcheck="false" placeholder="filter tools" aria-label="Filter API tools">
                  <button data-act="clearFoldFilter" type="button">clear</button>
                  <span class="fold-filter-note" id="foldFilterNote">filter tools</span>
                </div>
                <details class="embed-box forward-box" id="forwardBox" data-token-only>
                  <summary><span>FORWARD A MESSAGE</span><small id="forwardHint">optional · send one forward to the target channel</small></summary>
                  <div class="embed-body">
                    <label class="field" for="forwardMessage">MESSAGE ID <span>15 to 22 digits</span><input id="forwardMessage" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <label class="field" for="forwardChannel">FROM CHANNEL ID <span>optional · empty = target channel</span><input id="forwardChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions"><button data-act="forwardMessage" type="button">forward message</button></div>
                    <p class="api-note" id="forwardNote">Sends one forward to the target channel. The source message must be readable. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="editBox">
                  <summary><span>EDIT A MESSAGE</span><small id="editHint">optional · change one sent message</small></summary>
                  <div class="embed-body">
                    <label class="field" for="editMessageId">MESSAGE ID <span>15 to 22 digits</span><input id="editMessageId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <label class="field" for="editThreadId" data-webhook-only hidden>THREAD ID <span>optional · webhook message in a thread</span><input id="editThreadId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <label class="field" for="editText">NEW TEXT <span>max 2000 chars</span><textarea id="editText" rows="2" spellcheck="false" placeholder="new message text"></textarea></label>
                    <div class="embed-fields edit-files" id="editFiles" hidden>
                      <div class="embed-fields-head"><span>FILES</span><small id="editFilesHint">0 files</small></div>
                      <div class="embed-fields-list" id="editFilesList"></div>
                    </div>
                    <div class="embed-actions">
                      <button data-act="loadEditMessage" data-token-only type="button">load message</button>
                      <button data-act="loadWebhookMessage" data-webhook-only type="button">load webhook message</button>
                      <button data-act="useLastSent" type="button">use last sent</button>
                      <button data-act="editMessage" type="button">edit message</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="editLoadNote">Load a message to fill the text.</span>
                    </div>
                    <p class="api-note" id="editNote">Changes the text of one message in the target channel. Works in token mode and webhook mode. load message fills the text in token mode; load webhook message fills it in webhook mode. A loaded message with files shows them under FILES: change the alt text or the spoiler switch and press edit message.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="reactionBox" data-token-only>
                  <summary><span>REACTIONS</span><small id="reactionHint">optional · add or clear reactions</small></summary>
                  <div class="embed-body">
                    <label class="field" for="reactMessageId">MESSAGE ID <span>15 to 22 digits</span><input id="reactMessageId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <label class="field" for="reactEmoji">EMOJI <span>one emoji or name:id</span><input id="reactEmoji" type="text" autocomplete="off" spellcheck="false" placeholder="🔥 or party:123456789012345678"></label>
                    <div class="tag-row" id="reactQuickRow" role="group" aria-label="Quick emojis">
                      <button data-act="quickEmoji" data-emoji="👍" type="button">👍</button>
                      <button data-act="quickEmoji" data-emoji="❤️" type="button">❤️</button>
                      <button data-act="quickEmoji" data-emoji="🔥" type="button">🔥</button>
                      <button data-act="quickEmoji" data-emoji="😂" type="button">😂</button>
                      <button data-act="quickEmoji" data-emoji="🎉" type="button">🎉</button>
                      <button data-act="quickEmoji" data-emoji="👀" type="button">👀</button>
                    </div>
                    <div class="embed-actions">
                      <button data-act="addReaction" type="button">add reaction</button>
                      <button data-act="removeReaction" type="button">remove mine</button>
                      <button data-act="clearReactionEmoji" type="button">clear emoji</button>
                      <button data-act="clearReactions" type="button">clear all</button>
                    </div>
                    <div class="tag-row">
                      <button data-act="loadReactionUsers" type="button">load users</button>
                      <span class="tag-note" id="reactionNote">Load the users who reacted with a saved token.</span>
                    </div>
                    <div class="pin-list reaction-list" id="reactionUsers" role="group" aria-label="Reaction users" hidden></div>
                    <p class="api-note" id="reactionHelp">Adds your reaction, removes it, or clears reactions on one message. clear emoji and clear all need Manage Messages. load users shows who reacted with one emoji. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="pinBox" data-token-only>
                  <summary><span>PINS</span><small id="pinHint">optional · pin or unpin a message</small></summary>
                  <div class="embed-body">
                    <label class="field" for="pinMessageId">MESSAGE ID <span>15 to 22 digits</span><input id="pinMessageId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions">
                      <button data-act="pinMessage" type="button">pin message</button>
                      <button data-act="unpinMessage" type="button">unpin message</button>
                    </div>
                    <div class="tag-row">
                      <button data-act="loadPins" type="button">load pins</button>
                      <span class="tag-note" id="pinNote">Load the pins with a saved token.</span>
                    </div>
                    <div class="pin-list" id="pinList" role="group" aria-label="Pinned messages" hidden></div>
                    <p class="api-note" id="pinHelp">Pin or unpin one message, or load the pins in the target channel. Needs the Pin Messages permission. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="recentBox" data-token-only>
                  <summary><span>RECENT MESSAGES</span><small id="recentHint">optional · pick a message ID</small></summary>
                  <div class="embed-body">
                    <div class="tag-row">
                      <button data-act="loadRecent" type="button">load recent</button>
                      <button data-act="loadOlder" type="button">load older</button>
                      <span class="tag-note" id="recentNote">Load the last messages with a saved token.</span>
                    </div>
                    <div class="pin-list recent-list" id="recentList" role="group" aria-label="Recent messages" hidden></div>
                    <div class="tag-row" id="recentBulkRow" hidden>
                      <button data-act="pickAllRecent" type="button">pick all</button>
                      <button data-act="bulkDelete" type="button">delete picked</button>
                      <span class="tag-note" id="recentPickNote">Pick 2 or more messages.</span>
                    </div>
                    <p class="api-note" id="recentHelp">Reads the last messages in the target channel. load older adds the next older page. edit fills the edit message ID; reply fills the reply field in TIMING. Pick rows to delete them in one call. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="searchBox" data-token-only>
                  <summary><span>SEARCH</span><small id="searchHint">optional · find messages in this channel</small></summary>
                  <div class="embed-body">
                    <label class="field" for="searchText">SEARCH TEXT <span>max 1024 chars</span><input id="searchText" type="text" autocomplete="off" spellcheck="false" placeholder="words to find"></label>
                    <div class="two">
                      <label class="field" for="searchAuthor">AUTHOR ID <span>optional</span><input id="searchAuthor" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="searchHas">HAS<select id="searchHas" aria-label="Search filter">
                        <option value="">anything</option>
                        <option value="file">file</option>
                        <option value="image">image</option>
                        <option value="link">link</option>
                        <option value="embed">embed</option>
                        <option value="poll">poll</option>
                        <option value="sticker">sticker</option>
                      </select></label>
                    </div>
                    <div class="two">
                      <label class="field" for="searchSort">SORT<select id="searchSort" aria-label="Search sort">
                        <option value="newest" selected>newest first</option>
                        <option value="oldest">oldest first</option>
                        <option value="relevance">relevance</option>
                      </select></label>
                      <label class="switch"><input id="searchWhole" type="checkbox"><i></i><span><b>whole server</b><small>Search every channel in the server.</small></span></label>
                    </div>
                    <div class="two">
                      <label class="field" for="searchPinned">PINNED<select id="searchPinned" aria-label="Pinned filter">
                        <option value="">any</option>
                        <option value="true">pinned</option>
                        <option value="false">not pinned</option>
                      </select></label>
                      <label class="field" for="searchMention">MENTION USER ID <span>optional</span><input id="searchMention" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="field" for="searchMentionRole">MENTION ROLE ID <span>optional</span><input id="searchMentionRole" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="two">
                      <label class="field" for="searchEveryone">MENTION @EVERYONE<select id="searchEveryone" aria-label="Mention everyone filter">
                        <option value="">any</option>
                        <option value="true">mentions @everyone</option>
                        <option value="false">no @everyone</option>
                      </select></label>
                      <label class="switch"><input id="searchNsfw" type="checkbox"><i></i><span><b>include NSFW</b><small>Also search age-restricted channels.</small></span></label>
                    </div>
                    <div class="two">
                      <label class="field" for="searchHost">LINK HOST <span>optional</span><input id="searchHost" type="text" maxlength="256" autocomplete="off" spellcheck="false" placeholder="youtube.com"></label>
                      <label class="field" for="searchFile">FILE NAME <span>optional</span><input id="searchFile" type="text" maxlength="1024" autocomplete="off" spellcheck="false" placeholder="photo.png"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="searchMessages" type="button">search messages</button>
                      <button data-act="searchMore" type="button">more results</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="searchNote">Search the target channel with a saved token.</span>
                    </div>
                    <div class="pin-list search-list" id="searchList" role="group" aria-label="Search results" hidden></div>
                    <p class="api-note" id="searchHelp">Finds messages in the target channel by text, author or type. whole server searches every channel in the server. pinned and mention filters narrow the list. @everyone, NSFW, link host and file name filters narrow the list too. edit fills the edit message ID when the result is in the target channel; copy copies the message ID. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="membersBox" data-token-only>
                  <summary><span>MEMBERS</span><small id="membersHint">optional · find or list server members</small></summary>
                  <div class="embed-body">
                    <label class="field" for="memberQuery">MEMBER NAME <span>username or nickname</span><input id="memberQuery" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="name starts with"></label>
                    <div class="embed-actions"><button data-act="searchMembers" type="button">search members</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="membersNote">Search the server members with a saved token.</span>
                    </div>
                    <div class="pin-list member-list" id="memberList" role="group" aria-label="Server members" hidden></div>
                    <div class="group-head"><span>list members</span></div>
                    <div class="two">
                      <label class="field" for="memberListLimit">LIMIT <span>1–1000</span><input id="memberListLimit" type="number" min="1" max="1000" step="1" value="25"></label>
                      <label class="field" for="memberListAfter">AFTER USER ID <span>optional · next page</span><input id="memberListAfter" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="embed-actions"><button data-act="listMembers" type="button">list members</button></div>
                    <div class="group-head"><span>find by id</span></div>
                    <label class="field" for="memberLookupId">USER ID <span>15 to 22 digits</span><input id="memberLookupId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions"><button data-act="findMember" type="button">find by id</button></div>
                    <div class="group-head"><span>add member</span></div>
                    <div class="two">
                      <label class="field" for="memberAddUser">USER ID <span>15 to 22 digits</span><input id="memberAddUser" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="memberAddToken">ACCESS TOKEN <span>for add · never saved</span><input id="memberAddToken" type="password" autocomplete="off" spellcheck="false" placeholder="user access token"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="memberAddNick">NICK <span>optional · max 32 chars</span><input id="memberAddNick" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="Nickname"></label>
                      <label class="field" for="memberAddRoles">ROLE IDS <span>optional · comma separated</span><input id="memberAddRoles" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="two">
                      <label class="switch"><input id="memberAddMute" type="checkbox"><i></i><span><b>mute</b><small>Server mute in voice.</small></span></label>
                      <label class="switch"><input id="memberAddDeaf" type="checkbox"><i></i><span><b>deaf</b><small>Server deafen in voice.</small></span></label>
                    </div>
                    <div class="embed-actions"><button data-act="addMember" type="button">add member</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="memberAddNote">Add a user to the server with an access token that has the guilds.join scope.</span>
                    </div>
                    <p class="api-note" id="membersHelp">Finds server members by name or nickname, or by user ID. list members reads a page of members with a limit and an optional after user ID. copy copies the user ID; mention adds &lt;@ID&gt; to the message box. add member adds a user to the server with an access token that has the guilds.join scope, with an optional nick, role IDs, mute and deaf. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="rolesBox" data-token-only>
                  <summary><span>ROLES</span><small id="rolesHint">optional · list, edit, move, colors and icons</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions">
                      <button data-act="loadRoles" type="button">load roles</button>
                      <button data-act="loadRoleCounts" type="button">load counts</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="rolesNote">Load the server roles with a saved token.</span>
                    </div>
                    <div class="pin-list role-list" id="roleList" role="group" aria-label="Server roles" hidden></div>
                    <div class="group-head"><span>create role</span></div>
                    <label class="field" for="roleNewName">ROLE NAME <span>1–100 chars</span><input id="roleNewName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="New role"></label>
                    <label class="field" for="roleNewColor">COLOR <span>optional · #rrggbb or gradient #a,#b</span><input id="roleNewColor" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="#ff0000 or #ff0000,#00ff00"></label>
                    <div class="two">
                      <label class="field" for="roleNewIcon">ROLE ICON <span>optional · png, jpg or gif · max 256 KB</span><input id="roleNewIcon" type="file" accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"></label>
                      <label class="field" for="roleNewEmoji">OR EMOJI <span>optional · one emoji</span><input id="roleNewEmoji" type="text" maxlength="64" autocomplete="off" spellcheck="false" placeholder="🔥"></label>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="roleNewIconNote">Pick a PNG, JPG or GIF file up to 256 KB, or type an emoji.</span>
                    </div>
                    <div class="two">
                      <label class="switch"><input id="roleNewHoist" type="checkbox"><i></i><span><b>hoist</b><small>Show this role on its own in the member list.</small></span></label>
                      <label class="switch"><input id="roleNewMentionable" type="checkbox"><i></i><span><b>mentionable</b><small>Anyone can mention this role.</small></span></label>
                    </div>
                    <div class="embed-actions"><button data-act="createRole" type="button">create role</button></div>
                    <div class="group-head"><span>edit role</span></div>
                    <div class="two">
                      <label class="field" for="roleEditId">ROLE ID <span>15 to 22 digits</span><input id="roleEditId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="roleEditName">ROLE NAME <span>1–100 chars</span><input id="roleEditName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Mods"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="roleEditColor">COLOR <span>optional · #rrggbb or gradient #a,#b</span><input id="roleEditColor" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="#ff0000 or #ff0000,#00ff00"></label>
                      <label class="field" for="roleEditPerms">PERMISSIONS <span>optional · names or number</span><input id="roleEditPerms" type="text" autocomplete="off" spellcheck="false" placeholder="view_channel, send_messages"></label>
                    </div>
                    <div class="two">
                      <label class="switch"><input id="roleEditHoist" type="checkbox"><i></i><span><b>hoist</b><small>Show this role on its own in the member list.</small></span></label>
                      <label class="switch"><input id="roleEditMentionable" type="checkbox"><i></i><span><b>mentionable</b><small>Anyone can mention this role.</small></span></label>
                    </div>
                    <div class="two">
                      <label class="field" for="roleEditIcon">ROLE ICON <span>optional · png, jpg or gif · max 256 KB</span><input id="roleEditIcon" type="file" accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"></label>
                      <label class="field" for="roleEditEmoji">OR EMOJI <span>optional · one emoji · none clears</span><input id="roleEditEmoji" type="text" maxlength="64" autocomplete="off" spellcheck="false" placeholder="🔥"></label>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="roleEditIconNote">Pick a PNG, JPG or GIF file up to 256 KB, or type an emoji.</span>
                    </div>
                    <div class="embed-actions">
                      <button data-act="loadRole" type="button">load role</button>
                      <button data-act="saveRole" type="button">save role</button>
                      <button data-act="clearRoleIcon" type="button">clear icon</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="roleEditNote">Press edit on a role or load one by ID.</span>
                    </div>
                    <div class="group-head"><span>member roles</span></div>
                    <div class="two">
                      <label class="field" for="roleMemberUser">USER ID <span>15 to 22 digits</span><input id="roleMemberUser" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="roleMemberRole">ROLE ID <span>15 to 22 digits</span><input id="roleMemberRole" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="addMemberRole" type="button">add role</button>
                      <button data-act="removeMemberRole" type="button">remove role</button>
                    </div>
                    <p class="api-note" id="rolesHelp">Lists the server roles. copy copies the role ID; mention adds &lt;@&amp;ID&gt; to the message box. load counts shows how many members have each role. create role makes a new role; edit loads one role and saves its name, color, gradient, icon, emoji and permissions; up and down move a role; delete removes one after a second press; add role and remove role change one member. Gradients need the server ENHANCED_ROLE_COLORS feature; icons need ROLE_ICONS. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="channelEditBox" data-token-only>
                  <summary><span>CHANNEL EDIT</span><small id="channelEditHint">optional · rename, topic, slowmode or nsfw</small></summary>
                  <div class="embed-body">
                    <label class="field" for="channelEditName">CHANNEL NAME <span>1–100 chars</span><input id="channelEditName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Channel name"></label>
                    <label class="field" for="channelEditTopic">TOPIC <span>0–1024 chars</span><textarea id="channelEditTopic" rows="2" maxlength="1024" spellcheck="false" placeholder="What is this channel about?"></textarea></label>
                    <div class="two">
                      <label class="field" for="channelEditSlow">SLOWMODE (S) <span>0–21600</span><input id="channelEditSlow" type="number" min="0" max="21600" step="1" value="0"></label>
                      <label class="switch"><input id="channelEditNsfw" type="checkbox"><i></i><span><b>age-restricted</b><small>Marks the channel as NSFW.</small></span></label>
                    </div>
                    <div class="group-head"><span>voice and stage</span></div>
                    <div class="two">
                      <label class="field" for="channelEditBitrate">BITRATE <span>optional · 8000–384000</span><input id="channelEditBitrate" type="number" min="8000" max="384000" step="1000" placeholder="64000"></label>
                      <label class="field" for="channelEditUserLimit">USER LIMIT <span>optional · 0–99 voice · 0–10000 stage</span><input id="channelEditUserLimit" type="number" min="0" max="10000" step="1" placeholder="0"></label>
                    </div>
                    <label class="field" for="channelEditRegion">VOICE REGION <span>optional · empty = automatic</span><input id="channelEditRegion" type="text" maxlength="64" autocomplete="off" spellcheck="false" placeholder="rotterdam"></label>
                    <div class="group-head"><span>threads and forum</span></div>
                    <div class="two">
                      <label class="field" for="channelEditArchive">AUTO ARCHIVE<select id="channelEditArchive" aria-label="Default auto archive duration">
                        <option value="">keep current</option>
                        <option value="60">1 hour</option>
                        <option value="1440">1 day</option>
                        <option value="4320">3 days</option>
                        <option value="10080">7 days</option>
                      </select></label>
                      <label class="field" for="channelEditThreadSlow">THREAD SLOWMODE (S) <span>optional · 0–21600</span><input id="channelEditThreadSlow" type="number" min="0" max="21600" step="1" placeholder="0"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="channelEditSort">FORUM SORT<select id="channelEditSort" aria-label="Forum sort order">
                        <option value="">keep current</option>
                        <option value="0">latest activity</option>
                        <option value="1">creation date</option>
                      </select></label>
                      <label class="field" for="channelEditLayout">FORUM LAYOUT<select id="channelEditLayout" aria-label="Forum layout">
                        <option value="">keep current</option>
                        <option value="0">not set</option>
                        <option value="1">list view</option>
                        <option value="2">gallery view</option>
                      </select></label>
                    </div>
                    <label class="field" for="channelEditReaction">DEFAULT REACTION <span>optional · emoji or name:id</span><input id="channelEditReaction" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="👍 or wave:123456789012345678"></label>
                    <label class="field" for="channelEditTags">FORUM TAGS <span>optional · one per line · name | emoji · max 20</span><textarea id="channelEditTags" rows="2" spellcheck="false" placeholder="bug | 🐛&#10;news"></textarea></label>
                    <label class="field" for="channelEditReason">REASON <span>optional · max 512 chars</span><input id="channelEditReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    <div class="embed-actions">
                      <button data-act="loadChannelEdit" type="button">load channel</button>
                      <button data-act="saveChannelEdit" type="button">save channel</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="channelEditNote">Load the target channel to edit it.</span>
                    </div>
                    <div class="group-head"><span>move channel</span></div>
                    <div class="two">
                      <label class="field" for="channelMovePosition">POSITION <span>optional · 0–1000</span><input id="channelMovePosition" type="number" min="0" max="1000" step="1" placeholder="0"></label>
                      <label class="field" for="channelMoveParent">CATEGORY ID <span>optional · none removes</span><input id="channelMoveParent" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="switch"><input id="channelMoveLock" type="checkbox"><i></i><span><b>lock permissions</b><small>Sync overwrites with the new category.</small></span></label>
                    <div class="embed-actions"><button data-act="moveChannel" type="button">move channel</button></div>
                    <div class="group-head"><span>follow channel</span></div>
                    <label class="field" for="channelFollowTarget">TARGET CHANNEL ID <span>15 to 22 digits</span><input id="channelFollowTarget" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions"><button data-act="followChannel" type="button">follow channel</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="channelMoveNote">Move the target channel or follow an announcement channel.</span>
                    </div>
                    <p class="api-note" id="channelEditHelp">Edits the target channel name, topic, slowmode, age-restricted flag, voice bitrate, user limit, region, auto archive, thread slowmode, forum sort, layout, default reaction and tags. Load first, then save. move channel changes the position or category; follow channel sends an announcement channel to a target channel. Needs Manage Channels. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="channelsBox" data-token-only>
                  <summary><span>CHANNELS</span><small id="channelsHint">optional · create or delete a channel</small></summary>
                  <div class="embed-body">
                    <div class="group-head"><span>create channel</span></div>
                    <div class="two">
                      <label class="field" for="channelNewName">CHANNEL NAME <span>1–100 chars</span><input id="channelNewName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="new-channel"></label>
                      <label class="field" for="channelNewType">TYPE<select id="channelNewType" aria-label="Channel type">
                        <option value="text" selected>text</option>
                        <option value="voice">voice</option>
                        <option value="category">category</option>
                        <option value="announcement">announcement</option>
                        <option value="stage">stage</option>
                        <option value="forum">forum</option>
                      </select></label>
                    </div>
                    <label class="field" for="channelNewTopic">TOPIC <span>optional · 0–1024 chars</span><textarea id="channelNewTopic" rows="2" maxlength="1024" spellcheck="false" placeholder="What is this channel about?"></textarea></label>
                    <div class="two">
                      <label class="field" for="channelNewParent">CATEGORY ID <span>optional · 15 to 22 digits</span><input id="channelNewParent" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="channelNewSlow">SLOWMODE (S) <span>0–21600</span><input id="channelNewSlow" type="number" min="0" max="21600" step="1" value="0"></label>
                    </div>
                    <div class="two">
                      <label class="switch"><input id="channelNewNsfw" type="checkbox"><i></i><span><b>age-restricted</b><small>Marks the channel as NSFW.</small></span></label>
                      <label class="field" for="channelNewUserLimit">USER LIMIT <span>voice or stage · 0–99</span><input id="channelNewUserLimit" type="number" min="0" max="99" step="1" value="0"></label>
                    </div>
                    <div class="embed-actions"><button data-act="createChannel" type="button">create channel</button></div>
                    <div class="pin-row channel-row" id="channelResult" hidden>
                      <div class="pin-main channel-main"><b id="channelResultName"></b><span id="channelResultMeta"></span></div>
                      <div class="recent-actions"><button data-act="copyChannelId" type="button">copy</button></div>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="channelsNote">Create a channel or delete one with a saved token.</span>
                    </div>
                    <div class="group-head"><span>delete channel</span></div>
                    <div class="two">
                      <label class="field" for="channelDeleteId">CHANNEL ID <span>empty = target channel</span><input id="channelDeleteId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="channelDeleteReason">REASON <span>optional · max 512 chars</span><input id="channelDeleteReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    </div>
                    <div class="embed-actions"><button data-act="deleteChannel" type="button">delete channel</button></div>
                    <p class="api-note" id="channelsHelp">Creates a text, voice, category, announcement, stage or forum channel in the server. delete channel removes one after a second press and needs Manage Channels. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="permsBox" data-token-only>
                  <summary><span>PERMS</span><small id="permsHint">optional · check member or role permissions</small></summary>
                  <div class="embed-body">
                    <div class="two">
                      <label class="field" for="permsTarget">TARGET<select id="permsTarget" aria-label="Permission target">
                        <option value="member" selected>member</option>
                        <option value="role">role</option>
                      </select></label>
                      <label class="field" for="permsScope">SCOPE<select id="permsScope" aria-label="Permission scope">
                        <option value="channel" selected>this channel</option>
                        <option value="guild">whole server</option>
                      </select></label>
                    </div>
                    <label class="field" for="permsId">USER OR ROLE ID <span>15 to 22 digits</span><input id="permsId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <label class="switch"><input id="permsImplicit" type="checkbox"><i></i><span><b>skip implicit masking</b><small>Channel checks only. Shows raw bits without view or connect masking.</small></span></label>
                    <div class="embed-actions"><button data-act="checkPermissions" type="button">check perms</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="permsNote">Check a member or role with a saved token.</span>
                    </div>
                    <div class="pin-list perm-list" id="permsList" role="group" aria-label="Permissions" hidden></div>
                    <div class="group-head"><span>channel overwrite</span></div>
                    <div class="two">
                      <label class="field" for="overwriteChannel">CHANNEL ID <span>empty = target channel</span><input id="overwriteChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="overwriteTarget">TARGET ID <span>user or role ID</span><input id="overwriteTarget" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="overwriteType">TYPE<select id="overwriteType" aria-label="Overwrite type">
                        <option value="role" selected>role</option>
                        <option value="member">member</option>
                      </select></label>
                      <label class="field" for="overwriteReason">REASON <span>optional · max 512 chars</span><input id="overwriteReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="overwriteAllow">ALLOW <span>names or number · comma separated</span><input id="overwriteAllow" type="text" autocomplete="off" spellcheck="false" placeholder="view_channel, send_messages"></label>
                      <label class="field" for="overwriteDeny">DENY <span>names or number · comma separated</span><input id="overwriteDeny" type="text" autocomplete="off" spellcheck="false" placeholder="send_messages"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="loadOverwrites" type="button">load overwrites</button>
                      <button data-act="saveOverwrite" type="button">save overwrite</button>
                      <button data-act="deleteOverwrite" type="button">delete overwrite</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="overwriteNote">Load the channel overwrites with a saved token.</span>
                    </div>
                    <div class="pin-list overwrite-list" id="overwriteList" role="group" aria-label="Channel overwrites" hidden></div>
                    <p class="api-note" id="permsHelp">Checks what a member or role can do in the target channel or the whole server. Uses the new permission endpoints. channel overwrite lists the channel overwrites, saves one with allow and deny permission names or numbers, and deletes one after a second press. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="modBox" data-token-only>
                  <summary><span>MODERATION</span><small id="modHint">optional · timeout, kick, ban or unban</small></summary>
                  <div class="embed-body">
                    <label class="field" for="modUserId">USER ID <span>15 to 22 digits</span><input id="modUserId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="two">
                      <label class="field" for="modAction">ACTION<select id="modAction" aria-label="Moderation action">
                        <option value="timeout" selected>timeout</option>
                        <option value="untimeout">remove timeout</option>
                        <option value="kick">kick</option>
                        <option value="ban">ban</option>
                        <option value="unban">unban</option>
                      </select></label>
                      <label class="field" for="modMinutes">TIMEOUT MINUTES <span>1–40320</span><input id="modMinutes" type="number" min="1" max="40320" step="1" value="60"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="modDeleteSeconds">DELETE MESSAGES (S) <span>ban only · 0–604800</span><input id="modDeleteSeconds" type="number" min="0" max="604800" step="1" value="0"></label>
                      <label class="field" for="modReason">REASON <span>optional · max 512 chars</span><input id="modReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="runModAction" type="button">run action</button>
                      <button data-act="loadBans" type="button">load bans</button>
                      <button data-act="loadBan" type="button">load ban</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="modNote">Pick an action and a user ID.</span>
                    </div>
                    <div class="pin-list ban-list" id="banList" role="group" aria-label="Server bans" hidden></div>
                    <div class="pin-list ban-list" id="banLookupList" role="group" aria-label="Ban lookup" hidden></div>
                    <div class="group-head"><span>bulk ban</span></div>
                    <label class="field" for="bulkBanIds">USER IDS <span>comma separated · up to 200</span><input id="bulkBanIds" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678, 223456789012345678"></label>
                    <div class="two">
                      <label class="field" for="bulkBanSeconds">DELETE MESSAGES (S) <span>0–604800</span><input id="bulkBanSeconds" type="number" min="0" max="604800" step="1" value="0"></label>
                    </div>
                    <div class="embed-actions"><button data-act="bulkBan" type="button">bulk ban</button></div>
                    <div class="group-head"><span>prune inactive members</span></div>
                    <div class="two">
                      <label class="field" for="pruneDays">DAYS <span>1–30</span><input id="pruneDays" type="number" min="1" max="30" step="1" value="7"></label>
                      <label class="field" for="pruneRoles">INCLUDE ROLE IDS <span>optional · comma separated</span><input id="pruneRoles" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="countPrune" type="button">count prune</button>
                      <button data-act="runPrune" type="button">run prune</button>
                    </div>
                    <div class="group-head"><span>edit member</span></div>
                    <div class="two">
                      <label class="field" for="memberEditUser">USER ID <span>15 to 22 digits</span><input id="memberEditUser" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="memberEditNick">NICK <span>optional · max 32 chars</span><input id="memberEditNick" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="New nick"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="memberEditChannel">VOICE CHANNEL ID <span>optional · none disconnects</span><input id="memberEditChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="memberEditReason">REASON <span>optional · max 512 chars</span><input id="memberEditReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    </div>
                    <div class="two">
                      <label class="switch"><input id="memberEditMute" type="checkbox"><i></i><span><b>mute</b><small>Server mute in voice.</small></span></label>
                      <label class="switch"><input id="memberEditDeaf" type="checkbox"><i></i><span><b>deaf</b><small>Server deafen in voice.</small></span></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="loadMemberEdit" type="button">load member</button>
                      <button data-act="saveMemberEdit" type="button">save member</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="memberEditNote">Load a member first, then save.</span>
                    </div>
                    <p class="api-note" id="modHelp">Runs one moderation action on a user ID. timeout uses the minutes field; ban can delete recent messages. kick, ban and unban need a second press. load bans lists banned users with an unban button; load ban reads one ban by user ID and shows the reason. bulk ban bans up to 200 user IDs after a second press; prune counts or removes inactive members. edit member loads one member and saves a new nick, mute, deaf or voice channel. Needs the right permissions. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="autoModBox" data-token-only>
                  <summary><span>AUTO MOD</span><small id="autoModHint">optional · list, create or edit auto mod rules</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions">
                      <button data-act="loadAutoMod" type="button">load rules</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="autoModNote">Load the server auto mod rules with a saved token.</span>
                    </div>
                    <div class="pin-list automod-list" id="autoModList" role="group" aria-label="Auto mod rules" hidden></div>
                    <div class="group-head"><span>create rule</span></div>
                    <label class="field" for="autoModName">RULE NAME <span>1–100 chars</span><input id="autoModName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Block bad words"></label>
                    <div class="two">
                      <label class="field" for="autoModTrigger">TRIGGER<select id="autoModTrigger" aria-label="Auto mod trigger">
                        <option value="keyword" selected>keyword</option>
                        <option value="spam">spam</option>
                        <option value="preset">keyword preset</option>
                        <option value="mention">mention spam</option>
                        <option value="profile">member profile</option>
                      </select></label>
                      <label class="field" for="autoModAction">ACTION<select id="autoModAction" aria-label="Auto mod action">
                        <option value="block" selected>block message</option>
                        <option value="alert">send alert</option>
                        <option value="timeout">timeout</option>
                        <option value="interaction">block interaction</option>
                      </select></label>
                    </div>
                    <label class="field" for="autoModKeywords">KEYWORDS <span>comma separated · keyword or profile · max 60 chars each</span><input id="autoModKeywords" type="text" autocomplete="off" spellcheck="false" placeholder="badword, scam*"></label>
                    <label class="field" for="autoModRegex">REGEX <span>one per line · max 10 · max 260 chars each</span><textarea id="autoModRegex" rows="2" spellcheck="false" placeholder="(b|c)at"></textarea></label>
                    <label class="field" for="autoModAllow">ALLOW LIST <span>comma separated · words that never trigger</span><input id="autoModAllow" type="text" autocomplete="off" spellcheck="false" placeholder="goodword"></label>
                    <div class="two">
                      <label class="field" for="autoModMention">MENTION LIMIT <span>mention spam · 1–50</span><input id="autoModMention" type="number" min="1" max="50" step="1" value="5"></label>
                      <label class="field" for="autoModPreset">PRESET <span>keyword preset only</span><select id="autoModPreset" aria-label="Keyword preset">
                        <option value="profanity" selected>profanity</option>
                        <option value="sexual">sexual content</option>
                        <option value="slurs">slurs</option>
                      </select></label>
                    </div>
                    <div class="two">
                      <label class="field" for="autoModAlertChannel">ALERT CHANNEL ID <span>optional · logs triggers</span><input id="autoModAlertChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="autoModMinutes">TIMEOUT MINUTES <span>timeout only · 1–40320</span><input id="autoModMinutes" type="number" min="1" max="40320" step="1" value="60"></label>
                    </div>
                    <label class="field" for="autoModMessage">CUSTOM MESSAGE <span>block message only · max 150 chars</span><input id="autoModMessage" type="text" maxlength="150" autocomplete="off" spellcheck="false" placeholder="Keep it friendly"></label>
                    <div class="two">
                      <label class="field" for="autoModExemptRoles">EXEMPT ROLE IDS <span>optional · comma separated · max 20</span><input id="autoModExemptRoles" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="autoModExemptChannels">EXEMPT CHANNEL IDS <span>optional · comma separated · max 50</span><input id="autoModExemptChannels" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="switch"><input id="autoModEnabled" type="checkbox" checked><i></i><span><b>enabled</b><small>Turn the rule on right away.</small></span></label>
                    <div class="embed-actions"><button data-act="createAutoMod" type="button">create rule</button></div>
                    <div class="group-head"><span>edit rule</span></div>
                    <div class="two">
                      <label class="field" for="autoModEditId">RULE ID <span>15 to 22 digits</span><input id="autoModEditId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="autoModEditName">RULE NAME <span>1–100 chars</span><input id="autoModEditName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Block bad words"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="autoModEditAction">ACTION<select id="autoModEditAction" aria-label="Auto mod edit action">
                        <option value="block" selected>block message</option>
                        <option value="alert">send alert</option>
                        <option value="timeout">timeout</option>
                        <option value="interaction">block interaction</option>
                      </select></label>
                      <label class="field" for="autoModEditPreset">PRESET <span>keyword preset only</span><select id="autoModEditPreset" aria-label="Edit keyword preset">
                        <option value="profanity" selected>profanity</option>
                        <option value="sexual">sexual content</option>
                        <option value="slurs">slurs</option>
                      </select></label>
                    </div>
                    <label class="field" for="autoModEditKeywords">KEYWORDS <span>comma separated · keyword or profile · max 60 chars each</span><input id="autoModEditKeywords" type="text" autocomplete="off" spellcheck="false" placeholder="badword, scam*"></label>
                    <label class="field" for="autoModEditRegex">REGEX <span>one per line · max 10 · max 260 chars each</span><textarea id="autoModEditRegex" rows="2" spellcheck="false" placeholder="(b|c)at"></textarea></label>
                    <label class="field" for="autoModEditAllow">ALLOW LIST <span>comma separated · words that never trigger</span><input id="autoModEditAllow" type="text" autocomplete="off" spellcheck="false" placeholder="goodword"></label>
                    <div class="two">
                      <label class="field" for="autoModEditMention">MENTION LIMIT <span>mention spam · 1–50</span><input id="autoModEditMention" type="number" min="1" max="50" step="1" value="5"></label>
                      <label class="field" for="autoModEditAlertChannel">ALERT CHANNEL ID <span>optional · logs triggers</span><input id="autoModEditAlertChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="autoModEditMinutes">TIMEOUT MINUTES <span>timeout only · 1–40320</span><input id="autoModEditMinutes" type="number" min="1" max="40320" step="1" value="60"></label>
                      <label class="field" for="autoModEditMessage">CUSTOM MESSAGE <span>block message only · max 150 chars</span><input id="autoModEditMessage" type="text" maxlength="150" autocomplete="off" spellcheck="false" placeholder="Keep it friendly"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="autoModEditExemptRoles">EXEMPT ROLE IDS <span>optional · comma separated · max 20</span><input id="autoModEditExemptRoles" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="autoModEditExemptChannels">EXEMPT CHANNEL IDS <span>optional · comma separated · max 50</span><input id="autoModEditExemptChannels" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="two">
                      <label class="switch"><input id="autoModEditEnabled" type="checkbox" checked><i></i><span><b>enabled</b><small>Rule is on.</small></span></label>
                      <label class="field" for="autoModEditReason">REASON <span>optional · max 512 chars</span><input id="autoModEditReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="loadAutoModRule" type="button">load rule</button>
                      <button data-act="saveAutoModRule" type="button">save rule</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="autoModEditNote">Load a rule first, then save. The trigger type stays the same.</span>
                    </div>
                    <p class="api-note" id="autoModHelp">Lists the server auto mod rules. toggle turns one on or off; delete removes one after a second press; copy copies the rule ID. create rule makes a keyword, spam, keyword preset, mention spam or member profile rule. edit loads one rule and saves its name, trigger details, action, exempt lists and on/off state. Needs Manage Server. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="auditBox" data-token-only>
                  <summary><span>AUDIT LOG</span><small id="auditHint">optional · see who did what</small></summary>
                  <div class="embed-body">
                    <label class="field" for="auditAction">ACTION<select id="auditAction" aria-label="Audit action filter">
                        <option value="">all actions</option>
                        <option value="20">member kicked</option>
                        <option value="22">member banned</option>
                        <option value="23">member unbanned</option>
                        <option value="24">member updated</option>
                        <option value="25">member role updated</option>
                        <option value="21">members pruned</option>
                        <option value="30">role created</option>
                        <option value="31">role updated</option>
                        <option value="32">role deleted</option>
                        <option value="10">channel created</option>
                        <option value="11">channel updated</option>
                        <option value="12">channel deleted</option>
                        <option value="72">message deleted</option>
                        <option value="73">messages bulk deleted</option>
                        <option value="74">message pinned</option>
                        <option value="75">message unpinned</option>
                        <option value="40">invite created</option>
                        <option value="42">invite deleted</option>
                        <option value="50">webhook created</option>
                        <option value="52">webhook deleted</option>
                        <option value="60">emoji created</option>
                        <option value="62">emoji deleted</option>
                        <option value="100">event created</option>
                        <option value="101">event updated</option>
                        <option value="102">event deleted</option>
                        <option value="140">auto mod rule created</option>
                        <option value="141">auto mod rule updated</option>
                        <option value="142">auto mod rule deleted</option>
                        <option value="145">auto mod timed out a member</option>
                      </select></label>
                    <label class="field" for="auditUserId">USER ID <span>optional · 15 to 22 digits</span><input id="auditUserId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions"><button data-act="loadAuditLog" type="button">load audit log</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="auditNote">Load the server audit log with a saved token.</span>
                    </div>
                    <div class="pin-list audit-list" id="auditList" role="group" aria-label="Audit log" hidden></div>
                    <p class="api-note" id="auditHelp">Shows the last 25 server audit log entries. Pick an action or a user ID to narrow the list. copy copies the target ID or the entry ID. Needs View Audit Log. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="eventsBox" data-token-only>
                  <summary><span>EVENTS</span><small id="eventsHint">optional · list, create or edit server events</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions">
                      <button data-act="loadEvents" type="button">load events</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="eventsNote">Load the server events with a saved token.</span>
                    </div>
                    <div class="pin-list event-list" id="eventList" role="group" aria-label="Server events" hidden></div>
                    <div class="group-head"><span>create event</span></div>
                    <label class="field" for="eventName">EVENT NAME <span>1–100 chars</span><input id="eventName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Game night"></label>
                    <label class="field" for="eventDesc">DESCRIPTION <span>optional · 0–1000 chars</span><textarea id="eventDesc" rows="2" maxlength="1000" spellcheck="false" placeholder="What is the event about?"></textarea></label>
                    <div class="two">
                      <label class="field" for="eventStart">START TIME <span>ISO or date</span><input id="eventStart" type="text" autocomplete="off" spellcheck="false" placeholder="2026-12-31T18:00:00Z"></label>
                      <label class="field" for="eventEnd">END TIME <span>required for external</span><input id="eventEnd" type="text" autocomplete="off" spellcheck="false" placeholder="2026-12-31T20:00:00Z"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="eventType">TYPE<select id="eventType" aria-label="Event type">
                        <option value="voice" selected>voice</option>
                        <option value="stage">stage</option>
                        <option value="external">external</option>
                      </select></label>
                      <label class="field" for="eventChannel">CHANNEL ID <span>voice or stage</span><input id="eventChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="field" for="eventLocation">LOCATION <span>external only · 1–100 chars</span><input id="eventLocation" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Park or address"></label>
                    <div class="group-head"><span>recurrence</span></div>
                    <div class="two">
                      <label class="field" for="eventRecurrence">REPEAT<select id="eventRecurrence" aria-label="Event repeat">
                        <option value="none" selected>none</option>
                        <option value="daily">every day</option>
                        <option value="weekdays">every weekday</option>
                        <option value="weekly">every week</option>
                        <option value="biweekly">every 2 weeks</option>
                        <option value="monthly">every month</option>
                        <option value="yearly">every year</option>
                      </select></label>
                      <label class="field" for="eventWeekday">WEEKDAY <span>weekly and monthly</span><select id="eventWeekday" aria-label="Event weekday">
                        <option value="0" selected>Monday</option>
                        <option value="1">Tuesday</option>
                        <option value="2">Wednesday</option>
                        <option value="3">Thursday</option>
                        <option value="4">Friday</option>
                        <option value="5">Saturday</option>
                        <option value="6">Sunday</option>
                      </select></label>
                    </div>
                    <div class="two">
                      <label class="field" for="eventNth">WEEK OF MONTH <span>monthly only</span><select id="eventNth" aria-label="Event week of month">
                        <option value="1" selected>first</option>
                        <option value="2">second</option>
                        <option value="3">third</option>
                        <option value="4">fourth</option>
                        <option value="5">fifth</option>
                      </select></label>
                      <label class="field" for="eventMonth">MONTH <span>yearly only · 1–12</span><input id="eventMonth" type="number" min="1" max="12" step="1" value="1"></label>
                    </div>
                    <label class="field" for="eventMonthDay">DAY OF MONTH <span>yearly only · 1–31</span><input id="eventMonthDay" type="number" min="1" max="31" step="1" value="1"></label>
                    <div class="embed-actions"><button data-act="createEvent" type="button">create event</button></div>
                    <div class="group-head"><span>edit event</span></div>
                    <div class="two">
                      <label class="field" for="eventEditId">EVENT ID <span>15 to 22 digits</span><input id="eventEditId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="eventEditName">EVENT NAME <span>1–100 chars</span><input id="eventEditName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Game night"></label>
                    </div>
                    <label class="field" for="eventEditDesc">DESCRIPTION <span>optional · 0–1000 chars</span><textarea id="eventEditDesc" rows="2" maxlength="1000" spellcheck="false" placeholder="What is the event about?"></textarea></label>
                    <div class="two">
                      <label class="field" for="eventEditStart">START TIME <span>ISO or date</span><input id="eventEditStart" type="text" autocomplete="off" spellcheck="false" placeholder="2026-12-31T18:00:00Z"></label>
                      <label class="field" for="eventEditEnd">END TIME <span>required for external</span><input id="eventEditEnd" type="text" autocomplete="off" spellcheck="false" placeholder="2026-12-31T20:00:00Z"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="eventEditType">TYPE<select id="eventEditType" aria-label="Event edit type">
                        <option value="voice" selected>voice</option>
                        <option value="stage">stage</option>
                        <option value="external">external</option>
                      </select></label>
                      <label class="field" for="eventEditChannel">CHANNEL ID <span>voice or stage</span><input id="eventEditChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="field" for="eventEditLocation">LOCATION <span>external only · 1–100 chars</span><input id="eventEditLocation" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Park or address"></label>
                    <div class="group-head"><span>recurrence</span></div>
                    <div class="two">
                      <label class="field" for="eventEditRecurrence">REPEAT<select id="eventEditRecurrence" aria-label="Event repeat">
                        <option value="none" selected>none</option>
                        <option value="daily">every day</option>
                        <option value="weekdays">every weekday</option>
                        <option value="weekly">every week</option>
                        <option value="biweekly">every 2 weeks</option>
                        <option value="monthly">every month</option>
                        <option value="yearly">every year</option>
                      </select></label>
                      <label class="field" for="eventEditWeekday">WEEKDAY <span>weekly and monthly</span><select id="eventEditWeekday" aria-label="Event weekday">
                        <option value="0" selected>Monday</option>
                        <option value="1">Tuesday</option>
                        <option value="2">Wednesday</option>
                        <option value="3">Thursday</option>
                        <option value="4">Friday</option>
                        <option value="5">Saturday</option>
                        <option value="6">Sunday</option>
                      </select></label>
                    </div>
                    <div class="two">
                      <label class="field" for="eventEditNth">WEEK OF MONTH <span>monthly only</span><select id="eventEditNth" aria-label="Event week of month">
                        <option value="1" selected>first</option>
                        <option value="2">second</option>
                        <option value="3">third</option>
                        <option value="4">fourth</option>
                        <option value="5">fifth</option>
                      </select></label>
                      <label class="field" for="eventEditMonth">MONTH <span>yearly only · 1–12</span><input id="eventEditMonth" type="number" min="1" max="12" step="1" value="1"></label>
                    </div>
                    <label class="field" for="eventEditMonthDay">DAY OF MONTH <span>yearly only · 1–31</span><input id="eventEditMonthDay" type="number" min="1" max="31" step="1" value="1"></label>
                    <div class="two">
                      <label class="field" for="eventEditImage">COVER IMAGE <span>optional · png, jpg or gif · max 8 MB</span><input id="eventEditImage" type="file" accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"></label>
                      <label class="field" for="eventEditReason">REASON <span>optional · max 512 chars</span><input id="eventEditReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="loadEvent" type="button">load event</button>
                      <button data-act="saveEvent" type="button">save event</button>
                      <button data-act="clearEventImage" type="button">clear image</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="eventEditNote">Press edit on an event or load one by ID. Empty fields stay the same.</span>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="eventEditImageNote">Pick a PNG, JPG or GIF file up to 8 MB.</span>
                    </div>
                    <div class="group-head"><span>event users</span></div>
                    <div class="tag-row">
                      <span class="tag-note" id="eventUserNote">Press users on an event to see who is interested.</span>
                    </div>
                    <div class="pin-list event-user-list" id="eventUserList" role="group" aria-label="Event users" hidden></div>
                    <p class="api-note" id="eventsHelp">Lists the server events and creates a voice, stage or external event. start, end, cancel and delete change one event; end, cancel and delete need a second press. edit loads one event and saves its name, description, times, type, channel, location, cover image and reason. users lists who is interested. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="soundboardBox" data-token-only>
                  <summary><span>SOUNDBOARD</span><small id="soundboardHint">optional · list, add, send or edit sounds</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions">
                      <button data-act="loadSounds" type="button">load sounds</button>
                      <button data-act="loadDefaultSounds" type="button">default sounds</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="soundboardNote">Load the server soundboard sounds with a saved token.</span>
                    </div>
                    <div class="pin-list soundboard-list" id="soundList" role="group" aria-label="Soundboard sounds" hidden></div>
                    <div class="group-head"><span>add sound</span></div>
                    <label class="field" for="soundName">SOUND NAME <span>2–32 chars</span><input id="soundName" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="Air horn"></label>
                    <label class="field" for="soundFile">AUDIO FILE <span>mp3 or ogg · max 512 KB · max 5.2 s</span><input id="soundFile" type="file" accept="audio/mpeg,audio/ogg,.mp3,.ogg"></label>
                    <div class="two">
                      <label class="field" for="soundVolume">VOLUME <span>0–100 %</span><input id="soundVolume" type="number" min="0" max="100" step="1" value="100"></label>
                      <label class="field" for="soundEmoji">EMOJI <span>optional · one emoji</span><input id="soundEmoji" type="text" maxlength="8" autocomplete="off" spellcheck="false" placeholder="🔊"></label>
                    </div>
                    <div class="embed-actions"><button data-act="addSound" type="button">add sound</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="soundFileNote">Pick an mp3 or ogg file up to 512 KB.</span>
                    </div>
                    <div class="group-head"><span>send sound</span></div>
                    <div class="two">
                      <label class="field" for="soundSendChannel">VOICE CHANNEL ID <span>empty = target channel</span><input id="soundSendChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="soundSendId">SOUND ID <span>15–22 digits</span><input id="soundSendId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="field" for="soundSendGuild">SOURCE SERVER ID <span>optional · for sounds from another server</span><input id="soundSendGuild" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions"><button data-act="sendSound" type="button">send sound</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="soundSendNote">Send a sound to a voice channel where you are connected.</span>
                    </div>
                    <div class="group-head"><span>edit sound</span></div>
                    <div class="two">
                      <label class="field" for="soundEditId">SOUND ID <span>15–22 digits</span><input id="soundEditId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="soundEditName">NEW NAME <span>2–32 chars · empty = keep</span><input id="soundEditName" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="Air horn"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="soundEditVolume">NEW VOLUME <span>0–1 · empty = keep</span><input id="soundEditVolume" type="number" min="0" max="1" step="0.05" placeholder="1"></label>
                      <label class="field" for="soundEditEmoji">NEW EMOJI <span>optional · emoji or ID · "none" clears</span><input id="soundEditEmoji" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="🔊"></label>
                    </div>
                    <label class="field" for="soundEditReason">REASON <span>optional · audit log · max 512 chars</span><input id="soundEditReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="Fix the name"></label>
                    <div class="embed-actions">
                      <button data-act="loadSound" type="button">load sound</button>
                      <button data-act="saveSound" type="button">save sound</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="soundEditNote">Load a sound first, then save. Empty fields stay the same.</span>
                    </div>
                    <div class="group-head"><span>default sounds</span></div>
                    <div class="pin-list soundboard-list" id="defaultSoundList" role="group" aria-label="Default soundboard sounds" hidden></div>
                    <p class="api-note" id="soundboardHelp">Lists the server soundboard sounds. copy copies the sound ID; delete removes one after a second press. add sound uploads a small mp3 or ogg file as a data URI. send sound plays a sound in a voice channel where you are connected. load sound fills the edit fields; save sound changes the name, volume or emoji. default sounds lists the built-in Discord sounds. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="welcomeBox" data-token-only>
                  <summary><span>WELCOME</span><small id="welcomeHint">optional · welcome screen text and channels</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions"><button data-act="loadWelcome" type="button">load welcome</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="welcomeNote">Load the server welcome screen with a saved token.</span>
                    </div>
                    <label class="field" for="welcomeDesc">DESCRIPTION <span>0–140 chars</span><textarea id="welcomeDesc" rows="2" maxlength="140" spellcheck="false" placeholder="Welcome to the server"></textarea></label>
                    <label class="field" for="welcomeChannels">CHANNELS <span>one per line · channelId | text | emoji · up to 5</span><textarea id="welcomeChannels" rows="3" spellcheck="false" placeholder="123456789012345678 | Read the rules | 📜"></textarea></label>
                    <label class="switch"><input id="welcomeEnabled" type="checkbox"><i></i><span><b>enabled</b><small>Only sent when you flip it. Discord does not say if it is on now.</small></span></label>
                    <div class="embed-actions"><button data-act="saveWelcome" type="button">save welcome</button></div>
                    <p class="api-note" id="welcomeHelp">Loads and saves the server welcome screen: description, enabled switch and up to 5 channels. Each channel line is channel ID, text and emoji, separated by |. Needs Manage Server. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="serverBox" data-token-only>
                  <summary><span>SERVER</span><small id="serverHint">optional · server info and settings</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions">
                      <button data-act="loadServer" type="button">load server</button>
                      <button data-act="loadPreview" type="button">load preview</button>
                      <button data-act="loadVanity" type="button">load vanity</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="serverNote">Load the server info with a saved token.</span>
                    </div>
                    <div class="pin-list server-list" id="serverList" role="group" aria-label="Server info" hidden></div>
                    <div class="pin-list server-list" id="serverPreviewList" role="group" aria-label="Server preview" hidden></div>
                    <div class="pin-row server-row" id="vanityRow" hidden>
                      <div class="pin-main server-main"><b id="vanityCode"></b><span id="vanityMeta"></span></div>
                      <div class="recent-actions"><button data-act="copyVanity" type="button">copy</button></div>
                    </div>
                    <div class="group-head"><span>edit settings</span></div>
                    <label class="field" for="serverName">SERVER NAME <span>2–100 chars</span><input id="serverName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="My server"></label>
                    <label class="field" for="serverDesc">DESCRIPTION <span>0–120 chars</span><textarea id="serverDesc" rows="2" maxlength="120" spellcheck="false" placeholder="What is the server about?"></textarea></label>
                    <div class="two">
                      <label class="field" for="serverVerification">VERIFICATION<select id="serverVerification" aria-label="Verification level">
                        <option value="0">none</option>
                        <option value="1">low</option>
                        <option value="2">medium</option>
                        <option value="3">high</option>
                        <option value="4">very high</option>
                      </select></label>
                      <label class="field" for="serverNotifications">NOTIFICATIONS<select id="serverNotifications" aria-label="Default notifications">
                        <option value="0">all messages</option>
                        <option value="1">only mentions</option>
                      </select></label>
                    </div>
                    <div class="two">
                      <label class="field" for="serverFilter">CONTENT FILTER<select id="serverFilter" aria-label="Content filter">
                        <option value="0">disabled</option>
                        <option value="1">members without roles</option>
                        <option value="2">all members</option>
                      </select></label>
                      <label class="field" for="serverAfkTimeout">AFK TIMEOUT<select id="serverAfkTimeout" aria-label="AFK timeout">
                        <option value="60">1 min</option>
                        <option value="300">5 min</option>
                        <option value="900">15 min</option>
                        <option value="1800">30 min</option>
                        <option value="3600">1 hour</option>
                      </select></label>
                    </div>
                    <div class="two">
                      <label class="field" for="serverAfkChannel">AFK CHANNEL ID <span>optional · none clears</span><input id="serverAfkChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="serverSystemChannel">SYSTEM CHANNEL ID <span>optional · none clears</span><input id="serverSystemChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="serverRulesChannel">RULES CHANNEL ID <span>optional · none clears</span><input id="serverRulesChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="serverUpdatesChannel">PUBLIC UPDATES CHANNEL ID <span>optional · none clears</span><input id="serverUpdatesChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="serverSafetyChannel">SAFETY ALERTS CHANNEL ID <span>optional · none clears</span><input id="serverSafetyChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="serverReason">REASON <span>optional · max 512 chars</span><input id="serverReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    </div>
                    <label class="switch"><input id="serverBoostBar" type="checkbox"><i></i><span><b>boost bar</b><small>Show the boost progress bar.</small></span></label>
                    <div class="embed-actions"><button data-act="saveServer" type="button">save server</button></div>
                    <div class="group-head"><span>incident actions</span></div>
                    <div class="two">
                      <label class="field" for="incidentInvites">INVITES OFF (MIN) <span>0–1440 · 0 clears</span><input id="incidentInvites" type="number" min="0" max="1440" step="1" value="0"></label>
                      <label class="field" for="incidentDms">DMS OFF (MIN) <span>0–1440 · 0 clears</span><input id="incidentDms" type="number" min="0" max="1440" step="1" value="0"></label>
                    </div>
                    <div class="embed-actions"><button data-act="applyIncidents" type="button">apply incidents</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="incidentNote">0 minutes clears that lock. Max 1440 minutes (24 h).</span>
                    </div>
                    <div class="group-head"><span>danger zone</span></div>
                    <div class="embed-actions"><button data-act="deleteServer" type="button">delete server</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="deleteServerNote">Delete this server after a second press. Only the owner can do this.</span>
                    </div>
                    <p class="api-note" id="serverHelp">Loads the server info and edits the name, description, verification level, notifications, content filter, AFK, system channels and boost bar. Load first, then save. load preview shows public counts; load vanity shows the vanity invite. incident actions turn invites or DMs off for a while. delete server removes the whole server after a second press; only the owner can do this. Needs Manage Server. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="widgetBox" data-token-only>
                  <summary><span>WIDGET</span><small id="widgetHint">optional · server widget and invite</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions">
                      <button data-act="loadWidget" type="button">load widget</button>
                      <button data-act="loadWidgetJson" type="button">load widget json</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="widgetNote">Load the widget settings with a saved token.</span>
                    </div>
                    <label class="switch"><input id="widgetEnabled" type="checkbox"><i></i><span><b>enabled</b><small>Show the server widget.</small></span></label>
                    <label class="field" for="widgetChannel">WIDGET CHANNEL ID <span>optional · none clears</span><input id="widgetChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions"><button data-act="saveWidget" type="button">save widget</button></div>
                    <div class="pin-list widget-list" id="widgetList" role="group" aria-label="Widget info" hidden></div>
                    <div class="group-head"><span>widget image</span></div>
                    <div class="two">
                      <label class="field" for="widgetStyle">STYLE<select id="widgetStyle" aria-label="Widget image style">
                        <option value="shield">shield</option>
                        <option value="banner1">banner1</option>
                        <option value="banner2">banner2</option>
                        <option value="banner3">banner3</option>
                        <option value="banner4">banner4</option>
                      </select></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="copyWidgetImage" type="button">copy image link</button>
                      <button data-act="showWidgetImage" type="button">show image</button>
                    </div>
                    <img class="widget-image" id="widgetImage" alt="Server widget image" hidden>
                    <div class="tag-row">
                      <span class="tag-note" id="widgetImageNote">Copy or show the public widget image link. No token needed.</span>
                    </div>
                    <p class="api-note" id="widgetHelp">Loads and saves the server widget settings: on or off and the invite channel. load widget json shows the public online count, voice channels and invite. copy image link copies the public widget image link; show image loads it here. Needs Manage Server. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="onboardingBox" data-token-only>
                  <summary><span>ONBOARDING</span><small id="onboardingHint">optional · new member onboarding</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions"><button data-act="loadOnboarding" type="button">load onboarding</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="onboardingNote">Load the server onboarding with a saved token.</span>
                    </div>
                    <div class="pin-list onboarding-list" id="onboardingList" role="group" aria-label="Onboarding prompts" hidden></div>
                    <div class="group-head"><span>edit onboarding</span></div>
                    <label class="switch"><input id="onboardingEnabled" type="checkbox"><i></i><span><b>enabled</b><small>Turn onboarding on.</small></span></label>
                    <div class="two">
                      <label class="field" for="onboardingMode">MODE<select id="onboardingMode" aria-label="Onboarding mode">
                        <option value="0">default</option>
                        <option value="1">advanced</option>
                      </select></label>
                      <label class="field" for="onboardingChannels">DEFAULT CHANNEL IDS <span>comma separated</span><input id="onboardingChannels" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="embed-actions"><button data-act="saveOnboarding" type="button">save onboarding</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="onboardingSaveNote">Load first. Save keeps the current prompts.</span>
                    </div>
                    <p class="api-note" id="onboardingHelp">Loads the server onboarding: on or off, mode, default channels and prompts. Save changes the switch, mode and default channels and keeps the prompts. Needs Manage Server and Manage Roles. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="integrationsBox" data-token-only>
                  <summary><span>INTEGRATIONS</span><small id="integrationsHint">optional · list or remove integrations</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions"><button data-act="loadIntegrations" type="button">load integrations</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="integrationsNote">Load the server integrations with a saved token.</span>
                    </div>
                    <div class="pin-list integration-list" id="integrationList" role="group" aria-label="Server integrations" hidden></div>
                    <label class="field" for="integrationReason">REASON <span>optional · max 512 chars</span><input id="integrationReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    <p class="api-note" id="integrationsHelp">Lists the server integrations (bots, Twitch, YouTube and more). copy copies the integration ID; delete removes one after a second press. Needs Manage Server. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="stageBox" data-token-only>
                  <summary><span>STAGE</span><small id="stageHint">optional · start or edit a stage</small></summary>
                  <div class="embed-body">
                    <div class="two">
                      <label class="field" for="stageChannel">CHANNEL ID <span>empty = target channel</span><input id="stageChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="stageTopic">TOPIC <span>1–120 chars</span><input id="stageTopic" type="text" maxlength="120" autocomplete="off" spellcheck="false" placeholder="Game night"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="stagePrivacy">PRIVACY<select id="stagePrivacy" aria-label="Stage privacy">
                        <option value="guild" selected>guild only</option>
                        <option value="public">public</option>
                      </select></label>
                      <label class="field" for="stageEvent">EVENT ID <span>optional · 15 to 22 digits</span><input id="stageEvent" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="field" for="stageReason">REASON <span>optional · max 512 chars</span><input id="stageReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    <label class="switch"><input id="stageNotify" type="checkbox"><i></i><span><b>send start notification</b><small>Ping @everyone when the stage starts.</small></span></label>
                    <div class="embed-actions">
                      <button data-act="getStage" type="button">get stage</button>
                      <button data-act="startStage" type="button">start stage</button>
                      <button data-act="updateStage" type="button">update stage</button>
                      <button data-act="endStage" type="button">end stage</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="stageNote">Load the stage or start one with a saved token.</span>
                    </div>
                    <div class="pin-list stage-list" id="stageList" role="group" aria-label="Stage instance" hidden></div>
                    <p class="api-note" id="stageHelp">Gets, starts, updates or ends a stage instance in a stage channel. start needs a topic; update changes the topic or privacy; end needs a second press. Needs to be a stage moderator. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="voiceBox" data-token-only>
                  <summary><span>VOICE</span><small id="voiceHint">optional · voice regions and channel status</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions">
                      <button data-act="loadRegions" type="button">load regions</button>
                      <button data-act="loadAllRegions" type="button">all regions</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="voiceNote">Load the server voice regions with a saved token.</span>
                    </div>
                    <div class="pin-list region-list" id="regionList" role="group" aria-label="Voice regions" hidden></div>
                    <div class="group-head"><span>voice channel status</span></div>
                    <div class="two">
                      <label class="field" for="voiceChannel">CHANNEL ID <span>empty = target channel</span><input id="voiceChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="voiceStatus">STATUS <span>max 500 chars</span><input id="voiceStatus" type="text" maxlength="500" autocomplete="off" spellcheck="false" placeholder="Playing games"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="setVoiceStatus" type="button">set status</button>
                      <button data-act="clearVoiceStatus" type="button">clear status</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="voiceStatusNote">Set a short status on a voice channel. Empty clears it.</span>
                    </div>
                    <div class="group-head"><span>voice state</span></div>
                    <div class="two">
                      <label class="field" for="voiceStateUser">USER ID <span>empty = me</span><input id="voiceStateUser" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="voiceStateChannel">MOVE TO CHANNEL ID <span>optional · 15–22 digits</span><input id="voiceStateChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="loadVoiceState" type="button">load state</button>
                      <button data-act="suppressVoice" type="button">suppress</button>
                      <button data-act="unsuppressVoice" type="button">unsuppress</button>
                      <button data-act="requestToSpeak" type="button">request to speak</button>
                      <button data-act="clearSpeakRequest" type="button">clear request</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="voiceStateNote">Load a voice state, then change it. Empty user ID means you.</span>
                    </div>
                    <div class="pin-list voice-state-list" id="voiceStateList" role="group" aria-label="Voice state" hidden></div>
                    <p class="api-note" id="voiceHelp">Lists the server voice regions. all regions lists every voice region for the account. set status sets the status on a voice channel (max 500 chars); clear status removes it. load state reads a voice state; suppress, unsuppress, request to speak and clear request change it. Empty user ID means you. Needs Set Voice Channel Status and Manage Channels if you are not in the channel. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="emojiManageBox" data-token-only>
                  <summary><span>EMOJIS</span><small id="emHint">optional · list, add, get, edit or delete server emojis</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions"><button data-act="loadEmojiManager" type="button">load emojis</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="emNote">Load the server emojis with a saved token.</span>
                    </div>
                    <div class="pin-list emoji-list" id="emList" role="group" aria-label="Server emojis" hidden></div>
                    <div class="group-head"><span>add emoji</span></div>
                    <label class="field" for="emName">EMOJI NAME <span>2–32 letters, numbers or _</span><input id="emName" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="party_blob"></label>
                    <label class="field" for="emFile">IMAGE FILE <span>png, jpg, gif or webp · max 256 KB</span><input id="emFile" type="file" accept="image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.gif,.webp"></label>
                    <label class="field" for="emRoles">ROLES <span>optional · role IDs, comma separated</span><input id="emRoles" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <label class="field" for="emReason">REASON <span>optional · max 512 chars</span><input id="emReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    <div class="embed-actions"><button data-act="createEmoji" type="button">create emoji</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="emFileNote">Pick a PNG, JPG, GIF or WebP file up to 256 KB.</span>
                    </div>
                    <div class="group-head"><span>edit or delete emoji</span></div>
                    <div class="two">
                      <label class="field" for="emId">EMOJI ID <span>15 to 22 digits</span><input id="emId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="emEditName">NEW NAME <span>optional · 2–32 chars</span><input id="emEditName" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="new_name"></label>
                    </div>
                    <label class="field" for="emEditRoles">NEW ROLES <span>optional · empty clears roles</span><input id="emEditRoles" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions">
                      <button data-act="saveEmoji" type="button">save emoji</button>
                      <button data-act="getEmoji" type="button">get emoji</button>
                      <button data-act="deleteEmoji" type="button">delete emoji</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="emEditNote">Press edit on a row or add an emoji ID.</span>
                    </div>
                    <p class="api-note" id="emHelp">Lists server emojis with copy markup, edit and a two-step delete. get emoji reads one emoji by ID and fills the edit fields. create emoji uploads a small image as a data URI with optional role IDs. Needs Manage Expressions. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="stickerBox" data-token-only>
                  <summary><span>STICKERS</span><small id="stkHint">optional · list, add, edit or delete server stickers</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions">
                      <button data-act="loadStickerManager" type="button">load stickers</button>
                      <button data-act="loadStickerPacks" type="button">load packs</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="stkNote">Load the server stickers with a saved token.</span>
                    </div>
                    <div class="pin-list sticker-list" id="stkList" role="group" aria-label="Server stickers" hidden></div>
                    <div class="group-head"><span>add sticker</span></div>
                    <div class="two">
                      <label class="field" for="stkName">STICKER NAME <span>2–30 chars</span><input id="stkName" type="text" maxlength="30" autocomplete="off" spellcheck="false" placeholder="Wave"></label>
                      <label class="field" for="stkTags">TAGS <span>max 200 chars</span><input id="stkTags" type="text" maxlength="200" autocomplete="off" spellcheck="false" placeholder="wave hello"></label>
                    </div>
                    <label class="field" for="stkDesc">DESCRIPTION <span>optional · 2–100 chars</span><input id="stkDesc" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="A waving hand"></label>
                    <label class="field" for="stkFile">STICKER FILE <span>png, apng, gif or lottie json · max 512 KB</span><input id="stkFile" type="file" accept="image/png,image/apng,image/gif,application/json,.png,.apng,.gif,.json"></label>
                    <label class="field" for="stkReason">REASON <span>optional · max 512 chars</span><input id="stkReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    <div class="embed-actions"><button data-act="createSticker" type="button">create sticker</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="stkFileNote">Pick a PNG, APNG, GIF or Lottie JSON file up to 512 KB.</span>
                    </div>
                    <div class="group-head"><span>edit or delete sticker</span></div>
                    <div class="two">
                      <label class="field" for="stkId">STICKER ID <span>15 to 22 digits</span><input id="stkId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="stkEditName">NEW NAME <span>optional · 2–30 chars</span><input id="stkEditName" type="text" maxlength="30" autocomplete="off" spellcheck="false" placeholder="New name"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="stkEditTags">NEW TAGS <span>optional · max 200 chars</span><input id="stkEditTags" type="text" maxlength="200" autocomplete="off" spellcheck="false" placeholder="new tags"></label>
                      <label class="field" for="stkEditDesc">NEW DESCRIPTION <span>optional · 2–100 chars</span><input id="stkEditDesc" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="New text"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="saveSticker" type="button">save sticker</button>
                      <button data-act="deleteSticker" type="button">delete sticker</button>
                      <button data-act="getSticker" type="button">get sticker</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="stkEditNote">Press edit on a row or add a sticker ID.</span>
                    </div>
                    <div class="group-head"><span>sticker packs</span></div>
                    <div class="two">
                      <label class="field" for="stkPackId">PACK ID <span>15 to 22 digits</span><input id="stkPackId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <div class="embed-actions"><button data-act="getStickerPack" type="button">get pack</button></div>
                    </div>
                    <div class="pin-list sticker-pack-list" id="stkPackList" role="group" aria-label="Sticker packs" hidden></div>
                    <p class="api-note" id="stkHelp">Lists server stickers with copy, edit and a two-step delete. create sticker uploads a PNG, APNG, GIF or Lottie JSON file up to 512 KB. load packs lists the public sticker packs; get sticker and get pack look up one by ID. Needs Manage Expressions. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="templateBox" data-token-only>
                  <summary><span>TEMPLATES</span><small id="tplHint">optional · server templates</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions"><button data-act="loadTemplates" type="button">load templates</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="tplNote">Load the server templates with a saved token.</span>
                    </div>
                    <div class="pin-list template-list" id="tplList" role="group" aria-label="Server templates" hidden></div>
                    <div class="group-head"><span>create template</span></div>
                    <div class="two">
                      <label class="field" for="tplName">TEMPLATE NAME <span>1–100 chars</span><input id="tplName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="My server"></label>
                      <label class="field" for="tplDesc">DESCRIPTION <span>optional · max 120 chars</span><input id="tplDesc" type="text" maxlength="120" autocomplete="off" spellcheck="false" placeholder="What is inside"></label>
                    </div>
                    <div class="embed-actions"><button data-act="createTemplate" type="button">create template</button></div>
                    <div class="group-head"><span>edit, sync or delete template</span></div>
                    <div class="two">
                      <label class="field" for="tplCode">TEMPLATE CODE <span>2–64 letters, numbers, _ or -</span><input id="tplCode" type="text" maxlength="64" autocomplete="off" spellcheck="false" placeholder="abc123"></label>
                      <label class="field" for="tplEditName">NEW NAME <span>optional · 1–100 chars</span><input id="tplEditName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="New name"></label>
                    </div>
                    <label class="field" for="tplEditDesc">NEW DESCRIPTION <span>optional · max 120 chars</span><input id="tplEditDesc" type="text" maxlength="120" autocomplete="off" spellcheck="false" placeholder="New text"></label>
                    <div class="embed-actions">
                      <button data-act="saveGuildTemplate" type="button">save template</button>
                      <button data-act="syncTemplate" type="button">sync template</button>
                      <button data-act="deleteGuildTemplate" type="button">delete template</button>
                      <button data-act="getTemplate" type="button">get template</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="tplEditNote">Press edit on a row or add a template code.</span>
                    </div>
                    <p class="api-note" id="tplHelp">Lists server templates with copy code, copy link, edit, sync and a two-step delete. create template saves the server layout with a name and description. get template reads a template by code. Needs Manage Server. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="userBox" data-token-only>
                  <summary><span>USER</span><small id="userHint">optional · my servers, DMs, typing and my member</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions"><button data-act="loadMyGuilds" type="button">my servers</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="userGuildNote">Load the servers on this account with a saved token.</span>
                    </div>
                    <div class="pin-list user-guild-list" id="userGuildList" role="group" aria-label="My servers" hidden></div>
                    <div class="group-head"><span>create DM</span></div>
                    <div class="two">
                      <label class="field" for="dmUserId">USER ID <span>15 to 22 digits</span><input id="dmUserId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <div class="embed-actions"><button data-act="createDm" type="button">create DM</button></div>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="dmNote">Open a DM channel with a user ID.</span>
                    </div>
                    <div class="pin-list dm-list" id="dmList" role="group" aria-label="DM channel" hidden></div>
                    <div class="group-head"><span>my DMs</span></div>
                    <div class="embed-actions"><button data-act="loadDms" type="button">load my DMs</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="dmAllNote">List your DM and group DM channels with a saved token.</span>
                    </div>
                    <div class="pin-list dm-list" id="dmAllList" role="group" aria-label="My DMs" hidden></div>
                    <div class="group-head"><span>group DM</span></div>
                    <div class="two">
                      <label class="field" for="groupDmChannel">CHANNEL ID <span>empty = target channel</span><input id="groupDmChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="groupDmUser">USER ID <span>15 to 22 digits</span><input id="groupDmUser" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="groupDmToken">ACCESS TOKEN <span>for add · never saved</span><input id="groupDmToken" type="password" autocomplete="off" spellcheck="false" placeholder="user access token"></label>
                      <label class="field" for="groupDmNick">NICK <span>optional · max 100 chars</span><input id="groupDmNick" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Nickname"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="addGroupDm" type="button">add recipient</button>
                      <button data-act="removeGroupDm" type="button">remove recipient</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="groupDmNote">Add or remove a user in a group DM. Empty channel ID uses the target channel.</span>
                    </div>
                    <div class="group-head"><span>create group DM</span></div>
                    <label class="field" for="groupDmTokens">ACCESS TOKENS <span>one per line · 1–9 · never saved</span><textarea id="groupDmTokens" rows="2" autocomplete="off" spellcheck="false" placeholder="user access token per line"></textarea></label>
                    <label class="field" for="groupDmNicks">NICKS <span>optional · USER ID: NICK per line</span><textarea id="groupDmNicks" rows="2" autocomplete="off" spellcheck="false" placeholder="123456789012345678: pal"></textarea></label>
                    <div class="embed-actions"><button data-act="createGroupDm" type="button">create group DM</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="createGroupDmNote">Create a group DM with access tokens that have the gdm.join scope.</span>
                    </div>
                    <div class="group-head"><span>typing and user lookup</span></div>
                    <div class="two">
                      <label class="field" for="typingChannel">CHANNEL ID <span>empty = target channel</span><input id="typingChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <div class="embed-actions"><button data-act="sendTyping" type="button">send typing</button></div>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="typingNote">Post a typing indicator in the target channel.</span>
                    </div>
                    <div class="two">
                      <label class="field" for="userLookupId">USER ID <span>15 to 22 digits</span><input id="userLookupId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <div class="embed-actions"><button data-act="getUser" type="button">get user</button></div>
                    </div>
                    <div class="pin-list user-lookup-list" id="userLookupList" role="group" aria-label="User info" hidden></div>
                    <div class="tag-row">
                      <span class="tag-note" id="userLookupNote">Load a user profile by ID.</span>
                    </div>
                    <div class="group-head"><span>connections</span></div>
                    <div class="embed-actions"><button data-act="loadConnections" type="button">load connections</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="connectionsNote">List the connected accounts on this account with a saved token.</span>
                    </div>
                    <div class="pin-list connection-list" id="connectionList" role="group" aria-label="Connections" hidden></div>
                    <div class="group-head"><span>my member profile</span></div>
                    <div class="embed-actions"><button data-act="loadMyMember" type="button">load my member</button></div>
                    <div class="two">
                      <label class="field" for="myMemberNick">NICK <span>optional · max 32 chars</span><input id="myMemberNick" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="My nick"></label>
                      <label class="field" for="myMemberBio">BIO <span>optional · max 190 chars</span><input id="myMemberBio" type="text" maxlength="190" autocomplete="off" spellcheck="false" placeholder="About me"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="myMemberAvatar">AVATAR <span>optional · png, jpg or gif · max 10 MB</span><input id="myMemberAvatar" type="file" accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"></label>
                      <label class="field" for="myMemberBanner">BANNER <span>optional · png, jpg or gif · max 10 MB</span><input id="myMemberBanner" type="file" accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"></label>
                    </div>
                    <label class="field" for="myMemberReason">REASON <span>optional · max 512 chars</span><input id="myMemberReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    <div class="embed-actions"><button data-act="saveMyMember" type="button">save my member</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="myMemberNote">Load your member profile first, then save.</span>
                    </div>
                    <p class="api-note" id="userHelp">my servers lists the servers on this account with copy and a two-step leave. create DM opens a DM channel and can use it as the target channel. load my DMs lists your DM and group DM channels with copy and use. add recipient and remove recipient change one group DM; create group DM opens a new group DM with 1 to 9 access tokens and optional nicks. send typing posts a typing indicator. get user reads a public user profile. load connections lists the connected accounts on this account. load my member and save my member edit your nick, bio, avatar and banner in the server. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="profileBox" data-token-only>
                  <summary><span>PROFILE</span><small id="profileHint">optional · my account name, avatar and banner</small></summary>
                  <div class="embed-body">
                    <div class="embed-actions"><button data-act="loadProfile" type="button">load profile</button></div>
                    <div class="pin-list profile-list" id="profileList" role="group" aria-label="My profile" hidden></div>
                    <div class="two">
                      <label class="field" for="profileUsername">USERNAME <span>2–32 chars · change needs a second press</span><input id="profileUsername" type="text" maxlength="32" autocomplete="off" spellcheck="false" placeholder="my name"></label>
                      <label class="field" for="profileAvatar">AVATAR <span>optional · png, jpg or gif · max 10 MB</span><input id="profileAvatar" type="file" accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"></label>
                    </div>
                    <label class="field" for="profileBanner">BANNER <span>optional · png, jpg or gif · max 10 MB</span><input id="profileBanner" type="file" accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"></label>
                    <div class="embed-actions"><button data-act="saveProfile" type="button">save profile</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="profileNote">Load your profile first, then save.</span>
                    </div>
                    <p class="api-note" id="profileHelp">load profile reads the account behind the token: name, ID, created date, avatar and banner. save profile changes the username, avatar or banner. A username change asks for a second press. Needs a user token. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="pollsBox" data-token-only>
                  <summary><span>POLLS</span><small id="pollsHint">optional · read voters or end a poll</small></summary>
                  <div class="embed-body">
                    <div class="two">
                      <label class="field" for="pollMessageId">MESSAGE ID <span>the message with the poll</span><input id="pollMessageId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="pollAnswerId">ANSWER ID <span>1–10</span><input id="pollAnswerId" type="number" min="1" max="10" step="1" value="1"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="pollVoterLimit">LIMIT <span>1–100</span><input id="pollVoterLimit" type="number" min="1" max="100" step="1" value="25"></label>
                      <label class="field" for="pollVoterAfter">AFTER USER ID <span>optional · next page</span><input id="pollVoterAfter" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <div class="embed-actions">
                      <button data-act="loadPollVoters" type="button">load voters</button>
                      <button data-act="endPoll" type="button">end poll</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="pollsNote">Load the voters of one poll answer, or end the poll.</span>
                    </div>
                    <div class="pin-list poll-voter-list" id="pollVoterList" role="group" aria-label="Poll voters" hidden></div>
                    <div class="pin-list poll-result-list" id="pollResultList" role="group" aria-label="Poll results" hidden></div>
                    <p class="api-note" id="pollsHelp">load voters lists the users who picked one answer (answer ID 1 to 10, limit 1 to 100, after for the next page). end poll closes the poll now and asks for a second press. Needs a token that can read the channel and Send Messages. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="inviteBox" data-token-only>
                  <summary><span>INVITE</span><small id="inviteHint">optional · create or list channel invites</small></summary>
                  <div class="embed-body">
                    <div class="two">
                      <label class="field" for="inviteMaxAge">MAX AGE<select id="inviteMaxAge" aria-label="Invite max age">
                        <option value="3600">1 hour</option>
                        <option value="86400" selected>1 day</option>
                        <option value="604800">7 days</option>
                        <option value="0">never</option>
                      </select></label>
                      <label class="field" for="inviteMaxUses">MAX USES <span>0 = no limit</span><input id="inviteMaxUses" type="number" min="0" max="100" step="1" value="0"></label>
                    </div>
                    <div class="two">
                      <label class="switch"><input id="inviteTemporary" type="checkbox"><i></i><span><b>temporary</b><small>Only grants temporary membership.</small></span></label>
                      <label class="switch"><input id="inviteUnique" type="checkbox"><i></i><span><b>unique</b><small>Always makes a new invite code.</small></span></label>
                    </div>
                    <label class="field" for="inviteRoleIds">ROLE IDS <span>optional · comma separated · roles on join</span><input id="inviteRoleIds" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678, 223456789012345678"></label>
                    <label class="field" for="inviteTargetUsers">TARGET USER IDS <span>optional · comma separated · only these users</span><input id="inviteTargetUsers" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions"><button data-act="createInvite" type="button">create invite</button></div>
                    <div class="pin-row invite-row" id="inviteResult" hidden>
                      <div class="pin-main invite-main"><b id="inviteLink"></b><span id="inviteMeta"></span></div>
                      <div class="recent-actions"><button data-act="copyInvite" type="button">copy</button></div>
                    </div>
                    <div class="tag-row">
                      <button data-act="loadInvites" type="button">load invites</button>
                      <span class="tag-note" id="inviteNote">Load the channel invites with a saved token.</span>
                    </div>
                    <div class="pin-list invite-list" id="inviteList" role="group" aria-label="Channel invites" hidden></div>
                    <div class="group-head"><span>server invites</span></div>
                    <div class="tag-row">
                      <button data-act="loadGuildInvites" type="button">load server invites</button>
                      <span class="tag-note" id="guildInviteNote">List every invite in the server with a saved token.</span>
                    </div>
                    <div class="pin-list invite-list" id="guildInviteList" role="group" aria-label="Server invites" hidden></div>
                    <div class="group-head"><span>check invite</span></div>
                    <label class="field" for="inviteCheckCode">INVITE CODE OR LINK <span>works without a token</span><input id="inviteCheckCode" type="text" autocomplete="off" spellcheck="false" placeholder="discord.gg/abc123"></label>
                    <div class="embed-actions"><button data-act="checkInvite" type="button">check invite</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="inviteCheckNote">Paste an invite code or link.</span>
                    </div>
                    <div class="pin-list invite-list" id="inviteCheckList" role="group" aria-label="Invite check" hidden></div>
                    <div class="group-head"><span>invite target users</span></div>
                    <div class="two">
                      <label class="field" for="inviteTargetCode">INVITE CODE OR LINK <span>the invite to edit</span><input id="inviteTargetCode" type="text" autocomplete="off" spellcheck="false" placeholder="discord.gg/abc123"></label>
                      <label class="field" for="inviteTargetUser">USER ID <span>15–22 digits</span><input id="inviteTargetUser" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="field" for="inviteTargetBulk">BULK USER IDS <span>optional · comma separated · max 1000</span><input id="inviteTargetBulk" type="text" autocomplete="off" spellcheck="false" placeholder="123456789012345678, 223456789012345678"></label>
                    <div class="embed-actions">
                      <button data-act="loadInviteTargets" type="button">load targets</button>
                      <button data-act="addInviteTarget" type="button">add user</button>
                      <button data-act="removeInviteTarget" type="button">remove user</button>
                      <button data-act="bulkAddInviteTargets" type="button">bulk add</button>
                      <button data-act="bulkRemoveInviteTargets" type="button">bulk remove</button>
                      <button data-act="inviteTargetJob" type="button">job status</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="inviteTargetNote">Load the target users of an invite. Add or remove one user, or many at once.</span>
                    </div>
                    <div class="pin-list invite-list" id="inviteTargetList" role="group" aria-label="Invite target users" hidden></div>
                    <p class="api-note" id="inviteHelp">Create a channel invite or list the existing invites. role IDs are given on join; target user IDs limit who can accept. load server invites lists every invite in the server. check invite reads one code or link with member counts. load targets lists the users who can accept one invite; add user, remove user, bulk add and bulk remove change that list; job status shows the bulk job. copy puts the link on the clipboard; revoke deletes it. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="webhooksBox" data-token-only>
                  <summary><span>WEBHOOKS</span><small id="webhooksHint">optional · create, list or edit webhooks</small></summary>
                  <div class="embed-body">
                    <label class="field" for="webhookNewName">WEBHOOK NAME <span>1–80 chars</span><input id="webhookNewName" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="My webhook"></label>
                    <div class="embed-actions">
                      <button data-act="createWebhook" type="button">create webhook</button>
                      <button data-act="loadWebhooks" type="button">load webhooks</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="webhooksNote">Load the channel webhooks with a saved token.</span>
                    </div>
                    <div class="pin-list webhook-list" id="webhookList" role="group" aria-label="Channel webhooks" hidden></div>
                    <div class="group-head"><span>edit webhook</span></div>
                    <div class="two">
                      <label class="field" for="webhookEditId">WEBHOOK ID <span>15 to 22 digits</span><input id="webhookEditId" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                      <label class="field" for="webhookEditName">NEW NAME <span>1–80 chars · empty = keep</span><input id="webhookEditName" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="My webhook"></label>
                    </div>
                    <div class="two">
                      <label class="field" for="webhookEditAvatar">NEW AVATAR <span>optional · png, jpg or gif · max 10 MB</span><input id="webhookEditAvatar" type="file" accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"></label>
                      <label class="field" for="webhookEditChannel">MOVE TO CHANNEL ID <span>optional · 15–22 digits</span><input id="webhookEditChannel" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    </div>
                    <label class="field" for="webhookEditReason">REASON <span>optional · max 512 chars</span><input id="webhookEditReason" type="text" maxlength="512" autocomplete="off" spellcheck="false" placeholder="why"></label>
                    <div class="embed-actions">
                      <button data-act="loadWebhook" type="button">load webhook</button>
                      <button data-act="saveWebhook" type="button">save webhook</button>
                      <button data-act="clearWebhookAvatar" type="button">clear avatar</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="webhookEditNote">Press edit on a webhook or load one by ID. Empty fields stay the same.</span>
                    </div>
                    <div class="group-head"><span>server webhooks</span></div>
                    <div class="embed-actions"><button data-act="loadGuildWebhooks" type="button">load server webhooks</button></div>
                    <div class="tag-row">
                      <span class="tag-note" id="guildWebhookNote">List every webhook in the server with a saved token.</span>
                    </div>
                    <div class="pin-list webhook-list" id="guildWebhookList" role="group" aria-label="Server webhooks" hidden></div>
                    <p class="api-note" id="webhooksHelp">Creates or lists the webhooks in the target channel. load server webhooks lists every webhook in the server. edit loads one webhook and saves a new name, avatar, channel or reason. use fills the webhook URL and turns on webhook mode; delete removes the webhook after a second press. Needs Manage Webhooks. Token mode only.</p>
                  </div>
                </details>
                <details class="embed-box forward-box" id="threadToolBox" data-token-only>
                  <summary><span>THREADS</span><small id="threadToolHint">optional · start or pick a thread</small></summary>
                  <div class="embed-body">
                    <label class="field" for="threadFromMessage">MESSAGE ID <span>15 to 22 digits</span><input id="threadFromMessage" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <label class="field" for="threadFromName">THREAD NAME <span>1–100 chars</span><input id="threadFromName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Thread title"></label>
                    <label class="field" for="threadFromArchive">ARCHIVE AFTER<select id="threadFromArchive" aria-label="Thread archive time">
                      <option value="">server default</option>
                      <option value="60">1 hour</option>
                      <option value="1440">1 day</option>
                      <option value="4320">3 days</option>
                      <option value="10080">7 days</option>
                    </select></label>
                    <div class="embed-actions">
                      <button data-act="startThreadFromMessage" type="button">start thread</button>
                      <button data-act="startEmptyThread" type="button">start empty thread</button>
                    </div>
                    <div class="tag-row">
                      <button data-act="loadThreads" type="button">load threads</button>
                      <span class="tag-note" id="threadListNote">Load the active threads with a saved token.</span>
                    </div>
                    <div class="pin-list thread-list" id="threadList" role="group" aria-label="Active threads" hidden></div>
                    <div class="tag-row">
                      <button data-act="loadArchivedThreads" type="button">load archived</button>
                      <span class="tag-note" id="archivedNote">Load the archived threads with a saved token.</span>
                    </div>
                    <div class="pin-list thread-list" id="archivedList" role="group" aria-label="Archived threads" hidden></div>
                    <div class="tag-row">
                      <button data-act="loadPrivateArchivedThreads" type="button">load private archived</button>
                      <span class="tag-note" id="privateArchivedNote">Load your private archived threads with a saved token.</span>
                    </div>
                    <div class="pin-list thread-list" id="privateArchivedList" role="group" aria-label="Private archived threads" hidden></div>
                    <div class="group-head"><span>edit thread</span></div>
                    <label class="field" for="threadEditName">THREAD NAME <span>1–100 chars</span><input id="threadEditName" type="text" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Thread title"></label>
                    <div class="two">
                      <label class="field" for="threadEditArchive">ARCHIVE AFTER<select id="threadEditArchive" aria-label="Edit thread archive time">
                        <option value="">keep current</option>
                        <option value="60">1 hour</option>
                        <option value="1440">1 day</option>
                        <option value="4320">3 days</option>
                        <option value="10080">7 days</option>
                      </select></label>
                      <label class="field" for="threadEditSlow">SLOWMODE (S) <span>0–21600</span><input id="threadEditSlow" type="number" min="0" max="21600" step="1" value="0"></label>
                    </div>
                    <label class="switch"><input id="threadEditLocked" type="checkbox"><i></i><span><b>locked</b><small>Only people with Manage Threads can unarchive a locked thread.</small></span></label>
                    <div class="embed-actions">
                      <button data-act="loadThreadInfo" type="button">load thread</button>
                      <button data-act="saveThreadInfo" type="button">save thread</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="threadEditHint">optional · rename, lock or set slowmode</span>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="threadEditNote">Load the target thread to edit it.</span>
                    </div>
                    <div class="group-head"><span>thread members</span></div>
                    <label class="field" for="threadMemberUser">USER ID <span>15 to 22 digits</span><input id="threadMemberUser" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="123456789012345678"></label>
                    <div class="embed-actions">
                      <button data-act="loadThreadMembers" type="button">load members</button>
                      <button data-act="loadThreadMember" type="button">load member</button>
                      <button data-act="addThreadMember" type="button">add member</button>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="threadMembersHint">optional · list, add, load or remove thread members</span>
                    </div>
                    <div class="tag-row">
                      <span class="tag-note" id="threadMembersNote">Load the thread members with a saved token.</span>
                    </div>
                    <div class="pin-list thread-list" id="threadMemberList" role="group" aria-label="Thread members" hidden></div>
                    <p class="api-note" id="threadToolHelp">Starts a thread on a message, or lists the active server threads. start empty thread makes a public thread; use sets a thread as the target channel; join adds you to it; leave removes you. archive closes an active thread; load archived lists closed threads; unarchive opens one again. load private archived lists your private closed threads. edit thread changes the name, lock, archive time or slowmode; load members lists who is in the thread, load member reads one user, add member adds one user and remove removes one. Token mode only.</p>
                  </div>
                </details>
                <p class="api-note" id="apiNote">The token stays in this browser and is never logged. Tampermonkey keeps it in its own storage, away from the page. Dry run makes no API call.</p>
              </section>
            </section>
            <section class="pane" data-pane="timing" id="pane-timing" role="tabpanel" aria-labelledby="tab-timing" hidden>
              <div class="field-group">
                <div class="group-head"><span>pace</span></div>
                <div class="two">
                  <label class="field" for="legitDelay">LEGIT DELAY (S)<input id="legitDelay" type="number" min="1" max="3600" step="1"></label>
                  <label class="field" for="startDelay">START DELAY (S)<input id="startDelay" type="number" min="0" max="3600" step="5"></label>
                </div>
                <label class="field" for="jitter">LEGIT JITTER <span>±% of the delay · 0 = fixed</span><input id="jitter" type="number" min="0" max="50" step="1"></label>
                <div class="slowmode-match" id="slowmodeMatch" role="status" hidden>
                  <span id="slowmodeMatchText"></span>
                  <button data-act="matchSlowmode" type="button">match slowmode</button>
                </div>
              </div>
              <p class="mode-note" id="modeNote">Simple mode shows the main timing. Switch to Advanced for typing, breaks, limits and schedule.</p>
              <div class="field-group" data-advanced="1">
                <div class="group-head"><span>typing &amp; breaks</span></div>
                <div class="two">
                  <label class="field" for="typeMin">TYPE MIN (MS)<input id="typeMin" type="number" min="120" max="5000" step="10"></label>
                  <label class="field" for="typeMax">TYPE MAX (MS)<input id="typeMax" type="number" min="120" max="5000" step="10"></label>
                </div>
                <div class="two">
                  <label class="field" for="breakEvery">BREAK EVERY<input id="breakEvery" type="number" min="0" max="100" step="1"></label>
                  <label class="field" for="breakFor">BREAK (S)<input id="breakFor" type="number" min="0" max="3600" step="5"></label>
                </div>
              </div>
              <div class="field-group" data-advanced="1">
                <div class="group-head"><span>limits</span></div>
                <label class="field" for="failLimit">STOP AFTER <span>failed sends · 1–10</span><input id="failLimit" type="number" min="1" max="10" step="1"></label>
                <label class="field" for="autoPauseEvery">PAUSE AFTER <span>sends · 0 = off</span><input id="autoPauseEvery" type="number" min="0" max="500" step="1"></label>
                <label class="field" for="stopAfter">run time cap <span>minutes · 0 = off</span><input id="stopAfter" type="number" min="0" max="1440" step="1"></label>
              </div>
              <div class="field-group" data-advanced="1">
                <div class="group-head"><span>schedule</span></div>
                <label class="field" for="startAt">start at <span>HH:MM · empty = now</span><input id="startAt" type="time" step="60"></label>
                <div class="two">
                  <label class="field" for="windowFrom">send from <span>HH:MM</span><input id="windowFrom" type="time" step="60"></label>
                  <label class="field" for="windowTo">send until <span>HH:MM</span><input id="windowTo" type="time" step="60"></label>
                </div>
                <p class="window-note" id="windowNote">Sends all day. Set both times to hold a run outside the window.</p>
              </div>
              <div class="field-group" data-advanced="1">
                <div class="group-head"><span>reply, tts &amp; react</span></div>
                <label class="field" for="replyTo">REPLY TO MESSAGE ID <span>optional · 15 to 22 digits · one channel</span><input id="replyTo" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="message ID"></label>
                <label class="switch"><input id="tts" type="checkbox"><i></i><span><b>tts</b><small>Discord reads the message aloud. Needs the TTS permission.</small></span></label>
                <label class="field" for="reactWith">REACT WITH <span>emoji · optional · unicode or name:id</span><input id="reactWith" type="text" autocomplete="off" spellcheck="false" placeholder="🔥"></label>
              </div>
              <div class="field-group">
                <div class="group-head"><span>switches</span></div>
                <label class="field" for="deleteAfter">DELETE AFTER <span>seconds · 0 = off</span><input id="deleteAfter" type="number" min="0" max="3600" step="1"></label>
                <p class="window-note" id="deleteNote">Off. Each sent message stays in the channel.</p>
                <label class="switch"><input id="skipRepeats" type="checkbox"><i></i><span><b>skip repeats for 60 s</b><small>Do not send the same line to the same channel twice inside a minute. Live runs only.</small></span></label>
                <label class="switch"><input id="noPings" type="checkbox"><i></i><span><b>no pings</b><small>Do not ping users or roles. The mention text still shows.</small></span></label>
                <label class="switch"><input id="silent" type="checkbox"><i></i><span><b>silent send</b><small>No push notifications. The message still shows in the channel.</small></span></label>
                <label class="switch"><input id="crosspost" type="checkbox"><i></i><span><b>publish announcement</b><small>Crosspost each sent message in an announcement channel.</small></span></label>
                <label class="switch"><input id="pinMessage" type="checkbox"><i></i><span><b>pin message</b><small>Pin each sent message. Needs the Pin Messages permission.</small></span></label>
                <label class="switch"><input id="noEmbeds" type="checkbox"><i></i><span><b>no link previews</b><small>Links stay as text. Discord adds no embed card.</small></span></label>
                <label class="switch"><input id="typing" type="checkbox"><i></i><span><b>Typing pause</b><small>Add a small human pause in Legit mode.</small></span></label>
                <label class="switch"><input id="dryRun" type="checkbox"><i></i><span><b>Dry run</b><small>Log the plan. Do not call the API. Live mode is never saved: every reload starts in dry run.</small></span></label>
                <label class="switch"><input id="sound" type="checkbox"><i></i><span><b>End sound</b><small>One short beep when the run ends.</small></span></label>
              </div>
              <div class="themes" role="group" aria-label="Themes">
                <div class="themes-head">
                  <span>themes</span>
                  <button class="bar-button" id="themeToggle" data-act="theme" type="button" aria-pressed="false" title="Switch to the light theme">light theme</button>
                </div>
                <div class="theme-grid">
                  <button class="swatch" data-theme="night" type="button" aria-pressed="true" title="Night: dark panel"><i class="sw sw-night" aria-hidden="true"></i><b>night</b><small>dark</small></button>
                  <button class="swatch" data-theme="rgb" type="button" aria-pressed="false" title="RGB: the hue cycles"><i class="sw sw-rgb" aria-hidden="true"><em></em></i><b>rgb</b><small>cycles hue</small></button>
                  <button class="swatch" data-theme="paper" type="button" aria-pressed="false" title="Paper: light panel"><i class="sw sw-paper" aria-hidden="true"></i><b>paper</b><small>light</small></button>
                </div>
              </div>
              <p class="fineprint">Mentions for @everyone and @here are always defused. Direct messages are blocked. Legit delay is 1 second or more. Rage sends back to back with no gap, no repeat guard, no rate-limit wait, no failed-send stop and no run cap; Stop always ends it.</p>
            </section>
            <section class="pane" data-pane="presets" id="pane-presets" role="tabpanel" aria-labelledby="tab-presets" hidden>
              <div class="preset-head">
                <div><b>Block presets</b><small>Click one to add it. Multi-line pieces use a code block.</small></div>
                <button data-act="randomPresets" type="button">Send random order</button>
              </div>
              <div class="preset-find">
                <label class="field" for="presetSearch">FIND A PIECE<input id="presetSearch" type="search" placeholder="star, frame, divider" autocomplete="off" spellcheck="false"></label>
                <span id="presetCount">36 pieces</span>
              </div>
              <div id="presetGrid"></div>
              <p class="preset-empty" id="presetEmpty" hidden>No piece matches that word. Try star, frame or divider.</p>
              <p class="preset-note">36 short pieces. No kaomoji, no color emoji. Each line is 40 columns or fewer. The art uses the full panel width, so no line is cut off.</p>
            </section>
            <section class="pane" data-pane="log" id="pane-log" role="tabpanel" aria-labelledby="tab-log" hidden>
              <div class="log-tools">
                <button data-act="export" type="button">Export config</button>
                <button data-act="import" type="button">Import</button>
                <button data-act="copy" type="button">Copy log</button>
                <button data-act="exportLog" type="button">Export log</button>
                <button data-act="clear" type="button">Clear log</button>
              </div>
              <div class="log-filter" role="group" aria-label="Filter log entries">
                <span>show</span>
                <button data-log="all" type="button" aria-pressed="true">all</button>
                <button data-log="sent" type="button" aria-pressed="false">sent</button>
                <button data-log="failed" type="button" aria-pressed="false">failed</button>
                <button data-log="info" type="button" aria-pressed="false">info</button>
                <b id="logShown">0 of 0</b>
              </div>
              <input id="file" type="file" accept="application/json,.json" hidden>
              <ol class="log" id="log"><li class="empty">Nothing yet. The first run writes here.</li></ol>
            </section>
            <section class="pane" data-pane="check" id="pane-check" role="tabpanel" aria-labelledby="tab-check" hidden>
              <div class="doctor-head">
                <div><b>Check my setup</b><small>Read-only checks. The storage test writes one key, then removes it.</small></div>
                <button data-act="doctor" type="button">Run check</button>
                <button data-act="checkUpdate" type="button">Check update</button>
              </div>
              <div class="agent-strip" id="agentStrip">
                <div class="agent-head">
                  <span>REPO AGENT</span>
                  <button data-act="agent" id="agentRun" type="button" title="Run one observe, decide, act, learn cycle">run agent</button>
                </div>
                <p class="agent-line" id="agentLine" role="status" aria-live="polite">agent: waiting for the first run · hit rate 0% (0/0) · 0 blocked</p>
              </div>
              <div class="mount-switch">
                <div><b>Panel mount</b><small id="mountNote">Light DOM is the main mount. The panel uses a normal container and prefixed CSS.</small></div>
                <button data-act="mount" type="button">Use shadow DOM</button>
              </div>
              <p class="doctor-summary" id="doctorSummary" aria-live="polite">Press Run check.</p>
              <p class="doctor-next" id="doctorNext"></p>
              <ul class="doctor-list" id="doctorList"></ul>
              <p class="doctor-foot">Only this check asks GitHub for the latest release. It sends no messages, changes no setting and never shows the token. The storage test removes its key.</p>
            <p class="preset-note">Auto token: the fetch and XHR hooks save the first token. The iframe backup reads the browser copy.</p>
            </section>
          </div>
          <footer>
            <b>made by ezur</b>
            <span>token stays here</span>
            <span title="Alt+Shift+S show or hide the panel; Alt+Shift+X stop a run; Alt+Shift+P pause or resume">Alt+Shift+S</span>
            <span id="clock">--:--</span>
          </footer>
        </div>
        <div class="notice" id="notice" role="status" aria-live="polite" hidden></div>
      </div>
    `;
  }
  return { render };
})();
