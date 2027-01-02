param(
    [string]$ZipPath = 'C:\Users\DELL\Downloads\archive (1).zip',
    [string]$StaticPath = (Join-Path $PSScriptRoot '../app/static')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Drawing
$output = Join-Path $StaticPath 'crop-reference-images'
New-Item -ItemType Directory -Force -Path $output | Out-Null
$zip = [IO.Compression.ZipFile]::OpenRead($ZipPath)
try {
    $classes = @{}
    foreach ($entry in $zip.Entries) {
        $path = $entry.FullName.Replace('\', '/')
        if ($path -notmatch '^Crop Dataset/([^/]+)/(Healthy|Disease/([^/]+))/[^/]+\.(jpg|jpeg|png|webp)$') { continue }
        $crop = $Matches[1]
        $category = if ($Matches[2] -eq 'Healthy') { 'Healthy' } else { $Matches[3] }
        $key = "$crop/$category"
        if (-not $classes.ContainsKey($key)) {
            $classes[$key] = @{ crop = $crop; category = $category; count = 0; sample = $entry }
        }
        $classes[$key].count++
    }
    $records = foreach ($key in ($classes.Keys | Sort-Object)) {
        $item = $classes[$key]
        $slug = ($key.ToLowerInvariant() -replace '[^a-z0-9]+', '-').Trim('-')
        $filename = "$slug.jpg"
        $stream = $item.sample.Open()
        try {
            $image = [Drawing.Image]::FromStream($stream)
            try {
                $scale = [math]::Min(1.0, 480.0 / [math]::Max($image.Width, $image.Height))
                $width = [math]::Max(1, [int]($image.Width * $scale))
                $height = [math]::Max(1, [int]($image.Height * $scale))
                $bitmap = [Drawing.Bitmap]::new($width, $height)
                try {
                    $graphics = [Drawing.Graphics]::FromImage($bitmap)
                    try { $graphics.DrawImage($image, 0, 0, $width, $height) } finally { $graphics.Dispose() }
                    $bitmap.Save((Join-Path $output $filename), [Drawing.Imaging.ImageFormat]::Jpeg)
                } finally { $bitmap.Dispose() }
            } finally { $image.Dispose() }
        } finally { $stream.Dispose() }
        [ordered]@{ id = $slug; crop = $item.crop; category = $item.category; imageCount = $item.count;
            image = "/static/crop-reference-images/$filename" }
    }
    $data = [ordered]@{ source = 'User-provided Crop Dataset'; note = 'Folder labels are supplied with the dataset and have not been independently verified.'; records = @($records) }
    [IO.File]::WriteAllText((Join-Path $StaticPath 'crop-reference.json'), ($data | ConvertTo-Json -Depth 5), [Text.UTF8Encoding]::new($false))
    Write-Output "Imported $(@($records).Count) reference categories."
} finally { $zip.Dispose() }
