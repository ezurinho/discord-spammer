'use strict';

// Round 137, real check in headless Chromium (preview.html, mock Discord):
// A) Fold filter: count, match, single match opens, no match, clear, Escape.
// B) Profile: load, card, copy, save, second press for the username, files, errors.
// C) Channel settings: load, hint, save, clear, tags keep id, errors.
// D) Reload and clear saved.
// E) Renders at 1920, 1440 and 390 px plus the profile, channel and filter folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const TAG = '944444444444444444';
const TOKEN = 'test-token.payload.signature';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

const USER_OBJ = () => ({
  id: USER,
  username: 'ezur',
  global_name: 'Ezur',
  discriminator: '0',
  bot: false,
  avatar: 'abc',
  banner: 'def',
  accent_color: 123,
  public_flags: 64,
});
const CHANNEL_OBJ = () => ({
  id: A,
  name: 'general',
  type: 0,
  guild_id: GUILD,
  topic: 'hello',
  nsfw: false,
  rate_limit_per_user: 0,
  bitrate: 64000,
  user_limit: 5,
  rtc_region: 'rotterdam',
  default_auto_archive_duration: 1440,
  default_thread_rate_limit_per_user: 10,
  default_sort_order: 0,
  default_forum_layout: 1,
  default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
  available_tags: [{ id: TAG, name: 'bug', moderated: true, emoji_id: null, emoji_name: '🐛' }],
});

async function waitUntil(fn, timeout = 8000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('timeout: ' + label);
}

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    try {
      window.__copied = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__copied = text; } },
      });
    } catch (_) {}
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|401|403|404|409|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/v9/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Expose-Headers': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const parts = url.pathname.split('/');
    const forbidden = () => route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    const empty = () => route.fulfill({ status: 204, headers: cors, body: '' });

    // Profile.
    if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me' && parts.length === 5) {
      state.profileReads.push({ url: req.url(), headers: req.headers() });
      if (state.profileForbidden) return forbidden();
      return json(USER_OBJ());
    }
    if (req.method() === 'PATCH' && parts[3] === 'users' && parts[4] === '@me' && parts.length === 5) {
      const body = req.postDataJSON();
      state.profilePatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.profileForbidden) return forbidden();
      return json({
        ...USER_OBJ(),
        username: body.username || 'ezur',
        avatar: body.avatar ? 'newavatar' : 'abc',
        banner: body.banner ? 'newbanner' : 'def',
      });
    }

    // Channel check and channel edit.
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      state.channelGets.push({ url: req.url(), headers: req.headers() });
      if (state.directChannel) return json({ id: A, name: 'dm', type: 1, recipients: [] });
      return json(CHANNEL_OBJ());
    }
    if (req.method() === 'PATCH' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      const body = req.postDataJSON();
      state.channelPatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.channelForbidden) return forbidden();
      return json({ ...CHANNEL_OBJ(), ...body, name: body.name || 'general' });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'typing') {
      return empty();
    }
    return json({ id: A, name: 'general', type: 0, guild_id: GUILD });
  });
  await page.route('https://discord.com/api/guilds/**', (route) => route.fulfill({ status: 404, body: '' }));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const waitNotice = async (want, timeout = 8000) => {
    try {
      await page.waitForFunction((value) => {
        const el = document.querySelector('#discord-spammer-host #notice');
        return el && el.textContent.includes(value);
      }, want, { timeout });
    } catch (error) {
      const current = await host.locator('#notice').innerText().catch(() => '');
      throw new Error('notice not found: ' + want + ' · current: ' + current);
    }
  };
  const setValue = (selector, value) => page.evaluate(([sel, val]) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [selector, value]);
  const setSwitch = async (id, on) => {
    const box = host.locator('#' + id);
    if ((await box.isChecked()) !== on) await host.locator('label.switch:has(#' + id + ')').click();
  };
  const ensureAdvanced = async () => {
    const mode = await host.locator('.shell').getAttribute('data-ui-mode');
    if (mode !== 'advanced') await host.locator('#uiModeToggle').click();
  };
  const openFold = async (id) => {
    const box = host.locator('#' + id);
    if (!(await box.evaluate((node) => node.open))) await box.locator('summary').click();
  };
  return { page, context, errors, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold };
}

