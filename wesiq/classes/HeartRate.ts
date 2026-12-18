import { BleManager, State } from "react-native-ble-plx"
import { Buffer } from "buffer"
import { PermissionsAndroid, Platform } from "react-native"
import AppleHealthKit from "react-native-health"
import { getSdkStatus, initialize, readRecords, requestPermission, SdkAvailabilityStatus } from "react-native-health-connect"
import i18n from "@/lib/i18n"

import type { Characteristic, Device, Subscription } from "react-native-ble-plx"
import type { PermissionStatus } from "react-native"
import type { HealthKitPermissions, HealthValue } from "react-native-health"
import type { ReadRecordsResult } from "react-native-health-connect"

export type HeartRateSourceType = "TEST"|"BLE"|"APPLE_HEALTH"|"HEALTH_CONNECT"

export type HeartRateConnectError = "permission"|"bluetooth_off"|"not_found"|"unavailable"|"failed"|"cancelled"
export type HeartRateConnectResult = { ok:true }|{ ok:false, error:HeartRateConnectError }

export interface HeartRateProvider {
    connect(device_id?:string):Promise<HeartRateConnectResult>,
    disconnect():void,
    onHeartRateUpdate(callback:(bpm:number|null) => void):void,
    onConnectionLost?(callback:() => void):void
}

const CONNECTED:HeartRateConnectResult = { ok: true } // Defines The Connected
const fail = (error:HeartRateConnectError):HeartRateConnectResult => ({ ok: false, error }) // Function For Fail

const HEALTH_POLL_MS:number = 5000 // Defines The Time How Often Apple Health / Health Connect Are Read
const MAX_SAMPLE_AGE_MS:number = 5 * 60 * 1000 // Defines The Max Sample Time (Older Health Samples Aren't Shown)

export class HeartRateManager {
    private active_provider:HeartRateProvider|null = null // Stores The Active Provider

    // Function For Start Monitoring
    async startMonitoring(
        source_type:HeartRateSourceType,
        onBpmChange:(bpm:number|null) => void,
        onConnectionLost?:() => void,
        ble_device_id?:string
    ):Promise<HeartRateConnectResult> {
        this.stopMonitoring() // Stops Monitoring

        let provider:HeartRateProvider // Stores The Provider

        if(source_type === "TEST") provider = new TestHeartRateProvider() // Sets The Test Heart Rate Provider
        else if(source_type === "BLE") provider = new BleHeartRateProvider() // Sets The BLE Heart Rate Provider
        else if(source_type === "APPLE_HEALTH") provider = new HealthKitHeartRateProvider() // Sets The Health Kit Heart Rate Provider
        else provider = new HealthConnectHeartRateProvider() // Sets The Health Connect Heart Rate Provider

        this.active_provider = provider // Sets The Active Provider

        const result:HeartRateConnectResult = await provider.connect(ble_device_id).catch(() => fail("failed")) // Tries To Connect

        if(this.active_provider !== provider) {
            provider.disconnect() // Disconnects The Provider
            return fail("cancelled") // Returns The Fail
        }

        if(!result.ok) {
            this.active_provider = null // Removes The Active Provider
            return result
        }

        provider.onHeartRateUpdate(onBpmChange) // Updates The Heart Rate
        if(onConnectionLost) provider.onConnectionLost?.(onConnectionLost)

        return result
    }

    // Function For Stop Monitoring
    stopMonitoring():void {
        if(this.active_provider) {
            this.active_provider.disconnect() // Disconnects The Active Provider
            this.active_provider = null // Removes The Active Provider
        }
    }
}

// Test Heart Rate Provider
export class TestHeartRateProvider implements HeartRateProvider {
    private timer_id:ReturnType<typeof setInterval>|null = null // Stores The Timer ID

    // Function For Connect
    async connect():Promise<HeartRateConnectResult> {
        return CONNECTED
    }

    // Function For Disconnect
    disconnect():void {
        if(this.timer_id) clearInterval(this.timer_id) // Clears The Interval
        this.timer_id = null // Sets The Timer ID
    }

    // Function For Update The Heart Rate
    onHeartRateUpdate(callback:(bpm:number|null) => void):void {
        // Updates The Heart Rate Every 3 Seconds
        this.timer_id = setInterval(() => {
            const random_bpm:number = Math.floor(Math.random() * (145 - 120 + 1)) + 120 // Generates A Random BPM Between 120 And 145
            callback(random_bpm)
        }, 3000)
    }
}

