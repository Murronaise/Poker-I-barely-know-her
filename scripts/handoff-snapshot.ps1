# Fallback handover: captures the project's git state into docs/handoff/SNAPSHOT.md
# without needing Claude (for when an account has already hit its usage limit).
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File scripts\handoff-snapshot.ps1
# It only reads git and writes one file. It does not commit, push or change code.

$ErrorActionPreference = 'Continue'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$outDir = Join-Path $repo 'docs\handoff'
New-Item -ItemType Directory -Force $outDir | Out-Null
$out = Join-Path $outDir 'SNAPSHOT.md'

$lines = @()
$lines += '# Handover snapshot (automatic)'
$lines += ''
$lines += "Taken: $(Get-Date -Format 'yyyy-MM-dd HH:mm') on $env:COMPUTERNAME. Made by scripts/handoff-snapshot.ps1."
$lines += 'No notes from Claude: work out the state from the sections below.'
$lines += ''
$lines += '## main'
$lines += '```'
$lines += (git status -sb 2>&1 | Select-Object -First 30)
$lines += '```'
$lines += ''
$lines += '## Last 10 commits on main'
$lines += '```'
$lines += (git log --oneline -10 main 2>&1)
$lines += '```'
$lines += ''
$lines += '## Worktrees, with uncommitted files and unmerged commits'
foreach ($wt in (git worktree list --porcelain | Select-String '^worktree ' | ForEach-Object { $_.Line.Substring(9) })) {
  $branch = (git -C $wt rev-parse --abbrev-ref HEAD 2>$null)
  $dirty = (git -C $wt status --short 2>$null | Where-Object { $_ -notmatch '^\?\? \.claude/' })
  $ahead = (git -C $wt log --oneline "main..HEAD" 2>$null)
  if (-not $dirty -and -not $ahead) { continue }
  $lines += ''
  $lines += "### $wt ($branch)"
  if ($ahead) { $lines += 'Commits not in main:'; $lines += '```'; $lines += $ahead; $lines += '```' }
  if ($dirty) { $lines += 'Uncommitted:'; $lines += '```'; $lines += $dirty; $lines += '```' }
}
$lines += ''
$lines += '## Changelog head (last shipped version)'
$lines += '```'
$lines += (Get-Content (Join-Path $repo 'src\lib\changelog.ts') | Select-String -Pattern 'version: "' | Select-Object -First 3 | ForEach-Object { $_.Line.Trim() })
$lines += '```'

$lines | Set-Content -Path $out -Encoding utf8
Write-Host "Snapshot written to $out"
Write-Host 'Next: open this folder in the other Claude account and type /pickup'
