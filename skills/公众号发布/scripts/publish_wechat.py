# -*- coding: utf-8 -*-
"""
公众号发布 · 排版 + 图片重命名 + 上传草稿箱（可复用）

用法：每次运行前，修改下方「配置区」的 DATE / ARTICLES / IMG_PREFIX_MAP，
然后执行：
    python publish_wechat.py

流程：
  1) 按 IMG_PREFIX_MAP 把 images/ 下的 PNG 重命名为 imgXX_X.jpg 并转 JPG
  2) 用 parse_md 把每篇 Markdown 排版成科技感深蓝 HTML，生成 previewNN.html
  3) 上传微信草稿箱（draft/add）
"""
import re, os, json, requests
from PIL import Image

# ==================== 配置区（每次运行修改这里） ====================
DATE = "2026-10-17"  # 当天日期 YYYY-MM-DD
def _load_cred(name):
    """优先读环境变量；其次读 references/.env（该文件已被 .gitignore 排除，不入库）"""
    v = os.environ.get(name)
    if v:
        return v.strip()
    try:
        _here = os.path.dirname(os.path.abspath(__file__))
    except NameError:
        _here = os.getcwd()
    env_path = os.path.join(os.path.dirname(_here), "references", ".env")
    if os.path.isfile(env_path):
        with open(env_path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line.startswith(name) and "=" in line:
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    return ""

APPID = _load_cred("WECHAT_APPID")
SECRET = _load_cred("WECHAT_APPSECRET")
if not APPID or not SECRET:
    raise SystemExit("缺少公众号凭证：请设置环境变量 WECHAT_APPID / WECHAT_APPSECRET，"
                     "或在 references/.env 中写入两行（该文件不会提交到 Git）。")
AUTHOR = "童甜"

BASE = r"D:\童甜的AI资料\飞书下载的文件\公众号" + "\\" + DATE
IMG_DIR = os.path.join(BASE, "images")

# 每篇：file=md文件名, title=标题, digest=摘要(120字内), alts=4个图注(与##小标题对应)
ARTICLES = [
    {
        "file": "01-个人AI智能体大战.md",
        "title": "给 AI 一个手机号、一个钱包，让它替你办事：个人智能体是解放双手，还是把人生外包给了算法？",
        "digest": "全球巨头齐押注个人AI智能体，AI从“帮你查”走向“替你办”。是解放双手，还是把决策权外包给算法？",
        "alts": ["个人AI智能体替你办事", "AI管家任务卡片", "决策权外包的天平", "宝妈使用AI助手"],
    },
    # 其余 4 篇照此格式追加
]

# 图片前缀 -> 目标文件名（按文章正确顺序，每篇 4 张）。前缀取 PNG 文件名开头的纯中文片段，唯一即可。
IMG_PREFIX_MAP = [
    ("一只发光的智能手机屏幕", "img01_1.jpg"),
    ("手机屏幕里的AI管家界面特写", "img01_2.jpg"),
    ("一个巨大的金色天平", "img01_3.jpg"),
    ("一位年轻妈妈坐在明亮的家中", "img01_4.jpg"),
    # 其余 16 张照此格式追加
]
# ======================================================================


def inline(text):
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    return text


def parse_md(md, img_map):
    lines = md.split("\n")
    title = None; blocks = []; para = []; in_list = False; heading_i = 0

    def flush_para():
        if para:
            text = " ".join(p.strip() for p in para if p.strip())
            if text:
                blocks.append('<p style="font-size:16px;line-height:1.8;color:#1a1a2e;margin:12px 0;">' + inline(text) + "</p>")
            del para[:]

    def close_list():
        nonlocal in_list
        if in_list:
            blocks.append("</ol>"); in_list = False

    def img_html(fname, alt):
        return ('<p style="text-align:center;margin:16px 0;"><img alt="%s" src="%s" '
                'style="max-width:100%%;height:auto;border-radius:6px;"/></p>' % (alt, fname))

    for raw in lines:
        line = raw.rstrip(); s = line.strip()
        if not s:
            close_list(); flush_para(); continue
        if s.startswith(">"):
            flush_para(); close_list()
            quote_text = s.lstrip(">").strip()
            blocks.append('<blockquote style="margin:16px 0;padding:12px 16px;background:#eef3f9;border-left:4px solid #1e3a5f;color:#33475b;font-size:15px;line-height:1.7;border-radius:0 6px 6px 0;">' + inline(quote_text) + '</blockquote>')
            continue
        m = re.match(r"^(#{1,6})\s+(.+)$", line)
        if m:
            flush_para(); close_list()
            level = len(m.group(1)); content = inline(m.group(2).strip())
            if level == 1 and title is None:
                title = m.group(2).strip()
            elif level == 2:
                heading_i += 1
                if heading_i in img_map:
                    fname, alt = img_map[heading_i]
                    blocks.append(img_html(fname, alt))
                blocks.append('<h2 style="font-size:20px;font-weight:700;color:#1e3a5f;margin:28px 0 14px 0;padding:8px 0 8px 12px;border-left:4px solid #1e3a5f;border-bottom:1px solid #e2e8f0;">' + content + "</h2>")
            else:
                blocks.append("<h%s>%s</h%s>" % (level, content, level))
            continue
        m = re.match(r"^(\d+)[.、．]\s+(.+)$", s)
        if m:
            flush_para()
            if not in_list:
                blocks.append('<ol style="padding-left:24px;margin:12px 0;">'); in_list = True
            blocks.append('<li style="font-size:16px;line-height:1.8;color:#1a1a2e;margin:6px 0;">' + inline(m.group(2)) + "</li>")
            continue
        para.append(line)
    flush_para(); close_list()
    return title, "\n".join(blocks)


PREVIEW_CSS = """
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
  font-size:16px;line-height:1.8;color:#1a1a2e;background:#ffffff;max-width:720px;margin:0 auto;padding:20px;word-wrap:break-word;}
h1{font-size:24px;font-weight:700;color:#1e3a5f;margin:24px 0 16px;padding-bottom:12px;border-bottom:3px solid #1e3a5f;line-height:1.4;}
h2{font-size:20px;font-weight:700;color:#1e3a5f;margin:28px 0 14px;padding:8px 0 8px 12px;border-left:4px solid #1e3a5f;border-bottom:1px solid #e2e8f0;line-height:1.4;}
p{font-size:16px;line-height:1.8;color:#1a1a2e;margin:12px 0;}
strong{font-weight:700;color:#1e3a5f;}
img{max-width:100%;height:auto;display:block;margin:24px auto;border-radius:6px;}
blockquote{background:#eef3f9;border-left:4px solid #1e3a5f;color:#33475b;padding:12px 16px;margin:16px 0;border-radius:0 6px 6px 0;}
ol{padding-left:24px;margin:12px 0;} li{font-size:16px;line-height:1.8;color:#1a1a2e;margin:6px 0;}
"""


def build_preview(title, body_html):
    return ('<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            "<title>" + re.sub(r"<[^>]+>", "", title) + "</title><style>" + PREVIEW_CSS + "</style></head><body>"
            "<h1>" + title + "</h1>" + body_html + "</body></html>")


def get_token():
    r = requests.get("https://api.weixin.qq.com/cgi-bin/token",
                     params={"grant_type": "client_credential", "appid": APPID, "secret": SECRET}, timeout=30)
    j = r.json()
    if "access_token" not in j:
        raise RuntimeError("获取access_token失败: " + json.dumps(j, ensure_ascii=False))
    return j["access_token"]


def upload_content_img(token, filepath):
    with open(filepath, "rb") as f:
        r = requests.post("https://api.weixin.qq.com/cgi-bin/media/uploadimg",
                          params={"access_token": token},
                          files={"media": (os.path.basename(filepath), f, "image/jpeg")}, timeout=60)
    j = r.json()
    if "url" not in j:
        raise RuntimeError("正文图片上传失败: " + json.dumps(j, ensure_ascii=False))
    return j["url"]


def upload_thumb(token, filepath):
    with open(filepath, "rb") as f:
        r = requests.post("https://api.weixin.qq.com/cgi-bin/material/add_material",
                          params={"access_token": token, "type": "thumb"},
                          files={"media": (os.path.basename(filepath), f, "image/jpeg")}, timeout=60)
    j = r.json()
    if "media_id" not in j:
        raise RuntimeError("封面上传失败: " + json.dumps(j, ensure_ascii=False))
    return j["media_id"]


def add_draft(token, title, content_html, thumb_media_id, digest):
    data = {"articles": [{
        "title": title, "content": content_html, "thumb_media_id": thumb_media_id,
        "digest": digest, "author": AUTHOR, "need_open_comment": 0, "only_fans_can_comment": 0,
    }]}
    r = requests.post("https://api.weixin.qq.com/cgi-bin/draft/add",
                      params={"access_token": token}, data=json.dumps(data, ensure_ascii=False).encode("utf-8"),
                      headers={"Content-Type": "application/json"}, timeout=60)
    j = r.json()
    if "media_id" not in j:
        raise RuntimeError("草稿创建失败: " + json.dumps(j, ensure_ascii=False))
    return j["media_id"]


def main():
    print("==== 图片重命名（前缀映射） ====")
    pngs = [f for f in os.listdir(IMG_DIR) if f.lower().endswith(".png")]
    ok = 0
    for prefix, target in IMG_PREFIX_MAP:
        match = [f for f in pngs if f.startswith(prefix)]
        if not match:
            print("[缺失] 前缀 %s" % prefix)
            continue
        src = os.path.join(IMG_DIR, match[0])
        dst = os.path.join(IMG_DIR, target)
        Image.open(src).convert("RGB").save(dst, "JPEG", quality=90)
        ok += 1
        print("  %s <- %s" % (target, match[0]))
    print("重命名 %d/%d" % (ok, len(IMG_PREFIX_MAP)))

    print("\n==== 生成本地预览 HTML ====")
    bodies = {}
    for i, art in enumerate(ARTICLES, 1):
        with open(os.path.join(BASE, art["file"]), "r", encoding="utf-8") as f:
            md = f.read()
        img_map = {k: (os.path.join("images", "img%02d_%d.jpg" % (i, k)), alt)
                   for k, alt in enumerate(art["alts"], 1)}
        title, body = parse_md(md, img_map)
        bodies[i] = (title, body, art)
        with open(os.path.join(BASE, "preview%02d.html" % i), "w", encoding="utf-8") as f:
            f.write(build_preview(title, body))
        print("  [%d] preview%02d.html" % (i, i))

    print("\n==== 上传微信草稿箱 ====")
    try:
        token = get_token()
        print("[OK] access_token 获取成功")
    except Exception as e:
        print("[失败] %s" % e)
        print("[提示] 若报 40164 invalid ip，请到公众号后台加 IP 白名单后重跑。")
        return
    for i, art in enumerate(ARTICLES, 1):
        title, body, a = bodies[i]
        try:
            wx_body = body
            for fn, alt in [(os.path.join("images", "img%02d_%d.jpg" % (i, k)), a["alts"][k - 1])
                            for k in range(1, 5)]:
                url = upload_content_img(token, os.path.join(BASE, fn))
                wx_body = wx_body.replace(fn, url)
            cover = os.path.join(BASE, "images", "img%02d_1.jpg" % i)
            thumb_id = upload_thumb(token, cover)
            draft_content = "<h1 style=\"font-size:22px;font-weight:700;color:#1e3a5f;margin:16px 0;line-height:1.5;\">%s</h1>\n" % title + wx_body
            mid = add_draft(token, title, draft_content, thumb_id, art["digest"])
            print("  [%d] 草稿创建成功 media_id=%s" % (i, mid))
        except Exception as e:
            print("  [%d] 上传失败：%s" % (i, e))

    print("\n==== 完成 ====")


if __name__ == "__main__":
    main()
