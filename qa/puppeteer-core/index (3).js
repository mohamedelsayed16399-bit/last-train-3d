// Minimal puppeteer-core shim over raw CDP, so the repo's own gates can run here.
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function httpJson(port, path, method) {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: method || 'GET' });
  return r.json();
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = []; }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new CDP(ws);
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && c.pending.has(m.id)) { const {res, rej} = c.pending.get(m.id); c.pending.delete(m.id);
        if (m.error) rej(new Error(m.error.message)); else res(m.result); }
      else if (m.method) c.handlers.forEach(h => h(m));
    };
    return c;
  }
  send(method, params = {}) {
    const i = ++this.id;
    this.ws.send(JSON.stringify({ id: i, method, params }));
    return new Promise((res, rej) => this.pending.set(i, { res, rej }));
  }
  on(fn) { this.handlers.push(fn); }
  close() { try { this.ws.close(); } catch (e) {} }
}

function buildExpr(fn, args) {
  if (typeof fn === 'string') return args.length ? `(function(){return (${fn});})()` : fn;
  const a = args.map(x => JSON.stringify(x)).join(',');
  return `(${fn.toString()})(${a})`;
}

class Page {
  constructor(cdp) {
    this.cdp = cdp; this._vh = null; this._pre = [];
    this._logs = []; this._errs = [];
    cdp.on(m => {
      if (m.method === 'Runtime.consoleAPICalled') this._logs.push(m.params);
      if (m.method === 'Runtime.exceptionThrown') this._errs.push(m.params);
    });
  }
  async init() {
    await this.cdp.send('Page.enable');
    await this.cdp.send('Runtime.enable');
  }
  async setViewport({ width = 360, height = 800, deviceScaleFactor = 2, isMobile = true, hasTouch = true } = {}) {
    this._vh = { width, height };
    await this.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: !!isMobile });
    await this.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: !!hasTouch, maxTouchPoints: 5 });
  }
  async goto(url, opts = {}) {
    const timeout = opts.timeout || 120000;
    const loaded = new Promise(res => {
      const h = m => { if (m.method === 'Page.loadEventFired') res(); };
      this.cdp.on(h);
      setTimeout(res, timeout);
    });
    const r = await this.cdp.send('Page.navigate', { url });
    if (r.errorText) throw new Error('navigate: ' + r.errorText);
    await loaded;
    for (const s of this._pre) await this.cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: s });
    return null;
  }
  async evaluateOnNewDocument(fn, ...args) {
    const src = typeof fn === 'string' ? fn : buildExpr(fn, args);
    this._pre.push(src);
    try { await this.cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: src }); } catch (e) {}
  }
  async evaluate(fn, ...args) {
    const expr = buildExpr(fn, args);
    const r = await this.cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails.exception && r.exceptionDetails.exception.description;
      throw new Error('evaluate: ' + (d || r.exceptionDetails.text));
    }
    return r.result ? r.result.value : undefined;
  }
  async waitForFunction(fn, opts = {}, ...args) {
    const expr = typeof fn === 'string' ? fn : buildExpr(fn, args);
    const timeout = (typeof opts === 'number' ? opts : opts.timeout) || 30000;
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try {
        const r = await this.cdp.send('Runtime.evaluate', { expression: `!!(${expr})`, returnByValue: true, awaitPromise: true });
        if (r.result && r.result.value) return true;
      } catch (e) {}
      await sleep(50);
    }
    throw new Error('waitForFunction timeout: ' + expr.slice(0, 80));
  }
  async click(sel) {
    const ok = await this.evaluate(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true;})()`);
    if (!ok) throw new Error('click: no element ' + sel);
    await sleep(20);
  }
  get keyboard() {
    const self = this;
    const key = (type, k) => self.cdp.send('Input.dispatchKeyEvent', {
      type, key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, text: type === 'keyDown' && k.length === 1 ? k : undefined,
      windowsVirtualKeyCode: k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0
    });
    return { down: k => key('keyDown', k), up: k => key('keyUp', k), press: async k => { await key('keyDown', k); await sleep(30); await key('keyUp', k); } };
  }
  async addStyleTag({ content }) {
    await this.evaluate(`(function(){var s=document.createElement('style');s.textContent=${JSON.stringify(content)};document.head.appendChild(s);})()`);
  }
  async screenshot({ path, encoding } = {}) {
    const r = await this.cdp.send('Page.captureScreenshot', { format: 'png' });
    if (path) fs.writeFileSync(path, Buffer.from(r.data, 'base64'));
    return encoding === 'base64' ? r.data : Buffer.from(r.data, 'base64');
  }
  on(ev, fn) { if (ev === 'console') this.cdp.on(m => { if (m.method === 'Runtime.consoleAPICalled') fn(m.params); }); }
  async createCDPSession() { return { send: (m, p) => this.cdp.send(m, p) }; }
  async close() {}
}

async function launch(opts = {}) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const args = ['--headless=new', `--remote-debugging-port=${port}`, '--no-sandbox', '--disable-dev-shm-usage',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--hide-scrollbars',
    '--no-first-run', '--window-size=360,800', `--user-data-dir=/tmp/ppshim-${Date.now()}`];
  const proc = spawn(opts.executablePath || chromePath(), args.concat(opts.args || []), { stdio: 'ignore' });
  let list = null;
  for (let i = 0; i < 150; i++) {
    try { list = await httpJson(port, '/json/list'); if (list && list.length) break; } catch (e) {}
    await sleep(100);
  }
  if (!list) throw new Error('chrome did not start');
  const t = list.find(x => x.type === 'page');
  const cdp = await CDP.connect(t.webSocketDebuggerUrl);
  const page = new Page(cdp);
  await page.init();
  return {
    newPage: async () => page,
    pages: async () => [page],
    close: async () => { try { cdp.close(); } catch (e) {} try { proc.kill('SIGKILL'); } catch (e) {} },
    process: () => proc
  };
}

function chromePath() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const path = require('path');
  const names = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'];
  for (const d of (process.env.PATH || '').split(path.delimiter).filter(Boolean))
    for (const n of names) { const q = path.join(d, n); try { require('fs').accessSync(q, require('fs').constants.X_OK); return q; } catch (e) {} }
  throw new Error('no chrome found: set CHROME_BIN or put google-chrome on PATH');
}

module.exports = { launch, chromePath };
