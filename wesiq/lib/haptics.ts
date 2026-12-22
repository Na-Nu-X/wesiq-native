import { Platform } from "react-native"
import * as Haptics from "expo-haptics"

const IS_SUPPORTED:boolean = Platform.OS === "ios" || Platform.OS === "android" // Defines The Information If It Is Supported

// Defines The Haptics
export const haptics:{
    selection:() => void,
    light:() => void,
    success:() => void,
    error:() => void,
    warning:() => void
} = {
    // Light Tap For Selections
    selection: ():void => {
        if(IS_SUPPORTED) Haptics.selectionAsync().catch(() => {})
    },

    // Button Presses
    light: ():void => {
        if(IS_SUPPORTED) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
    },

    // Completed Actions
    success: ():void => {
        if(IS_SUPPORTED) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    },

    // Failed Actions
    error: ():void => {
        if(IS_SUPPORTED) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {})
    },

    // Destructive Confirmations
    warning: ():void => {
        if(IS_SUPPORTED) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
    }
}