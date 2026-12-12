param([Parameter(Mandatory=$true)][string]$Installer)
$ErrorActionPreference = 'Stop'
$path = (Resolve-Path $Installer).Path
$destination = Join-Path $env:RUNNER_TEMP ('jsonl-studio-check-' + [Guid]::NewGuid().ToString('N'))
$extensions = @('.json', '.jsonl', '.ndjson')
function HandlerState($extension) {
  $extKey = Get-Item "HKCU:\Software\Classes\$extension" -ErrorAction SilentlyContinue
  $choice = Get-Item "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\$extension\UserChoice" -ErrorAction SilentlyContinue
  @(@($extKey | ForEach-Object { $_.GetValue('') }), @($choice | ForEach-Object { $_.GetValue('ProgId') })) | ConvertTo-Json -Compress
}
$existingHandlers = @{}
foreach ($extension in $extensions) { $existingHandlers[$extension] = HandlerState $extension }
$proc = Start-Process -FilePath $path -ArgumentList "/S /D=$destination" -Wait -PassThru
if ($proc.ExitCode -ne 0) { throw "Installer returned $($proc.ExitCode)" }
$exe = Join-Path $destination 'JSONL Studio.exe'
$icon = Join-Path $destination 'resources\app\dist\brand\jsonl-studio.png'
if (!(Test-Path $exe -PathType Leaf)) { throw 'Installed app missing' }
$progId = 'org.jsonlstudio.reader.Document'
foreach ($extension in $extensions) {
  $key = Get-Item "HKCU:\Software\Classes\$extension\OpenWithProgids"
  if ($key.GetValueNames() -notcontains $progId) { throw "Missing Open With registration: $extension" }
  if ((HandlerState $extension) -ne $existingHandlers[$extension]) { throw "Default file handler changed: $extension" }
}
$command = (Get-Item "HKCU:\Software\Classes\$progId\shell\open\command").GetValue('')
if ($command -ne ('"' + $exe + '" -- "%1"')) { throw "File handler command is invalid: $command" }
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
