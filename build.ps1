param([string]$OutputFile="dist\我们之间-本地版.exe")
$ErrorActionPreference="Stop"
Set-Location -LiteralPath $PSScriptRoot
if (!(Test-Path node_modules)) { npm ci; if($LASTEXITCODE){throw "npm ci failed"} }
if (!(Test-Path .deps\webview2\lib\net462\Microsoft.Web.WebView2.Core.dll)){
    New-Item -ItemType Directory -Force .deps | Out-Null
    Invoke-WebRequest -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3351.48/microsoft.web.webview2.1.0.3351.48.nupkg' -OutFile .deps\webview2.zip
    Expand-Archive .deps\webview2.zip .deps\webview2 -Force
}
node build.mjs
if($LASTEXITCODE){throw "Web build failed"}
Copy-Item .deps\webview2\lib\net462\Microsoft.Web.WebView2.Core.dll,.deps\webview2\lib\net462\Microsoft.Web.WebView2.WinForms.dll,.deps\webview2\runtimes\win-x64\native\WebView2Loader.dll app
Copy-Item .deps\webview2\LICENSE.txt app\WebView2-LICENSE.txt
Copy-Item .deps\webview2\NOTICE.txt app\WebView2-NOTICE.txt
Copy-Item node_modules\lucide\LICENSE app\lucide-LICENSE.txt
Copy-Item node_modules\fflate\LICENSE app\fflate-LICENSE.txt
Copy-Item node_modules\jieba-wasm\LICENSE app\jieba-LICENSE.txt
Add-Type -AssemblyName System.IO.Compression.FileSystem
if(Test-Path build\site.zip){Remove-Item -LiteralPath build\site.zip}
[IO.Compression.ZipFile]::CreateFromDirectory("$PSScriptRoot\app","$PSScriptRoot\build\site.zip")
$framework="C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
$refs=@("System.Runtime.WindowsRuntime","System.Runtime","System.Runtime.InteropServices.WindowsRuntime") | ForEach-Object {"/r:$framework\$_.dll"}
$refs+=@("Windows.Foundation","Windows.Media","Windows.Graphics","Windows.Globalization","Windows.Storage") | ForEach-Object {"/r:C:\Windows\System32\WinMetadata\$_.winmd"}
$refs+=@("UIAutomationClient","UIAutomationTypes","WindowsBase") | ForEach-Object {"/r:$framework\WPF\$_.dll"}
& "$framework\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:build\diary.ico /resource:build\site.zip,site "/out:$OutputFile" @refs /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Web.Extensions.dll /r:System.Security.dll /r:app\Microsoft.Web.WebView2.Core.dll /r:app\Microsoft.Web.WebView2.WinForms.dll src\*.cs
if($LASTEXITCODE){throw "Compiling desktop app failed"}
Get-Item -LiteralPath $OutputFile | Select-Object FullName,Length
