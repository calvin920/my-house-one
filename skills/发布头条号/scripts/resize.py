#!/usr/bin/env python3
# 把工作目录/images 下的 img*_raw.png 压成 img01.jpg ~ img03.jpg（最长边 1100px，JPEG q82）
# 用法：python resize.py "D:/童甜的AI资料/飞书下载的文件/头条号/2026-10-17/images"
import sys, os, re
from PIL import Image

def main():
    if len(sys.argv) < 2:
        print("用法: python resize.py <images目录>")
        sys.exit(1)
    d = sys.argv[1]
    if not os.path.isdir(d):
        print("目录不存在:", d)
        sys.exit(1)
    files = sorted([f for f in os.listdir(d) if re.match(r'img\d+_raw\.png$', f)])
    if not files:
        print("未发现 img*_raw.png，无需压缩")
        return
    max_side = 1100
    for f in files:
        num = re.match(r'img(\d+)_raw\.png$', f).group(1)
        src = os.path.join(d, f)
        dst = os.path.join(d, f"img{num}.jpg")
        im = Image.open(src).convert("RGB")
        w, h = im.size
        scale = min(1.0, max_side / max(w, h))
        if scale < 1.0:
            im = im.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
        im.save(dst, "JPEG", quality=82, optimize=True)
        print(f"saved {dst}  {im.size}  {os.path.getsize(dst)//1024}KB")
    print("RESIZE DONE")

if __name__ == "__main__":
    main()
