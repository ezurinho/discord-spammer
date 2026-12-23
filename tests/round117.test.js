'use strict';

// Round 117: embed author link, author icon and footer icon. The card can
// link the author name and show small icons next to the author and footer.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const WEBHOOK_ID = '123456789012345678';
const WEBHOOK_TOKEN = 'fake-token';
const WEBHOOK = 'https://discord.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN;
const CHANNEL = '111111111111111111';
const TOKEN = 'aaa.bbb.ccc';
const MESSAGE = '987654321098765432';

// --- Core: author link and icons -------------------------------------------

test('normalizeConfig keeps the author link and icon fields', () => {
  const base = core.normalizeConfig({});
  assert.equal(base.embedAuthorUrl, '');
  assert.equal(base.embedAuthorIcon, '');
  assert.equal(base.embedFooterIcon, '');
  const cfg = core.normalizeConfig({
    embedAuthorUrl: ' https://example.com/me ',
    embedAuthorIcon: ' https://example.com/me.png ',
    embedFooterIcon: ' attachment://foot.png ',
  });
  assert.equal(cfg.embedAuthorUrl, 'https://example.com/me');
  assert.equal(cfg.embedAuthorIcon, 'https://example.com/me.png');
  assert.equal(cfg.embedFooterIcon, 'attachment://foot.png');
});

test('embedFromConfig builds the author link and both icons', () => {
  const out = core.embedFromConfig({
    embedTitle: 'News',
    embedAuthor: 'ezur',
    embedAuthorUrl: 'https://example.com/me',
    embedAuthorIcon: 'https://example.com/me.png',
    embedFooter: 'daily note',
    embedFooterIcon: 'https://example.com/foot.png',
  });
  assert.equal(out.active, true);
  assert.equal(out.valid, true);
  assert.deepEqual(out.embed.author, {
    name: 'ezur',
    url: 'https://example.com/me',
    icon_url: 'https://example.com/me.png',
  });
  assert.deepEqual(out.embed.footer, {
    text: 'daily note',
    icon_url: 'https://example.com/foot.png',
  });
});

test('embedFromConfig takes attached files for the icons', () => {
  const out = core.embedFromConfig({
    embedAuthor: 'ezur',
    embedAuthorIcon: 'attachment://me.png',
    embedFooter: 'note',
    embedFooterIcon: 'attachment://foot.png',
  }, { files: ['me.png', 'foot.png'] });
  assert.equal(out.valid, true);
  assert.equal(out.embed.author.icon_url, 'attachment://me.png');
  assert.equal(out.embed.footer.icon_url, 'attachment://foot.png');
  const missing = core.embedFromConfig({ embedAuthor: 'ezur', embedAuthorIcon: 'attachment://me.png' }, { files: [] });
  assert.equal(missing.valid, false);
  assert.equal(missing.error, 'Embed author icon needs an attached file named me.png.');
  const missingFoot = core.embedFromConfig({ embedFooter: 'note', embedFooterIcon: 'attachment://foot.png' }, { files: [] });
  assert.equal(missingFoot.valid, false);
  assert.equal(missingFoot.error, 'Embed footer icon needs an attached file named foot.png.');
});

test('embedFromConfig needs the author name and footer text first', () => {
  assert.equal(core.embedFromConfig({ embedAuthorUrl: 'https://example.com/me' }).error, 'Add an embed author name first.');
  assert.equal(core.embedFromConfig({ embedAuthorIcon: 'https://example.com/me.png' }).error, 'Add an embed author name first.');
  assert.equal(core.embedFromConfig({ embedFooterIcon: 'https://example.com/foot.png' }).error, 'Add an embed footer text first.');
  assert.equal(core.embedFromConfig({ embedAuthor: 'ezur', embedAuthorUrl: 'ftp://example.com/me' }).error, 'Embed author URL must start with http:// or https://.');
  assert.equal(core.embedFromConfig({ embedAuthor: 'ezur', embedAuthorIcon: 'ftp://example.com/me.png' }).error, 'Embed author icon must start with http://, https:// or attachment://.');
  assert.equal(core.embedFromConfig({ embedFooter: 'note', embedFooterIcon: 'ftp://example.com/foot.png' }).error, 'Embed footer icon must start with http://, https:// or attachment://.');
});

