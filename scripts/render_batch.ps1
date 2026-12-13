# Episode 01 clean-plate master batch (1920x1080 @ 24 fps). Sequential: one GPU context at a time.
Set-Location $PSScriptRoot\..
$jobs = @(
  @{ s = 'sc01'; c = 'hero'; o = 'renders/ep01_sc01_cam1_hero_arc.mp4' },
  @{ s = 'sc02'; c = 'cam1'; o = 'renders/ep01_sc02_cam1_cabin_dolly.mp4' },
  @{ s = 'sc02'; c = 'cam2'; o = 'renders/ep01_sc02_cam2_card_macro.mp4' },
  @{ s = 'sc03'; c = 'cam1'; o = 'renders/ep01_sc03_cam1_aisle.mp4' },
  @{ s = 'sc03'; c = 'cam4'; o = 'renders/ep01_sc03_cam4_split_contrast.mp4' },
  @{ s = 'sc04'; c = 'cam1'; o = 'renders/ep01_sc04_cam1_swift_office.mp4' },
  @{ s = 'sc04'; c = 'cam2'; o = 'renders/ep01_sc04_cam2_token_printer.mp4' }
)
foreach ($j in $jobs) {
  Get-Process chrome-headless-shell -ea 0 | ? { $_.Path -match 'ms-playwright' } | Stop-Process -Force
  Start-Sleep 2
  node scripts/render_mp4.mjs --scene=$($j.s) --camera=$($j.c) --out=$($j.o) 2>&1 | Select-String 'attempt|wrote|FAILED|frame (96|192|288)/'
}
