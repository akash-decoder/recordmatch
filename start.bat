@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe py -3.12 -m venv .venv
if errorlevel 1 goto fail
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 goto fail
echo Visit http://127.0.0.1:8080 once startup completes. Use Ctrl+C to stop.
.venv\Scripts\python.exe -m uvicorn recordmatch.api:app --host 127.0.0.1 --port 8080 --no-access-log
if errorlevel 1 goto fail
exit /b
:fail
echo Check Python 3.12, the network connection and port 8080.
pause
exit /b 1
