Add-Type -AssemblyName System.Device
$watcher = New-Object System.Device.Location.GeoCoordinateWatcher(1)
$watcher.Start()

$timeout = 10
$elapsed = 0
while ($watcher.Status -ne [System.Device.Location.GeoPositionStatus]::Ready -and $elapsed -lt $timeout) {
    Start-Sleep -Milliseconds 500
    $elapsed += 0.5
}

if ($watcher.Status -eq [System.Device.Location.GeoPositionStatus]::Ready) {
    $lat = $watcher.Position.Location.Latitude
    $lng = $watcher.Position.Location.Longitude
    Write-Output "$lat,$lng"
} else {
    Write-Output "FAIL"
}
$watcher.Stop()
