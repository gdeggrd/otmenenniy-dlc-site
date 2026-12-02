'use strict';

/**
 * Dev-only screenshot helper using Chrome DevTools Protocol.
 * Usage: node tools/shot.js [baseUrl] [outDir]
 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const CHROME = process.env.CHROME_PATH
  || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = (process.argv[2] || 'http://localhost:8090').replace(/\/+$/, '');
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '..', 'screenshots'));
const PORT = 9333;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForChrome() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return await res.json();
    } catch { /* not ready */ }
    await wait(150);
  }
  throw new Error('Chrome did not start');
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const events = new Map();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
    } else if (msg.method) {
      const handlers = events.get(msg.method) || [];
      for (const handler of handlers) handler(msg.params);
      events.delete(msg.method);
    }
  });
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  function send(method, params = {}) {
    const callId = ++id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(callId);
        reject(new Error(`CDP timeout: ${method}`));
      }, 20000);
      pending.set(callId, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
      ws.send(JSON.stringify({ id: callId, method, params }));
    });
  }
  function once(method) {
    return new Promise((resolve) => {
      const list = events.get(method) || [];
      list.push(resolve);
      events.set(method, list);
    });
  }
  return { ws, ready, send, once };
}

async function main() {
  await fsp.mkdir(OUT, { recursive: true });
  const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'otd-chrome-'));
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--mute-audio',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: 'ignore' });

  try {
    await waitForChrome();
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
    const cdp = connect(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    async function viewport(width, height) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: false,
      });
    }

    async function evaluate(expression, awaitPromise = true) {
      const result = await cdp.send('Runtime.evaluate', {
        expression, awaitPromise, returnByValue: true,
      });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    }

    async function go(raw) {
      const [base, hash] = raw.split('#');
      const url = `${base}${base.includes('?') ? '&' : '?'}_r=${Date.now()}${hash ? `#${hash}` : ''}`;
      console.log('navigate', url);
      const loaded = cdp.once('Page.loadEventFired');
      await cdp.send('Page.navigate', { url });
      await Promise.race([loaded, wait(3500)]);
      await evaluate('document.fonts && document.fonts.ready ? document.fonts.ready.then(()=>true) : true');
      await wait(1500);
    }

    async function shot(name, fullPage = false) {
      console.log('capture', name);
      let result;
      if (fullPage) {
        const metrics = await cdp.send('Page.getLayoutMetrics');
        const height = Math.min(6000, Math.ceil(metrics.cssContentSize.height));
        result = await cdp.send('Page.captureScreenshot', {
          format: 'png', fromSurface: true, captureBeyondViewport: true,
          clip: { x: 0, y: 0, width: 1440, height, scale: 1 },
        });
      } else {
        result = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      }
      const file = path.join(OUT, `${name}.png`);
      await fsp.writeFile(file, Buffer.from(result.data, 'base64'));
      console.log(`saved ${file} (${Math.round(result.data.length * 0.75 / 1024)} KB)`);
    }

    await viewport(1440, 900);

    // Public pages
    await go(`${BASE}/#/`);
    await shot('01-home');
    await shot('02-home-full', true);

    await go(`${BASE}/#/products`);
    await shot('03-products');
    await shot('04-products-full', true);

    await go(`${BASE}/#/register`);
    await shot('05-register');

    await go(`${BASE}/#/login`);
    await shot('06-login');

    // Test account for the cabinet screenshot
    const nickname = process.env.SHOT_USER || 'SnowFox';
    const password = process.env.SHOT_PASS || 'snowpass123';
    await evaluate(`fetch('/api/register', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({nickname: ${JSON.stringify(nickname)}, password: ${JSON.stringify(password)}, confirm: ${JSON.stringify(password)}})}).then(r=>r.json()).catch(()=>null)`);
    const login = await evaluate(`fetch('/api/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({nickname: ${JSON.stringify(nickname)}, password: ${JSON.stringify(password)}})}).then(r=>r.json()).catch(e=>({error:String(e)}))`);
    console.log('test login:', JSON.stringify(login).slice(0, 200));

    await go(`${BASE}/#/cabinet`);
    await shot('07-cabinet');
    await shot('08-cabinet-full', true);

    // Modal states (dark)
    await evaluate(`document.querySelector('[data-key="sub"]').click(); true`);
    await wait(450);
    await shot('13-modal-activate');
    await evaluate(`document.querySelector('[data-modal-close]').click(); true`);
    await wait(350);
    await evaluate(`document.getElementById('hwid-edit').click(); true`);
    await wait(450);
    await shot('14-modal-hwid');
    await evaluate(`document.querySelector('[data-modal-close]').click(); true`);
    await wait(300);
    await evaluate(`document.querySelector('[data-key="reset"]').click(); true`);
    await wait(450);
    await shot('16-modal-reset');
    await evaluate(`document.querySelector('[data-modal-close]').click(); true`);
    await wait(300);

    // Light theme + English
    await evaluate(`localStorage.setItem('otd.theme','light'); localStorage.setItem('otd.lang','en'); true`);
    await go(`${BASE}/#/`);
    await shot('09-home-light-en');
    await go(`${BASE}/#/cabinet`);
    await shot('10-cabinet-light-en');
    await evaluate(`document.querySelector('[data-key="sub"]').click(); true`);
    await wait(450);
    await shot('15-modal-activate-light');
    await evaluate(`document.querySelector('[data-modal-close]').click(); true`);
    await wait(300);

    await evaluate(`localStorage.setItem('otd.theme','dark'); localStorage.setItem('otd.lang','ru'); true`);

    // Mobile home
    await viewport(390, 844);
    await go(`${BASE}/#/`);
    await shot('11-mobile-home');
    await go(`${BASE}/#/register`);
    await shot('12-mobile-register');

    cdp.ws.close();
  } finally {
    chrome.kill();
    await wait(300);
    try { await fsp.rm(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
