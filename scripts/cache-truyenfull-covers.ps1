$ErrorActionPreference = 'Stop'
$covers = [regex]::Matches((Get-Content src/TruyenFull/realCovers.ts -Raw), '"([^"]+)":\s*"([a-f0-9]+)"') |
    ForEach-Object { $_.Groups[2].Value }
$directory = Join-Path (Get-Location) 'src/TruyenFull/static/real-covers'
New-Item -ItemType Directory -Force $directory | Out-Null
$results = $covers | Sort-Object -Unique | ForEach-Object -Parallel {
    $id = $_
    try {
        $response = Invoke-WebRequest ("https://api.truyen.net.vn/api/assets/covers/" + $id) -UseBasicParsing -TimeoutSec 30
        if ($response.StatusCode -ne 200 -or $response.Headers['Content-Type'] -notlike 'image/*') { throw 'Invalid image' }
        $extension = switch -Wildcard ($response.Headers['Content-Type']) {
            'image/jpeg*' { 'jpg' }
            'image/png*' { 'png' }
            'image/webp*' { 'webp' }
            default { throw 'Unsupported image format' }
        }
        $target = Join-Path $using:directory ($id + '.' + $extension)
        [IO.File]::WriteAllBytes($target, $response.Content)
        $true
    } catch {
        Write-Host "Failed $id"
        $false
    }
} -ThrottleLimit 3
Write-Output "Cached $(@($results | Where-Object { $_ }).Count)/$($results.Count) covers"
if ($results -contains $false) { exit 1 }
