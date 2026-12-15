// From the repository root: node website/scripts/capture-guide-media.mjs [scene ...]
// Requires frontend and website dependencies, Playwright's ffmpeg, Chrome, ffmpeg and ffprobe.
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { installFixtures, email, ssg, term, report } from './guide-fixtures.mjs';

const frontend = resolve(import.meta.dirname, '../../frontend');
const publicDir = resolve(import.meta.dirname, '../public');
const videos = resolve(publicDir, 'videos/guides');
const require = createRequire(import.meta.url);
const { chromium } = require(resolve(frontend, 'node_modules/@playwright/test/index.js'));
const baseURL = 'http://127.0.0.1:5179';
const palette = { violet: '#7c3aed', amber: '#d97706', cyan: '#0891b2', emerald: '#059669' };
const feedback = 'Juan listens to every member. Share the agenda a day earlier to give us time to prepare.';
const note = 'Confirmed the report and presentation slides in the shared folder.';

const screenshots = {
  login: '/login',
  'select-organization': '/select-organization',
  dashboard: '/member/dashboard',
  'accomplishment-modal': '/member/accomplishments',
  'evaluation-rubric': '/member/evaluations/101',
  'results-scorecard': '/member/results',
  'organization-setup': '/admin/organization',
  'members-and-roles': '/admin/users',
  'form-builder': '/admin/forms',
  'assignment-rules': '/admin/forms',
  'accomplishment-review': '/admin/accomplishments',
  'analytics-overview': '/admin/analytics',
  'release-results': '/admin/forms',
  'audit-logs': '/admin/audit-log',
};
const movies = {
  'officer-login-org': '/login',
  'officer-accomplishments': '/member/accomplishments',
  'officer-evaluation-flow': '/member/evaluations',
  'officer-results': '/member/results',
  'admin-org-and-roles': '/admin/organization',
  'admin-form-and-rules': '/admin/forms',
  'admin-verification': '/admin/accomplishments',
  'admin-cycle-release-audit': '/admin/analytics',
};

function cursor() {
  const dot = document.createElement('div');
  dot.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;width:16px;height:16px;border-radius:50%;background:#7c3aed;border:2px solid white;box-shadow:0 1px 5px #17255466;transform:translate(-50%,-50%);transition:left 140ms ease-out,top 140ms ease-out;left:50%;top:90%';
  addEventListener('DOMContentLoaded', () => document.body.append(dot));
  addEventListener('mousemove', e => {
    dot.style.left = e.clientX + 'px';
    dot.style.top = e.clientY + 'px';
  }, true);
  addEventListener('pointerdown', () => {
    const ring = dot.cloneNode();
    ring.style.background = '#7c3aed55';
    ring.style.borderColor = '#7c3aed';
    dot.after(ring);
    ring.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(-50%,-50%) scale(3.6)', opacity: 0 }], { duration: 480, easing: 'ease-out' })
      .onfinish = () => ring.remove();
  }, true);
}

