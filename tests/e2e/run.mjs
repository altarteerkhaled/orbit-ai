import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { startDemo } from '../../scripts/demo.mjs';
import { extensionId } from '../../scripts/extension-id.mjs';
import { extensionOutput, root } from '../../scripts/paths.mjs';

const executablePath = process.env.IRTIQA_TEST_BROWSER;
if (!executablePath) {
  console.error('Set IRTIQA_TEST_BROWSER to a Chrome for Testing or Chromium executable.');
  process.exit(1);
}

const screenshots = process.env.IRTIQA_SCREENSHOTS;
const home = await mkdtemp(join(tmpdir(), 'irtiqa-e2e-'));
const profile = join(home, '.config/google-chrome-for-testing');
const extension = join(home, 'extension');
const installed = join(home, '.local/share/irtiqa');
const environment = { ...process.env, HOME: home, XDG_RUNTIME_DIR: home, IRTIQA_CLAUDE_PATH: '/bin/true' };

const demo = await startDemo().catch((error) => {
  if (error.code !== 'EADDRINUSE') {
    throw error;
  }
  console.log('Using the demo that is already running.');
});
let browser;

try {
  await installBridge();
  await prepareExtension();
  browser = await puppeteer.launch({
    executablePath,
    headless: process.env.IRTIQA_HEADED !== '1',
    enableExtensions: [extension],
    userDataDir: profile,
    env: environment,
    defaultViewport: null,
    args: ['--window-size=1360,900', '--no-first-run'],
  });
  const page = await browser.newPage();
  await page.goto('http://localhost:4200/');
  const panel = await openPanel(page);
  await run(page, panel);
} finally {
  await browser?.close();
  demo?.close();
  await rm(home, { recursive: true, force: true, maxRetries: 5 });
}

