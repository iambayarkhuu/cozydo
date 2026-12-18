param(
    [string]$OutPath = (Join-Path $PSScriptRoot "..\src\CozyDo.Host\Assets\cozydo.ico")
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$outDir = Split-Path -Parent $OutPath
if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

function New-MeadowBitmap([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)

    $s = [float]$size
    $pad = $s * 0.04

    # Warm sunrise circular backdrop
    $skyRect = New-Object System.Drawing.RectangleF($pad, $pad, ($s - 2 * $pad), ($s - 2 * $pad))
    $skyBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF(0, $pad)),
        (New-Object System.Drawing.PointF(0, $s)),
        [System.Drawing.Color]::FromArgb(255, 118, 152, 212),
        [System.Drawing.Color]::FromArgb(255, 248, 206, 144)
    )
    $g.FillEllipse($skyBrush, $skyRect)

    # Clip hills cleanly inside circle
    $clipPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $clipPath.AddEllipse($skyRect)
    $g.SetClip($clipPath)

    # Glowing morning sun
    $sunBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 214, 102))
    $g.FillEllipse($sunBrush, ($s * 0.52), ($s * 0.18), ($s * 0.28), ($s * 0.28))

    # Rolling sunlit back hill
    $hillBack = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 122, 178, 72))
    $g.FillPie($hillBack, (-$s * 0.12), ($s * 0.44), ($s * 0.88), ($s * 0.72), 180, 180)

    # Cozy emerald foreground hill
    $hillFront = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 72, 130, 48))
    $g.FillPie($hillFront, ($s * 0.18), ($s * 0.50), ($s * 0.92), ($s * 0.68), 180, 180)

    # Tiny cozy cottage silhouette on the crest
    if ($size -ge 32) {
        $cottageWall = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 245, 228, 198))
        $cottageRoof = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 178, 92, 66))
        $cx = $s * 0.34; $cy = $s * 0.44; $cw = $s * 0.16; $ch = $s * 0.11
        $g.FillRectangle($cottageWall, $cx, $cy, $cw, $ch)
        $pts = [System.Drawing.PointF[]]@(
            (New-Object System.Drawing.PointF(($cx - $cw * 0.14), $cy)),
            (New-Object System.Drawing.PointF(($cx + $cw * 0.5), ($cy - $ch * 0.75))),
            (New-Object System.Drawing.PointF(($cx + $cw * 1.14), $cy))
        )
        $g.FillPolygon($cottageRoof, $pts)
        $cottageWall.Dispose()
        $cottageRoof.Dispose()
    }

    $g.ResetClip()
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(220, 78, 56, 34), [Math]::Max(1.2, ($s * 0.045)))
    $g.DrawEllipse($pen, $skyRect)

    $pen.Dispose(); $clipPath.Dispose(); $hillFront.Dispose(); $hillBack.Dispose()
    $sunBrush.Dispose(); $skyBrush.Dispose(); $g.Dispose()
    return $bmp
}

$sizes = @(16, 32, 48, 64, 128, 256)
$pngStreams = @()
foreach ($sz in $sizes) {
    $bmp = New-MeadowBitmap $sz
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngStreams += ,@{ Size = $sz; Bytes = $ms.ToArray() }
    $ms.Dispose()
    $bmp.Dispose()
}

$fs = [System.IO.File]::Open($OutPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
$bw = New-Object System.IO.BinaryWriter($fs)
# ICONDIR header
$bw.Write([uint16]0)
$bw.Write([uint16]1)
$bw.Write([uint16]$pngStreams.Count)

$offset = 6 + (16 * $pngStreams.Count)
foreach ($entry in $pngStreams) {
    $szByte = if ($entry.Size -ge 256) { [byte]0 } else { [byte]$entry.Size }
    $bw.Write($szByte)             # width
    $bw.Write($szByte)             # height
    $bw.Write([byte]0)             # color count
    $bw.Write([byte]0)             # reserved
    $bw.Write([uint16]1)           # planes
    $bw.Write([uint16]32)          # bpp
    $bw.Write([uint32]$entry.Bytes.Length)
    $bw.Write([uint32]$offset)
    $offset += $entry.Bytes.Length
}
foreach ($entry in $pngStreams) {
    $bw.Write($entry.Bytes)
}
$bw.Dispose()
$fs.Dispose()

Write-Host "Generated multi-res icon: $OutPath"
