param(
    [string]$OutputRoot = '',
    [string]$CdpPort = '9478'
)

$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$manifest = Get-Content (Join-Path $project 'skyline-page-assistant\manifest.json') -Raw | ConvertFrom-Json
$package = Get-Content (Join-Path $project 'skyline-page-assistant\package.json') -Raw | ConvertFrom-Json
$version = $manifest.version
if ($package.version -ne $version) { throw "manifest/package 版本不一致：$version / $($package.version)" }
foreach ($name in @('Quick-Install-Guide.html', 'User-Manual.html', 'Video-Scripts-and-Storyboard.md', 'Delivery-Acceptance-Checklist.md')) {
    $text = Get-Content (Join-Path $project "customer-docs\$name") -Raw
    if (-not $text.Contains($version)) { throw "客户文档版本未同步：$name（应为 $version）" }
}
$commit = (& git -C $project rev-parse HEAD).Trim()
$dirty = (& git -C $project status --porcelain)
if ($dirty) { throw '发布构建要求干净的 Git 工作区，请先提交版本改动。' }
if (-not $OutputRoot) { $OutputRoot = Join-Path $project 'release' }
$packageRoot = Join-Path $OutputRoot "SKYLINE-Page-Assistant-Delivery-$version"
$outerZip = Join-Path $OutputRoot "SKYLINE-Page-Assistant-Delivery-$version.zip"
if (Test-Path $packageRoot) { throw "Destination already exists: $packageRoot" }
if (Test-Path $outerZip) { throw "Destination already exists: $outerZip" }

$dirs = @{
    Extension = Join-Path $packageRoot '01-Extension'
    Guides = Join-Path $packageRoot '02-Guides'
    Videos = Join-Path $packageRoot '03-Video-Scripts'
    Acceptance = Join-Path $packageRoot '04-Acceptance'
    Source = Join-Path $packageRoot '05-Source-and-Tests'
}
New-Item -ItemType Directory -Force $packageRoot | Out-Null
$dirs.Values | ForEach-Object { New-Item -ItemType Directory -Force $_ | Out-Null }

& git -C $project archive --format=zip --prefix=skyline-page-assistant/ -o (Join-Path $dirs.Extension "SKYLINE-Page-Assistant-$version.zip") 'HEAD:skyline-page-assistant'
if ($LASTEXITCODE -ne 0) { throw 'Extension archive failed.' }
& git -C $project archive --format=zip --prefix="SKYLINE-Page-Assistant-Source-$version/" -o (Join-Path $dirs.Source "SKYLINE-Page-Assistant-Source-$version.zip") HEAD
if ($LASTEXITCODE -ne 0) { throw 'Source archive failed.' }

Copy-Item (Join-Path $project 'customer-docs\Quick-Install-Guide.html') $dirs.Guides
Copy-Item (Join-Path $project 'customer-docs\User-Manual.html') $dirs.Guides
Copy-Item (Join-Path $project 'customer-docs\Video-Scripts-and-Storyboard.md') $dirs.Videos
Copy-Item (Join-Path $project 'customer-docs\Delivery-Acceptance-Checklist.md') $dirs.Acceptance
Copy-Item (Join-Path $PSScriptRoot 'START-HERE.txt') $packageRoot

$releaseInfo = @"
SKYLINE 页面助手交付构建
版本：$version
提交：$commit
构建时间：$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')

自动检查命令：
  cd skyline-page-assistant && npm test
  cd skyline-page-assistant && npm run check
  node device-tools/global-shell-smoke.mjs 9334
  node device-tools/navigation-layout-smoke.mjs 9334

真实设备业务验收仍需按 04-Acceptance 清单人工完成。
视频逐字稿不等于 MP4 已录制。
"@
[IO.File]::WriteAllText((Join-Path $dirs.Source 'Release-Info.txt'), $releaseInfo, [Text.UTF8Encoding]::new($false))

$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $edge)) { throw "Edge not found: $edge" }
$profile = Join-Path $env:TEMP "skyline-delivery-pdf-$PID"
$browser = Start-Process $edge -ArgumentList @('--headless=new', '--disable-gpu', "--remote-debugging-port=$CdpPort", "--user-data-dir=$profile", '--no-first-run', 'about:blank') -PassThru
try {
    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        try { Invoke-RestMethod "http://127.0.0.1:$CdpPort/json/version" | Out-Null; $ready = $true; break } catch { Start-Sleep -Milliseconds 250 }
    }
    if (-not $ready) { throw 'Edge CDP did not become ready.' }
    & node (Join-Path $PSScriptRoot 'render-pdfs.mjs') $dirs.Guides $CdpPort
    if ($LASTEXITCODE -ne 0) { throw 'PDF rendering failed.' }
} finally {
    if ($browser -and -not $browser.HasExited) { Stop-Process -Id $browser.Id -Force -Confirm:$false }
}

$hashFiles = @(
    (Join-Path $dirs.Extension "SKYLINE-Page-Assistant-$version.zip"),
    (Join-Path $dirs.Guides 'Quick-Install-Guide.pdf'),
    (Join-Path $dirs.Guides 'User-Manual.pdf'),
    (Join-Path $dirs.Source "SKYLINE-Page-Assistant-Source-$version.zip")
)
$lines = foreach ($file in $hashFiles) {
    $hash = (Get-FileHash $file -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $($file.Substring($packageRoot.Length + 1).Replace('\', '/'))"
}
[IO.File]::WriteAllLines((Join-Path $packageRoot 'SHA256SUMS.txt'), [string[]]$lines, [Text.UTF8Encoding]::new($false))
Compress-Archive -Path (Join-Path $packageRoot '*') -DestinationPath $outerZip -CompressionLevel Optimal
Write-Output "Delivery package: $outerZip"
