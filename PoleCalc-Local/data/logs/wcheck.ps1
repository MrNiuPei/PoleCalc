$files = Get-ChildItem app\web -Include *.js -Recurse
$bad=@()
foreach ($f in $files) { & node --check $f.FullName 2>&1 | Out-Null; if ($LASTEXITCODE -ne 0) { $bad += $f.Name } }
if ($bad.Count -eq 0) { Write-Output WEB-SYNTAX-OK } else { Write-Output ("BAD: " + ($bad -join ",")) }