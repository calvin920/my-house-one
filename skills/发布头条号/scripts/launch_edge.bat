@echo off
set PORT=9222
set EDGE="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
set PROFILE=D:\workbuddy_edge_profile
set STATUS=D:\edge_port_status.txt
echo [%date% %time%] Launching isolated-profile Edge with debug port %PORT% ... > %STATUS%
taskkill /F /IM msedge.exe /T >nul 2>&1
taskkill /F /IM msedge_proxy.exe /T >nul 2>&1
timeout /t 3 >nul
powershell -NoProfile -Command "if(Get-Process msedge -ErrorAction SilentlyContinue){Stop-Process -Name msedge -Force -ErrorAction SilentlyContinue; Start-Sleep 2}" >nul 2>&1
start "" %EDGE% --remote-debugging-port=9222 --remote-allow-origins=http://127.0.0.1:9222 --user-data-dir=%PROFILE% --no-first-run --no-default-browser-check
set READY=0
for /l %%i in (1,1,25) do (
  netstat -ano 2>nul | findstr ":%PORT%" | findstr "LISTENING" >nul 2>&1
  if not errorlevel 1 (
    set READY=1
    goto :done
  )
  timeout /t 1 >nul
)
:done
if %READY%==1 (
  echo [%date% %time%] READY >> %STATUS%
  echo Edge debug port 9222 READY.
) else (
  echo [%date% %time%] FAILED >> %STATUS%
  echo Edge debug port 9222 FAILED.
)
timeout /t 10 >nul
