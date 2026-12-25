@echo off
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE=1"
:loop
node watch_groups.cjs
echo watcher stopped (%date% %time%) — restart in 5s
timeout /t 5 /nobreak >nul
goto loop