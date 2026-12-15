$ErrorActionPreference = "Stop"

$AppUrl = "https://seshu6159-rh1i.onrender.com"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$IconPath = Join-Path $ScriptDir "campusnotes.ico"

# Locate Microsoft Edge or Google Chrome for standalone Windows 10/11 App Mode
$BrowserCandidates = @(
    "$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles (x86)\Google\Chrome\Application\chrome.exe"
)
$BrowserExe = $BrowserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $BrowserExe) {
    Write-Error "Microsoft Edge or Google Chrome is required to launch CampusNotes in Windows App Mode."
}

$Shell = New-Object -ComObject WScript.Shell
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$StartMenuDir = Join-Path ([Environment]::GetFolderPath("Programs")) "CampusNotes"
if (-not (Test-Path $StartMenuDir)) {
    New-Item -ItemType Directory -Path $StartMenuDir | Out-Null
}

foreach ($ShortcutPath in @(
    (Join-Path $DesktopDir "CampusNotes.lnk"),
    (Join-Path $StartMenuDir "CampusNotes.lnk")
)) {
    $Shortcut = $Shell.CreateShortcut($ShortcutPath)
    $Shortcut.TargetPath = $BrowserExe
    $Shortcut.Arguments = "--app=$AppUrl"
    $Shortcut.Description = "CampusNotes - Academic Notes & Study Studio"
    if (Test-Path $IconPath) {
        $Shortcut.IconLocation = $IconPath
    }
    $Shortcut.Save()
    Write-Host "Created Windows 10/11 App Shortcut: $ShortcutPath"
}

Write-Host "CampusNotes installed for Windows 10/11 with HTTPS + Windows Hello Security Pass support."