// BLE Devices (Chest Straps Or Armbands)
const HEART_RATE_SERVICE_UUID:string = "180D" // Defines The Heart Rate Service UUID
const HEART_RATE_CHARACTERISTIC_UUID:string = "2A37" // Defines The Heart Rate Characteristic UUID
const BLUETOOTH_STATE_TIMEOUT_MS:number = 30000 // Defines The Bluetooth State Timeout (Waits For Bluetooth To Be Ready)
const SCAN_TIMEOUT_MS:number = 15000 // Defines The Scan Timeout (Gives Up When No Sensor Is Found)
const SCAN_SETTLE_MS:number = 1500 // Defines The Scan Settle Time (After The First Sensor, Keeps Scanning Briefly To Pick The Closest One)

let ble_manager:BleManager|null = null // Stores The BLE Manager

// Function For Get The Shared BLE Manager
const getBleManager = ():BleManager => {
    if(!ble_manager) ble_manager = new BleManager() // Sets The BLE Manager
    return ble_manager
}

// Function For Wait For Bluetooth State
const waitForBluetoothState = (manager:BleManager):Promise<State> => {
    return new Promise((resolve) => {
        let is_done:boolean = false // Checks If It Is Done
        let subscription:Subscription|null = null // Stores The Subscription

        // Function For Finish
        const finish = (state:State):void => {
            if(is_done) return
            is_done = true // Sets The Information That It Is Done
            clearTimeout(timer) // Clears The Timeout
            subscription?.remove() // Removes The Subscription
            resolve(state)
        }

        const timer:ReturnType<typeof setTimeout> = setTimeout(() => finish(State.Unknown), BLUETOOTH_STATE_TIMEOUT_MS) // Gets The Timer

        subscription = manager.onStateChange((state:State) => {
            if(state !== State.Unknown && state !== State.Resetting) finish(state)
        }, true)

        if(is_done) subscription.remove() // The State Was Already Known
    })
}

// BLE Heart Rate Provider
export class BleHeartRateProvider implements HeartRateProvider {
    private active_device:Device|null = null // Stores The Active Device
    private is_cancelled:boolean = false // Stores The Information If The Connection Was Cancelled
    private stop_scan:(() => void)|null = null // Stops The Scan
    private monitor_subscription:Subscription|null = null // Stores The Monitor Subscription
    private disconnect_subscription:Subscription|null = null
    private on_connection_lost:(() => void)|null = null

    // Function For Request Permissions On Android
    private async requestAndroidPermissions():Promise<boolean> {
        if(Platform.OS !== "android") return true

        if(Platform.Version >= 31) {
            const granted = await PermissionsAndroid.requestMultiple([
                PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
                PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
            ])

            return (
                granted["android.permission.BLUETOOTH_SCAN"] === PermissionsAndroid.RESULTS.GRANTED &&
                granted["android.permission.BLUETOOTH_CONNECT"] === PermissionsAndroid.RESULTS.GRANTED
            )
        }

        const granted:PermissionStatus = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION)

