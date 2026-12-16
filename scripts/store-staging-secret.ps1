[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('database', 'service-role', 'auditor')]
    [string] $Name,

    [switch] $Replace
)

$auditorDirectory = Join-Path $env:LOCALAPPDATA 'ChessArena\auditor'
$secretDirectory = if ($Name -eq 'auditor') {
    Join-Path $auditorDirectory 'secrets'
}
else {
    Join-Path $env:LOCALAPPDATA 'ChessArena\secrets'
}
$fileName = switch ($Name) {
    'database' { 'staging-database.credential.xml' }
    'service-role' { 'staging-service-role.credential.xml' }
    'auditor' { 'staging-auditor.credential.xml' }
}
$credentialPath = Join-Path $secretDirectory $fileName
$storagePath = if ($Name -eq 'auditor') {
    Join-Path $secretDirectory ('.staging-auditor.' + [guid]::NewGuid().ToString('N') + '.tmp')
}
else {
    $credentialPath
}

if ($Name -eq 'auditor' -and $Replace) {
    throw 'The auditor credential cannot be overwritten. Remove its file only as part of an approved rotation.'
}

if ((Test-Path -LiteralPath $credentialPath) -and -not $Replace) {
    throw "Credential file already exists. Use -Replace only when deliberately rotating this staging credential."
}

$credential = Get-Credential -Message "Enter the $Name staging credential. The password field is hidden."
if ($null -eq $credential) {
    throw 'Credential entry was cancelled.'
}

try {
    if ($Name -eq 'auditor' -and $credential.UserName -cne 'chessarena_preflight_ro.hyrywxocvjnbdzwojfds') {
        throw 'The auditor username must be the Staging project-scoped pooler username.'
    }

    if ($Name -eq 'auditor') {
        foreach ($directory in @($auditorDirectory, $secretDirectory)) {
            if (-not (Test-Path -LiteralPath $directory)) {
                New-Item -ItemType Directory -Path $directory -Force | Out-Null
            }

            $directoryAcl = Get-Acl -LiteralPath $directory
            $directoryAcl.SetAccessRuleProtection($true, $false)
            foreach ($rule in @($directoryAcl.Access)) {
                [void]$directoryAcl.RemoveAccessRuleSpecific($rule)
            }
            $currentUserSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
            $directoryAccess = [System.Security.AccessControl.FileSystemAccessRule]::new(
                $currentUserSid,
                [System.Security.AccessControl.FileSystemRights]::FullControl,
                [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor
                    [System.Security.AccessControl.InheritanceFlags]::ObjectInherit,
                [System.Security.AccessControl.PropagationFlags]::None,
                [System.Security.AccessControl.AccessControlType]::Allow
            )
            $directoryAcl.SetAccessRule($directoryAccess)
            Set-Acl -LiteralPath $directory -AclObject $directoryAcl

            $verifiedDirectoryRules = @(Get-Acl -LiteralPath $directory).Access
            if (
                $verifiedDirectoryRules.Count -ne 1 -or
                $verifiedDirectoryRules[0].IdentityReference.Translate(
                    [System.Security.Principal.SecurityIdentifier]
                ).Value -ne $currentUserSid.Value -or
                $verifiedDirectoryRules[0].AccessControlType -ne
                    [System.Security.AccessControl.AccessControlType]::Allow -or
                ($verifiedDirectoryRules[0].FileSystemRights -band
                    [System.Security.AccessControl.FileSystemRights]::FullControl) -ne
                    [System.Security.AccessControl.FileSystemRights]::FullControl
            ) {
                throw 'The auditor directory ACL could not be restricted to the current Windows user.'
            }
        }
    }
    elseif (-not (Test-Path -LiteralPath $secretDirectory)) {
        New-Item -ItemType Directory -Path $secretDirectory -Force | Out-Null
    }

    $credential | Export-Clixml -LiteralPath $storagePath

    if ($Name -eq 'auditor') {
        $acl = Get-Acl -LiteralPath $storagePath
        $acl.SetAccessRuleProtection($true, $false)
        foreach ($rule in @($acl.Access)) {
            [void]$acl.RemoveAccessRuleSpecific($rule)
        }

        $currentUserSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
        $userAccess = [System.Security.AccessControl.FileSystemAccessRule]::new(
            $currentUserSid,
            [System.Security.AccessControl.FileSystemRights]::FullControl,
            [System.Security.AccessControl.AccessControlType]::Allow
        )
        $acl.SetAccessRule($userAccess)
        Set-Acl -LiteralPath $storagePath -AclObject $acl

        $verifiedAcl = Get-Acl -LiteralPath $storagePath
        $verifiedSid = $verifiedAcl.Access[0].IdentityReference.Translate(
            [System.Security.Principal.SecurityIdentifier]
        )
        $hasOnlyCurrentUser = $verifiedAcl.Access.Count -eq 1 -and
            $verifiedSid.Value -eq $currentUserSid.Value -and
            $verifiedAcl.Access[0].AccessControlType -eq [System.Security.AccessControl.AccessControlType]::Allow -and
            ($verifiedAcl.Access[0].FileSystemRights -band
                [System.Security.AccessControl.FileSystemRights]::FullControl) -eq
                [System.Security.AccessControl.FileSystemRights]::FullControl
        if (-not $hasOnlyCurrentUser) {
            throw 'The auditor credential file ACL could not be restricted to the current Windows user.'
        }

        [System.IO.File]::Move($storagePath, $credentialPath)
        $storagePath = $null
    }
}
catch {
    if ($Name -eq 'auditor' -and $storagePath -and (Test-Path -LiteralPath $storagePath)) {
        Remove-Item -LiteralPath $storagePath -Force
    }
    throw
}
finally {
    $credential.Password.Dispose()
    $credential = $null
}

Write-Output ("Encrypted {0} credential stored in the current Windows user's local profile." -f $Name)
