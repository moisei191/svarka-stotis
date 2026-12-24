# Continuous watcher: publishes groups.json to GitHub whenever Supabase groups change.
# The teacher's phone cannot reach Supabase directly, so the phone reads groups.json
# from raw.githubusercontent.com (~2s). This watcher keeps that file in sync.
#
#   launch:  powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File watch_groups.ps1
$ErrorActionPreference = 'SilentlyContinue'

$SupabaseUrl  = 'https://sjubroxjvtvsmtncxand.supabase.co/rest/v1/app_state?key=eq.groups&select=value'
$SupabaseKey  = 'sb_publishable_Qf74QhJbbWwCyedRTTlaoA_ywtOXu1E'
$SupabaseHeaders = @{ apikey = $SupabaseKey; Authorization = "Bearer $SupabaseKey"; 'Cache-Control' = 'no-cache' }

$Owner  = 'moisei191'
$Repo   = 'svarka-stotis'
$File   = 'groups.json'
$Branch = 'main'

$WorkDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogFile = Join-Path $WorkDir 'watch_groups.log'

# Read the GitHub token from .git/config (already configured for push).
$Token = ''
$gitCfg = Join-Path $WorkDir '.git\config'
if (Test-Path $gitCfg) {
  $m = [regex]::Match((Get-Content $gitCfg -Raw), 'https://moisei191:([^@]+)@')
  if ($m.Success) { $Token = $m.Groups[1].Value }
}

function Write-Log($msg) {
  Add-Content -Path $LogFile -Value ("{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg) -Encoding UTF8
}

function Get-SupabaseGroups {
  try {
    $resp = Invoke-RestMethod -Uri $SupabaseUrl -Headers $SupabaseHeaders -TimeoutSec 20
    $v = $resp.value
    if ($v -and $v.groups) {
      $groups = @($v.groups | ForEach-Object { "$_".Trim() } | Where-Object { $_ -ne '' })
      $at = [int64]$v.at
      return @{ groups = $groups; at = $at }
    }
  } catch {}
  return $null
}

function Publish-Groups($groups, $at) {
  if (-not $Token) { return $false }
  $api = "https://api.github.com/repos/$Owner/$Repo/contents/$File"
  $ghHeaders = @{
    Authorization        = "Bearer $Token"
    'User-Agent'         = 'svarka-groups-watcher'
    Accept               = 'application/vnd.github+json'
    'X-GitHub-Api-Version' = '2022-11-28'
  }
  try {
    $cur = Invoke-RestMethod -Uri ("{0}?ref={1}" -f $api, $Branch) -Headers $ghHeaders -Method Get -TimeoutSec 25
    $sha = $cur.sha
    $json = @{ groups = $groups; at = $at } | ConvertTo-Json -Compress
    $b64  = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))
    $body = @{ message = 'sync groups'; content = $b64; branch = $Branch }
    if ($sha) { $body.sha = $sha }
    $bodyJson = $body | ConvertTo-Json -Compress
    Invoke-RestMethod -Uri $api -Headers $ghHeaders -Method Put -Body $bodyJson -ContentType 'application/json; charset=utf-8' -TimeoutSec 25 | Out-Null
    [IO.File]::WriteAllText((Join-Path $WorkDir $File), $json, (New-Object Text.UTF8Encoding($false)))
    return $true
  } catch {
    return $false
  }
}

Write-Log ("watcher started, token=" + $(if ($Token) { 'yes' } else { 'NO' }))

$lastSig = ''
while ($true) {
  $g = Get-SupabaseGroups
  if ($g) {
    $sig = ($g.groups -join ',') + '@' + $g.at
    if ($sig -ne $lastSig) {
      if (Publish-Groups $g.groups $g.at) {
        Write-Log ("published: " + ($g.groups -join ', ') + " at " + $g.at)
        $lastSig = $sig
      } else {
        Write-Log 'publish failed, will retry'
      }
    }
  }
  Start-Sleep -Seconds 2
}