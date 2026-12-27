---
name: 发布头条号
license: MIT
description:
  自动完成「头条号话题邀请 → 调研写稿 → MiniMax 生成配图 → 交叉排版发布」的端到端流程。
  触发场景：用户要求自动发布头条号文章、头条号定时发文、头条号话题图文发布、头条号自动化运营。
  依赖：Edge 独立用户目录 + CDP 直连（绕过 web-access 代理，自包含）、Node 22+、可选 MiniMax API Key 与 Pillow。
metadata:
  author: 童甜
  version: "1.0.0"
---

# 发布头条号 Skill

把「读头条号话题邀请 → 联网调研 → 写 1500-2000 字长文 → MiniMax 出 3 张配图 → 交叉排版发布 → 截图验证」整套流程封装成可复用技能。

> 本技能**自包含**：用自带 `cdp_helper.mjs` 直连 Edge 调试端口（不依赖 web-access 代理），所以不受 web-access 代理被沙箱回收的影响。

---

## 一、核心原理（必读，避免再踩坑）

**根因**：Edge 在**默认用户目录**（`Microsoft\Edge\User Data`）下**拒绝开放远程调试端口**。只有用**独立（isolated）用户目录**启动，调试端口才会真正 bind。

**解决方案**（已实测跑通 2026-10-17）：
1. 用 `scripts/launch_edge.bat` 以 `--user-data-dir=D:\workbuddy_edge_profile`（独立目录）+ `--remote-debugging-port=9222` + `--remote-allow-origins=http://127.0.0.1:9222` 启动 Edge。
2. 用自带的 `cdp_helper.mjs` 直连 `127.0.0.1:9222`（带 `Origin` 头），驱动页面。
3. 登录态保存在独立目录 `D:\workbuddy_edge_profile`，**只需登录一次，之后重复启动都免登录**。

> ⚠️ `--remote-allow-origins=*` 在部分 Edge 版本会导致端口无法 bind，必须用**具体 origin** `http://127.0.0.1:9222`。

---

## 二、前置条件

- **Node.js 22+**（使用原生 `WebSocket`，无需 npm 安装任何包）。
- **Microsoft Edge** 已安装（路径默认 `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`；若不同请改 `launch_edge.bat`）。
- **MiniMax API Key**（生成配图用）：运行时通过环境变量 `MINIMAX_API_KEY` 传入。未设置则 `gen_images.mjs` 直接报错退出。
- **Pillow**（可选，压缩配图）：本机已装（`C:\Users\刘海娜\.workbuddy\binaries\python\...`）。不装也能发，只是图更大、上传慢。

---

## 三、目录与配置

技能目录用 `${SKILL_DIR}` 指代（即本文件所在目录）。

```
${SKILL_DIR}/
├── SKILL.md
├── config.json            # 端口/源/独立目录/备份根（无密钥）
├── scripts/
│   ├── launch_edge.bat    # 双击启动隔离目录 Edge（开 9222 端口）
│   ├── cdp_helper.mjs     # 自包含 CDP 驱动（list/new/nav/eval/click/shot/raw/braw）
│   ├── publish.mjs        # 清空草稿→标题→图文交叉→三图封面→发布→截图凭证
│   ├── gen_images.mjs     # MiniMax 直连生成 3 张 16:9 配图
│   ├── resize.py          # 把 raw png 压成 1100px / JPEG q82
│   ├── check_login.js     # 读登录态
│   ├── click_topic_conv.js# 点开「话题邀请」会话
│   ├── read_cards.js      # 抓取话题邀请卡片（含围观数/时间/话题词）
│   └── check_articles.js  # 验证作品管理页是否出现新文章
└── templates/
    └── blocks.json        # 正文分块模板（5 块 + 标题）
```

`config.json` 字段（可用同名环境变量覆盖，前缀 `TT_`）：

| 字段 | 默认 | 说明 |
|---|---|---|
| `port` | `9222` | 调试端口；环境变量 `TT_PORT` |
| `origin` | `http://127.0.0.1:9222` | CDP Origin；`TT_ORIGIN` |
| `profileDir` | `D:\workbuddy_edge_profile` | Edge 独立目录；`TT_PROFILE` |
| `backupRoot` | `D:\童甜的AI资料\飞书下载的文件\头条号` | 每日备份根；`TT_BACKUP_ROOT` |

