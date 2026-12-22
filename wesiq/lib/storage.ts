import AsyncStorage from "@react-native-async-storage/async-storage"

// Defines The Storage Keys
export const STORAGE_KEYS: {
    readonly user_token:string,
    readonly refresh_token:string,
    readonly app_language:string,
    readonly device_id:string,
    readonly identifier:string,
    readonly password_reset_start_time:string,
    readonly processing_posts:string,
    readonly searched_users_history:string,
    readonly notifications_prompt_dismissed:string
} = {
    user_token: "user_token", // JWT Access Token (15 Minutes)
    refresh_token: "refresh_token", // JWT Refresh Token (30 Days)
    app_language: "app_language",
    device_id: "device_id",
    identifier: "identifier",
    password_reset_start_time: "password_reset_start_time",
    processing_posts: "processing_posts",
    searched_users_history: "searched_users_history",
    notifications_prompt_dismissed: "notifications_prompt_dismissed",
} as const

export type StorageKey = keyof typeof STORAGE_KEYS

// Function For Get The Stored String
export const getStoredString = async (key:StorageKey):Promise<string|null> => {
    try {
        return await AsyncStorage.getItem(STORAGE_KEYS[key])
    }

    catch {
        return null
    }
}

// Function For Set The Stored String
export const setStoredString = async (key:StorageKey, value:string):Promise<boolean> => {
    try {
        await AsyncStorage.setItem(STORAGE_KEYS[key], value)
        return true
    }

    catch {
        return false
    }
}

// Function For Remove The Stored Value
export const removeStoredValue = async (key:StorageKey):Promise<void> => {
    try {
        await AsyncStorage.removeItem(STORAGE_KEYS[key])
    }

    catch { }
}

// Function For Get The Stored JSON
export const getStoredJson = async <T,>(key:StorageKey, guard:(value:unknown) => value is T, fallback:T):Promise<T> => {
    const raw_value:string|null = await getStoredString(key) // Gets The Raw Value

    if(raw_value === null) return fallback

    try {
        const parsed_value:unknown = JSON.parse(raw_value) // Gets The Parsed Value
        return guard(parsed_value) ? parsed_value : fallback
    }

    catch {
        return fallback
    }
}

// Function For Set The Stored JSON
export const setStoredJson = async (key:StorageKey, value:unknown):Promise<boolean> => {
    return setStoredString(key, JSON.stringify(value))
}