// Use the same interactions for stills and motion. Only videos need a reading pause.
function controls(page, recording) {
  const text = name => page.getByText(name, { exact: true });
  const button = name => page.getByRole('button', { name, exact: true });
  const tab = name => page.getByRole('tab', { name });
  const dialog = page.getByRole('dialog');
  const card = page.locator('.mantine-Card-root').filter({ has: text(term) });
  const pause = (ms = 500) => recording ? delay(ms) : Promise.resolve();
  async function point(loc, beside = false) {
    await loc.hover();
    if (beside) {
      const { x, y } = await loc.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const { right, top, height } = range.getBoundingClientRect();
        return { x: Math.min(innerWidth - 16, right + 16), y: top + height / 2 };
      });
      await page.mouse.move(x, y);
    }
    await pause(200);
  }
  async function click(loc, twice = false) {
    if (recording) await point(loc);
    if (twice) await loc.dblclick();
    else await loc.click();
    await pause(420);
  }
  async function type(loc, value, speed = 25) {
    if (recording) {
      await point(loc);
      await loc.click();
      if (!speed) await loc.fill(value);
      else if (value.length < 36) await loc.pressSequentially(value, { delay: speed });
      else {
        // Batch long prose into small keystroke groups. Per-key transport
        // latency varies substantially when the video encoder is busy.
        for (const chunk of value.match(/.{1,4}/g)) {
          await page.keyboard.insertText(chunk);
          await delay(speed * chunk.length);
        }
      }
      await pause(400);
    } else await loc.fill(value);
  }
  async function select(loc, value) {
    await click(loc);
    await click(page.getByRole('option', { name: value, exact: true }));
  }
  async function login() {
    await type(page.locator('#email'), email, 42);
    await type(page.locator('#password'), 'DemoPass2026!', 55);
  }
  async function accomplishment() {
    await click(button('Add Accomplishment'));
    await type(dialog.locator('#title'), report.title, 16);
    await select(dialog.getByRole('combobox'), 'Presentation');
    await type(dialog.locator('#date_completed'), report.date_completed, 0);
    await type(dialog.locator('#description'), report.description, 6);
    await type(dialog.locator('#proof'), report.proof_link, 0);
  }
  async function rubric() {
    await click(button('Next'));
    for (const id of ['#q21-5', '#q22-4', '#q23-5']) await click(page.locator(id));
    await type(page.getByPlaceholder('Elaborate here...'), feedback, 13);
  }
  async function roles() {
    await click(page.getByRole('row').filter({ hasText: email }).getByRole('button'));
    await click(text('Manage Roles'));
    await text('Grant New Role').waitFor();
  }
  async function review() {
    await click(page.getByRole('row').filter({ hasText: report.title }).getByRole('button'));
    const proof = dialog.getByRole('link', { name: 'View Documentation' });
    await proof.waitFor();
    if (recording) {
      await point(proof, true);
      await pause(850);
    }
    await type(dialog.locator('textarea'), note, 27);
  }
  async function release() {
    await click(card.getByRole('button'));
    await click(text('Release Results'));
    await button('Yes, Release Results').waitFor();
  }
  async function editor() {
    await click(card, true);
    await text('Question Text').first().waitFor();
  }
  async function rule() {
    await click(tab('Assignments'));
    const fields = page.getByRole('combobox');
    await select(fields.nth(0), 'Committee on Research');
    await select(fields.nth(2), 'Committee on Research');
  }
  return { text, button, tab, dialog, pause, point, click, select, login, accomplishment, rubric, roles, review, release, editor, rule };
}