// --- API: cleanEmbed and bodies --------------------------------------------

test('cleanEmbed builds the author link and both icons', () => {
  assert.deepEqual(api.cleanEmbed({
    title: 'News',
    author: { name: 'ezur', url: 'https://example.com/me', icon_url: 'https://example.com/me.png' },
    footer: { text: 'daily note', icon_url: 'https://example.com/foot.png' },
  }), {
    title: 'News',
    footer: { text: 'daily note', icon_url: 'https://example.com/foot.png' },
    author: { name: 'ezur', url: 'https://example.com/me', icon_url: 'https://example.com/me.png' },
  });
  assert.deepEqual(api.cleanEmbed({ author: { name: 'ezur', icon_url: 'attachment://me.png' } }), {
    author: { name: 'ezur', icon_url: 'attachment://me.png' },
  });
});

test('cleanEmbed rejects bad author and footer icons', () => {
  const cases = [
    [{ author: { url: 'https://example.com/me' } }, 'Add an embed author name first.'],
    [{ author: { icon_url: 'https://example.com/me.png' } }, 'Add an embed author name first.'],
    [{ footer: { icon_url: 'https://example.com/foot.png' } }, 'Add an embed footer text first.'],
    [{ author: { name: 'ezur', url: 'ftp://example.com/me' } }, 'Embed author URL must start with http:// or https://.'],
    [{ author: { name: 'ezur', icon_url: 'ftp://example.com/me.png' } }, 'Embed author icon must start with http://, https:// or attachment://.'],
    [{ footer: { text: 'note', icon_url: 'ftp://example.com/foot.png' } }, 'Embed footer icon must start with http://, https:// or attachment://.'],
  ];
  for (const [input, error] of cases) {
    assert.throws(() => api.cleanEmbed(input), { message: error }, JSON.stringify(input));
  }
});