**当日工作目录**默认 `backupRoot/YYYY-MM-DD`，可由 `TT_WORKDIR` 环境变量强制指定（用于补发/测试）。

备份落盘结构：
```
backupRoot/YYYY-MM-DD/
├── YYYY-MM-DD-01-短标题.md   # 文章 Markdown
├── images/img01.jpg ~ img03.jpg
├── prompts.json              # （可选）本次 3 张图的中文主题，转英文 prompt 用
└── 头条发布凭证-YYYY-MM-DD.png
```

---

## 四、标准工作流（AI 按步执行）

### 步骤 0：启动 Edge（用户交互一次）
让用户**双击** `scripts/launch_edge.bat`（或你代为运行）。脚本会杀掉旧 Edge、用独立目录重启、轮询 9222 端口，并把状态写入 `D:\edge_port_status.txt`（`READY` / `FAILED`）。
- 首次启动后**让用户扫码登录头条号一次**，登录态会留在独立目录，以后免登。
- 若状态 `FAILED`：确认 Edge 路径正确、端口未被占用。

### 步骤 1：连接并确认登录
```bash
node "${SKILL_DIR}/scripts/cdp_helper.mjs" list
```
找到 `mp.toutiao.com` 的 `targetId`（记为 `<TID>`）。若没有，先新建并导航：
```bash
node "${SKILL_DIR}/scripts/cdp_helper.mjs" new "https://mp.toutiao.com/"
# 记下返回的 targetId
```
检查登录态：
```bash
node "${SKILL_DIR}/scripts/cdp_helper.mjs" eval <TID> "${SKILL_DIR}/scripts/check_login.js"
```
- `isLoginPage:true` 或 `hasCreateDays:false` → 通知用户去登录，停止流程。
- `hasCreateDays:true` → 已登录，继续。

### 步骤 2：读取话题邀请
导航到消息中心 → 消息私信 → 话题邀请，或点开会话：
```bash
node "${SKILL_DIR}/scripts/cdp_helper.mjs" nav <TID> "https://mp.toutiao.com/msg/app/message/"
node "${SKILL_DIR}/scripts/cdp_helper.mjs" eval <TID> "${SKILL_DIR}/scripts/click_topic_conv.js"
node "${SKILL_DIR}/scripts/cdp_helper.mjs" eval <TID> "${SKILL_DIR}/scripts/read_cards.js"
```
从返回卡片挑 1 条：时效新 + 热点高 + 争议强 + 契合「AI 工具科普 / 宝妈视角 / 科技热点」。记录话题词（如 `#你会使用腾讯Buddy产品吗#`）。

### 步骤 3：调研 + 写稿（AI 本职）
- 全网调研：一手来源优先（官方公告/原始报道/官方文档），多源交叉验证；查不到标「未核实」，禁止编造。
- 写 **1500-2000 字**长文：钩子开头 → 3-4 个小标题 → 讨论钩子收尾；口语化、无 AI 感。
- 把正文拆成 **5 个文字块**，写入 `工作目录/blocks.json`（结构见 `templates/blocks.json`）：
  ```json
  { "title": "≤30字标题", "blocks": ["块1的HTML","块2的HTML", ... 5个] }
  ```
  - HTML 用 `<h2>` 小标题、`<p>` 段落即可，**不要出现 `<strong>` 以外的复杂标签**，且**绝不能让标签字面量被当文字显示**（见排错）。
  - 末尾块带话题词 `#话题词#`（头条编辑器无独立话题按钮，按纯文本写）。
- 同时保存一份 `工作目录/YYYY-MM-DD-01-短标题.md` 作为备份。

### 步骤 4：生成 3 张配图
```bash
MINIMAX_API_KEY=你的key node "${SKILL_DIR}/scripts/gen_images.mjs"
```
- 默认输出 `工作目录/images/img01_raw.png ~ img03_raw.png`。
- 想定制画面：在 `工作目录/prompts.json` 写 3 条**中文**主题，脚本会自动加 `NO text, NO letters, NO words, NO watermark` 并转英文（模型对英文 prompt 更好）。
- 压缩（推荐）：
```bash
python "${SKILL_DIR}/scripts/resize.py" "工作目录/images"
# 产出 img01.jpg ~ img03.jpg（1100px / q82）
```

