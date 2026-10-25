# Crop + nearest-neighbor upscale a PNG region (inspect small UI details)
param(
  [Parameter(Mandatory = $true)][string]$In,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Left = 0,
  [int]$Top = 0,
  [int]$CropW = 200,
  [int]$CropH = 100,
  [int]$Zoom = 3
)
Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Image]::FromFile($In)
$crop = New-Object System.Drawing.Bitmap($CropW, $CropH)
$g = [System.Drawing.Graphics]::FromImage($crop)
$srcRect = New-Object System.Drawing.Rectangle($Left, $Top, $CropW, $CropH)
$dstRect = New-Object System.Drawing.Rectangle(0, 0, $CropW, $CropH)
$g.DrawImage($src, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
$src.Dispose()

$newW = $CropW * $Zoom
$newH = $CropH * $Zoom
$big = New-Object System.Drawing.Bitmap($newW, $newH)
$g2 = [System.Drawing.Graphics]::FromImage($big)
$g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g2.DrawImage($crop, 0, 0, $newW, $newH)
$g2.Dispose()
$crop.Dispose()
$big.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$big.Dispose()
Write-Output "CROPPED $Out"
