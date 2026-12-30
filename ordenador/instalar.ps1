# Este archivo se guarda en UTF-8 con BOM: sin él, Windows PowerShell rompe los acentos.
# Programa el vigilante de Bocado en Windows: cada minuto, solo con la sesión iniciada, sin ventana.
# Se puede volver a ejecutar sin problema (sustituye la tarea). Para quitarlo:
#   Unregister-ScheduledTask -TaskName "Bocado - vigilante" -Confirm:$false
$nombre = "Bocado - vigilante"
$vbs = Join-Path $PSScriptRoot "vigilante.vbs"
$accion = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$vbs`""
$cuando = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 6)
$quien = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $cuando -Settings $ajustes -Principal $quien -Description "Si Bocado pide un tema, preguntas o una explicación, lo hace Claude en este ordenador." -Force | Out-Null
"Listo: «$nombre» mirará cada minuto si Bocado ha pedido algo."
