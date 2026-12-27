// 头条图文发布脚本：清标题→文字块与3图交替插入→自检→三图封面→预览并发布→确认发布→截图凭证
// 用法：node publish.mjs <targetId>  [工作目录 可选，默认 backupRoot/今天]
import http from 'http';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, basename } from 'path';

const __dir = dirname(fileURLToPath(import.meta.url));
function loadConfig() {
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(join(__dir, '..', 'config.json'), 'utf8')); } catch {}
  const port = Number(process.env.TT_PORT) || cfg.port || 9222;
  return {
    port,
    origin: process.env.TT_ORIGIN || cfg.origin || (`http://127.0.0.1:${port}`),
    backupRoot: process.env.TT_BACKUP_ROOT || cfg.backupRoot || 'D:/童甜的AI资料/飞书下载的文件/头条号',
  };
}
const CFG = loadConfig();
const PORT = CFG.port;
const ORIGIN = CFG.origin;

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function workDir(arg) {
  if (arg) return arg;
  if (process.env.TT_WORKDIR) return process.env.TT_WORKDIR;
  return join(CFG.backupRoot, todayStr());
}

function httpGet(path) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path, headers: { Origin: ORIGIN } }, res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve(d); } });
    });
    req.on('error', reject); req.setTimeout(8000, () => req.destroy(new Error('http timeout')));
  });
}
async function getTargets() {
  const raw = await httpGet('/json/list');
  return (Array.isArray(raw) ? raw : []).map(t => ({ ...t, targetId: t.id || t.targetId }));
}
function cdpSession(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl, { headers: { Origin: ORIGIN } });
    let msgId = 0; const pending = new Map();
    const sess = {
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const id = ++msgId; pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
          setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('cdp timeout: ' + method)); } }, 30000);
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
  const t = targets.find(x => x.targetId === targetId) || targets.find(x => x.type === 'page');
  const sess = await cdpSession(t.webSocketDebuggerUrl);
  try { return await fn(sess); } finally { sess.close(); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function evalJS(sess, expr) {
  const r = await sess.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result ? r.result.value : null;
}
async function waitFor(sess, expr, ms = 20000, interval = 500) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    const v = await evalJS(sess, expr);
    if (v) return v;
    await sleep(interval);
  }
  return null;
}
async function waitLoad(sess, ms = 20000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try { const r = await sess.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }); if (r.result && r.result.value === 'complete') return true; } catch {}
    await sleep(600);
  }
  return false;
}
async function realClick(sess, sel) {
  const box = await evalJS(sess, `(function(){var el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; var r=el.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()`);
  if (!box) return false;
  await sess.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await sess.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  return true;
}

