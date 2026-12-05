@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if %errorlevel% equ 0 (
    py -3 app.py
    goto finished
)
where python >nul 2>&1
if %errorlevel% equ 0 (
    python app.py
    goto finished
)
echo Python was not found. Install Python 3.10 or newer, then run this file again.
echo You can also open OPEN_WITHOUT_PYTHON.html for the browser-only version.
:finished
pause
endlocal
