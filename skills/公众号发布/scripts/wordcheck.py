# -*- coding: utf-8 -*-
"""
公众号发布 · 口播稿违禁词检测（可复用）

依赖 content-check 技能词库（本机路径见下）。用法：
    python wordcheck.py [YYYY-MM-DD]

默认检测当天的 小红书/抖音 口播稿（文件名 {日期}-*.md），输出报告并写入
小红书\口播稿\00-违禁词检测报告-{日期}.md
"""
import os, sys, glob

sys.path.insert(0, r"C:/Users/刘海娜/.workbuddy/skills/content-check__skillhub/scripts")
from check import detect

GROUPS = [
    ("小红书", r"D:/童甜的AI资料/飞书下载的文件/小红书/口播稿", "*-*.md"),
    ("抖音",   r"D:/童甜的AI资料/飞书下载的文件/短视频/我的口播文案/口播稿", "*-*.md"),
]


def run(date):
    report = []
    total = {"高风险": 0, "中风险": 0, "低风险": 0}
    for platform, d, _ in GROUPS:
        files = sorted(glob.glob(os.path.join(d, date + "-*.md")))
        report.append("=" * 60)
        report.append("【%s】 共 %d 篇" % (platform, len(files)))
        report.append("=" * 60)
        for fp in files:
            with open(fp, encoding="utf-8") as f:
                text = f.read()
            hits = detect(text, platform)
            name = os.path.basename(fp)
            report.append("")
            report.append("[%s]" % name)
            if not hits:
                report.append("  未命中，通过。")
                continue
            for h in hits:
                total[h["risk"]] += h["count"]
                report.append("  - \"%s\" [%s][%s] x%d  位置:%s  建议:%s"
                              % (h["word"], h["category"], h["risk"], h["count"],
                                 ",".join(map(str, h["positions"])), h["suggestion"]))
    report.append("")
    report.append("=" * 60)
    report.append("合计：高风险 %d / 中风险 %d / 低风险 %d"
                  % (total["高风险"], total["中风险"], total["低风险"]))
    report.append("=" * 60)
    text = "\n".join(report)
    print(text)
    out = r"D:/童甜的AI资料/飞书下载的文件/小红书/口播稿/00-违禁词检测报告-%s.md" % date
    with open(out, "w", encoding="utf-8") as f:
        f.write("# 违禁词检测报告 %s\n\n```\n%s\n```\n" % (date, text))
    print("\n报告已写入: %s" % out)


if __name__ == "__main__":
    d = sys.argv[1] if len(sys.argv) > 1 else "2026-10-17"
    run(d)
