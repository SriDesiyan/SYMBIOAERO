@echo off
setlocal
cd /d "%~dp0"

set "PYTHON_CMD="
if defined SYMBIOAERO_PYTHON goto custom
if exist ".venv-win\Scripts\python.exe" (
    ".venv-win\Scripts\python.exe" -c "from mac_server import processing_readiness; raise SystemExit(not processing_readiness()['ready'])" >nul 2>nul && goto detect
)
if exist ".local-python\pycolmap\__init__.py" (
    if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\selected-framework" set /p LOCAL_RUNTIME=<"%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\selected-framework"
)
if exist "%LOCAL_RUNTIME%\dependencies\python\python.exe" (
    set "PYTHON_CMD="%LOCAL_RUNTIME%\dependencies\python\python.exe""
    set "PYTHONPATH=%CD%\.local-python"
    set "PYTHONNOUSERSITE=1"
    goto launch
)
goto detect
:custom
set "PYTHON_CMD="%SYMBIOAERO_PYTHON%""
goto launch
:detect
if exist "%~dp0.venv-win\Scripts\python.exe" (
    set "PYTHON_CMD="%~dp0.venv-win\Scripts\python.exe""
) else (
    py -3.13 -c "import fastapi, uvicorn" >nul 2>nul && set "PYTHON_CMD=py -3.13"
)
if not defined PYTHON_CMD (
    py -3.12 -c "import fastapi, uvicorn" >nul 2>nul && set "PYTHON_CMD=py -3.12"
)
if not defined PYTHON_CMD (
    py -3.11 -c "import fastapi, uvicorn" >nul 2>nul && set "PYTHON_CMD=py -3.11"
)
if not defined PYTHON_CMD (
    python -c "import fastapi, uvicorn" >nul 2>nul && set "PYTHON_CMD=python"
)

if not defined PYTHON_CMD (
    echo [ERROR] Could not find a Python environment with fastapi and uvicorn installed.
    echo Install the local engine with python -m pip install -r requirements-local.txt
    pause
    exit /b 1
)

:launch
set "PYTHONUTF8=1"
if not exist "%~dp0viewer\dist\client\dashboard.html" (
    node viewer\build.mjs || exit /b 1
)

echo ================================================================
echo  SYMBIOAERO ^| Developed by SRI DESIYAN V
echo  Dashboard: http://127.0.0.1:8133/
echo  Health:   http://127.0.0.1:8133/api/health
echo  Python:   %PYTHON_CMD%
echo  Keep this window open. Press Ctrl+C to stop.
echo ================================================================

%PYTHON_CMD% -m uvicorn mac_server:app --host 127.0.0.1 --port 8133