test('buildBody, buildRequest and buildUploadRequest carry the icons', () => {
  const embed = {
    title: 'News',
    author: { name: 'ezur', url: 'https://example.com/me', icon_url: 'https://example.com/me.png' },
    footer: { text: 'note', icon_url: 'https://example.com/foot.png' },
  };
  assert.deepEqual(api.buildBody('hello', { embed }, CHANNEL).embeds, [embed]);
  assert.deepEqual(JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hello', { embed }).options.body).embeds, [embed]);
  const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
  const upload = api.buildUploadRequest(CHANNEL, TOKEN, 'hello', { embed }, [file]);
  assert.deepEqual(JSON.parse(upload.options.body.get('payload_json')).embeds, [embed]);
});

test('sendWebhook carries the embed icons in the JSON body', async () => {
  let seen = null;
  const result = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello',
    embed: {
      title: 'News',
      author: { name: 'ezur', url: 'https://example.com/me', icon_url: 'https://example.com/me.png' },
      footer: { text: 'note', icon_url: 'https://example.com/foot.png' },
    },
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  const body = JSON.parse(seen.options.body);
  assert.equal(body.embeds[0].author.url, 'https://example.com/me');
  assert.equal(body.embeds[0].author.icon_url, 'https://example.com/me.png');
  assert.equal(body.embeds[0].footer.icon_url, 'https://example.com/foot.png');
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships the author link, icon fields and preview icons', () => {
  for (const id of ['embedAuthorUrl', 'embedAuthorIcon', 'embedFooterIcon', 'embedPreviewFooterWrap', 'embedPreviewAuthorIcon', 'embedPreviewFooterIcon']) {
    assert.ok(shell.includes('id="' + id + '"'), id);
  }
  assert.ok(shell.includes('AUTHOR URL'));
  assert.ok(shell.includes('AUTHOR ICON'));
  assert.ok(shell.includes('FOOTER ICON'));
  assert.ok(shell.includes('.embed-preview-icon'));
  assert.ok(shell.includes('.embed-preview-footer'));
});

test('the panel reads, fills, previews and clears the icon fields', () => {
  assert.ok(ui.includes("embedAuthorUrl: field('embedAuthorUrl') ? field('embedAuthorUrl').value : config.embedAuthorUrl,"));
  assert.ok(ui.includes("embedAuthorIcon: field('embedAuthorIcon') ? field('embedAuthorIcon').value : config.embedAuthorIcon,"));
  assert.ok(ui.includes("embedFooterIcon: field('embedFooterIcon') ? field('embedFooterIcon').value : config.embedFooterIcon,"));
  assert.ok(ui.includes("if (field('embedAuthorUrl')) field('embedAuthorUrl').value = config.embedAuthorUrl || '';"));
  assert.ok(ui.includes("if (field('embedAuthorIcon')) field('embedAuthorIcon').value = config.embedAuthorIcon || '';"));
  assert.ok(ui.includes("if (field('embedFooterIcon')) field('embedFooterIcon').value = config.embedFooterIcon || '';"));
  assert.ok(ui.includes("'embedAuthorUrl', 'embedAuthorIcon', 'embedFooterIcon'"));
  assert.ok(ui.includes("const iconOn = Boolean((check.embed && check.embed.author && check.embed.author.icon_url) || (check.embed && check.embed.footer && check.embed.footer.icon_url));"));
  assert.ok(ui.includes("+ (iconOn ? ' · icons' : '');"));
  assert.ok(ui.includes("const authorIcon = embed.author && embed.author.icon_url && /^https?:\\/\\//i.test(embed.author.icon_url) ? embed.author.icon_url : '';"));
  assert.ok(ui.includes("const footerIcon = embed.footer && embed.footer.icon_url && /^https?:\\/\\//i.test(embed.footer.icon_url) ? embed.footer.icon_url : '';"));
  assert.ok(ui.includes('refs.embedPreviewAuthorIcon.hidden = !authorIcon;'));
  assert.ok(ui.includes('refs.embedPreviewFooterIcon.hidden = !footerIcon;'));
  assert.ok(ui.includes('if (refs.embedPreviewFooterWrap) refs.embedPreviewFooterWrap.hidden = !parts.length && !authorIcon && !footerIcon;'));
  assert.ok(ui.includes("embedPreviewFooterWrap: $('#embedPreviewFooterWrap'),"));
  assert.ok(ui.includes("embedPreviewAuthorIcon: $('#embedPreviewAuthorIcon'),"));
  assert.ok(ui.includes("embedPreviewFooterIcon: $('#embedPreviewFooterIcon'),"));
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.74.0', () => {
  assert.equal(pkg.version, '1.74.0');
  assert.match(built, /\/\/ @version\s+1.74.0\b/);
  assert.ok(ui.includes("const VERSION = '1.74.0';"));
  assert.match(meta, /\/\/ @version\s+1.74.0\b/);
  assert.match(changelog, /^## 1\.74\.0 /m);
  assert.match(readme, /1\.74\.0/);
  assert.ok(verify.includes('## 71. Embed author link and icons (1.59.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND117.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.59.0.md')));
  assert.equal(pkg.scripts['test:round117'], 'node tools/round117-check.js');
});

test('the built bundle carries the embed author link and icons', () => {
  for (const pin of [
    'embedAuthorUrl',
    'embedAuthorIcon',
    'embedFooterIcon',
    'id="embedAuthorUrl"',
    'id="embedAuthorIcon"',
    'id="embedFooterIcon"',
    'id="embedPreviewAuthorIcon"',
    'id="embedPreviewFooterIcon"',
    'Embed author URL must start with http:// or https://.',
    'Embed author icon must start with http://, https:// or attachment://.',
    'Embed footer icon must start with http://, https:// or attachment://.',
    'Add an embed author name first.',
    'Add an embed footer text first.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
