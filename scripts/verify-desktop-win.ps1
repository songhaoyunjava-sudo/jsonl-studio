param([Parameter(Mandatory=$true)][string]$Installer)
$ErrorActionPreference = 'Stop'
$path = (Resolve-Path $Installer).Path
$destination = Join-Path $env:RUNNER_TEMP ('jsonl-studio-check-' + [Guid]::NewGuid().ToString('N'))
$proc = Start-Process -FilePath $path -ArgumentList "/S /D=$destination" -Wait -PassThru
if ($proc.ExitCode -ne 0) { throw "Installer returned $($proc.ExitCode)" }
$exe = Join-Path $destination 'JSONL Studio.exe'
$icon = Join-Path $destination 'resources\app\dist\brand\jsonl-studio.png'
if (!(Test-Path $exe -PathType Leaf)) { throw 'Installed app missing' }
if ((Get-FileHash $icon).Hash -ne (Get-FileHash 'dist/brand/jsonl-studio.png').Hash) { throw 'Packaged icon source differs' }
$reader = [IO.BinaryReader]::new([IO.File]::OpenRead($exe))
try {
  $reader.BaseStream.Position = 60
  $reader.BaseStream.Position = $reader.ReadInt32()
  if ($reader.ReadUInt32() -ne 0x4550 -or $reader.ReadUInt16() -ne 0x8664) { throw "Installed executable is not x64 PE" }
} finally { $reader.Dispose() }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ((Get-Item $exe).VersionInfo.ProductVersion -notlike "$version*") { throw 'Unexpected installed version' }
Add-Type -AssemblyName System.Drawing
foreach ($target in @($path, $exe)) {
  $bit = [System.Drawing.Icon]::ExtractAssociatedIcon($target).ToBitmap()
  try {
    $blue = 0
    $white = 0
    for ($y = 0; $y -lt $bit.Height; $y++) {
      for ($x = 0; $x -lt $bit.Width; $x++) {
        $c = $bit.GetPixel($x, $y)
        if ($c.A -gt 200 -and $c.B -gt 175 -and $c.R -lt 85 -and $c.G -lt 145) { $blue++ }
        if ($c.A -gt 200 -and $c.R -gt 245 -and $c.G -gt 245 -and $c.B -gt 245) { $white++ }
      }
    }
    if ($blue -lt 10 -or $white -lt 10) { throw "Missing cobalt / white icon in $target" }
  } finally { $bit.Dispose() }
}
