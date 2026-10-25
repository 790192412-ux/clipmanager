# Window helper: shot / resize / esc / open (ASCII comments only)
# Usage: powershell -File _tools\win.ps1 -Action shot -ProcId 2404 -Out x.png
param(
  [ValidateSet('shot', 'open', 'openpaste', 'fill', 'keys', 'esc', 'resize', 'click', 'dblclick', 'closedlg', 'wheel')][string]$Action = 'shot',
  [string]$Keys,
  [int]$ProcId = 0,
  [string]$Out,
  [string]$File,
  [int]$Width = 804,
  [int]$Height = 608,
  [int]$X = 0,
  [int]$Y = 0,
  [int]$Y2 = 5
)

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WC {
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int cmd);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hwnd, int x, int y, int w, int h, bool repaint);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, int dwData, IntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lparam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr hwnd, System.Text.StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hwnd);
  public delegate bool EnumProc(IntPtr hwnd, IntPtr lparam);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

$p = if ($ProcId -gt 0) { Get-Process -Id $ProcId -ErrorAction SilentlyContinue } else { Get-Process | Where-Object { $_.MainWindowTitle -like 'LosslessCut*' } | Select-Object -First 1 }
if (-not $p) { Write-Output 'NO_PROCESS'; exit 1 }

$hwnd = $p.MainWindowHandle
if ($hwnd -eq [IntPtr]::Zero) { Write-Output 'NO_WINDOW'; exit 1 }

[WC]::ShowWindow($hwnd, 9) | Out-Null
[WC]::SetForegroundWindow($hwnd) | Out-Null
try { (New-Object -ComObject WScript.Shell).AppActivate($p.Id) | Out-Null } catch { }
Start-Sleep -Milliseconds 500

if ($Action -eq 'resize') {
  [WC]::MoveWindow($hwnd, 60, 60, $Width, $Height, $true) | Out-Null
  Start-Sleep -Milliseconds 400
  Write-Output "RESIZED $Width x $Height"
  exit 0
}

if ($Action -eq 'esc') {
  [System.Windows.Forms.SendKeys]::SendWait('{ESC}')
  Start-Sleep -Milliseconds 500
  Write-Output 'ESC_SENT'
  exit 0
}

if ($Action -eq 'open') {
  [System.Windows.Forms.SendKeys]::SendWait('^o')
  Start-Sleep -Milliseconds 1500
  [System.Windows.Forms.SendKeys]::SendWait('^a')
  Start-Sleep -Milliseconds 200
  [System.Windows.Forms.SendKeys]::SendWait($File)
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Write-Output "OPEN_SENT $File"
  exit 0
}

if ($Action -eq 'closedlg') {
  $targets = New-Object System.Collections.ArrayList
  $cb = [WC+EnumProc]{
    param($h, $l)
    $wpid = 0
    [WC]::GetWindowThreadProcessId($h, [ref]$wpid) | Out-Null
    if ($wpid -eq $script:p.Id -and [WC]::IsWindowVisible($h)) {
      $sb = New-Object System.Text.StringBuilder 256
      [WC]::GetClassName($h, $sb, 256) | Out-Null
      if ($sb.ToString() -eq '#32770') { [void]$targets.Add($h) }
    }
    return $true
  }
  [WC]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
  foreach ($t in $targets) { [WC]::PostMessage($t, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null }
  Start-Sleep -Milliseconds 500
  Write-Output "CLOSED_DLGS $($targets.Count)"
  exit 0
}

if ($Action -eq 'wheel') {
  $r = New-Object WC+RECT
  [WC]::GetWindowRect($hwnd, [ref]$r) | Out-Null
  [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(($r.Left + $X), ($r.Top + $Y))
  Start-Sleep -Milliseconds 200
  $delta = [int]($Y2 * -120)
  [WC]::mouse_event(0x0800, 0, 0, $delta, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 400
  Write-Output "WHEEL $Y2"
  exit 0
}

if ($Action -eq 'dblclick') {
  $r = New-Object WC+RECT
  [WC]::GetWindowRect($hwnd, [ref]$r) | Out-Null
  [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(($r.Left + $X), ($r.Top + $Y))
  Start-Sleep -Milliseconds 150
  [WC]::mouse_event(0x02, 0, 0, 0, [IntPtr]::Zero)
  [WC]::mouse_event(0x04, 0, 0, 0, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 80
  [WC]::mouse_event(0x02, 0, 0, 0, [IntPtr]::Zero)
  [WC]::mouse_event(0x04, 0, 0, 0, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 1200
  Write-Output "DBLCLICKED $X,$Y"
  exit 0
}

if ($Action -eq 'click') {
  $r = New-Object WC+RECT
  [WC]::GetWindowRect($hwnd, [ref]$r) | Out-Null
  [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(($r.Left + $X), ($r.Top + $Y))
  Start-Sleep -Milliseconds 200
  [WC]::mouse_event(0x02, 0, 0, 0, 0)
  [WC]::mouse_event(0x04, 0, 0, 0, 0)
  Start-Sleep -Milliseconds 400
  Write-Output "CLICKED $X,$Y rect=$($r.Left),$($r.Top) $($r.Right - $r.Left)x$($r.Bottom - $r.Top)"
  exit 0
}

if ($Action -eq 'keys') {
  [WC]::SetForegroundWindow($hwnd) | Out-Null
  Start-Sleep -Milliseconds 300
  [System.Windows.Forms.SendKeys]::SendWait($Keys)
  Start-Sleep -Milliseconds 600
  Write-Output "KEYS_SENT $Keys"
  exit 0
}

if ($Action -eq 'fill') {
  $script:dlgHwnd = [IntPtr]::Zero
  $cb = [WC+EnumProc]{
    param($h, $l)
    $wpid = 0
    [WC]::GetWindowThreadProcessId($h, [ref]$wpid) | Out-Null
    if ($wpid -eq $script:p.Id -and [WC]::IsWindowVisible($h)) {
      $sb = New-Object System.Text.StringBuilder 256
      [WC]::GetClassName($h, $sb, 256) | Out-Null
      if ($sb.ToString() -eq '#32770') { $script:dlgHwnd = $h }
    }
    return $true
  }
  [WC]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
  if ($script:dlgHwnd -eq [IntPtr]::Zero) { Write-Output 'NO_DIALOG'; exit 1 }
  [WC]::ShowWindow($script:dlgHwnd, 5) | Out-Null
  [WC]::SetForegroundWindow($script:dlgHwnd) | Out-Null
  [WC]::BringWindowToTop($script:dlgHwnd) | Out-Null
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait('^a')
  Start-Sleep -Milliseconds 200
  [System.Windows.Forms.SendKeys]::SendWait('^v')
  Start-Sleep -Milliseconds 300
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Write-Output 'FILL_SENT'
  exit 0
}

if ($Action -eq 'openpaste') {
  [System.Windows.Forms.SendKeys]::SendWait('^o')
  Start-Sleep -Milliseconds 1500
  [System.Windows.Forms.SendKeys]::SendWait('^v')
  Start-Sleep -Milliseconds 500
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Write-Output 'OPENPASTE_SENT'
  exit 0
}

$r = New-Object WC+RECT
[WC]::GetWindowRect($hwnd, [ref]$r) | Out-Null
$w = $r.Right - $r.Left; $h = $r.Bottom - $r.Top
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [WC]::PrintWindow($hwnd, $hdc, 2)
$g.ReleaseHdc($hdc)
$g.Dispose()
$dir = Split-Path -Parent $Out
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output ("SHOT {0} {1}x{2} pid={3} printWindow={4}" -f $Out, $w, $h, $p.Id, $ok)