// Fit tall desktop sections with browser CSS zoom. Keep the viewport and overlay
// in CSS pixels and leave the application's markup, labels and data untouched.
async function zoom(page, scale, selector = 'main') {
  await page.locator(selector).evaluate((el, factor) => { el.style.zoom = factor; }, scale);
}
async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img => img.decode().catch(() => {})));
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  await delay(450);
}
async function still(page, scene) {
  const ui = controls(page, false);
  const { text, button, tab, dialog } = ui;
  const parent = loc => loc.locator('..');
  const card = name => page.locator('.mantine-Card-root').filter({ has: text(name) });
  const field = id => parent(dialog.locator('label[for="' + id + '"]'));
  const section = name => page.locator('main .bg-card.rounded-xl').filter({ has: text(name) });
  // Each group is one badge and one or more separate DOM regions. Split
  // disconnected controls so no box cuts across an unrelated control.
  switch (scene) {
    case 'login':
      await ui.login();
      return [
        ['violet', [parent(page.locator('label[for=email]')), page.locator('#password')]],
        ['amber', [button('Sign In')]],
      ];
    case 'select-organization':
      return [['violet', [card(ssg)]], ['amber', [button('Join Organization'), button('Create New Organization')]]];
    case 'dashboard':
      await page.locator('.evaluation-card').first().waitFor();
      return [
        ['violet', [parent(card('Completed This Term'))]],
        ['amber', [page.locator('.evaluation-card')]],
        ['cyan', [page.locator('nav a[href^="/member/"]')]],
      ];
    case 'accomplishment-modal':
      await ui.accomplishment();
      return [
        ['violet', [field('title'), field('date_completed')]],
        ['amber', [field('description'), field('proof')]],
        ['emerald', [button('Submit')]],
      ];
    case 'evaluation-rubric':
      await zoom(page, 0.85);
      await ui.rubric();
      await button('Submit').evaluate(el => el.scrollIntoView({ block: 'end' }));
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      return [
        ['violet', [page.getByRole('radiogroup')]],
        ['amber', [page.getByPlaceholder('Elaborate here...')]],
        ['emerald', [button('Save Draft'), button('Submit')]],
      ];
    case 'results-scorecard':
      await ui.select(page.getByRole('combobox'), term);
      await zoom(page, 0.81);
      return [
        ['violet', [section('Overall Performance Score')], [page.getByRole('combobox')]],
        ['cyan', [section('Score by Category')]],
        ['amber', [section('Feedback Highlights')], [section('Evaluation History')]],
      ];
    case 'organization-setup':
      await zoom(page, 0.765);
      return [
        ['violet', [button('Add Unit'), button('Add Unit Type'), button('Add Position Type')]],
        ['amber', [page.getByRole('tabpanel').locator('.grid').first()]],
        ['cyan', [tab(/Join Requests/)]],
      ];
    case 'members-and-roles':
      await ui.roles();
      return [
        ['violet', [dialog.getByRole('heading')]],
        ['amber', [parent(text('Current Assignments'))]],
        ['emerald', [parent(text('Grant New Role'))]],
      ];
    case 'form-builder':
      await zoom(page, 0.88);
      await ui.editor();
      return [
        ['violet', [card('Add Question Types')]],
        ['amber', [parent(parent(text('Question Text').first()))]],
        ['cyan', [card(term).locator(':scope > div').first()]],
      ];
    case 'assignment-rules':
      await zoom(page, 0.85);
      await ui.editor();
      await ui.rule();
      await button('Generate Assignments').waitFor();
      return [
        ['violet', [page.getByRole('combobox'), text('Evaluator (Who evaluates)'), text('Evaluatee (Who gets evaluated)')],
          [page.locator('label').filter({ hasText: 'Exclude self-evaluation' })]],
        ['amber', [button('Add Rule')], [parent(page.getByText(/^Saved Rules/))]],
        ['cyan', [button('Generate Assignments')]],
      ];
    case 'accomplishment-review':
      await ui.review();
      return [
        ['violet', [parent(dialog.getByText('Title', { exact: true })), parent(dialog.getByText('Proof Link', { exact: true }))]],
        ['amber', [dialog.getByText(/Accomplishment Comments/), dialog.locator('textarea')]],
        ['emerald', [button('Verify'), button('Reject')]],
      ];
    case 'analytics-overview':
      await text('Performance by Unit').waitFor();
      await zoom(page, 0.73);
      await page.locator('.recharts-bar-rectangle').first().waitFor();
      await delay(1600);
      return [
        ['cyan', [card('Overall Score'), card('Participation Rate')]],
        ['violet', [card('Top Performers'), card('Performance by Unit')]],
        ['amber', [page.getByRole('combobox'), button('Export')]],
      ];
    case 'release-results':
      await ui.release();
      return [
        ['violet', [dialog.getByRole('heading'), dialog.locator('p')]],
        ['amber', [button('Yes, Release Results')]],
      ];
    case 'audit-logs':
      await zoom(page, 0.9);
      await text('Evaluation: Results Released').waitFor();
      return [
        ['violet', [page.getByPlaceholder(/Search by user/), page.getByRole('combobox')]],
        ['cyan', [page.getByRole('table')]],
      ];
  }
}

