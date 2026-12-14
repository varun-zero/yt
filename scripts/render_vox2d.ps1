# Batch-render all 12 Archival Forensic Noir 2D Documentary B-Roll clips (1920x1080 @ 24 fps)
# Output: renders/ep01/vox_2d/<clip_id>.mp4

$ErrorActionPreference = "Stop"

$clips = @(
  @{ id = "vox_01";    frames = 144 },
  @{ id = "vox_02";    frames = 156 },
  @{ id = "vox_03";    frames = 168 },
  @{ id = "vox_04";    frames = 156 },
  @{ id = "vox_05";    frames = 168 },
  @{ id = "vox_06";    frames = 168 },
  @{ id = "vox_07";    frames = 168 },
  @{ id = "vox_08";    frames = 144 },
  @{ id = "vox_09";    frames = 180 },
  @{ id = "filler_01"; frames = 144 },
  @{ id = "filler_02"; frames = 144 },
  @{ id = "filler_03"; frames = 120 }
)

New-Item -ItemType Directory -Force -Path "renders/ep01/vox_2d" | Out-Null

foreach ($c in $clips) {
  $outFile = "renders/ep01/vox_2d/$($c.id).mp4"
  Write-Host "Rendering $($c.id) ($($c.frames) frames @ 24 fps) -> $outFile"
  node scripts/render_mp4.mjs `
    --url "http://localhost:3000/?clean=1&shot=$($c.id)" `
    --shot "$($c.id)" `
    --frames "$($c.frames)" `
    --fps 24 `
    --width 1920 `
    --height 1080 `
    --out "$outFile"
}

Write-Host "Done. All 12 Archival Forensic Noir 2D B-roll clips rendered to renders/ep01/vox_2d/"
