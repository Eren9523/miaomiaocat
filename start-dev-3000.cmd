@echo off
cd /d "%~dp0"
echo Starting CET Cat Koi on http://localhost:3000
echo LAN access should use the IPv4 address shown by ipconfig, for example http://10.174.7.174:3000
echo Press Ctrl+C to stop the dev server.
npm.cmd run dev -- -p 3000
pause
