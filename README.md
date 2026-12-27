# my-house-one

这是我的第一个 GitHub 仓库，用来练手并保存自己的文件。

## 这个仓库干什么用

- 记录 / 保存项目相关的内容
- 练习 Git 和 GitHub 的日常操作

## 怎么在这台电脑上继续用

本地仓库位置：`E:\GitHub\my-house-one`

```bash
# 进到仓库目录
cd /e/GitHub/my-house-one

# 改完文件后，把改动传上去
git add .
git commit -m "这次改了什么"
git push
```

## 注意

这台电脑访问不了 github.com 网页（网络限制），但 git 走 SSH 协议是通的，
所以 `clone / pull / push` 都能正常用。
新建仓库、改账号设置这类网页操作，需要换手机流量或其他设备完成。
## 技能备份（skills 目录）

`skills\` 里保存**自己撰写**的 4 个技能，用于版本备份和多机同步：

| 技能 | 用途 |
|---|---|
| 发布头条号 | 头条号内容发布流程 |
| 公众号发布 | 微信公众号发布流程 |
| 童甜发现选题 | 选题发现方法 |
| 行业追热点 | 行业内热点追踪 |

约 85 KB。

### 没放进来的技能，以及原因

仓库公开，为避免侵犯他人授权，以下技能**只留在本机** `C:\Users\Administrator\Doubao\skills`：

- **第三方来源（有 LICENSE、作者名或仓库链接）**：guizang-social-card-skill、qiaomu-anything-to-notebooklm、web-access（作者 一泽Eze）、hyperframes / hyperframes-design / hyperframes-motion、general-video、motion-graphics
- **含凭据处理工具**：workbuddy-checkin（内含解密本地登录令牌的脚本）
- **来源不明、查不到作者或授权**：wewrite 系列 11 个、yizhan-shendeng（一盏神灯）、image-gen

如果其中某个其实是你自己写的，把名字告诉我，我从 `.gitignore` 里去掉对应规则即可纳入。

### 同步方法

双击仓库根目录的 `同步技能.bat`：它会把源目录的最新内容同步进 `skills\`，自动跳过被排除的技能、mp4/mov 和缓存目录，然后列出变动；确认后按提示执行 add / commit / push。

**限制**：单个文件超 100 MB 会被 GitHub 拒收（Git LFS 走 https，本机 https 被阻断，用不了）；超 4 GB 连 FAT32 都写不进。