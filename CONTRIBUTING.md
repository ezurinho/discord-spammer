# Contributing

Thanks for helping improve Discord Spammer. Small, focused changes are best.

## Setup

1. Install Node.js 22 or newer.
2. Clone the repo and open its folder.
3. Run `npm test` to check the current state.

There are no npm dependencies to install.

## Tests

- `npm test` runs the full test suite.
- `npm run build` rebuilds `discord-spammer.user.js`, `discord-spammer.meta.js` and `SHA256SUMS.txt`.
- `node tools/agent-cli.mjs run` runs one repo agent cycle.
- `node tools/agent-cli.mjs status` shows the repo agent memory summary.
- Keep tests, docs, comments and UI text in simple English.

## Pull requests

1. Keep one change per pull request and say what it fixes.
2. Run `npm test` and `npm run build` before you push.
3. Do not commit logs, temp files, `node_modules` or built files you did not rebuild.
4. Never paste a live Discord token or a private channel ID in an issue or a pull request.