### 步骤 5：发布
```bash
node "${SKILL_DIR}/scripts/publish.mjs" <TID>
```
脚本自动：清空旧草稿标题 → 填标题(≤30字) → **图文交叉插入**（文字1→图1→文字2→图2→文字3→图3→文字4→文字5）→ 自检（`<p>/</p>/<strong>/<h2>/<h1>` 字面量必须为 0）→ 三图封面 → 预览并发布 → 确认发布 → 截图存 `工作目录/头条发布凭证-YYYY-MM-DD.png`，输出 `PUBLISH_STEP_DONE`。

### 步骤 6：验证
```bash
node "${SKILL_DIR}/scripts/cdp_helper.mjs" nav <TID> "https://mp.toutiao.com/profile_v4/graphic/articles"
node "${SKILL_DIR}/scripts/cdp_helper.mjs" eval <TID> "${SKILL_DIR}/scripts/check_articles.js"
node "${SKILL_DIR}/scripts/cdp_helper.mjs" shot <TID> "工作目录/验证截图.png"
```
确认新文章出现在列表、状态为「审核中/已发布」。

---

## 五、排版硬规则：图文必须交叉

**不要**把 3 张图一次性贴在开头。正确顺序：
```
开头文字 → 图1 → 第一节 → 图2 → 第二节 → 图3 → 第三节 → 结尾
```
写稿时就拆成 4-5 个文字块，块间即插图位；发布按「折叠光标到末尾→插文字块→粘图」交替执行（`publish.mjs` 已内置该顺序）。

**发布前自检**：读取编辑器纯文本，确认 `<p>`、`</p>`、`<strong>`、`<h2>`、`<h1>` 字面量出现次数为 **0**。若 >0 说明 HTML 被二次转义成了文字，需修正 blocks 内容。

---

## 六、安全护栏（红线，绝不违反）

- 出现 **验证码 / 扫码 / 登录失效 / 操作频繁 / 风险提示** → 立即停止，不点发布，截图存证并通知，等人工。
- 只发布本流程自产文章；不改写已选定话题；不篡改事实。
- 同一动作最多重试 2 次（已知的模态/刷新类除外）。
- 收尾关闭自建 tab，用户原有 tab 不动。

### 跳过条件（不会强发）
| 情况 | 结果 |
|---|---|
| Edge 未开远程调试 / 端口连不上 | 跳过：浏览器远程调试不可用 |
| 头条号登录失效 | 停止并通知登录 |
| 无话题邀请 | 跳过：今日无话题邀请 |
| 出现风控信号 | 停止 + 截图 + 通知 |

---

## 七、排错速查

| 现象 | 原因 / 处理 |
|---|---|
| `launch_edge.bat` 双击没开浏览器 | `.bat` 含中文被 cmd 按 GBK 解析炸了 → 本技能 `.bat` 已纯 ASCII，重下；或检查 Edge 路径 |
| 端口 9222 连不上 | 默认目录启动的 Edge 不开端口 → 必须用独立目录（`launch_edge.bat` 已配置）。确认 `D:\edge_port_status.txt` = `READY` |
| CDP 返回 403 | 缺 `Origin` 头 → `cdp_helper.mjs` 已自带 `Origin`，勿改回 `*` |
| `new WebSocket` 不是函数 | 用了旧 Node → 需 22+ |
| 标题/正文把 `<p>` 显示成文字 | HTML 被二次转义 → 重写 blocks，确保标签字面量自检为 0 |
| 预览模态“点了没反应” | 模态根元素 class 不含 modal/dialog，靠页面文字「返回编辑/确认发布」判断，`publish.mjs` 已按此处理 |
| 图太大上传慢 | 跑 `resize.py` 压到 1100px jpg |

---

## 八、修改已发布文章（备用）

作品管理列表「修改」只开公开页，无编辑入口。正确做法：
- 编辑 URL：`https://mp.toutiao.com/profile_v4/graphic/publish?pgc_id=<文章ID>`
- 文章 ID 来自作品卡片 `www.toutiao.com/item/<ID>/`
- 编辑态底部是「**发布**」（非「预览并发布」）；真实鼠标无效时改用 JS `button.click()`
- 原地更新，不产生重复文章，但消耗「剩余修改次数」