async function main() {
  const targetId = process.argv[2];
  if (!targetId) { console.error('need targetId'); process.exit(1); }
  const WD = workDir(process.argv[3]);
  const OUTDIR = join(WD, 'images');
  if (!fs.existsSync(join(WD, 'blocks.json'))) { console.error('缺少', join(WD, 'blocks.json')); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(join(WD, 'blocks.json'), 'utf8'));
  const title = cfg.title;
  const blocks = cfg.blocks;
  const imgNames = ['img01.jpg', 'img02.jpg', 'img03.jpg'];
  const imgs = imgNames.map(n => {
    const p = join(OUTDIR, n);
    if (!fs.existsSync(p)) { console.error('缺少图片', p); process.exit(1); }
    return fs.readFileSync(p).toString('base64');
  });

  await withPage(targetId, async (sess) => {
    console.log('=== 等待编辑器加载 ===');
    const ready = await waitFor(sess, `!!document.querySelector('.ProseMirror')`);
    console.log('ProseMirror ready:', ready);
    await waitLoad(sess);

    // 清空并填写标题
    console.log('=== 清空标题草稿 ===');
    await evalJS(sess, `(function(){
      var ta=document.querySelector('textarea[placeholder*="文章标题"]'); if(!ta) return;
      var s=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set; s.call(ta,'');
      ta.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await sleep(500);
    console.log('=== 填写标题 ===');
    await evalJS(sess, `(function(){
      var ta=document.querySelector('textarea[placeholder*="文章标题"]'); if(!ta) return;
      var s=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set; s.call(ta, ${JSON.stringify(title)});
      ta.dispatchEvent(new Event('input',{bubbles:true})); ta.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    await sleep(500);
    const titleVal = await evalJS(sess, `document.querySelector('textarea[placeholder*="文章标题"]').value`);
    console.log('标题已填:', titleVal);

    // 交替插入：文字块1→图1→文字块2→图2→文字块3→图3→文字块4→文字块5
    const order = [
      { type: 'text', idx: 0 }, { type: 'img', idx: 0 },
      { type: 'text', idx: 1 }, { type: 'img', idx: 1 },
      { type: 'text', idx: 2 }, { type: 'img', idx: 2 },
      { type: 'text', idx: 3 }, { type: 'text', idx: 4 },
    ];
    for (const step of order) {
      if (step.type === 'text') {
        const html = blocks[step.idx];
        await evalJS(sess, `(function(){
          var pm=document.querySelector('.ProseMirror'); if(!pm) return;
          pm.focus();
          var sel=window.getSelection(); sel.removeAllRanges();
          var r=document.createRange(); r.selectNodeContents(pm); r.collapse(false); sel.addRange(r);
          document.execCommand('insertHTML', false, ${JSON.stringify(html)});
        })()`);
        console.log('插入文字块', step.idx);
        await sleep(800);
      } else {
        const b64 = imgs[step.idx];
        await evalJS(sess, `(function(){
          var pm=document.querySelector('.ProseMirror'); if(!pm) return false;
          pm.focus();
          var sel=window.getSelection(); sel.removeAllRanges();
          var r=document.createRange(); r.selectNodeContents(pm); r.collapse(false); sel.addRange(r);
          var bin=atob(${JSON.stringify(b64)});
          var arr=new Uint8Array(bin.length);
          for(var i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
          var file=new File([arr], 'img${step.idx + 1}.jpg', {type:'image/jpeg'});
          var dt=new DataTransfer(); dt.items.add(file);
          var ev=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:dt});
          pm.dispatchEvent(ev);
          return true;
        })()`);
        console.log('粘贴图', step.idx + 1);
        await sleep(7000); // 等上传
      }
    }

    // 自检：标签字面量应为 0，图文顺序与图片数
    console.log('=== 自检 ===');
    const check = await evalJS(sess, `(function(){
      var pm=document.querySelector('.ProseMirror'); if(!pm) return null;
      var t=pm.innerText||'';
      var cnt=function(s){return (t.split(s).length-1);};
      var imgs=pm.querySelectorAll('img').length;
      return {
        pOpen:cnt('<p>'), pClose:cnt('</p>'), strong:cnt('<strong>'), h2:cnt('<h2>'), h1:cnt('<h1>'),
        imgCount:imgs, lastText:t.slice(-120)
      };
    })()`);
    console.log('自检结果:', JSON.stringify(check));
    if (check && (check.pOpen > 0 || check.pClose > 0 || check.strong > 0 || check.h2 > 0 || check.h1 > 0)) {
      console.log('!! 发现标签被当文字显示，需修正');
    } else {
      console.log('√ 无二次转义，图片数 =', check ? check.imgCount : '?');
    }

    // 封面：点 三图
    console.log('=== 设置三图封面 ===');
    const cover = await evalJS(sess, `(function(){
      var labels=document.querySelectorAll('label.byte-radio');
      for(var i=0;i<labels.length;i++){ if((labels[i].innerText||'').indexOf('三图')>=0){ labels[i].click(); return true; } }
      return false;
    })()`);
    console.log('三图点击:', cover);
    await sleep(800);

    // 发布：点 预览并发布
    console.log('=== 点 预览并发布 ===');
    const clickedPreview = await evalJS(sess, `(function(){
      var btns=document.querySelectorAll('button');
      for(var i=0;i<btns.length;i++){ if((btns[i].innerText||'').indexOf('预览并发布')>=0){ btns[i].click(); return true; } }
      return false;
    })()`);
    console.log('预览并发布点击:', clickedPreview);
    await sleep(4000);

    // 探测模态：body.innerText 含 返回编辑 + 确认发布
    let modal = await evalJS(sess, `(document.body.innerText.indexOf('返回编辑')>=0 && document.body.innerText.indexOf('确认发布')>=0)`);
    console.log('模态出现:', modal);
    if (!modal) {
      await sleep(3000);
      modal = await evalJS(sess, `(document.body.innerText.indexOf('返回编辑')>=0 && document.body.innerText.indexOf('确认发布')>=0)`);
      console.log('模态出现(重试):', modal);
    }

    if (modal) {
      let done = await evalJS(sess, `(function(){
        var btns=document.querySelectorAll('button');
        for(var i=0;i<btns.length;i++){ if((btns[i].innerText||'').trim()==='确认发布'){ btns[i].click(); return true; } }
        return false;
      })()`);
      console.log('确认发布 JS click:', done);
      await sleep(3000);
      let jumped = await evalJS(sess, `(location.href.indexOf('graphic/articles')>=0)`);
      if (!jumped) {
        console.log('JS click 未跳转，改用真实鼠标');
        await realClick(sess, `button.confirm-btn, button.publish-btn-last`);
        await sleep(2000);
        const box = await evalJS(sess, `(function(){var bs=document.querySelectorAll('button');for(var i=0;i<bs.length;i++){if((bs[i].innerText||'').trim()==='确认发布'){var r=bs[i].getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};}}return null;})()`);
        if (box) {
          await sess.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
          await sess.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
          console.log('确认发布 真实鼠标点击');
        }
      }
      await sleep(3000);
    } else {
      console.log('!! 未出现发布模态，可能已直接发布或需人工检查');
    }

    const finalUrl = await evalJS(sess, `location.href`);
    console.log('最终 URL:', finalUrl);
    // 截图凭证（存工作目录）
    try {
      const shot = await sess.send('Page.captureScreenshot', { format: 'png' });
      const proofName = '头条发布凭证-' + basename(WD) + '.png';
      fs.writeFileSync(join(WD, proofName), Buffer.from(shot.data, 'base64'));
      console.log('截图已存', join(WD, proofName));
    } catch (e) { console.log('截图失败:', e.message); }

    console.log('PUBLISH_STEP_DONE');
  });
}
main().catch(e => { console.error('ERR:', e.message); process.exit(1); });