        return granted === PermissionsAndroid.RESULTS.GRANTED
    }

    // Function For Scan For The Closest Heart Rate Sensor
    private scan(manager:BleManager):Promise<Device|null> {
        return new Promise((resolve) => {
            let best_device:Device|null = null // Gets The Best Device
            let settle_timer:ReturnType<typeof setTimeout>|null = null // Gets The Settle Timer
            let is_done:boolean = false // Checks If It Is Done

            // Function For Finish
            const finish = (device:Device|null):void => {
                if(is_done) return
                is_done = true // Sets The Information That It Is Done
                clearTimeout(timeout_timer) // Clears The Timeout
                if(settle_timer) clearTimeout(settle_timer) // Clears The Timeout
                manager.stopDeviceScan() // Stops The Device Scan
                this.stop_scan = null
                resolve(device)
            }

            const timeout_timer:ReturnType<typeof setTimeout> = setTimeout(() => finish(best_device), SCAN_TIMEOUT_MS) // Gets The Timeout Timer
            this.stop_scan = () => finish(null)

            manager.startDeviceScan([HEART_RATE_SERVICE_UUID], null, (error, device) => {
                if(error) {
                    console.error(i18n.t("Pri skenovaní BLE zariadení došlo k chybe."))
                    finish(null)
                    return
                }

                if(!device) return

                if(!best_device || (device.rssi ?? -999) > (best_device.rssi ?? -999)) best_device = device // Keeps The Strongest Signal
                if(!settle_timer) settle_timer = setTimeout(() => finish(best_device), SCAN_SETTLE_MS)
            })
        })
    }

    // Function For Connect To The Device
    async connect(device_id?:string):Promise<HeartRateConnectResult> {
        const has_permissions:boolean = await this.requestAndroidPermissions() // Stores The Information If The Permissions For Connection Are Allowed
        if(!has_permissions) return fail("permission") // Returns The Fail

        const manager:BleManager = getBleManager() // Gets The Manager
        const state:State = await waitForBluetoothState(manager)

        if(this.is_cancelled) return fail("cancelled") // Returns The Fail
        if(state === State.PoweredOff) return fail("bluetooth_off") // Returns The Fail
        if(state === State.Unauthorized) return fail("permission") // Returns The Fail
        if(state !== State.PoweredOn) return fail("unavailable") // Returns The Fail

        try {
            const device:Device|null = device_id ? await manager.connectToDevice(device_id) : await this.scan(manager) // Gets The Device (Uses The Known Device Or Finds One)
            if(this.is_cancelled) return fail("cancelled") // Returns The Fail
            if(!device) return fail("not_found") // Returns The Fail

            const connected_device:Device = device_id ? device : await device.connect() // Gets The Connected Device
            this.active_device = await connected_device.discoverAllServicesAndCharacteristics() // Sets The Active Device

            if(this.is_cancelled) {
                this.disconnect() // Disconnects
                return fail("cancelled") // Returns The Fail
            }

            // Reports A Lost Connection (Out Of Range, Strap Taken Off, Battery)
            this.disconnect_subscription = manager.onDeviceDisconnected(this.active_device.id, () => {
                if(this.is_cancelled) return
                this.cleanUp()
                this.on_connection_lost?.()
            })

            return CONNECTED
        }

        catch {
            console.error(i18n.t("Pri pripojovaní k BLE zariadeniu došlo k chybe."))
            return fail("failed") // Returns The Fail
        }
    }

    // Function For Remove Subscriptions And Forget The Device
    private cleanUp():void {
        this.stop_scan?.()
        this.monitor_subscription?.remove()
        this.disconnect_subscription?.remove()
        this.monitor_subscription = null
        this.disconnect_subscription = null
        this.active_device = null
    }

    // Function For Disconnect From The Device
    disconnect():void {
        this.is_cancelled = true // Sets The Information That The Connection Was Cancelled
        const device_id:string|undefined = this.active_device?.id // Gets The Device ID
        this.cleanUp()

        if(device_id) getBleManager().cancelDeviceConnection(device_id).catch(() => {})
    }

    // Function For Report A Lost Connection
    onConnectionLost(callback:() => void):void {
        this.on_connection_lost = callback
    }

    // Function For Update The Heart Rate
    onHeartRateUpdate(callback:(bpm:number|null) => void):void {
        if(!this.active_device) return

        // Adds The Heart Rate BPM Listener (From BLE 180D - 2A37)
        this.monitor_subscription = getBleManager().monitorCharacteristicForDevice(
            this.active_device.id,
            HEART_RATE_SERVICE_UUID,
            HEART_RATE_CHARACTERISTIC_UUID,

            (error, characteristic:Characteristic|null) => {
                if(error || !characteristic?.value) return

                const bpm:number = this.decodeHeartRateBase64(characteristic.value) // Decodes The Heart Rate From The Base64 Format
                if(bpm > 0) callback(bpm)
            }
        )
    }

    // Function For Decode The Heart Rate From The Base64 Format
    private decodeHeartRateBase64(base64_value:string):number {
        const buffer:Buffer = Buffer.from(base64_value, "base64") // Gets The Buffer
        if(buffer.length < 2) return 0

        const is_16_bit:boolean = (buffer[0] & 0x01) !== 0 // Checks If The Data Are In The 8-bit Or 16-bit Format

        if(is_16_bit) return buffer.length >= 3 ? buffer.readUInt16LE(1) : 0
        else return buffer.readUInt8(1)
    }
}

// Health Kit Heart Rate Provider (Apple Devices)
export class HealthKitHeartRateProvider implements HeartRateProvider {
    private timer_id:ReturnType<typeof setInterval>|null = null // Stores The Timer ID

    // Function For Connect To The Apple Health
    async connect():Promise<HeartRateConnectResult> {
        if(Platform.OS !== "ios") return fail("unavailable") // Returns The Fail

        const is_available:boolean = await new Promise((resolve) => AppleHealthKit.isAvailable((error, available:boolean) => resolve(!error && available))) // Checks If It Is Available
        if(!is_available) return fail("unavailable") // Returns The Fail

        // Gets The Permissions
        const permissions:HealthKitPermissions = {
            permissions: {
                read: [AppleHealthKit.Constants.Permissions.HeartRate],
                write: []
            }
        }

        return new Promise((resolve) => {
            AppleHealthKit.initHealthKit(permissions, (error:string) => {
                if(error) {
                    console.error(i18n.t("Pri pripojovaní k Apple Health došlo k chybe."))
                    resolve(fail("failed")) // Returns The Fail
                    return
                }

                resolve(CONNECTED)
            })
        })
    }

