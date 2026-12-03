<#
  DOCX → PDF 一次性导出（开发工具，需要本机 Microsoft Word / 兼容 COM 的文字处理软件）。
  输出到 docs-tools/converted/（gitignored 中间产物），供 convert.mjs 统一按 PDF 管线处理：
  章节大纲与页码都从导出的 PDF 提取，保证文档中心"点击跳原件对应页"页码准确。

  用法：powershell -ExecutionPolicy Bypass -File docs-tools/export-docx-pdf.ps1
  更新 DOCX 源文件后重新运行本脚本，再 npm run convert。
#>
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$inputDir = Join-Path $here '..\文档'
$outDir = Join-Path $here 'converted'
New-Item -ItemType Directory -Force $outDir | Out-Null

# 与 convert.mjs 的 MANUALS 对应：源 DOCX → 打包用短文件名（URL 友好）
$jobs = @(
  @{ Source = 'SK设备配置IP访问设备页面.docx'; Out = 'ip-access-cn.pdf' },
  @{ Source = 'SK Device HTTP-USSD API.docx'; Out = 'http-ussd-api-en.pdf' },
  @{ Source = 'SK gateway sets each SIP extension number to be as.docx'; Out = 'sip-extension-en.pdf' },
  @{ Source = 'ETMS API.docx'; Out = 'etms-api-en.pdf' }
)

$word = $null
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  foreach ($job in $jobs) {
    $src = Join-Path $inputDir $job.Source
    $dst = Join-Path $outDir $job.Out
    if (-not (Test-Path $src)) { Write-Output "跳过（源文件不存在）：$($job.Source)"; continue }
    $doc = $null
    try {
      # 只读打开；ExportAsFixedFormat：PDF(17)、打印优化、全文、含文档属性、按标题生成书签(1)
      $doc = $word.Documents.Open($src, $false, $true)
      $doc.ExportAsFixedFormat($dst, 17, $false, 0, 0, 0, 0, 0, $true, $true, 1)
      Write-Output "已导出 $($job.Out)（$([math]::Round((Get-Item $dst).Length/1KB)) KB）"
    } catch {
      Write-Output "导出失败 $($job.Source)：$($_.Exception.Message)"
    } finally {
      if ($doc) { $doc.Close($false); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) }
    }
  }
} finally {
  if ($word) { $word.Quit(); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) }
  [GC]::Collect()
  [GC]::WaitForPendingFinalizers()
}
