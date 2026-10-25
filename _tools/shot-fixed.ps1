# 还原窗口尺寸并截图：同条件对比用
# 用法: powershell -File _tools\shot-fixed.ps1 -Out <png> [-Width 804] [-Height 608]
param(
  [string]$Title = 'LosslessCut 3.70.1',
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Width = 804,
  [int]$Height = 608
)

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W2 {
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int cmd);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hwnd, int x, int y, int w, int h, bool repaint);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

$procs = Get-Process | Where-Object { $_.MainWindowTitle -eq $Title }
$target = $null
foreach ($p in $procs) {
  $h = $p.MainWindowHandle
  if ($h -eq [IntPtr]::Zero) { continue }
  $r = New-Object W2+RECT
  [W2]::GetWindowRect($h, [ref]$r) | Out-Null
  if (($r.Right - $r.Left) -gt 400) { $target = @{ Proc = $p; Hwnd = $h }; break }
}
if (-not $target) { Write-Output 'NO_WINDOW'; exit 1 }

[W2]::ShowWindow($target.Hwnd, 9) | Out-Null   # SW_RESTORE
[W2]::SetForegroundWindow($target.Hwnd) | Out-Null
[W2]::MoveWindow($target.Hwnd, 60, 60, $Width, $Height, $true) | Out-Null
Start-Sleep -Milliseconds 500

# 关掉可能开着的对话框（Esc）后再抓
[System.Windows.Forms.SendKeys]::SendWait('{ESC}')
Start-Sleep -Milliseconds 600

$r = New-Object W2+RECT
[W2]::GetWindowRect($target.Hwnd, [ref]$r) | Out-Null
$w = $r.Right - $r.Left; $h = $r.Bottom - $r.Top

$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [W2]::PrintWindow($target.Hwnd, $hdc, 2)
$g.ReleaseHdc($hdc)
$g.Dispose()

$dir = Split-Path -Parent $Out
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output ("OK {0} {1}x{2} printWindow={3}" -f $Out, $w, $h, $ok)