// Runs in Chrome after layout. Rectangles are in viewport coordinates, before DPR scaling.
function annotate({ groups, palette }) {
  const rect = ({ left, top, right, bottom }) => ({ left, top, right, bottom });
  const obstacles = [];
  const root = document.querySelector('[role=dialog]') ?? document.body;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.textContent.trim() || !node.parentElement.checkVisibility({ opacityProperty: true })) continue;
    range.selectNodeContents(node);
    obstacles.push(...Array.from(range.getClientRects(), rect));
  }
  for (const el of document.querySelectorAll('button,input,textarea,select,svg,[role=button],[role=progressbar],img')) {
    if (el.checkVisibility({ opacityProperty: true })) obstacles.push(rect(el.getBoundingClientRect()));
  }

  const boxes = groups.map(({ regions }) => regions.map(elements => {
    const rects = elements.map(el => {
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height || !root.contains(el) || !el.checkVisibility({ opacityProperty: true })) {
        throw Error('Hidden target: ' + el.outerHTML.slice(0, 120));
      }
      if (root !== document.body && el.matches('h2,p')) {
        // Mantine's title box extends behind the absolutely positioned close button.
        range.selectNodeContents(el);
        return range.getBoundingClientRect();
      }
      return box;
    });
    const box = {
      left: Math.floor(Math.min(...rects.map(r => r.left))) - 5,
      top: Math.floor(Math.min(...rects.map(r => r.top))) - 5,
      right: Math.ceil(Math.max(...rects.map(r => r.right))) + 5,
      bottom: Math.ceil(Math.max(...rects.map(r => r.bottom))) + 5,
    };
    if (box.left < 2 || box.top < 2 || box.right > innerWidth - 2 || box.bottom > innerHeight - 2) {
      throw Error('Highlight outside viewport: ' + JSON.stringify(box) + ' ' + elements[0].outerHTML.slice(0, 110));
    }
    return box;
  }));
  const NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, parent) {
    const el = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    parent.appendChild(el);
    return el;
  }
  const overlay = svg('svg', { width: innerWidth, height: innerHeight, 'aria-hidden': true }, document.body);
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const colors = groups.map(g => palette[g.color]);
  for (const [i, regions] of boxes.entries()) {
    for (const { left, top, right, bottom } of regions) {
      svg('rect', { x: left, y: top, width: right - left, height: bottom - top, rx: 10,
        stroke: colors[i], 'stroke-width': 2.5, fill: colors[i], 'fill-opacity': 0.035 }, overlay);
    }
  }

  // Search along each edge. Check the entire arrow corridor (including the
  // triangular tip), not just its endpoints. Prefer external badges, then
  // clear points straddling a border if there is no free margin.
  const used = [];
  function intersects(a, b) {
    return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
  }
  function place(box) {
    const { left, top, right, bottom } = box;
    const candidates = [];
    for (const distance of [39, 0, -39]) {
      for (let offset = 16; offset <= Math.max(right - left, bottom - top) / 2 + 4; offset += 6) {
        for (const x of [left + offset, right - offset]) {
          if (x >= left + 12 && x <= right - 12) {
            candidates.push([x, top - distance, x, top], [x, bottom + distance, x, bottom]);
          }
        }
        for (const y of [top + offset, bottom - offset]) {
          if (y >= top + 12 && y <= bottom - 12) {
            candidates.push([left - distance, y, left, y], [right + distance, y, right, y]);
          }
        }
      }
    }
    for (const [x, y, tx, ty] of candidates) {
      if (x < 24 || x > innerWidth - 24 || y < 24 || y > innerHeight - 24) continue;
      const badge = { left: x - 21, top: y - 21, right: x + 21, bottom: y + 21 };
      const line = { left: Math.min(x, tx) - 5, top: Math.min(y, ty) - 5,
        right: Math.max(x, tx) + 5, bottom: Math.max(y, ty) + 5 };
      if ([...obstacles, ...used].some(r => intersects(r, badge) || intersects(r, line))) continue;
      if (boxes.flat().some(r => r !== box && (intersects(r, badge) || intersects(r, line)))) continue;
      used.push(badge, line);
      return { x, y, tx, ty };
    }
    throw Error('No safe badge location for ' + JSON.stringify(box));
  }
  return boxes.map((regions, i) => {
    const { x, y, tx, ty } = place(regions[0]);
    const color = colors[i];
    if (x !== tx || y !== ty) {
      const dx = Math.sign(tx - x), dy = Math.sign(ty - y);
      const bx = tx - 9 * dx, by = ty - 9 * dy;
      svg('line', { x1: x, y1: y, x2: bx, y2: by, stroke: color, 'stroke-width': 2.5 }, overlay);
      svg('polygon', { points: [tx, ty, bx + 5 * dy, by - 5 * dx, bx - 5 * dy, by + 5 * dx].join(' '), fill: color }, overlay);
    }
    svg('circle', { cx: x, cy: y, r: 16, fill: color, stroke: 'white', 'stroke-width': 3,
      style: 'filter:drop-shadow(0 2px 2px #17255440)' }, overlay);
    svg('text', { x, y: y + 6, 'text-anchor': 'middle', fill: 'white',
      style: 'font: bold 17px Arial,sans-serif' }, overlay).textContent = i + 1;
    return { number: i + 1, color: groups[i].color, regions, badge: [x, y], tip: [tx, ty] };
  });
}

