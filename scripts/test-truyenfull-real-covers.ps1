$ErrorActionPreference = 'Stop'
$covers = [regex]::Matches((Get-Content src/TruyenFull/realCovers.ts -Raw), '"([^"]+)":\s*"([a-f0-9]+)"') |
    ForEach-Object { [PSCustomObject]@{ title = $_.Groups[1].Value; cover = $_.Groups[2].Value } }
$results = $covers | ForEach-Object -Parallel {
    $entry = $_
    try {
        $response = Invoke-WebRequest ("https://api.truyen.net.vn/api/assets/covers/" + $entry.cover) -UseBasicParsing -TimeoutSec 25
        [PSCustomObject]@{ title = $entry.title; ok = ($response.StatusCode -eq 200 -and $response.Headers['Content-Type'] -like 'image/*') }
    } catch {
        [PSCustomObject]@{ title = $entry.title; ok = $false }
    }
} -ThrottleLimit 3
$results | Where-Object { -not $_.ok } | Format-Table
Write-Output "Images available $(@($results | Where-Object ok).Count)/$($results.Count)"
if (@($results | Where-Object { -not $_.ok }).Count) { exit 1 }
