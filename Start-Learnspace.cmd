@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 or newer, then run this file again.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo Node.js 24 or newer is required.
  pause
  exit /b 1
)
if not exist "dist\client\index.html" (
  echo The compiled frontend is missing. Run npm ci and npm run build first.
  pause
  exit /b 1
)
if not exist "data\learnspace.db" (
  node --env-file-if-exists=.env server\seed.mjs --demo
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo.
echo Learnspace: http://127.0.0.1:4173
echo Demo emails: admin@learnspace.local / trainer@learnspace.local / trainee@learnspace.local
echo Demo password: Learnspace@2026
echo Keep this window open while using the app. Press Ctrl+C to stop.
node --env-file-if-exists=.env server\index.mjs --demo
pause