async function screenshot(page, scene, path) {
  const targets = await still(page, scene);
  await page.mouse.move(1, 1);
  await page.evaluate(() => {
    document.activeElement?.blur();
    document.getSelection()?.removeAllRanges();
    for (const el of document.querySelectorAll('input, textarea')) el.scrollLeft = el.scrollTop = 0;
  });
  await settle(page);
  const groups = [];
  for (const [color, ...parts] of targets) {
    const regions = [];
    for (const locators of parts) {
      const elements = [];
      for (const loc of locators) {
        await loc.first().waitFor();
        elements.push(...await loc.elementHandles());
      }
      regions.push(elements);
    }
    groups.push({ color, regions });
  }
  const measured = await page.evaluate(annotate, { groups, palette });
  const file = resolve(publicDir, 'images/guides', path.startsWith('/admin/') ? 'admin' : 'officer', scene + '.png');
  await mkdir(dirname(file), { recursive: true });
  await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
  const { width, height } = await sharp(file).metadata();
  assert.deepEqual([width, height], [2560, 1600]);
  console.log(scene + '.png', width + 'x' + height, (await stat(file)).size, 'bytes', JSON.stringify(measured));
}

async function walkthrough(page, scene) {
  const ui = controls(page, true);
  const { text, button, tab, dialog, pause, point, click } = ui;
  const nav = name => page.locator('nav a[href="/admin/' + name + '"]');
  async function inspect(loc, ms = 800) {
    await loc.evaluate(el => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    await pause(600);
    await point(loc, true);
    await pause(ms);
  }
  await pause(750);
  switch (scene) {
    case 'officer-login-org':
      await ui.login();
      await click(button('Sign In'));
      await text(ssg).waitFor();
      await pause(700);
      await click(text(ssg));
      await page.waitForURL('**/member/dashboard');
      await text('Completed This Term').waitFor();
      break;
    case 'officer-accomplishments':
      await ui.accomplishment();
      await click(button('Submit'));
      await dialog.waitFor({ state: 'hidden' });
      await text(report.title).waitFor();
      break;
    case 'officer-evaluation-flow':
      await click(button('Start'));
      await text('Student Consultation Forum').waitFor();
      await pause(900);
      await ui.rubric();
      await click(button('Submit'));
      await pause(450);
      await click(button('Confirm Submit'));
      await page.waitForURL('**/member/evaluations');
      await text('Evaluation Submitted').waitFor();
      break;
    case 'officer-results':
      await point(text('Overall Performance Score'), true);
      await pause(850);
      await inspect(text('Score by Category'));
      await inspect(text('Feedback Highlights'));
      await inspect(text('Evaluation History'));
      break;
    case 'admin-org-and-roles':
      await inspect(text('Position Types'));
      await click(tab(/Join Requests/));
      await text('Pending Join Requests').waitFor();
      await pause(850);
      await click(nav('users'));
      await pause(700);
      await ui.roles();
      await point(text('Current Assignments'), true);
      break;
    case 'admin-form-and-rules':
      await ui.editor();
      await point(text('Weight').first(), true);
      await pause(800);
      await ui.rule();
      await click(button('Add Rule'));
      await page.getByText(/^Saved Rules.*2/).waitFor();
      await inspect(page.getByText(/^\[Committee on Research/), 400);
      break;
    case 'admin-verification':
      await ui.review();
      await click(button('Verify'));
      await dialog.waitFor({ state: 'hidden' });
      await click(tab(/Verified/));
      await page.getByRole('row').filter({ hasText: report.title }).waitFor();
      break;
    case 'admin-cycle-release-audit':
      await point(text('Participation Rate'), true);
      await pause(850);
      await inspect(text('Performance by Unit'));
      await click(nav('forms'));
      await pause(500);
      await ui.release();
      await pause(650);
      await click(button('Yes, Release Results'));
      await text('Results Released').first().waitFor();
      await pause(500);
      await click(nav('audit-log'));
      await point(text('Evaluation: Results Released'), true);
      break;
  }
  await pause(1250);
}

function probe(file) {
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries',
    'stream=codec_name,width,height,pix_fmt:format=duration,size', '-of', 'json', file],
  { encoding: 'utf8', windowsHide: true }));
}
async function transcode(raw, scene, seconds) {
  // Keep the previous playable video available until its replacement passes ffprobe.
  const file = resolve(dirname(raw), scene + '.mp4');
  // Remove Vite/React startup, retaining the lead-in before the first interaction.
  const start = Math.max(0, Number(probe(raw).format.duration) - seconds);
  const speed = Math.max(1, seconds / 12);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', start.toFixed(3), '-i', raw, '-c:v', 'libx264',
    '-vf', 'setpts=PTS/' + speed, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-crf', '24', '-preset', 'medium', '-an', file],
  { windowsHide: true });
  const { streams, format } = probe(file);
  assert.deepEqual(streams, [{ codec_name: 'h264', width: 1280, height: 720, pix_fmt: 'yuv420p' }]);
  assert(format.duration >= 5 && format.duration <= 15, 'Unexpected duration ' + format.duration);
  await rename(file, resolve(videos, scene + '.mp4'));
  console.log(scene + '.mp4', 'H.264 1280x720', format.duration + 's', format.size, 'bytes');
  await rm(raw);
}

