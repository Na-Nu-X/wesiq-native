import { API_URL } from "@/constants/general"
import { getStoredString, removeStoredValue, setStoredString } from "@/lib/storage"
import { isRecord } from "@/lib/api/guards"

const REFRESH_PATH:string = "token/refresh/" // Defines The Refresh Path
const REFRESH_TIMEOUT:number = 15000 // Defines The Refresh Timeout In MS
const EXPIRY_MARGIN_SECONDS:number = 60 // Defines The Expiry Margin In Seconds

type UnauthorizedListener = () => void

const unauthorized_listeners:Set<UnauthorizedListener> = new Set() // Defines The Unauthorized Listeners

// Function For Subscribe To Session Expiry
export const onUnauthorized = (listener:UnauthorizedListener):(() => void) => {
    unauthorized_listeners.add(listener)

    return () => {
        unauthorized_listeners.delete(listener)
    }
}

// Function For Notify The Listeners
export const notifyUnauthorized = ():void => {
    unauthorized_listeners.forEach((listener:UnauthorizedListener) => listener())
}

// Function For Save The Session
export const saveSession = async (access:string, refresh:string):Promise<void> => {
    await Promise.all([setStoredString("user_token", access), setStoredString("refresh_token", refresh)])
}

// Function For Clear The Session
export const clearSession = async ():Promise<void> => {
    await Promise.all([removeStoredValue("user_token"), removeStoredValue("refresh_token")])
}

// Function For End The Session (Removes The Tokens And Logs The User Out)
export const endSession = async ():Promise<void> => {
    await clearSession() // Clears The Session
    notifyUnauthorized() // Notifies The Listeners
}

// Function For Read The Token Expiry From A JWT
const getTokenExpiry = (token:string):number|null => {
    try {
        const payload:string|undefined = token.split(".")[1] // Gets The Payload

        if(!payload) return null

        const base64:string = payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "=") // Gets The Base64
        const decoded:unknown = JSON.parse(atob(base64)) // Gets The Decoded

        return isRecord(decoded) && typeof decoded.exp === "number" ? decoded.exp : null
    }

    catch {
        return null
    }
}

// Function For Check If The Session Is Expiring Soon
const isExpiringSoon = (token:string):boolean => {
    const expiry:number|null = getTokenExpiry(token) // Gets The Expiry
    return expiry !== null && expiry - EXPIRY_MARGIN_SECONDS <= Date.now() / 1000
}

type RefreshResult = "refreshed"|"invalid"|"failed"

let refresh_in_flight:Promise<RefreshResult>|null = null // One Refresh At A Time

// Function For Request The New Tokens
const requestNewTokens = async ():Promise<RefreshResult> => {
    const refresh_token:string|null = await getStoredString("refresh_token") // Gets The Refresh Token From The Storage

    if(!refresh_token) return "invalid"

    const controller:AbortController = new AbortController() // Gets The Controller
    const timeout:ReturnType<typeof setTimeout> = setTimeout(() => controller.abort(), REFRESH_TIMEOUT) // Sets The Timeout

    try {
        // Gets The Response
        const response:Response = await fetch(`${API_URL}/${REFRESH_PATH}`, {
            method: "POST",
            headers: { "Accept": "application/json", "Content-Type": "application/json" },
            body: JSON.stringify({ refresh: refresh_token }),
            signal: controller.signal
        })

        if(response.status === 400 || response.status === 401) return "invalid" // Expired, Blacklisted Or Malformed Refresh Token
        if(!response.ok) return "failed"

        const json:unknown = await response.json() // Gets The JSON

        if(!isRecord(json) || typeof json.access !== "string") return "failed"

        await saveSession(json.access, typeof json.refresh === "string" ? json.refresh : refresh_token) // Saves The Session
        return "refreshed"
    }

    catch {
        return "failed"
    }

    finally {
        clearTimeout(timeout) // Clears The Timeout
    }
}

// Function For Refresh The Session
export const refreshSession = ():Promise<RefreshResult> => {
    if(!refresh_in_flight) {
        refresh_in_flight = requestNewTokens().finally(() => {
            refresh_in_flight = null
        })
    }

    return refresh_in_flight
}

// Function For Get The Access Token
export const getAccessToken = async ():Promise<string|null> => {
    const access_token:string|null = await getStoredString("user_token") // Gets The Access Token

    if(!access_token || !isExpiringSoon(access_token)) return access_token // Returns The Access Token

    const result:RefreshResult = await refreshSession() // Gets The Result

    if(result === "invalid") {
        await endSession() // Ends The Session
        return null
    }

    return await getStoredString("user_token") // Gets The User Token From The Storage
}

// Function For Handle A 401 Response ("retry" = Send The Request Again With The New Token, "logged_out" = The Session Is Over, "failed" = Couldn't Refresh Right Now)
export const recoverFromUnauthorized = async (sent_token:string):Promise<"retry"|"logged_out"|"failed"> => {
    const current_token:string|null = await getStoredString("user_token") // Gets The Current Token

    if(current_token && current_token !== sent_token) return "retry" // Another Request Already Refreshed The Token

    const result:RefreshResult = await refreshSession() // Gets The Result

    if(result === "refreshed") return "retry"
    if(result === "failed") return "failed"

    await endSession() // Ends The Session
    return "logged_out"
}