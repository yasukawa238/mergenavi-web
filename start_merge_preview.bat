@echo off
setlocal
set "python_path="
set "PYTHON_MANAGER_AUTOMATIC_INSTALL=0"
pushd "%~dp0" || goto directory_error
echo Opening the local preview. Visit http://127.0.0.1:8765/ after startup.
echo Stop the server with Ctrl+C.
py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
if not errorlevel 1 goto run_py
for /f "delims=" %%P in ('where.exe python.exe 2^>nul') do call :find_python "%%P"
if defined python_path goto run_python
echo Python 3.10 or later was not found. Install it manually, then run this file again.
popd
pause
exit /b 1
:run_py
py -3 "tools\merge_preview.py"
goto finished
:run_python
"%python_path%" "tools\merge_preview.py"
:finished
set "result=%errorlevel%"
popd
if "%result%"=="0" exit /b 0
echo Preview startup or execution failed ^(exit %result%^). See the error above.
pause
exit /b %result%
:directory_error
echo Could not open the directory containing this launcher.
pause
exit /b 1
:find_python
if defined python_path exit /b 0
if /i "%~1"=="%LOCALAPPDATA%\Microsoft\WindowsApps\python.exe" exit /b 0
"%~1" -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
if not errorlevel 1 set "python_path=%~1"
exit /b 0
