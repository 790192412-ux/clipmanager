# Startup benchmark: launch a packaged exe and measure:
#   windowVisibleMs = time until the main window handle exists
#   rendererReadyMs = time until a new "Renderer ready" line appears in app.log
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File _tools\bench-start.ps1 -Runs 3
#   powershell -NoProfile -ExecutionPolicy Bypass -File _tools\bench-start.ps1 -Exe "dist\win-unpacked\ClipManager.exe" -Runs 5
param(
  [string]$Exe = "dist\win-unpacked\ClipManager.exe",
  [string]$Log = "$env:APPDATA\ClipManager\app.log",
  [int]$Runs = 3,
  [int]$TimeoutSec = 40,
  [string]$Out = "_bench-start.json"
)

$exePath = (Resolve-Path -LiteralPath $Exe).Path
$results = @()

for ($i = 1; $i -le $Runs; $i += 1) {
  $beforeLines = if (Test-Path -LiteralPath $Log) { @(Get-Content -LiteralPath $Log).Count } else { 0 }
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $proc = Start-Process -FilePath $exePath -PassThru
  $windowMs = $null
  $readyMs = $null

  while ($sw.Elapsed.TotalSeconds -lt $TimeoutSec) {
    $proc.Refresh()
    if ($proc.HasExited) { break }
    if ($windowMs -eq $null -and $proc.MainWindowHandle -ne [IntPtr]::Zero) {
      $windowMs = [Math]::Round($sw.Elapsed.TotalMilliseconds)
    }
    if ($readyMs -eq $null -and (Test-Path -LiteralPath $Log)) {
      $allLines = @(Get-Content -LiteralPath $Log)
      if ($allLines.Count -gt $beforeLines) {
        $newLines = $allLines[$beforeLines..($allLines.Count - 1)]
        if (($newLines -join "`n") -match 'Renderer ready') {
          $readyMs = [Math]::Round($sw.Elapsed.TotalMilliseconds)
        }
      }
    }
    if ($windowMs -ne $null -and $readyMs -ne $null) { break }
    Start-Sleep -Milliseconds 25
  }

  $exitedEarly = $proc.HasExited
  $totalMs = [Math]::Round($sw.Elapsed.TotalMilliseconds)

  if (-not $exitedEarly) {
    & taskkill /PID $proc.Id /T /F 2>$null | Out-Null
    $proc.WaitForExit(5000) | Out-Null
  }

  $results += [pscustomobject]@{
    run             = $i
    windowVisibleMs = $windowMs
    rendererReadyMs = $readyMs
    totalMs         = $totalMs
    exitedEarly     = $exitedEarly
    pid             = $proc.Id
  }

  Start-Sleep -Milliseconds 400
}

$results | Format-Table -AutoSize
$results | ConvertTo-Json | Set-Content -LiteralPath $Out -Encoding UTF8
Write-Output "WROTE $Out"
