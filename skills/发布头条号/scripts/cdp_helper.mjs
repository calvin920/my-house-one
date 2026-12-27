// 自包含 CDP 驱动（直连 Edge 调试端口，绕过 web-access 代理）
// 用法：node cdp_helper.mjs <cmd> [args...]
//   list                                  列出所有 page target
//   new <url>                             新建后台 tab 并导航
//   nav <targetId> <url>                  导航到 URL
//   eval <targetId> <jsFile>              执行 JS 文件内容，返回 result.result
//   evalx <targetId> <jsFile>             执行 JS（返回完整 result，含异常）
//   click <targetId> <selector>           JS 层 element.click()
//   clickat <targetId> <selector>         真实鼠标点击（Input.dispatchMouseEvent）
//   shot <targetId> <file>                截图保存 PNG
//   raw <targetId> <method> [paramsJSON]  透传 CDP 命令（page 级）
//   braw <method> [paramsJSON]            透传 CDP 命令（browser 级）
import http from 'http';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dir = dirname(fileURLToPath(import.meta.url));
function loadConfig() {
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(join(__dir, '..', 'config.json'), 'utf8')); } catch {}
  const port = Number(process.env.TT_PORT) || cfg.port || 9222;
  return {
    port,
    origin: process.env.TT_ORIGIN || cfg.origin || (`http://127.0.0.1:${port}`),
    profileDir: process.env.TT_PROFILE || cfg.profileDir || 'D:/workbuddy_edge_profile',
    backupRoot: process.env.TT_BACKUP_ROOT || cfg.backupRoot || 'D:/童甜的AI资料/飞书下载的文件/头条号',
  };
}
const CFG = loadConfig();
const PORT = CFG.port;
const ORIGIN = CFG.origin;

function httpGet(path) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path, headers: { Origin: ORIGIN } }, res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve(d); }
      });
    });
    req.on('error', reject);
    req.setTimeout(8000, () => req.destroy(new Error('http timeout')));
  });
}

async function getBrowserWs() {
  const v = await httpGet('/json/version');
  return v.webSocketDebuggerUrl;
}
async function getTargets() {
  const raw = await httpGet('/json/list');
  return (Array.isArray(raw) ? raw : []).map(t => ({ ...t, targetId: t.id || t.targetId }));
}
function findTarget(targets, id) {
  if (id) return targets.find(t => t.targetId === id);
  return targets.find(t => t.type === 'page' && t.url.includes('mp.toutiao.com'))
      || targets.find(t => t.type === 'page');
}

function cdpSession(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl, { headers: { Origin: ORIGIN } });
    let msgId = 0;
    const pending = new Map();
    const sess = {
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const id = ++msgId;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
          setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('cdp timeout: ' + method)); } }, 60000);
        });
      },
      close() { try { ws.close(); } catch {} }
    };
    ws.addEventListener('open', () => resolve(sess));
    ws.addEventListener('message', ev => {
      let m; try { m = JSON.parse(ev.data.toString()); } catch { return; }
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id); pending.delete(m.id);
        if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result);
      }
    });
    ws.addEventListener('error', ev => reject(new Error('ws error: ' + (ev.message || 'unknown'))));
  });
}

async function withPage(targetId, fn) {
  const targets = await getTargets();
  const t = findTarget(targets, targetId);
  if (!t) throw new Error('target not found: ' + targetId);
  const sess = await cdpSession(t.webSocketDebuggerUrl);
  try { return await fn(sess); } finally { sess.close(); }
}
async function withBrowser(fn) {
  const sess = await cdpSession(await getBrowserWs());
  try { return await fn(sess); } finally { sess.close(); }
}

async function waitLoad(sess, ms = 18000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const r = await sess.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
      if (r.result && r.result.value === 'complete') return true;
    } catch {}
    await new Promise(r => setTimeout(r, 600));
  }
  return false;
}

async function main() {
  const [,, cmd, ...args] = process.argv;
  if (cmd === 'list') {
    const t = await getTargets();
    console.log(JSON.stringify(t.filter(x => x.type === 'page').map(x => ({ targetId: x.targetId, title: x.title, url: x.url })), null, 2));
    return;
  }
  if (cmd === 'new') {
    const url = args[0] || 'about:blank';
    const r = await withBrowser(s => s.send('Target.createTarget', { url: 'about:blank', background: true }));
    const targetId = r.targetId;
    if (url !== 'about:blank') {
      await withPage(targetId, async s => {
        await s.send('Page.navigate', { url });
        await waitLoad(s);
      });
    }
    console.log(JSON.stringify({ targetId }));
    return;
  }
  if (cmd === 'nav') {
    const [targetId, url] = args;
    const r = await withPage(targetId, async s => {
      const nav = await s.send('Page.navigate', { url });
      await waitLoad(s);
      return nav;
    });
    console.log(JSON.stringify(r));
    return;
  }
  if (cmd === 'eval' || cmd === 'evalx') {
    const [targetId, jsFile] = args;
    const expr = fs.readFileSync(jsFile, 'utf8');
    const r = await withPage(targetId, s => s.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    }));
    if (cmd === 'eval') {
      console.log(JSON.stringify(r.result !== undefined ? r.result : r, null, 2));
    } else {
      console.log(JSON.stringify(r, null, 2));
    }
    return;
  }
  if (cmd === 'click') {
    const [targetId, sel] = args;
    const r = await withPage(targetId, s => s.send('Runtime.evaluate', {
      expression: `(function(){var el=document.querySelector(${JSON.stringify(sel)}); if(!el) return {ok:false,reason:'not found'}; el.click(); return {ok:true};})()`,
      returnByValue: true,
    }));
    console.log(JSON.stringify(r.result !== undefined ? r.result : r));
    return;
  }
  if (cmd === 'clickat') {
    const [targetId, sel] = args;
    const box = await withPage(targetId, s => s.send('Runtime.evaluate', {
      expression: `(function(){var el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; var r=el.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()`,
      returnByValue: true,
    }));
    const b = box.result && box.result.value;
    if (!b) { console.log(JSON.stringify({ ok: false, reason: 'no box' })); return; }
    const r = await withPage(targetId, async s => {
      await s.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.y, button: 'left', clickCount: 1 });
      await s.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 });
      return { ok: true, x: b.x, y: b.y };
    });
    console.log(JSON.stringify(r));
    return;
  }
  if (cmd === 'shot') {
    const [targetId, file] = args;
    const r = await withPage(targetId, async s => {
      try { await s.send('Target.activateTarget', { targetId }); } catch {}
      await new Promise(r => setTimeout(r, 800));
      return await s.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    console.log(JSON.stringify({ ok: true, file, size: fs.statSync(file).size }));
    return;
  }
  if (cmd === 'raw') {
    const [targetId, method, paramsJSON] = args;
    const params = paramsJSON ? JSON.parse(paramsJSON) : {};
    const r = await withPage(targetId, s => s.send(method, params));
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  if (cmd === 'braw') {
    const [method, paramsJSON] = args;
    const params = paramsJSON ? JSON.parse(paramsJSON) : {};
    const r = await withBrowser(s => s.send(method, params));
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  console.log('unknown cmd: ' + cmd);
  process.exit(1);
}

main().catch(e => { console.error('ERR:', e.message); process.exit(1); });