    // Function For Disconnect From The Apple Health
    disconnect():void {
        if(this.timer_id) clearInterval(this.timer_id) // Clears The Interval
        this.timer_id = null // Sets The Timer ID
    }

    // Function For Read The Latest Heart Rate Sample
    private readLatest(callback:(bpm:number|null) => void):void {
        const now:Date = new Date() // Gets The Current Time

        AppleHealthKit.getHeartRateSamples({
            startDate: new Date(now.getTime() - MAX_SAMPLE_AGE_MS).toISOString(),
            endDate: now.toISOString(),
            ascending: false,
            limit: 1
        }, (error:string, results:HealthValue[]) => {
            if(!this.timer_id) return
            if(error) return

            const bpm:number|undefined = results[0]?.value // Gets The BPM
            callback(bpm ? Math.round(bpm) : null)
        })
    }

    // Function For Update The Heart Rate
    onHeartRateUpdate(callback:(bpm:number|null) => void):void {
        this.disconnect() // Disconnects
        this.timer_id = setInterval(() => this.readLatest(callback), HEALTH_POLL_MS) // Updates The Heart Rate Every 5 Seconds
        this.readLatest(callback)
    }
}

// Health Connect Heart Rate Provider (Android Devices)
export class HealthConnectHeartRateProvider implements HeartRateProvider {
    private timer_id:ReturnType<typeof setInterval>|null = null // Stores The Timer ID

    // Function For Connect To Health Connect
    async connect():Promise<HeartRateConnectResult> {
        try {
            const sdk_status:number = await getSdkStatus() // Gets The SDK Status (Health Connect Is A Separate App On Android 13 And Older)
            if(sdk_status !== SdkAvailabilityStatus.SDK_AVAILABLE) return fail("unavailable") // Returns The Fail

            const is_initialized:boolean = await initialize() // Stores The Information If The Device Is Initialized
            if(!is_initialized) return fail("unavailable") // Returns The Fail

            // Requests The Permissions
            const permissions = await requestPermission([
                { accessType: "read", recordType: "HeartRate" }
            ])

            return permissions.some((one_permission) => one_permission.recordType === "HeartRate") ? CONNECTED : fail("permission")
        }

        catch {
            console.error(i18n.t("Pri pripojovaní k Health Connect došlo k chybe."))
            return fail("failed") // Returns The Fail
        }
    }

    // Function For Disconnect From The Health Connect
    disconnect():void {
        if(this.timer_id) clearInterval(this.timer_id) // Clears The Interval
        this.timer_id = null // Sets The Timer ID
    }

    // Function For Read The Latest Heart Rate Sample
    private async readLatest(callback:(bpm:number|null) => void):Promise<void> {
        try {
            const now:Date = new Date() // Gets The Current Time

            // Gets The Result
            const result:ReadRecordsResult<"HeartRate"> = await readRecords("HeartRate", {
                timeRangeFilter: {
                    operator: "between",
                    startTime: new Date(now.getTime() - MAX_SAMPLE_AGE_MS).toISOString(),
                    endTime: now.toISOString()
                }
            })

            if(!this.timer_id) return

            const samples:{ time:string, beatsPerMinute:number }[] = result.records.flatMap((record) => record.samples) // Gets The Samples

            // Gets The Latest Sample
            const latest_sample:{
                time:string,
                beatsPerMinute:number
            }|null = samples.reduce<{ time:string, beatsPerMinute:number }|null>((latest, sample) => !latest || Date.parse(sample.time) > Date.parse(latest.time) ? sample : latest, null)

            callback(latest_sample ? Math.round(latest_sample.beatsPerMinute) : null)
        }

        catch {
            console.error(i18n.t("Pri čítaní tepu z Health Connect došlo k chybe."))
        }
    }

    // Function For Update The Heart Rate
    onHeartRateUpdate(callback:(bpm:number|null) => void):void {
        this.disconnect() // Disconnects
        this.timer_id = setInterval(() => this.readLatest(callback), HEALTH_POLL_MS) // Updates The Heart Rate Every 5 Seconds
        this.readLatest(callback)
    }
}