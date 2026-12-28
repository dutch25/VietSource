param([Parameter(Mandatory=$true)][string]$Uri)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$response = Invoke-WebRequest -Uri $Uri -TimeoutSec 20
[Console]::Write($response.Content)
