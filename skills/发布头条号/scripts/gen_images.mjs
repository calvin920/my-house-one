// MiniMax 直连生成配图：POST image_generation，取 url 下载，存到 工作目录/images/img0X_raw.png
// 用法：MINIMAX_API_KEY=xxx node gen_images.mjs [工作目录 可选]
//   工作目录/images/ 下可放 prompts.json（3 条中文主题），否则用内置通用主题
import http from 'http';
import https from 'https';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, basename } from 'path';

const __dir = dirname(fileURLToPath(import.meta.url));
function loadConfig() {
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(join(__dir, '..', 'config.json'), 'utf8')); } catch {}
  return {
    backupRoot: process.env.TT_BACKUP_ROOT || cfg.backupRoot || 'D:/童甜的AI资料/飞书下载的文件/头条号',
  };
}
const CFG = loadConfig();

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function workDir(arg) {
  if (arg) return arg;
  if (process.env.TT_WORKDIR) return process.env.TT_WORKDIR;
  return join(CFG.backupRoot, todayStr());
}

const KEY = process.env.MINIMAX_API_KEY;
if (!KEY) { console.error('缺少环境变量 MINIMAX_API_KEY'); process.exit(1); }

const WD = workDir(process.argv[2]);
const OUTDIR = join(WD, 'images');
fs.mkdirSync(OUTDIR, { recursive: true });

// 默认通用主题（宝妈/科技/居家）；若有 prompts.json 则用它（中文，自动加禁字约束）
const DEFAULT_PROMPTS = [
  "A warm modern home office scene, a young mother entrepreneur working at a desk with a glowing holographic AI workspace interface floating above her laptop, soft natural light, clean minimal tech aesthetic, cinematic, high detail",
  "A tidy desk with an open spreadsheet on screen showing clean data charts and a document, a cup of coffee, cozy home setting, soft daylight, realistic photography",
  "A happy mother spending relaxed time with her child at home in the evening, warm lamp light, sense of freed-up time and peace, emotional and warm, realistic photography"
];
let PROMPTS = DEFAULT_PROMPTS;
const pj = join(WD, 'prompts.json');
if (fs.existsSync(pj)) {
  try {
    const arr = JSON.parse(fs.readFileSync(pj, 'utf8'));
    if (Array.isArray(arr) && arr.length) {
      PROMPTS = arr.map(s => String(s).replace(/\s+/g, ' ').trim());
      console.log('已读取 prompts.json，使用自定义主题');
    }
  } catch (e) { console.log('prompts.json 解析失败，用默认主题'); }
}
// 统一禁止图内文字/水印（MiniMax 对英文 prompt 更稳定）
PROMPTS = PROMPTS.map(p => /NO text/i.test(p) ? p : (p + ', NO text, NO letters, NO words, NO watermark'));

function postJSON(url, data, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const body = JSON.stringify(data);
    const req = https.request({ host: u.host, path: u.pathname, method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + KEY, 'Content-Length': Buffer.byteLength(body), ...headers } }, res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(d) }); } catch { resolve({ status: res.statusCode, body: d }); }
      });
    });
    req.on('error', reject);
    req.setTimeout(60000, () => req.destroy(new Error('req timeout')));
    req.write(body); req.end();
  });
}

function download(url, file) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const proto = u.protocol === 'https:' ? https : http;
    proto.get({ host: u.host, path: u.pathname + u.search, headers: {} }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return download(res.headers.location, file).then(resolve).catch(reject);
      }
      const f = fs.createWriteStream(file);
      res.pipe(f);
      f.on('finish', () => { f.close(() => resolve(file)); });
      res.on('error', reject);
    }).on('error', reject);
  });
}

async function main() {
  for (let i = 0; i < PROMPTS.length; i++) {
    const n = String(i + 1).padStart(2, '0');
    console.log('=== 生成图 ' + n + ' ===');
    console.log('prompt:', PROMPTS[i].slice(0, 90));
    const r = await postJSON('https://api.minimaxi.com/v1/image_generation', {
      model: 'image-01',
      prompt: PROMPTS[i],
      aspect_ratio: '16:9',
      response_format: 'url',
      n: 1,
      prompt_optimizer: true
    });
    if (r.status !== 200 || !r.body || !r.body.data || !r.body.data.image_urls || !r.body.data.image_urls[0]) {
      console.log('FAIL status=' + r.status + ' body=' + JSON.stringify(r.body).slice(0, 300));
      process.exit(1);
    }
    const url = r.body.data.image_urls[0];
    console.log('url=' + url.slice(0, 80) + '...');
    const file = OUTDIR + '/img' + n + '_raw.png';
    await download(url, file);
    console.log('saved ' + file + ' size=' + fs.statSync(file).size);
  }
  console.log('ALL DONE');
}
main().catch(e => { console.error('ERR:', e.message); process.exit(1); });
