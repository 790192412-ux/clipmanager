# 用 PrintWindow 抓指定标题的窗口（窗口被遮挡也可拍）
# 用法: powershell -File _tools\capture-window.ps1 -Title "LosslessCut 3.70.1" -Out "D:\...\lc-before-whole-20261023.png"
param(
  [string]$Title = 'LosslessCut 3.70.1',
  [Parameter(Mandatory = $true)][string]$Out
)

Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

$procs = Get-Process | Where-Object { $_.MainWindowTitle -eq $Title }

# 只选有真实尺寸的窗口
$target = $null
foreach ($p in $procs) {
  $h = $p.MainWindowHandle
  if ($h -eq [IntPtr]::Zero) { continue }
  $r = New-Object W+RECT
  [W]::GetWindowRect($h, [ref]$r) | Out-Null
  $w = $r.Right - $r.Left; $hh = $r.Bottom - $r.Top
  if ($w -gt 400 -and $hh -gt 300) { $target = @{ Proc = $p; Hwnd = $h; W = $w; H = $hh }; break }
}

if (-not $target) { Write-Output 'NO_WINDOW'; exit 1 }

[W]::SetForegroundWindow($target.Hwnd) | Out-Null
Start-Sleep -Milliseconds 400

$bmp = New-Object System.Drawing.Bitmap($target.W, $target.H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [W]::PrintWindow($target.Hwnd, $hdc, 2)  # PW_RENDERFULLCONTENT
$g.ReleaseHdc($hdc)
$g.Dispose()

$dir = Split-Path -Parent $Out
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()

Write-Output ("OK {0} {1}x{2} printWindow={3} pid={4}" -f $Out, $target.W, $target.H, $ok, $target.Proc.Id)
