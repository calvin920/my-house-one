@echo off
chcp 65001 >nul
set SRC=C:\Users\Administrator\Doubao\skills
set DST=E:\GitHub\my-house-one\skills
set REPO=E:\GitHub\my-house-one
set GIT=C:\Users\Administrator\tools\git\cmd\git.exe
echo 正在同步自己撰写的技能到仓库（跳过第三方、来源不明、mp4/mov 与缓存）...
robocopy "%SRC%" "%DST%" /E /XF *.mp4 *.mov /XD .git node_modules __pycache__ .venv C:\Users\Administrator\Doubao\skills\guizang-social-card-skill C:\Users\Administrator\Doubao\skills\qiaomu-anything-to-notebooklm C:\Users\Administrator\Doubao\skills\web-access C:\Users\Administrator\Doubao\skills\hyperframes C:\Users\Administrator\Doubao\skills\hyperframes-design C:\Users\Administrator\Doubao\skills\hyperframes-motion C:\Users\Administrator\Doubao\skills\general-video C:\Users\Administrator\Doubao\skills\motion-graphics C:\Users\Administrator\Doubao\skills\workbuddy-checkin C:\Users\Administrator\Doubao\skills\wewrite C:\Users\Administrator\Doubao\skills\wewrite-learn C:\Users\Administrator\Doubao\skills\wewrite-publish C:\Users\Administrator\Doubao\skills\wewrite-review C:\Users\Administrator\Doubao\skills\wewrite-rewrite C:\Users\Administrator\Doubao\skills\wewrite-stats C:\Users\Administrator\Doubao\skills\wewrite-style C:\Users\Administrator\Doubao\skills\wewrite-topic C:\Users\Administrator\Doubao\skills\wewrite-visual C:\Users\Administrator\Doubao\skills\wewrite-write C:\Users\Administrator\Doubao\skills\yizhan-shendeng C:\Users\Administrator\Doubao\skills\image-gen /NFL /NDL /NJH /NJS /NP >nul
echo.
echo ==== 同步后的变动 ====
"%GIT%" -C "%REPO%" status --short
echo.
echo 确认改动没问题后，执行下面三条命令提交并上传：
echo    "%GIT%" -C "%REPO%" add .
echo    "%GIT%" -C "%REPO%" commit -m 更新技能
echo    "%GIT%" -C "%REPO%" push
echo.
pause
