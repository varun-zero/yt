# Before/After final-polish stills, one scene per browser session (avoids WebGL context exhaustion
# on integrated GPUs). Before = http://127.0.0.1:3001 (git worktree of the previous commit).
param([string[]]$Scenes = @('sc01','sc02','sc03','sc04'), [string[]]$Which = @('before','after'))
Set-Location $PSScriptRoot\..
function Kill-Pw { Get-Process chrome-headless-shell -ea 0 | ? { $_.Path -match 'ms-playwright' } | Stop-Process -Force }
foreach ($w in $Which) {
  $url = if ($w -eq 'before') { 'http://127.0.0.1:3001' } else { 'http://127.0.0.1:3000' }
  foreach ($s in $Scenes) {
    for ($try = 1; $try -le 3; $try++) {
      Kill-Pw; Start-Sleep 2
      node scripts/qa_stills.mjs --set=final --flat=true --scenes=$s --url=$url --out=renders/qa_final_polish/$w 2>&1 | Out-Null
      $png = Get-ChildItem "renders/qa_final_polish/$w/${s}_final_*.png" -ea 0 | Select-Object -First 1
      if ($png -and (Get-Date) - $png.LastWriteTime -lt [TimeSpan]::FromMinutes(4)) {
        $mean = python -c "from PIL import Image,ImageStat;print(round(ImageStat.Stat(Image.open(r'$($png.FullName)').convert('L')).mean[0]))"
        if ([int]$mean -gt 12) { "$w $s ok mean=$mean"; break } else { "$w $s blank (mean=$mean), retry $try" }
      } else { "$w $s missing, retry $try" }
    }
  }
}
Kill-Pw
