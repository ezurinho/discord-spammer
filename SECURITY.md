# Security Policy

## Supported versions

Only the newest userscript build is supported. Tampermonkey updates it from
`@updateURL`; an older copy does not receive fixes.

## Reporting a vulnerability

Use GitHub private vulnerability reporting:

1. Open the **Security** tab.
2. Choose **Report a vulnerability**.
3. Include the script version from the panel, the browser and Tampermonkey
   version, and the smallest reproduction you have.

Do not open a public issue for a vulnerability. Never paste a live Discord
token, a channel ID tied to a private server, or a screenshot that shows one.

## What the script touches

- It reads the `authorization` header that Discord Web already sends, keeps the
  token in page `localStorage`, and uses it for the sends you start.
- It writes only its own keys (`ds.*`) and its own panel node.
- It sends messages only after you press **Start**, and dry run is on by default.
- It never loads a remote script at runtime. The only network reads are the
  release check and the GitHub API for the latest tag.

A report that a crafted message escapes the queue or that a token reaches the
log, a notice, a saved config or a tooltip is in scope. A report that a user
pasted their token into a public gist is not.