async function capture(browser, scene, path, temp) {
  const recording = scene in movies;
  const viewport = { width: 1280, height: recording ? 720 : 800 };
  const context = await browser.newContext({
    baseURL, viewport, deviceScaleFactor: recording ? 1 : 2, colorScheme: 'light',
    locale: 'en-US', timezoneId: 'Asia/Manila', serviceWorkers: 'block',
    ...(recording && { recordVideo: { dir: temp, size: viewport } }),
  });
  const page = await context.newPage();
  const errors = await installFixtures(page, path, scene);
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  let seconds;
  try {
    await page.addInitScript(active => {
      localStorage.setItem('mantine-color-scheme-value', 'light');
      if (active) localStorage.setItem('activeOrganizationId', '1');
    }, /^\/(admin|member)\//.test(path));
    if (recording) await page.addInitScript(cursor);
    if (path === '/login') {
      // AuthLayout requests the hoisted WASM (0.62), but the React player
      // depends on a newer ABI. Serve its own installed binary during capture.
      const player = createRequire(resolve(frontend, 'node_modules/@lottiefiles/dotlottie-react/package.json'));
      const wasm = resolve(dirname(player.resolve('@lottiefiles/dotlottie-web')), 'dotlottie-player.wasm');
      await page.route('**/dotlottie-player.wasm', route => route.fulfill({ path: wasm, contentType: 'application/wasm' }));
    }
    await page.goto(path, { timeout: 30000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 });
    await settle(page);
    assert.equal(new URL(page.url()).pathname, path);
    if (recording) {
      const start = performance.now();
      await walkthrough(page, scene);
      seconds = (performance.now() - start) / 1000;
    } else await screenshot(page, scene, path);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(scene, page.url(), errors, (await page.locator('body').innerText()).slice(-900));
    throw error;
  } finally {
    await context.close();
  }
  if (recording) await transcode(await page.video().path(), scene, seconds);
}

async function main() {
  const all = { ...screenshots, ...movies };
  const scenes = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(all);
  for (const scene of scenes) assert(Object.hasOwn(all, scene), 'Unknown scene ' + scene);
  await mkdir(videos, { recursive: true });
  const temp = await mkdtemp(resolve(videos, '.guide-'));
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5179', '--strictPort'], {
    cwd: frontend, env: { ...process.env, VITE_API_BASE_URL: '/api', NO_COLOR: '1' }, windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let browser;
  try {
    let output = '';
    server.stdout.on('data', chunk => { output += chunk; });
    for (let n = 0; ; n++) {
      if (server.exitCode !== null || n >= 150) throw Error('Vite failed to start: ' + output);
      if (output.includes('5179') && (await fetch(baseURL).catch(() => null))?.ok) break;
      await delay(200);
    }
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
    });
    const failed = [];
    for (const scene of scenes) {
      try { await capture(browser, scene, all[scene], temp); }
      catch (e) { console.error(e); failed.push(scene); }
    }
    assert.equal(failed.length, 0, 'Capture failed: ' + failed.join(', '));
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        if (server.exitCode === null && server.signalCode === null) {
          const exit = once(server, 'exit');
          if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { windowsHide: true });
          else server.kill();
          await exit;
        }
      } finally {
        await rm(temp, { recursive: true, force: true, maxRetries: 5 });
      }
    }
  }
}

await main();
