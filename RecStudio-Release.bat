@echo off
title RecStudio - One-Click GitHub Release
color 0A

set "PROJECT_DIR=C:\Users\Yousaf Mughal\Downloads\Rec Studio\Dev"
set "RELEASES_URL=https://github.com/beyondyousafmughal/RecStudio/releases"

echo ========================================================
echo         RecStudio - Auto Build, Release ^& Push
echo ========================================================
echo.

if not exist "%PROJECT_DIR%\package.json" (
    echo [ERROR] Project folder nahi mila: %PROJECT_DIR%
    pause
    exit /b 1
)

if not exist "%PROJECT_DIR%\upload-release.mjs" (
    echo [ERROR] upload-release.mjs file Dev folder mein save nahi hui!
    pause
    exit /b 1
)

cd /d "%PROJECT_DIR%"

:: 1. GitHub Token check
if not "%GH_TOKEN%"=="" goto :token_ok
echo [INFO] GH_TOKEN Windows mein save nahi hai.
set /p "GH_TOKEN=Apna GitHub Token paste karein aur ENTER dabayein: "
if "%GH_TOKEN%"=="" (
    echo [ERROR] Token ke baghair upload nahi ho sakta.
    pause
    exit /b 1
)
setx GH_TOKEN "%GH_TOKEN%" >nul
echo [OK] GH_TOKEN permanently save ho gaya.
echo.

:token_ok
:: 2. Current version read karein
for /f "delims=" %%v in ('node -p "require('./package.json').version"') do set "OLD_VER=%%v"
echo Current Version : v%OLD_VER%
echo.

:: 3. Version bump
set "NEW_VER="
set /p "NEW_VER=Naya version likhein (e.g. 1.5.3) ya auto bump ke liye sirf ENTER dabayein: "

echo.
echo [1/4] Version update ho raha hai...
if "%NEW_VER%"=="" (
    call npm version patch --no-git-tag-version
) else (
    call npm version %NEW_VER% --no-git-tag-version
)
if errorlevel 1 (
    echo [ERROR] Version update fail ho gaya!
    pause
    exit /b 1
)

for /f "delims=" %%v in ('node -p "require('./package.json').version"') do set "FINAL_VER=%%v"
echo [OK] Version updated: v%OLD_VER% --^> v%FINAL_VER%
echo.

:: 4. Optional update note
set "NOTE="
set /p "NOTE=Update note likhein ya default ke liye sirf ENTER dabayein: "
if "%NOTE%"=="" set "NOTE=Release v%FINAL_VER%"
set "RELEASE_NOTE=%NOTE%"

:: 5. Local Build ONLY (no buggy electron-builder publish)
echo.
echo [2/4] Local .exe + auto-update files build ho rahi hain - v%FINAL_VER%...
call npm run build
if errorlevel 1 goto :rollback
call npx electron-builder --win --publish never
if errorlevel 1 goto :rollback

:: 6. Single-Release Direct Upload & Live Publish
echo.
echo [3/4] Teeno files ek hi GitHub Release mein upload aur publish ho rahi hain...
node upload-release.mjs
if errorlevel 1 goto :rollback
echo [OK] v%FINAL_VER% live publish ho gaya!
echo.

:: 7. Private Repo Sync
echo [4/4] Private GitHub repo par code push ho raha hai...
git add .
git diff --cached --quiet
if errorlevel 1 (
    git commit -m "v%FINAL_VER% - %NOTE%"
)
git push origin main
if errorlevel 1 (
    echo [WARNING] Private repo push fail hua, lekin public release live ho chuki hai.
) else (
    echo [OK] Private repo sync ho gaya!
)

:: 8. Open GitHub Releases Page
start "" "%RELEASES_URL%"

echo.
echo ========================================================
echo    DONE! RecStudio v%FINAL_VER% live publish ho gaya!
echo ========================================================
pause
exit /b 0

:rollback
echo.
echo [ERROR] Build ya upload fail ho gaya!
echo Version wapas v%OLD_VER% par revert kiya ja raha hai...
call npm version %OLD_VER% --no-git-tag-version >nul
pause
exit /b 1