async function tokenSetup(t) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="token"]').click();
  await setValue('#apiChannel', A);
  await setValue('#apiExtra', '');
  await setValue('#apiToken', TOKEN);
  await host.locator('[data-act="checkToken"]').click();
  await t.waitNotice('Token belongs to @ezur.');
  await host.locator('[data-act="checkChannel"]').click();
  await t.waitNotice('Channel checked: #general.');
  await host.locator('[data-tab="timing"]').click();
  await host.locator('[data-pace="rage"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setSwitch('crosspost', false);
  await setSwitch('pinMessage', false);
  await setSwitch('noPings', false);
  await setValue('#reactWith', '');
  await setValue('#replyTo', '');
  await setValue('#deleteAfter', '0');
  await setValue('#repeat', '1');
  await host.locator('[data-tab="compose"]').click();
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const state = {
    profileReads: [], profilePatches: [], channelGets: [], channelPatches: [],
    profileForbidden: false, channelForbidden: false, directChannel: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, openFold } = t;
    const copied = () => page.evaluate(() => window.__copied);
    await tokenSetup(t);

    // A) Fold filter.
    const foldCount = await host.locator('#apiBox details.embed-box').count();
    assert.equal(foldCount, 31);
    assert.equal(await text('#foldFilterNote'), '31 tools');
    assert.equal(await host.locator('#profileBox').isVisible(), true);
    await setValue('#foldFilter', 'profile');
    assert.equal(await text('#foldFilterNote'), '1 of 31 tools');
    assert.equal(await host.locator('#profileBox').isVisible(), true);
    assert.equal(await host.locator('#profileBox').evaluate((node) => node.open), true);
    assert.equal(await host.locator('#channelEditBox').isVisible(), false);
    assert.equal(await host.locator('#userBox').isVisible(), false);
    await setValue('#foldFilter', 'zzz');
    assert.equal(await text('#foldFilterNote'), 'no tools match');
    assert.equal(await host.locator('#profileBox').isVisible(), false);
    await host.locator('[data-act="clearFoldFilter"]').click();
    assert.equal(await text('#foldFilterNote'), '31 tools');
    assert.equal(await host.locator('#channelEditBox').isVisible(), true);
    assert.equal(await host.locator('#foldFilter').inputValue(), '');
    await setValue('#foldFilter', 'channel edit');
    assert.equal(await text('#foldFilterNote'), '1 of 31 tools');
    assert.equal(await host.locator('#channelEditBox').isVisible(), true);
    assert.equal(await host.locator('#profileBox').isVisible(), false);
    await host.locator('#foldFilter').press('Escape');
    assert.equal(await text('#foldFilterNote'), '31 tools');
    assert.equal(await host.locator('#profileBox').isVisible(), true);
    await host.locator('[data-api-mode="webhook"]').click();
    assert.equal(await host.locator('#foldFilterRow').isVisible(), false);
    await host.locator('[data-api-mode="token"]').click();
    assert.equal(await host.locator('#foldFilterRow').isVisible(), true);
    console.log('A) fold filter ok');

    // B) Profile.
    await openFold('profileBox');
    assert.match(await text('#profileHint'), /optional · my account name, avatar and banner/);
    const readsBefore = state.profileReads.length;
    await host.locator('[data-act="loadProfile"]').click();
    await waitUntil(() => state.profileReads.length > readsBefore, 8000, 'profile load');
    assert.equal(state.profileReads[state.profileReads.length - 1].url, 'https://discord.com/api/v9/users/@me');
    assert.equal(state.profileReads[state.profileReads.length - 1].headers.authorization, TOKEN);
    await waitNotice('Loaded profile @ezur.');
    const profileText = await text('#profileList');
    assert.match(profileText, /Ezur \(@ezur\)/);
    assert.match(profileText, /ID 300234059000000001 · created \d{4}-\d{2}-\d{2}/);
    assert.match(profileText, /avatar abc · banner def · flags 64/);
    assert.equal(await host.locator('#profileUsername').inputValue(), 'ezur');
    assert.match(await text('#profileHint'), /my profile: @ezur/);
    await host.locator('#profileList [data-act="copyProfileId"]').click();
    await waitNotice('Profile ID copied.');
    assert.equal(await copied(), USER);
    await host.locator('[data-act="saveProfile"]').click();
    await waitNotice('Nothing changed.');
    await setValue('#profileUsername', 'bad@name');
    await host.locator('[data-act="saveProfile"]').click();
    await waitNotice('Username cannot contain @, #, :, ``` or discord.');
    await setValue('#profileUsername', 'everyone');
    await host.locator('[data-act="saveProfile"]').click();
    await waitNotice('Username cannot be everyone or here.');
    await setValue('#profileUsername', 'a');
    await host.locator('[data-act="saveProfile"]').click();
    await waitNotice('Username must be 2 to 32 characters.');
    await setValue('#profileUsername', 'new name');
    assert.match(await text('#profileHint'), /renames to "new name"/);
    await host.locator('[data-act="saveProfile"]').click();
    await waitNotice('Press save profile again to change the username to new name.');
    assert.equal(state.profilePatches.length, 0);
    assert.match(await text('#profileNote'), /Press save profile again to change the username to new name\./);
    await host.locator('#profileAvatar').setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: PNG });
    await waitNotice('Avatar ready.');
    assert.match(await text('#profileHint'), /new avatar/);
    await host.locator('#profileBanner').setInputFiles({ name: 'banner.png', mimeType: 'image/png', buffer: PNG });
    await waitNotice('Banner ready.');
    assert.match(await text('#profileHint'), /new banner/);
    await host.locator('[data-act="saveProfile"]').click();
    await waitUntil(() => state.profilePatches.length === 1, 8000, 'profile save');
    assert.equal(state.profilePatches[0].url, 'https://discord.com/api/v9/users/@me');
    assert.equal(state.profilePatches[0].headers.authorization, TOKEN);
    assert.equal(state.profilePatches[0].body.username, 'new name');
    assert.match(state.profilePatches[0].body.avatar, /^data:image\/png;base64,/);
    assert.match(state.profilePatches[0].body.banner, /^data:image\/png;base64,/);
    await waitNotice('Saved profile @new name.');
    assert.equal(await host.locator('#profileUsername').inputValue(), 'new name');
    assert.match(await text('#profileList'), /new name/);
    assert.match(await text('#profileList'), /avatar newavatar · banner newbanner/);
    assert.match(await text('#profileNote'), /Saved profile @new name\./);
    await setValue('#profileUsername', 'ezur');
    await host.locator('[data-act="saveProfile"]').click();
    await waitNotice('Press save profile again to change the username to ezur.');
    await host.locator('[data-act="saveProfile"]').click();
    await waitUntil(() => state.profilePatches.length === 2, 8000, 'profile save 2');
    assert.deepEqual(state.profilePatches[1].body, { username: 'ezur' });
    await waitNotice('Saved profile @ezur.');
    state.profileForbidden = true;
    await host.locator('[data-act="loadProfile"]').click();
    await waitNotice('No permission to read your profile.');
    await setValue('#profileUsername', 'other name');
    await host.locator('[data-act="saveProfile"]').click();
    await waitNotice('Press save profile again to change the username to other name.');
    await host.locator('[data-act="saveProfile"]').click();
    await waitNotice('No permission to edit your profile.');
    state.profileForbidden = false;
    console.log('B) profile ok');

    // C) Channel settings.
    await openFold('channelEditBox');
    const getsBefore = state.channelGets.length;
    await host.locator('[data-act="loadChannelEdit"]').click();
    await waitUntil(() => state.channelGets.length > getsBefore, 8000, 'channel load');
    await waitNotice('Channel loaded.');
    assert.equal(await host.locator('#channelEditBitrate').inputValue(), '64000');
    assert.equal(await host.locator('#channelEditUserLimit').inputValue(), '5');
    assert.equal(await host.locator('#channelEditRegion').inputValue(), 'rotterdam');
    assert.equal(await host.locator('#channelEditArchive').inputValue(), '1440');
    assert.equal(await host.locator('#channelEditThreadSlow').inputValue(), '10');
    assert.equal(await host.locator('#channelEditSort').inputValue(), '0');
    assert.equal(await host.locator('#channelEditLayout').inputValue(), '1');
    assert.equal(await host.locator('#channelEditReaction').inputValue(), '👍');
    assert.equal(await host.locator('#channelEditTags').inputValue(), 'bug | 🐛');
    assert.match(await text('#channelEditHint'), /no changes yet/);
    await setValue('#channelEditBitrate', '96000');
    await setValue('#channelEditUserLimit', '25');
    await setValue('#channelEditRegion', '');
    await setValue('#channelEditArchive', '4320');
    await setValue('#channelEditThreadSlow', '30');
    await setValue('#channelEditSort', '1');
    await setValue('#channelEditLayout', '2');
    await setValue('#channelEditReaction', 'wave:' + TAG);
    await setValue('#channelEditTags', 'bug | 🐛\nnews');
    await setValue('#channelEditReason', 'tune');
    const hint = await text('#channelEditHint');
    assert.match(hint, /bitrate 96000/);
    assert.match(hint, /user limit 25/);
    assert.match(hint, /auto region/);
    assert.match(hint, /archive 3 days/);
    assert.match(hint, /thread slowmode 30 s/);
    assert.match(hint, /sort creation date/);
    assert.match(hint, /layout gallery/);
    assert.match(hint, /default reaction wave:/);
    assert.match(hint, /forum tags 2/);
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitUntil(() => state.channelPatches.length === 1, 8000, 'channel save');
    assert.equal(state.channelPatches[0].url, 'https://discord.com/api/v9/channels/' + A);
    assert.equal(state.channelPatches[0].headers['x-audit-log-reason'], 'tune');
    assert.deepEqual(state.channelPatches[0].body, {
      bitrate: 96000,
      user_limit: 25,
      rtc_region: null,
      default_auto_archive_duration: 4320,
      default_thread_rate_limit_per_user: 30,
      default_sort_order: 1,
      default_forum_layout: 2,
      default_reaction_emoji: { emoji_id: TAG, emoji_name: null },
      available_tags: [{ name: 'bug', id: TAG, moderated: true, emoji_name: '🐛' }, { name: 'news' }],
    });
    await waitNotice('Channel updated.');
    assert.equal(await host.locator('#channelEditRegion').inputValue(), '');
    assert.equal(await host.locator('#channelEditReaction').inputValue(), TAG);
    assert.equal(await host.locator('#channelEditTags').inputValue(), 'bug | 🐛\nnews');
    assert.equal(await host.locator('#channelEditReason').inputValue(), '');
    assert.match(await text('#channelEditHint'), /no changes yet/);
    await setValue('#channelEditReaction', '');
    await setValue('#channelEditTags', '');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitUntil(() => state.channelPatches.length === 2, 8000, 'channel save 2');
    assert.deepEqual(state.channelPatches[1].body, { default_reaction_emoji: null, available_tags: [] });
    await waitNotice('Channel updated.');
    await setValue('#channelEditBitrate', '7999');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Bitrate must be 8000 to 384000.');
    await setValue('#channelEditBitrate', '');
    await setValue('#channelEditUserLimit', '10001');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('User limit must be 0 to 10000.');
    await setValue('#channelEditUserLimit', '');
    await setValue('#channelEditRegion', 'x'.repeat(65));
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Voice region must be 64 characters or less.');
    await setValue('#channelEditRegion', '');
    await setValue('#channelEditThreadSlow', '21601');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Thread slowmode must be 0 to 21600 seconds.');
    await setValue('#channelEditThreadSlow', '');
    await setValue('#channelEditReaction', 'wave:123');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Default reaction must be an emoji or name:id.');
    await setValue('#channelEditReaction', '');
    await setValue('#channelEditTags', ' | 🐛');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Add a name for each forum tag.');
    await setValue('#channelEditTags', '');
    await setValue('#channelEditReason', 'x'.repeat(513));
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Reason must be 512 characters or less.');
    await setValue('#channelEditReason', '');
    state.channelForbidden = true;
    await setValue('#channelEditBitrate', '128000');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('No permission to edit that channel.');
    state.channelForbidden = false;
    console.log('C) channel settings ok');

    // D) Reload and clear saved.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host2 = page.locator('#discord-spammer-host');
    assert.equal(await host2.locator('#profileUsername').inputValue(), '');
    assert.equal(await host2.locator('#foldFilter').inputValue(), '');
    assert.equal(await host2.locator('#channelEditBitrate').inputValue(), '');
    assert.equal(await host2.locator('#channelEditTags').inputValue(), '');
    assert.equal(await host2.locator('#profileList').isVisible(), false);
    assert.match(await host2.locator('#profileNote').textContent(), /Load your profile first, then save\./);
    assert.match(await host2.locator('#foldFilterNote').textContent(), /31 tools/);
    await tokenSetup({ ...t, host: host2 });
    await host2.locator('[data-act="clearApi"]').click();
    assert.equal(await host2.locator('#profileUsername').inputValue(), '');
    assert.equal(await host2.locator('#foldFilter').inputValue(), '');
    assert.equal(await host2.locator('#channelEditBitrate').inputValue(), '');
    assert.match(await host2.locator('#profileNote').textContent(), /Load your profile first, then save\./);
    await openFold('profileBox');
    await host2.locator('[data-act="loadProfile"]').click();
    await waitNotice('Add a token in token mode to load your profile.');
    await host2.locator('[data-act="saveProfile"]').click();
    await waitNotice('Add a token in token mode to save your profile.');
    console.log('D) reload and clear saved ok');

    // E) Renders.
    await tokenSetup(t);
    const clickLoad = async (act, counter, label) => {
      const before = counter.length;
      await host.locator('[data-act="' + act + '"]').click();
      await waitUntil(() => counter.length > before, 8000, label);
    };
    await openFold('profileBox');
    await clickLoad('loadProfile', state.profileReads, 'profile for render');
    await setValue('#profileUsername', 'ezur');
    await openFold('channelEditBox');
    await clickLoad('loadChannelEdit', state.channelGets, 'channel for render');
    await setValue('#channelEditBitrate', '96000');
    await setValue('#channelEditTags', 'bug | 🐛\nnews');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round137-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round137-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round137-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('profileBox');
    await host.locator('#profileBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round137-profile-1440x900.png') });
    console.log('render: panel-round137-profile-1440x900.png');
    await openFold('channelEditBox');
    await host.locator('#channelEditBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round137-channel-1440x900.png') });
    console.log('render: panel-round137-channel-1440x900.png');
    await setValue('#foldFilter', 'channel');
    await host.locator('#foldFilterRow').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round137-filter-1440x900.png') });
    console.log('render: panel-round137-filter-1440x900.png');
    assert.deepEqual(t.errors, []);
    console.log('round137 ok · profile editor, channel settings and fold filter');
    await browser.close();
  } catch (error) {
    console.error('round137 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
