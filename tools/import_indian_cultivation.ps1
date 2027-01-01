param(
    [string]$ZipPath = 'C:\Users\DELL\Downloads\archive.zip',
    [string]$OutputPath = (Join-Path $PSScriptRoot '../app/static/indian-cultivation.json')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
try {
    $entry = $archive.GetEntry('indian_agriculture_realistic_dataset.csv')
    if (-not $entry) { throw 'Expected CSV was not found in the ZIP.' }
    $reader = [System.IO.StreamReader]::new($entry.Open())
    try { $rows = $reader.ReadToEnd() | ConvertFrom-Csv } finally { $reader.Dispose() }
} finally { $archive.Dispose() }

# Only these agricultural fields are included in the public summaries.
$metrics = @{
    soilPH = 'Soil_pH'; rainfallMM = 'Rainfall_mm'; temperatureC = 'Temperature_C';
    humidityPct = 'Humidity_pct'; waterRequirementMM = 'Water_Requirement_mm';
    healthScore = 'Crop_Health_Score'; riskScore = 'Risk_Score'
}
$groups = @{}
foreach ($row in $rows) {
    $key = @($row.State, $row.Crop, $row.Crop_Season, $row.Year, $row.Soil_Type) -join '|'
    if (-not $groups.ContainsKey($key)) {
        $groups[$key] = @{ state = $row.State; crop = $row.Crop; season = $row.Crop_Season; year = [int]$row.Year; soil = $row.Soil_Type;
            count = 0; sums = @{}; counts = @{}; soils = @{}; disease = @{}; risk = @{} }
    }
    $group = $groups[$key]
    $group.count++
    foreach ($metric in $metrics.Keys) {
        $value = 0.0
        $raw = $row.($metrics[$metric])
        if ([double]::TryParse($raw, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$value)) {
            $group.sums[$metric] = [double]$group.sums[$metric] + $value
            $group.counts[$metric] = [int]$group.counts[$metric] + 1
        }
    }
    foreach ($pair in @(@('soils','Soil_Type'), @('disease','Disease_Status'), @('risk','Risk_Level'))) {
        $bucket = $group[$pair[0]]; $value = $row.($pair[1])
        if ($value) { $bucket[$value] = [int]$bucket[$value] + 1 }
    }
}
$result = foreach ($group in ($groups.Values | Sort-Object state,crop,season,year)) {
    $averages = @{}
    foreach ($metric in $metrics.Keys) {
        if ($group.counts[$metric] -gt 0) { $averages[$metric] = [math]::Round($group.sums[$metric] / $group.counts[$metric], 3) }
    }
    [ordered]@{ state = $group.state; crop = $group.crop; season = $group.season; year = $group.year; soil = $group.soil;
        count = $group.count; averages = $averages; metricCounts = $group.counts;
        soils = $group.soils; disease = $group.disease; risk = $group.risk }
}
$document = [ordered]@{ title = 'Indian agriculture cultivation records'; source = 'indian_agriculture_realistic_dataset.csv';
    note = 'Aggregated historical records supplied by the project owner. Provenance and representativeness have not been independently verified.';
    recordCount = $rows.Count; groups = @($result) }
$json = $document | ConvertTo-Json -Depth 8 -Compress
[System.IO.File]::WriteAllText([System.IO.Path]::GetFullPath($OutputPath), $json, [System.Text.UTF8Encoding]::new($false))
Write-Output "Wrote $(@($result).Count) regional summaries from $($rows.Count) records."
