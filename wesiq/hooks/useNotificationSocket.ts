import { useEffect, useRef } from "react"
import { AppState } from "react-native"
import { usePathname } from "expo-router"
import i18n from "@/lib/i18n"
import { DOMAIN } from "@/constants/general"
import { getAccessToken } from "@/lib/api/session"
import { toSharedPost } from "@/lib/api/endpoints/chat"
import { are_notifications_supported, cancelLocalNotification, getNotificationPermission, scheduleLocalNotification } from "@/lib/notifications"

import type { ChatSocketEvent } from "@/types/models"
import type { RefObject } from "react"
import type { EventSubscription } from "expo"
import type { AppStateStatus } from "react-native"

const NOTIFICATION_DELAY_SECONDS:number = 10 // Defines The Notification Delay In Seconds
const MAX_RECONNECT_DELAY_MS:number = 30_000 // Defines The Maximum Reconnect Delay In MS

// Function For Get The Socket URL
const getSocketUrl = (user_token:string):string => {
    const protocol:"wss"|"ws" = DOMAIN.startsWith("https") ? "wss" : "ws" // Gets The Protocol
    return `${protocol}://${DOMAIN.replace(/^https?:\/\//, "")}/ws/notifications/?token=${encodeURIComponent(user_token)}` // Returns The URL
}

// Function For Get The Message Preview
const getMessagePreview = (event:ChatSocketEvent):string => {
    if(event.message?.trim()) return event.message
    if(toSharedPost(event.post)) return i18n.t("Zdieľaný príspevok")
    return i18n.t("Príloha")
}

// Function For The Notification Socket Hook
export default function useNotificationSocket(user_id:number|null):void {
    const pathname:string = usePathname() // Gets The Pathname
    const active_chat_username:RefObject<string|null> = useRef<string|null>(null) // Stores The Active Chat Username
    const active_room_id:RefObject<number|null> = useRef<number|null>(null) // Stores The Active Room ID

    // Initializes The Active Chat (No Notification For The Chat The User Is Reading)
    useEffect(() => {
        const group_match:RegExpMatchArray|null = pathname.match(/^\/chat\/group\/(\d+)/) // Gets The Group Match

        active_room_id.current = group_match ? Number(group_match[1]) : null // Sets The Active Room ID
        active_chat_username.current = !group_match && pathname.startsWith("/chat/") ? decodeURIComponent(pathname.replace("/chat/", "")) : null // Sets The Active Chat Username
    }, [pathname])

    // Initializes The Socket For The Logged In User
    useEffect(() => {
        if(user_id === null) return

        let socket:WebSocket|null = null // Stores The Socket
        let is_closed_by_app:boolean = false // Stores The Information If The Socket Is Closed By App (Logout, Unmount, Don't Reconnect)
        let reconnect_timeout:ReturnType<typeof setTimeout>|null = null // Stores The Reconnect Timeout
        let reconnect_attempts:number = 0 // Stores The Reconnect Attempts
        let notification_id:string|null = null // Stores The Notification ID

        // Function For Notify About The Message (Only When The User Already Allowed Notifications)
        const notifyAboutMessage = async (event:ChatSocketEvent):Promise<void> => {
            if(!are_notifications_supported || !event.sender_username) return

            const is_open:boolean = event.is_group ? event.room_id === active_room_id.current : event.sender_username === active_chat_username.current // Checks If It Is Open

            if(is_open) return
            if(await getNotificationPermission() !== "granted") return

            const title:string = event.is_group ? event.room_name || i18n.t("Skupina") : event.sender_username // Gets The Title
            const body:string = event.is_group ? `${event.sender_username}: ${getMessagePreview(event)}` : getMessagePreview(event) // Gets The Body

            cancelLocalNotification(notification_id) // Cancels The Local Notification (Keeps Only The Latest Message)
            notification_id = await scheduleLocalNotification("messages", { title, body }, NOTIFICATION_DELAY_SECONDS) // Sets The Notification ID
        }

        // Function For Connect To The Socket
        const connect = async ():Promise<void> => {
            const user_token:string|null = await getAccessToken() // Gets The User Token

            if(!user_token || is_closed_by_app) return

            socket = new WebSocket(getSocketUrl(user_token)) // Sets The Socket

            socket.onopen = () => { reconnect_attempts = 0 }

            socket.onmessage = (message:WebSocketMessageEvent) => {
                try {
                    const event:ChatSocketEvent = JSON.parse(String(message.data)) // Gets The Event
                    if(event.action === "new_message_notification") notifyAboutMessage(event) // Notifies About The Message
                }

                catch { }
            }

            socket.onclose = () => {
                socket = null // Removes The Socket
                if(is_closed_by_app) return

                const delay:number = Math.min(MAX_RECONNECT_DELAY_MS, 1000 * 2 ** reconnect_attempts) // Gets The Delay

                reconnect_attempts += 1 // Increases The Reconnect Attempts
                reconnect_timeout = setTimeout(connect, delay) // Sets The Reconnect Timeout
            }
        }

        connect() // Connects To The Socket

        // Reconnects Right Away When The App Comes Back To The Foreground
        const app_state_subscription:EventSubscription = AppState.addEventListener("change", (state:AppStateStatus) => {
            if(state !== "active" || socket !== null || is_closed_by_app) return

            if(reconnect_timeout) clearTimeout(reconnect_timeout) // Clears The Reconnect Timeout
            reconnect_attempts = 0 // Resets The Reconnect Attempts
            connect() // Connects To The Socket
        })

        return () => {
            is_closed_by_app = true // Sets The Information That The Socket Is Closed By App
            app_state_subscription.remove()
            if(reconnect_timeout) clearTimeout(reconnect_timeout) // Clears The Reconnect Timeout
            cancelLocalNotification(notification_id) // Cancels The Local Notification (No Message Alerts After Logout)
            socket?.close() // Closes The Socket
        }
    }, [user_id])
}