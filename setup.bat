@echo off
setlocal EnableExtensions
rem Kiro Paper Cut Kit setup (Windows). Mirrors setup.sh step for step.
rem Safe to re-run: pnpm install converges and the smoke test has no side effects.

cd /d "%~dp0"

rem Step 1: check Node.js >= 20
where node >nul 2>&1
if errorlevel 1 goto :node_bad
set "NODE_MAJOR="
for /f "tokens=1 delims=." %%V in ('node --version 2^>nul') do set "NODE_MAJOR=%%V"
if not defined NODE_MAJOR goto :node_bad
set "NODE_MAJOR=%NODE_MAJOR:v=%"
set /a NODE_NUM=%NODE_MAJOR% 2>nul
if %NODE_NUM% LSS 20 goto :node_bad
goto :node_ok
:node_bad
echo Error: Node.js 20 or newer is required. 1>&2
echo Install it from https://nodejs.org 1>&2
exit /b 1
:node_ok

rem Step 2: check pnpm >= 9
where pnpm >nul 2>&1
if errorlevel 1 goto :pnpm_bad
set "PNPM_MAJOR="
for /f "tokens=1 delims=." %%V in ('pnpm --version 2^>nul') do set "PNPM_MAJOR=%%V"
if not defined PNPM_MAJOR goto :pnpm_bad
set /a PNPM_NUM=%PNPM_MAJOR% 2>nul
if %PNPM_NUM% LSS 9 goto :pnpm_bad
goto :pnpm_ok
:pnpm_bad
echo Error: pnpm 9 or newer is required. 1>&2
echo Install it from https://pnpm.io/installation 1>&2
exit /b 1
:pnpm_ok

rem Step 3: install
echo Running pnpm install...
call pnpm install
if errorlevel 1 (
  echo Setup failed at step: pnpm install 1>&2
  exit /b 1
)

rem Step 4: smoke test
echo Running pnpm smoke...
call pnpm smoke
if errorlevel 1 (
  echo Setup failed at step: pnpm smoke 1>&2
  exit /b 1
)

rem Step 5: next steps
echo.
echo Setup complete. Run a Demo_App with:
for /d %%D in (my_apps\*) do echo   pnpm --filter %%~nxD dev
echo.
echo To build your own app, see the README section "Create your own app".
exit /b 0
