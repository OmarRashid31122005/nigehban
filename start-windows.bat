@echo off
cd /d "%~dp0"
node -v >nul 2>&1 || (echo Node.js 22 or newer is required: https://nodejs.org & pause & exit /b)
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:8080"
node server\index.js
pause
