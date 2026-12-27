# 公众号发布 · 关键参数与配置

> 硬参数，执行前必读。以下为本人公众号的本地目录与接口说明。**凭证不入库**：通过环境变量 `WECHAT_APPID` / `WECHAT_APPSECRET`，或 `references/.env`（已被 .gitignore 排除）提供。

## 公众号凭证（微信公众平台 API）

- AppID：见环境变量 `WECHAT_APPID`
- Secret：见环境变量 `WECHAT_APPSECRET`（**不要写进任何会提交的文件**）
- 作者署名：`童甜`
- 接口：access_token 用 `GET /cgi-bin/token`；正文图用 `POST /cgi-bin/media/uploadimg`；封面用 `POST /cgi-bin/material/add_material`（type=thumb）；草稿用 `POST /cgi-bin/draft/add`。
- **IP 白名单**：上传报 `errcode 40164` 时，把报错信息里的出口 IP 加到公众号后台「设置与开发 → 基本配置 → IP 白名单」。

## 输出目录（固定）

- 公众号文章 + 图片 + 预览：`D:\童甜的AI资料\飞书下载的文件\公众号\{YYYY-MM-DD}\`
- 小红书口播稿：`D:\童甜的AI资料\飞书下载的文件\小红书\口播稿\`
- 抖音口播稿：`D:\童甜的AI资料\飞书下载的文件\短视频\我的口播文案\口播稿\`

## 排版规范（科技感深蓝冷色）

| 元素 | 颜色 |
|---|---|
| 正文 | `#1a1a2e`（黑色系） |
| 标题 H1/H2、加粗 | `#1e3a5f`（深蓝） |
| 引用块背景 / 左边线 | `#eef3f9` / `#1e3a5f` |
| 正文字号 / 行高 | 16px / 1.8 |

- H1 底部 3px 深蓝分隔线；H2 左侧 4px 深蓝竖线 + 底部 1px 浅灰线。
- 正文图片 `max-width:100%; border-radius:6px; margin 居中`。

## 图片命名

- 每篇 4 张，命名 `img{篇号}_{序号}.jpg`（如 img01_1.jpg ~ img05_4.jpg）。
- 封面用每篇第一张 `imgXX_1.jpg`。
- ImageGen 生成的是 PNG（中文前缀+时间戳命名），须用前缀映射转 JPG 重命名（见 scripts/publish_wechat.py 的 `IMG_PREFIX_MAP`）。

## 违禁词检测脚本

- 位置：`C:\Users\刘海娜\.workbuddy\skills\content-check__skillhub\scripts\check.py`
- 用法：`from check import detect`；`detect(text, platform)`，platform 取「小红书」「抖音」「全平台」。
- 命中「高风险」必改；「中风险」建议改。

## 依赖

- Python：`C:\Users\刘海娜\.workbuddy\binaries\python\versions\3.13.12\python.exe`（需 `PIL`、`requests`）。
- ImageGen 工具（生图，每张约消耗 5–10 积分，生成前告知用户）。

## 相关技能映射（本流程内部调用）

| 流程环节 | 对应技能/工具 |
|---|---|
| 调研热点 | WebSearch |
| 选题争点 | 童甜发现选题（Stasis 四层争点） |
| 撰写文章 | ljg-think（拆观点）+ ljg-writes（写长文） |
| 生图 | ImageGen（image 模型） |
| 违禁词检测 | 内容违禁词检测（content-check） |