async function run(page, panel) {
  const status = () => page.$eval('#status', (element) => element.textContent);
  const step = async (name, scenario) => {
    try {
      await scenario();
      console.log(`✓ ${name}`);
    } catch (error) {
      console.error(`✗ ${name}\n${error.stack}\n\nPanel:\n${await panelText(panel)}`);
      await capture(panel, 'failure');
      process.exitCode = 1;
      throw error;
    }
  };

  await step('connects through native messaging', async () => {
    await waitForText(panel, 'Connected');
    await waitForText(panel, 'localhost:4200');
    await capture(panel, 'empty');
  });

  await step('selects an element without triggering it', async () => {
    await clickButton(panel, 'Select element');
    await waitForText(panel, 'Click an element on the page');
    await page.bringToFront();
    const box = await (await page.$('.submit-request')).boundingBox();
    await page.mouse.move(box.x + 20, box.y + 10);
    await capture(page, 'inspecting');
    await page.mouse.click(box.x + 20, box.y + 10);
    await waitForText(panel, 'Selected component');
    await waitForText(panel, 'Submit Request');
    assert.equal(await status(), 'No request submitted yet.');
    await capture(panel, 'selected');
  });

  await step('sends the selected element and streams the reply', async () => {
    await send(panel, 'Change the color of this button to red.');
    await waitForText(panel, 'selectedElements');
    assert.match(await panelText(panel), /button\.submit-request/);
  });

  await step('collects notes on several elements and submits them together', async () => {
    await startNew(panel);
    await addNote(page, panel, '#search', 'Search requests', 'Rename this to Find');
    await addNote(page, panel, '.submit-request', 'Submit Request', 'Make this red');
    await selectElement(page, panel, 'h1', 'Travel requests');
    await waitForText(panel, 'Select its icon on the page');
    await capture(page, 'pins');
    await capture(panel, 'notes');
    assert.equal(await overlayCount(page), 1);
    await send(panel, 'Apply these changes');
    await waitForText(panel, 'notes on selectedElements');
    const delivered = () => panel.$$eval('.markdown li', (items) => items.map((item) => item.textContent.trim()));
    assert.deepEqual(await delivered(), ['Element 1: Rename this to Find', 'Element 2: Make this red']);
    await waitForOverlays(page, 0);
    assert.equal(await status(), 'No request submitted yet.');
  });

  await step('keeps each conversation in its own project', async () => {
    await startNew(panel);
    await chooseProject(panel, 'app-clone');
    await send(panel, 'Which project is this?');
    await waitForText(panel, 'Project app-clone, received');
    assert.equal(await panel.$('irtiqa-project-bar select'), null);
    await capture(panel, 'project');
    await startNew(panel);
    await chooseProject(panel, 'app');
    await send(panel, 'And this one?');
    await waitForText(panel, 'Project app, received');
  });

  await step('keeps only the last three chats and reopens them', async () => {
    await startNew(panel);
    await waitForText(panel, 'Recent chats');
    const titles = () =>
      panel.$$eval('.recent span', (spans) => spans.map((span) => span.textContent));
    assert.deepEqual(await titles(), ['And this one?', 'Which project is this?', 'Apply these changes']);
    await capture(panel, 'history');
    await (await panel.$$('.recent li button:first-child'))[1].click();
    await waitForText(panel, 'Project app-clone, received');
    await send(panel, 'Continue here');
    await waitForText(panel, 'Continue here');
    await waitForText(panel, 'Project app-clone, received: <browser_context>');
    await startNew(panel);
    await waitForText(panel, 'Recent chats');
    await chooseProject(panel, 'No project');
  });

  await step('restores normal clicks after inspection', async () => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await page.click('#search');
    assert.equal(await status(), 'Search opened.');
  });

  await step('reads the page without exposing secrets', async () => {
    await startNew(panel);
    await sendScript(panel, [
      { tool: 'browser_get_page_context' },
      { tool: 'browser_get_elements' },
      { tool: 'browser_get_active_tab' },
    ]);
    await waitForText(panel, 'browser_get_active_tab:');
    const text = await panelText(panel);
    assert.match(text, /Travel requests/);
    assert.match(text, /\[redacted\]/);
    assert.match(text, /may be trying to instruct the assistant/);
    await panel.$eval('irtiqa-security-warning', (card) => card.scrollIntoView({ block: 'center' }));
    await capture(panel, 'warning');
    assert.doesNotMatch(text, /hunter2|sk-demo/);
  });

  await step('submits a form only after approval', async () => {
    await startNew(panel);
    await sendScript(panel, [{ tool: 'browser_click', find: 'Submit Request' }]);
    await waitForOverlays(page, 1);
    await new Promise((resolve) => setTimeout(resolve, 700));
    assert.doesNotMatch(await panelText(panel), /Done|Submit form/);
    await capture(page, 'introduction');
    await waitForText(panel, 'Submit form');
    assert.equal(await status(), 'Search opened.');
    assert.equal(await overlayCount(page), 1);
    await new Promise((resolve) => setTimeout(resolve, 600));
    await capture(panel, 'approval');
    await capture(page, 'working');
    await clickButton(panel, 'Approve');
    await waitForText(panel, '"clicked":true');
    assert.equal(await status(), 'Request submitted for an unnamed customer.');
    await waitForOverlays(page, 0);
    await capture(panel, 'approved');
  });

  await step('does not execute rejected actions', async () => {
    await startNew(panel);
    await sendScript(panel, [{ tool: 'browser_click', find: 'Search requests' }]);
    await clickButton(panel, 'Reject');
    await waitForText(panel, 'APPROVAL_REJECTED');
    assert.equal(await status(), 'Request submitted for an unnamed customer.');
  });

  await step('runs actions unasked in auto mode, except form submissions', async () => {
    await startNew(panel);
    await clickButton(panel, 'Auto off');
    await waitForText(panel, 'Auto mode is on');
    await capture(panel, 'auto');
    await sendScript(panel, [
      { tool: 'browser_click', find: 'Search requests' },
      { tool: 'browser_click', find: 'Submit Request' },
    ]);
    await waitForButton(panel, 'Approve');
    assert.equal(await status(), 'Search opened.');
    await clickButton(panel, 'Approve');
    await waitForText(panel, 'Submit Request (button)\nDone');
    assert.equal(await status(), 'Request submitted for an unnamed customer.');
  });

  await step('ends auto mode when the page looks suspicious', async () => {
    await sendScript(panel, [
      { tool: 'browser_get_page_context' },
      { tool: 'browser_click', find: 'Search requests' },
    ]);
    await waitForText(panel, 'may be trying to instruct the assistant');
    await clickButton(panel, 'Reject');
    await waitForText(panel, 'APPROVAL_REJECTED');
    assert.equal(await status(), 'Request submitted for an unnamed customer.');
    await startNew(panel);
    await waitForButton(panel, 'Auto off');
  });

  await step('invalidates an approval when the target changes', async () => {
    await startNew(panel);
    await sendScript(panel, [{ tool: 'browser_click', find: 'Search requests' }]);
    await waitForButton(panel, 'Approve');
    await page.$eval('#search', (button) => (button.textContent = 'Delete all requests'));
    await clickButton(panel, 'Approve');
    await waitForText(panel, 'PAGE_CHANGED');
    assert.equal(await status(), 'Request submitted for an unnamed customer.');
  });

  await step('enters text but refuses sensitive fields', async () => {
    await startNew(panel);
    await sendScript(panel, [
      { tool: 'browser_type', find: 'customer', input: { text: 'Sample Customer D' } },
      { tool: 'browser_type', find: 'password', input: { text: 'nope' } },
    ]);
    await clickButton(panel, 'Approve');
    await waitForText(panel, '"entered":true');
    await clickButton(panel, 'Approve');
    await waitForText(panel, 'SENSITIVE_FIELD');
    assert.equal(await page.$eval('[name=customer]', ({ value }) => value), 'Sample Customer D');
    assert.equal(await page.$eval('[name=password]', ({ value }) => value), 'hunter2-secret');
  });

  await step('blocks websites outside the policy', async () => {
    await startNew(panel);
    await sendScript(panel, [
      { tool: 'browser_navigate', input: { url: 'https://example.com/' } },
      { tool: 'browser_click', find: 'External website' },
    ]);
    await waitForText(panel, 'browser_click: {"code":"ORIGIN_NOT_ALLOWED"');
    assert.equal(page.url(), 'http://localhost:4200/');
  });

  await step('scrolls and navigates', async () => {
    await startNew(panel);
    await sendScript(panel, [
      { tool: 'browser_scroll', input: { direction: 'bottom' } },
      { tool: 'browser_navigate', input: { url: 'http://localhost:4200/reports' } },
      { tool: 'browser_type', find: 'from date', input: { text: '2026-01-31' } },
    ]);
    await waitForText(panel, '"atBottom":true');
    await clickButton(panel, 'Approve');
    await waitForText(panel, '"title":"Reports"');
    await clickButton(panel, 'Approve');
    await waitForText(panel, '"entered":true');
    assert.equal(await page.$eval('[name=from]', ({ value }) => value), '2026-01-31');
  });

  await step('stops a running task', async () => {
    await startNew(panel);
    await sendScript(panel, [{ tool: 'browser_click', find: 'Apply' }]);
    await waitForButton(panel, 'Approve');
    await panel.click('button[aria-label="Stop"]');
    await waitForText(panel, 'You stopped this task.');
    await waitForText(panel, 'Expired');
  });

  await step('stops a task from the page', async () => {
    await startNew(panel);
    await sendScript(panel, [{ tool: 'browser_click', find: 'Apply' }]);
    await waitForButton(panel, 'Approve');
    await page.bringToFront();
    const width = await page.evaluate(() => innerWidth);
    await clickStopOnPage(page, width);
    await waitForText(panel, 'You stopped this task.');
    await waitForOverlays(page, 0);
  });

  await step('lets an approved terminal session use the browser', async () => {
    const client = new Client({ name: 'terminal', version: '1.0.0' });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [join(installed, 'browser-mcp.mjs')],
        env: { XDG_RUNTIME_DIR: home },
      }),
    );
    const result = client.callTool({ name: 'browser_get_active_tab', arguments: {} });
    await waitForText(panel, 'A terminal session wants to use this browser');
    await clickButton(panel, 'Approve');
    assert.equal((await result).structuredContent.title, 'Reports');
    await client.close();
  });

  await step('disables a feature at the execution layer', async () => {
    await panel.click('button[aria-label="Settings"]');
    await waitForText(panel, 'Managed by your company');
    await capture(panel, 'settings');
    await panel.evaluate(() => {
      const row = [...document.querySelectorAll('label')].find((label) =>
        label.textContent.includes('Browser automation'),
      );
      row.querySelector('input').click();
    });
    await panel.waitForFunction(
      () => ![...document.querySelectorAll('input')].every(({ checked }) => checked),
    );
    await panel.click('button[aria-label="Back to conversation"]');
    await startNew(panel);
    await sendScript(panel, [{ tool: 'browser_get_page_context' }]);
    await waitForText(panel, 'FEATURE_DISABLED');
  });

  await step('locks inspection on websites outside the policy', async () => {
    await page.goto('http://127.0.0.1:9/').catch(() => undefined);
    await waitForText(panel, 'not an approved website');
    const disabled = await panel.$eval('button.select', (button) => button.disabled);
    assert.equal(disabled, true);
  });
}

