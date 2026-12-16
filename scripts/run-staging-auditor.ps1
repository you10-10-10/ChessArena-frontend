[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$auditorUser = 'chessarena_preflight_ro.hyrywxocvjnbdzwojfds'
$secretDirectory = Join-Path $env:LOCALAPPDATA 'ChessArena\auditor\secrets'
$credentialPath = Join-Path $secretDirectory 'staging-auditor.credential.xml'
$configPath = Join-Path $env:LOCALAPPDATA 'ChessArena\auditor\staging-auditor.config.json'
$auditScriptPath = Join-Path $PSScriptRoot 'staging-auditor.js'

function Assert-CurrentUserOnlyAcl {
    param([Parameter(Mandatory = $true)][string] $Path)

    $currentUserSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
    $rules = @(Get-Acl -LiteralPath $Path).Access
    if ($rules.Count -ne 1) {
        throw 'Auditor configuration and credential ACLs must allow only the current Windows user.'
    }

    $ruleSid = $rules[0].IdentityReference.Translate([System.Security.Principal.SecurityIdentifier])
    $hasFullControl = ($rules[0].FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::FullControl) -eq
        [System.Security.AccessControl.FileSystemRights]::FullControl
    if (
        $ruleSid.Value -ne $currentUserSid.Value -or
        $rules[0].AccessControlType -ne [System.Security.AccessControl.AccessControlType]::Allow -or
        -not $hasFullControl
    ) {
        throw 'Auditor configuration and credential ACLs must allow only the current Windows user.'
    }
}

if (-not (Test-Path -LiteralPath $configPath -PathType Leaf)) {
    throw 'The reviewed Staging auditor configuration is missing. No connection was attempted.'
}
if (-not (Test-Path -LiteralPath $credentialPath -PathType Leaf)) {
    throw 'The dedicated Staging auditor credential is missing. No connection was attempted.'
}
if (-not (Test-Path -LiteralPath $auditScriptPath -PathType Leaf)) {
    throw 'The auditor connector script is missing.'
}

Assert-CurrentUserOnlyAcl -Path (Split-Path -Parent $configPath)
Assert-CurrentUserOnlyAcl -Path $configPath
Assert-CurrentUserOnlyAcl -Path (Split-Path -Parent $credentialPath)
Assert-CurrentUserOnlyAcl -Path $credentialPath

$credential = Import-Clixml -LiteralPath $credentialPath
if ($credential.UserName -cne $auditorUser) {
    $credential.Password.Dispose()
    throw 'The stored credential username is not the pinned Staging auditor account.'
}

$nodeCommand = Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1
$process = New-Object System.Diagnostics.Process
$startInfo = New-Object System.Diagnostics.ProcessStartInfo
$startInfo.FileName = $nodeCommand.Source
$startInfo.Arguments = '"' + $auditScriptPath.Replace('"', '\"') + '"'
$startInfo.UseShellExecute = $false
$startInfo.RedirectStandardInput = $true
$startInfo.EnvironmentVariables.Clear()
$startInfo.EnvironmentVariables['LOCALAPPDATA'] = $env:LOCALAPPDATA
$startInfo.EnvironmentVariables['SystemRoot'] = $env:SystemRoot
$startInfo.EnvironmentVariables['PATH'] = Join-Path $env:SystemRoot 'System32'
$process.StartInfo = $startInfo

$plainPassword = $null
$payload = $null
$processStarted = $false
try {
    if (-not $process.Start()) {
        throw 'The Node.js auditor process did not start.'
    }
    $processStarted = $true

    $plainPassword = [System.Net.NetworkCredential]::new('', $credential.Password).Password
    $payload = ConvertTo-Json -InputObject @{ password = $plainPassword } -Compress
    $process.StandardInput.WriteLine($payload)
    $process.StandardInput.Close()
    $process.WaitForExit()

    if ($process.ExitCode -ne 0) {
        throw "The Staging auditor exited with code $($process.ExitCode). No fallback credential was used."
    }
}
finally {
    if ($processStarted -and -not $process.HasExited) {
        try {
            $process.StandardInput.Close()
            $process.WaitForExit()
        }
        catch {
            $process.Kill()
            $process.WaitForExit()
        }
    }

    $plainPassword = $null
    $payload = $null
    if ($null -ne $credential -and $null -ne $credential.Password) {
        $credential.Password.Dispose()
    }
    $credential = $null
    $process.Dispose()
}
