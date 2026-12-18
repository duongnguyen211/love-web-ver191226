@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
echo Our Love Story - Vercel Hobby
echo Ban se dang nhap truc tiep tren Vercel. Khong gui ma mo so cho bat ky dich vu tro chuyen nao.
where node.exe >nul 2>nul || goto portable
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" || goto portable
where npx.cmd >nul 2>nul && goto ready
:portable
echo Dang tai Node.js 24 tu nodejs.org vao thu muc tam va kiem tra chu ky...
set "STORY_RUNTIME=%TEMP%\StoryNode-%RANDOM%-%RANDOM%"
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $d=New-Item -Type Directory -Path $env:STORY_RUNTIME; $url='https://nodejs.org/dist/latest-v24.x/'; $ProgressPreference='SilentlyContinue'; $h=(Invoke-WebRequest -UseBasicParsing ($url+'SHASUMS256.txt')).Content; if($h -is [byte[]]){$h=[Text.Encoding]::UTF8.GetString($h)}; if($h -notmatch '(?m)^([0-9a-f]{64})\s+(node-v24\.\d+\.\d+-win-x64\.zip)\s*$'){throw 'Khong tim thay Node 24 x64'}; $expected=$Matches[1]; $name=$Matches[2]; $z=Join-Path $d.FullName $name; Invoke-WebRequest -UseBasicParsing ($url+$name) -OutFile $z; if((Get-FileHash $z -Algorithm SHA256).Hash -ne $expected){throw 'Sai SHA256'}; Expand-Archive -LiteralPath $z -DestinationPath $d.FullName; $runtime=Join-Path $d.FullName ([IO.Path]::GetFileNameWithoutExtension($name)); $sig=Get-AuthenticodeSignature (Join-Path $runtime 'node.exe'); if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'OpenJS Foundation|Node.js Foundation'){throw 'Chu ky Node khong hop le'}; Rename-Item -LiteralPath $runtime -NewName 'runtime'"
if errorlevel 1 goto nonode
set "PATH=%STORY_RUNTIME%\runtime;%PATH%"
:ready
node scripts\deploy.mjs
if errorlevel 1 echo Xem thong bao ben tren va README.md.
pause
exit /b
:nonode
echo Hay cai Node.js 24 LTS tu https://nodejs.org/ va mo lai tep nay.
pause
exit /b 1
