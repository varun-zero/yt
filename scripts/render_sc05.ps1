# Scene 05 forensic desk: one clean-plate master per shot (1920x1080 @ 24 fps), sequential.
Set-Location $PSScriptRoot\..
$shots = @(
  @{ id = 'shot_01_map_spread'; n = 288 }, @{ id = 'shot_02_fbi_alert'; n = 192 },
  @{ id = 'shot_03_title_card'; n = 192 }, @{ id = 'shot_04_cosmos_photo'; n = 192 },
  @{ id = 'shot_05_atm_ledger'; n = 192 }, @{ id = 'shot_06_ar_macro'; n = 192 },
  @{ id = 'shot_07_mules_dossier'; n = 192 }, @{ id = 'shot_08_un_p51_macro'; n = 192 },
  @{ id = 'shot_09_four_records'; n = 192 }, @{ id = 'shot_10_verdict'; n = 192 },
  @{ id = 'shot_11_blood_map'; n = 288 }
)
foreach ($s in $shots) {
  Get-Process chrome-headless-shell -ea 0 | ? { $_.Path -match 'ms-playwright' } | Stop-Process -Force
  Start-Sleep 2
  node scripts/render_mp4.mjs --scene=sc05 --shot=$($s.id) --frames=$($s.n) --out=renders/ep01_sc05_$($s.id).mp4 2>&1 | Select-String 'wrote|FAILED|stopped'
}
