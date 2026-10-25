# 通过 Ctrl+O 打开指定文件（SendKeys 自动化），用于真文件下的截图验收
param(
  [string]$Title = 'LosslessCut 3.70.1',
  [Parameter(Mandatory = $true)][string]$File
)
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W3 {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$procs = Get-Process | Where-Object { $_.MainWindowTitle -eq $Title }
$target = $null
foreach ($p in $procs) {
  $h = $p.MainWindowHandle
  if ($h -eq [IntPtr]::Zero) { continue }
  $r = New-Object W3+RECT
  [W3]::GetWindowRect($h, [ref]$r) | Out-Null
  if (($r.Right - $r.Left) -gt 400) { $target = $h; break }
}
if (-not $target) { Write-Output 'NO_WINDOW'; exit 1 }

[W3]::SetForegroundWindow($target) | Out-Null
Start-Sleep -Milliseconds 400
[System.Windows.Forms.SendKeys]::SendWait('^o')
Start-Sleep -Milliseconds 1500
[System.Windows.Forms.SendKeys]::SendWait($File)
Start-Sleep -Milliseconds 400
[System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
Write-Output "SENT $File"
