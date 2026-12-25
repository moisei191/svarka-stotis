# Публикатор students.json: каждые 15 секунд читает строку students из Supabase
# и, при изменении, обновляет students.json в репозитории (git push). Это делает
# данные студентов доступными телефонам, которым Supabase недоступен, но GitHub
# доступен — как уже сделано для групп (groups.json).
$ErrorActionPreference = 'Continue'
$dir = 'C:\Users\moisei191\Desktop\ПРИЛОЖЕНИЕ ПО СВАРКЕ'
$git = 'C:\Users\moisei191\AppData\Local\Programs\Git\bin\git.exe'
$key = 'sb_publishable_Qf74QhJbbWwCyedRTTlaoA_ywtOXu1E'
$url = 'https://sjubroxjvtvsmtncxand.supabase.co/rest/v1/app_state?key=eq.students&select=value'
$file = Join-Path $dir 'students.json'
$last = ''

function Read-SupabaseStudents {
    try {
        $headers = @{ apikey = $key; Authorization = 'Bearer ' + $key; 'Cache-Control' = 'no-cache' }
        $r = Invoke-RestMethod -Uri $url -Headers $headers -Method Get -TimeoutSec 35
        $v = $r[0].value
        if ($null -eq $v) { return $null }
        # нормализуем поля как в коде приложения
        $out = @{}
        foreach ($f in @('users','results','examAttempts','examIssued','feedback','daily','dictMarks','prizes')) {
            $out[$f] = if ($null -ne $v.$f) { $v.$f } elseif ($f -eq 'daily') { @{} } else { @() }
        }
        $out['at'] = if ($null -ne $v.at) { [int64]$v.at } else { 0 }
        return $out
    } catch { return $null }
}

while ($true) {
    $v = Read-SupabaseStudents
    if ($null -ne $v) {
        $sig = ($v | ConvertTo-Json -Compress -Depth 20)
        if ($sig -ne $last) {
            $last = $sig
            # локально записываем (без BOM, UTF-8)
            [System.IO.File]::WriteAllText($file, ($v | ConvertTo-Json -Compress -Depth 20), (New-Object System.Text.UTF8Encoding($false)))
            # публикуем через git
            Set-Location $dir
            & $git add students.json 2>$null | Out-Null
            $st = & $git status --porcelain -- students.json 2>$null
            if ($st) {
                & $git commit -m "sync students: fresh data" 2>$null | Out-Null
                & $git push origin main 2>$null | Out-Null
            }
        }
    }
    Start-Sleep -Seconds 15
}