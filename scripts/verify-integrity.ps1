# NIGHTBITE Static Integrity & Security Gate Verification Script
param(
  [string]$Root = "C:\Users\lenovo\.gemini\antigravity\scratch\nightbite"
)

$ErrorActionPreference = "Stop"

# Enumerate tracked + untracked-non-ignored files via git (instant, skips node_modules/.next/dist)
$allFiles = git -C $Root ls-files --cached --others --exclude-standard
$jsonFiles = $allFiles | Where-Object { $_ -match '\.json$' }
$badJson = @()
foreach ($rel in $jsonFiles) {
  $full = Join-Path $Root $rel
  if (Test-Path $full) {
    try {
      Get-Content $full -Raw | ConvertFrom-Json | Out-Null
    } catch {
      $badJson += $rel
    }
  }
}

$apps = Get-ChildItem -Path (Join-Path $Root "apps") -Directory
$missingConfigs = @()
foreach ($app in $apps) {
  if (-not (Test-Path (Join-Path $app.FullName "package.json"))) { $missingConfigs += "$($app.Name)/package.json" }
  if (-not (Test-Path (Join-Path $app.FullName "tsconfig.json"))) { $missingConfigs += "$($app.Name)/tsconfig.json" }
}

$secretFiles = $allFiles | Where-Object {
  $_ -match '(^|[\\/])(\.env|service-account.*\.json)$' -or $_ -match '\.(pem|jks|keystore)$'
}

$appJson = Get-Content (Join-Path $Root "apps\mobile\app.json") -Raw | ConvertFrom-Json
$targetSdk = $appJson.expo.plugins[2][1].android.targetSdkVersion
$allowBackup = $appJson.expo.android.allowBackup

"JSON_COUNT=$($jsonFiles.Count) BAD_JSON=$($badJson.Count)"
"MISSING_APP_CONFIGS=$($missingConfigs.Count)"
"COMMITTED_SECRET_FILES=$($secretFiles.Count)"
"ANDROID_TARGET_SDK=$targetSdk ALLOW_BACKUP=$allowBackup"

if ($badJson.Count -gt 0 -or $missingConfigs.Count -gt 0 -or $secretFiles.Count -gt 0) {
  exit 1
}