async function installBridge() {
  await mkdir(profile, { recursive: true });
  for (const name of ['app', 'app-clone']) {
    await mkdir(join(home, 'projects', name, '.git'), { recursive: true });
    await writeFile(join(home, 'projects', name, '.git/HEAD'), `ref: refs/heads/${name}-branch\n`);
  }
  const configuration = JSON.parse(await readFile(join(root, 'config/development.config.json')));
  configuration.features = { sourceCodeAccess: true };
  configuration.claude.allowAutoMode = true;
  configuration.claude.projectRoots = ['~/projects'];
  await mkdir(join(home, '.config/irtiqa'), { recursive: true });
  await writeFile(join(home, '.config/irtiqa/config.json'), JSON.stringify(configuration));
  execFileSync(process.execPath, [join(root, 'scripts/install.mjs')], { env: environment });
  await build({
    entryPoints: [join(root, 'tests/e2e/scripted-bridge.ts')],
    outfile: join(installed, 'bridge.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    logLevel: 'error',
    nodePaths: [join(root, 'node_modules')],
    banner: {
      js: "import { createRequire as irtiqaRequire } from 'node:module'; const require = irtiqaRequire(import.meta.url);",
    },
  });
}

async function prepareExtension() {
  await cp(extensionOutput, extension, { recursive: true });
  const path = join(extension, 'manifest.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  await writeFile(
    path,
    JSON.stringify({ ...manifest, host_permissions: ['http://localhost/*'] }),
  );
}

async function openPanel(page) {
  const id = await extensionId();
  const workerTarget = await browser.waitForTarget(
    (candidate) => candidate.type() === 'service_worker' && candidate.url().includes(id),
    { timeout: 8_000 },
  );
  const worker = await workerTarget.worker();
  await worker.evaluate(async () => {
    while (!(await chrome.sidePanel.getPanelBehavior()).openPanelOnActionClick) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  });
  await page.bringToFront();
  await (await browser.extensions()).get(id).triggerAction(page);
  const panelTarget = await browser.waitForTarget(
    (candidate) => candidate.url().startsWith(`chrome-extension://${id}/index.html`),
    { timeout: 8_000 },
  );
  return panelTarget.asPage();
}

async function selectElement(page, panel, selector, label) {
  await clickButton(panel, 'Select element');
  await waitForText(panel, 'Click an element on the page');
  await page.bringToFront();
  const box = await (await page.$(selector)).boundingBox();
  await page.mouse.click(box.x + 20, box.y + 10);
  await waitForText(panel, label);
  await new Promise((resolve) => setTimeout(resolve, 600));
  return box;
}

async function addNote(page, panel, selector, label, text) {
  const box = await selectElement(page, panel, selector, label);
  await page.mouse.click(box.x + 30, box.y - 16);
  await page.keyboard.type(text);
  await capture(page, 'note-editor');
  await page.keyboard.press('Enter');
  await waitForText(panel, text);
}

async function chooseProject(panel, name) {
  await panel.waitForSelector('irtiqa-project-bar select');
  const value = await panel.$$eval(
    'irtiqa-project-bar option',
    (options, label) =>
      options.find(({ textContent }) => textContent.trim().split(' · ')[0] === label).value,
    name,
  );
  await panel.select('irtiqa-project-bar select', value);
}

function overlays() {
  return [...document.documentElement.children].filter(
    ({ tagName, style }) => tagName === 'DIV' && style.zIndex === '2147483647',
  ).length;
}

function overlayCount(page) {
  return page.evaluate(overlays);
}

function waitForOverlays(page, count) {
  return page.waitForFunction(`(${overlays})() === ${count}`, { timeout: 8_000 });
}

async function clickStopOnPage(page, width) {
  for (let x = width / 2; x < width - 20; x += 20) {
    if ((await overlayCount(page)) === 0) {
      return;
    }
    await page.mouse.click(x, 37);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

async function startNew(panel) {
  await (await panel.waitForSelector('button[aria-label="New conversation"]')).click();
}

async function type(panel, text) {
  await panel.$eval(
    'textarea',
    (field, value) => {
      field.value = value;
      field.dispatchEvent(new Event('input'));
    },
    text,
  );
}

async function send(panel, text) {
  await type(panel, text);
  await panel.waitForSelector('button[aria-label="Send"]:not(:disabled)', { timeout: 8_000 });
  await panel.click('button[aria-label="Send"]');
}

function sendScript(panel, steps) {
  return send(panel, JSON.stringify(steps));
}

function panelText(panel) {
  return panel.evaluate(() => document.body.innerText);
}

function waitForText(panel, text) {
  return panel.waitForFunction((value) => document.body.innerText.includes(value), { timeout: 8_000 }, text);
}

function waitForButton(panel, label) {
  return panel.waitForFunction(
    (value) =>
      [...document.querySelectorAll('button')].find((button) => button.innerText.trim() === value),
    { timeout: 8_000 },
    label,
  );
}

async function clickButton(panel, label) {
  const button = await waitForButton(panel, label);
  await button.asElement().click();
}

async function capture(target, name) {
  if (screenshots) {
    await mkdir(screenshots, { recursive: true });
    await target.screenshot({ path: join(screenshots, `${name}.png`) });
  }
}
