const { withAndroidManifest } = require("@expo/config-plugins")

const PERMISSION = "android.permission.ACCESS_FINE_LOCATION" // Android 8 - 11 Only Return BLE Scan Results With The Location Permission

// Declares The Location Permission For Android 11 And Older Only (Android 12+ Uses BLUETOOTH_SCAN With neverForLocation)
module.exports = function withLegacyBleLocation(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest
    manifest["uses-permission"] = (manifest["uses-permission"] ?? []).filter((permission) => permission.$["android:name"] !== PERMISSION)
    manifest["uses-permission"].push({ $: { "android:name": PERMISSION, "android:maxSdkVersion": "30" } })

    return config
  })
}
