'use strict';

// Round 146, real check in headless Chromium (preview.html, mock Discord):
// A) Create group DM: POST body with tokens and nicks, notice, DM row, clear
//    and secret log.
// B) User connections: GET, rows, flags and copy.
// C) Add member: PUT body with token, nick, roles and mute, clear, errors and
//    secret log.
// D) Delete server: load server, two-step press, DELETE, hide card and 403.
// E) Random range token: insert button, preview in range and bad range.
// F) Reload clears the secrets and the lists.
// G) Renders at 1920, 1440 and 390 px.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const CHANNEL2 = '223456789012345678';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const ROLE = '444444444444444441';
const ROLE2 = '444444444444444442';
const TOKEN = 'test-token.payload.signature';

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
  await page.route('https://discord.com/api/**', async (route) => {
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
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    // Text channel check.
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      state.channelGets += 1;
      return json({ id: A, name: 'general', type: 0, guild_id: GUILD });
    }
    // Create group DM.
    if (req.method() === 'POST' && parts[3] === 'users' && parts[4] === '@me' && parts[5] === 'channels') {
      state.groupDmCreates.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
      return json({
        id: CHANNEL2,
        type: 3,
        name: 'Squad',
        recipients: [
          { id: USER, username: 'ana', global_name: 'Ana' },
          { id: USER2, username: 'bob', global_name: 'Bob' },
        ],
      });
    }
    // User connections.
    if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me' && parts[5] === 'connections') {
      state.connectionGets += 1;
      return json([
        {
          id: 'steam-1',
          name: 'ezur',
          type: 'steam',
          verified: true,
          visibility: 1,
          friend_sync: true,
          show_activity: true,
          two_way_link: false,
          integrations: [{ id: 'app-1' }],
        },
        {
          id: 'gh-2',
          name: 'ezur',
          type: 'github',
          verified: false,
          visibility: 0,
          friend_sync: false,
          show_activity: false,
          two_way_link: true,
          revoked: true,
        },
      ]);
    }
    // Server info.
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts.length === 5) {
      return json({ id: GUILD, name: 'Test Server', owner_id: USER });
    }
    // Add guild member.
    if (req.method() === 'PUT' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] === USER2) {
      state.memberAdds.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
      return json({ user: { id: USER2 } }, 201);
    }
    // Delete guild.
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts.length === 5) {
      state.serverDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.serverDeleteStatus === 403) return json({ message: 'Missing Access', code: 50001 }, 403);
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    return json({ message: 'Not Found', code: 0 }, 404);
  });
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
  const launch = { headless: true };
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (fs.existsSync(chrome)) launch.executablePath = chrome;
  const browser = await chromium.launch(launch);
  const state = {
    channelGets: 0,
    groupDmCreates: [],
    connectionGets: 0,
    memberAdds: [],
    serverDeletes: [],
    serverDeleteStatus: 204,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, openFold } = t;
    await tokenSetup(t);

    // A) Create group DM.
    await openFold('userBox');
    await setValue('#groupDmTokens', 'tok-one\ntok-two');
    await setValue('#groupDmNicks', USER2 + ': pal');
    await host.locator('[data-act="createGroupDm"]').click();
    await waitNotice('Created group DM ' + CHANNEL2 + ' with 2 recipients.');
    assert.equal(state.groupDmCreates.length, 1, 'one group DM create');
    assert.equal(state.groupDmCreates[0].url, 'https://discord.com/api/v9/users/@me/channels');
    assert.equal(state.groupDmCreates[0].headers.authorization, TOKEN);
    assert.deepEqual(state.groupDmCreates[0].body, { access_tokens: ['tok-one', 'tok-two'], nicks: { [USER2]: 'pal' } });
    assert.equal(await host.locator('#dmList').isVisible(), true, 'the new group DM row shows');
    const dmRow = await host.locator('#dmList').innerText();
    assert.ok(dmRow.includes('Group DM Squad'), 'the row names the group DM');
    assert.ok(dmRow.includes('ID ' + CHANNEL2 + ' · 2 recipients'), 'the row shows the ID and recipient count');
    assert.equal(await host.locator('#groupDmTokens').inputValue(), '', 'the tokens clear after create');
    assert.equal(await host.locator('#groupDmNicks').inputValue(), '', 'the nicks clear after create');
    const logA = await host.locator('#log').innerText().catch(() => '');
    assert.equal(logA.includes('tok-one') || logA.includes('tok-two'), false, 'the log never shows the tokens');
    await setValue('#groupDmTokens', '');
    await host.locator('[data-act="createGroupDm"]').click();
    await waitNotice('Add at least one access token.');
    await setValue('#groupDmTokens', 'tok-one');
    await setValue('#groupDmNicks', 'bad');
    await host.locator('[data-act="createGroupDm"]').click();
    await waitNotice('Nick line 1 needs USER ID: NICK.');
    await setValue('#groupDmNicks', '');
    assert.equal(state.groupDmCreates.length, 1, 'no extra create while the form is bad');
    console.log('A) create group DM ok');

    // B) User connections.
    await host.locator('[data-act="loadConnections"]').click();
    await waitNotice('Loaded 2 connections.');
    assert.equal(state.connectionGets, 1, 'one connections read');
    assert.equal(await host.locator('#connectionList .connection-row').count(), 2, 'two connection rows');
    const firstConnection = await host.locator('#connectionList .connection-row').first().innerText();
    assert.ok(firstConnection.includes('steam · ezur'), 'the first row names the type and name');
    assert.ok(firstConnection.includes('ID steam-1'), 'the first row shows the ID');
    assert.ok(firstConnection.includes('verified · visible · friend sync · activity · 1 app'), 'the first row shows the flags');
    const secondConnection = await host.locator('#connectionList .connection-row').nth(1).innerText();
    assert.ok(secondConnection.includes('github · ezur'), 'the second row names the type and name');
    assert.ok(secondConnection.includes('two-way · revoked'), 'the second row shows its flags');
    await host.locator('#connectionList .connection-row').first().locator('[data-act="copyConnectionRow"]').click();
    await waitNotice('Connection ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), 'steam-1', 'copy copies the connection ID');
    console.log('B) connections ok');

    // C) Add member.
    await openFold('membersBox');
    await setValue('#memberAddUser', USER2);
    await setValue('#memberAddToken', 'secret-access');
    await setValue('#memberAddNick', 'Pal');
    await setValue('#memberAddRoles', ROLE + ', ' + ROLE2);
    await setSwitch('memberAddMute', true);
    await host.locator('[data-act="addMember"]').click();
    await waitNotice('Added user ' + USER2 + ' to the server with 2 roles.');
    assert.equal(state.memberAdds.length, 1, 'one member add');
    assert.equal(state.memberAdds[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/' + USER2);
    assert.equal(state.memberAdds[0].headers.authorization, TOKEN);
    assert.deepEqual(state.memberAdds[0].body, {
      access_token: 'secret-access',
      nick: 'Pal',
      roles: [ROLE, ROLE2],
      mute: true,
    });
    assert.equal(await host.locator('#memberAddToken').inputValue(), '', 'the access token clears after add');
    const logC = await host.locator('#log').innerText().catch(() => '');
    assert.equal(logC.includes('secret-access'), false, 'the log never shows the access token');
    await setValue('#memberAddToken', '');
    await host.locator('[data-act="addMember"]').click();
    await waitNotice('Add the user access token first.');
    await setValue('#memberAddUser', 'bad');
    await host.locator('[data-act="addMember"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    await setValue('#memberAddUser', USER2);
    await setValue('#memberAddToken', 'secret-access');
    await setValue('#memberAddRoles', 'bad');
    await host.locator('[data-act="addMember"]').click();
    await waitNotice('Role IDs must be 15 to 22 digits.');
    await setValue('#memberAddRoles', '');
    assert.equal(state.memberAdds.length, 1, 'no extra add while the form is bad');
    console.log('C) add member ok');

    // D) Delete server.
    await openFold('serverBox');
    await host.locator('[data-act="loadServer"]').click();
    await waitNotice('Loaded server "Test Server".');
    assert.equal(await host.locator('#serverList').isVisible(), true, 'the server card shows');
    await host.locator('[data-act="deleteServer"]').click();
    await waitNotice('Press delete server again to delete server Test Server. This cannot be undone.');
    assert.equal(state.serverDeletes.length, 0, 'the first press sends nothing');
    assert.equal(await host.locator('[data-act="deleteServer"]').innerText(), 'sure?', 'the first press arms the button');
    await host.locator('[data-act="deleteServer"]').click();
    await waitNotice('Deleted server Test Server.');
    assert.equal(state.serverDeletes.length, 1, 'one server delete');
    assert.equal(state.serverDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD);
    assert.equal(state.serverDeletes[0].headers.authorization, TOKEN);
    assert.equal(await host.locator('#serverList').isVisible(), false, 'the server card hides after delete');
    state.serverDeleteStatus = 403;
    await host.locator('[data-act="deleteServer"]').click();
    await waitNotice('Press delete server again to delete server ' + GUILD + '. This cannot be undone.');
    await host.locator('[data-act="deleteServer"]').click();
    await waitNotice('Only the server owner can delete a server.');
    assert.equal(state.serverDeletes.length, 2, 'the second delete tried once');
    console.log('D) delete server ok');

    // E) Random range token.
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'roll ');
    await host.locator('[data-token="{random:1-6}"]').click();
    assert.equal(await host.locator('#messages').inputValue(), 'roll {random:1-6}', 'the range button drops the token');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #previewList .render-row .r-text');
      return el && /^roll [1-6]$/.test(el.textContent);
    }, null, { timeout: 5000 });
    await setValue('#messages', 'roll {random:6-1}');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #previewList .render-row .r-text');
      return el && /^roll \d{4}$/.test(el.textContent);
    }, null, { timeout: 5000 });
    console.log('E) random range ok');

    // F) Reload clears the secrets and the lists.
    await openFold('userBox');
    await setValue('#groupDmTokens', 'tok-keep');
    await setValue('#groupDmNicks', USER2 + ': pal');
    await openFold('membersBox');
    await setValue('#memberAddToken', 'secret-keep');
    await setValue('#memberAddUser', USER2);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    await openFold('userBox');
    assert.equal(await host.locator('#groupDmTokens').inputValue(), '', 'the group DM tokens clear on reload');
    assert.equal(await host.locator('#groupDmNicks').inputValue(), '', 'the nicks clear on reload');
    assert.equal(await host.locator('#connectionList').isVisible(), false, 'the connection list is gone on reload');
    assert.equal(await host.locator('#dmList').isVisible(), false, 'the created DM row is gone on reload');
    await openFold('membersBox');
    assert.equal(await host.locator('#memberAddToken').inputValue(), '', 'the add member token clears on reload');
    assert.equal(await host.locator('#memberAddUser').inputValue(), '', 'the add member user clears on reload');
    await openFold('serverBox');
    assert.equal(await host.locator('#serverList').isVisible(), false, 'the server card is gone on reload');
    console.log('F) reload clears secrets ok');

    // G) Renders.
    await tokenSetup(t);
    await openFold('userBox');
    await host.locator('[data-act="loadConnections"]').click();
    await waitNotice('Loaded 2 connections.');
    await host.locator('#connectionList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    await page.screenshot({ path: path.join(outDir, 'panel-round146-1440x900.png') });
    console.log('render: panel-round146-1440x900.png');
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round146-1920x1080.png' },
      { width: 390, height: 844, file: 'panel-round146-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    assert.deepEqual(t.errors, []);
    console.log('round146 ok · create group DM, user connections, add member, delete server and random range');
    await browser.close();
  } catch (error) {
    console.error('round146 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
