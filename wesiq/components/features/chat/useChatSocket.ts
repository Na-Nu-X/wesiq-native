import { useCallback, useEffect, useRef, useState } from "react"
import { AppState } from "react-native"
import { getChatSocketKey, getChatSocketUrl } from "@/lib/chat"
import { getAccessToken } from "@/lib/api/session"
import { isRecord } from "@/lib/api/guards"

import type { AppStateStatus, EventSubscription } from "react-native"
import type { ChatSocketTarget } from "@/lib/chat"
import type { ChatSocketEvent } from "@/types/models"
import type { RefObject } from "react"

export type SocketStatus = "connecting"|"open"|"closed"

export type OutgoingChatAction =
    | { action:"new", message:string, reply_on?:number }
    | { action:"edit", chat_id:number, message:string }
    | { action:"delete", chat_id:number }
    | { action:"add_reaction", chat_id:number, emoji:string }
    | { action:"remove_reaction", chat_id:number, emoji:string }
    | { action:"mark_as_read" }
    | { action:"send_attachment", attachment_ids:number[], message:string|null, reply_on?:number }
    | { action:"send_voice_message", voice_message_id:number, message:string|null, reply_on?:number }
    | { action:"create_poll", question:string, options:string[], allow_multiple:boolean }
    | { action:"vote_poll", chat_id:number, option_id:number }

const MAX_RETRY_DELAY_MS:number = 15000 // Defines The Maximum Retry Delay In MS

const isSocketEvent = (value:unknown):value is ChatSocketEvent => isRecord(value) && typeof value.action === "string" // Function For Check If It Is Socket Event

export function useChatSocket(
    target:ChatSocketTarget|null, 
    is_enabled:boolean, 
    onEvent:(event:ChatSocketEvent) => void
) {
    const [status, setStatus] = useState<SocketStatus>("connecting") // Stores The Status
    const socket:RefObject<WebSocket|null> = useRef<WebSocket|null>(null) // Stores The Socket
    const on_event:RefObject<(event:ChatSocketEvent) => void> = useRef(onEvent) // On Event
    const retry_count:RefObject<number> = useRef<number>(0) // Gets The Retry Count
    const target_key:string|null = getChatSocketKey(target) // Gets The Target Key
    const target_reference:RefObject<ChatSocketTarget|null> = useRef<ChatSocketTarget|null>(target) // Stores The Target Reference

    // Initializes The Update Of The Handler Reference
    useEffect(() => {
        on_event.current = onEvent
        target_reference.current = target
    })

    // Initializes The Connection
    useEffect(() => {
        if(!target_key || !is_enabled) return

        let is_disposed:boolean = false // Checks If It Is Disposed
        let retry_timeout:ReturnType<typeof setTimeout>|null = null // Gets The Retry Timeout

        // Function For Connect
        const connect = async ():Promise<void> => {
            const token:string|null = await getAccessToken() // Gets The Token (Refreshed When It's About To Expire)
            const current_target:ChatSocketTarget|null = target_reference.current // Gets The Current Target

            if(!token || !current_target || is_disposed) return

            const web_socket:WebSocket = new WebSocket(getChatSocketUrl(current_target, token)) // Gets The Web Socket

            socket.current = web_socket // Sets The Socket

            // On Open Web Socket Event
            web_socket.onopen = () => {
                retry_count.current = 0 // Resets The Retry Count
                setStatus("open") // Sets The Status

                // Sends The "Mark As Read" Action
                web_socket.send(
                    JSON.stringify({ 
                        action: "mark_as_read" 
                    })
                )
            }

            // On Message Web Socket Event
            web_socket.onmessage = (event:{ data:unknown }) => {
                try {
                    const data:unknown = JSON.parse(String(event.data)) // Gets The Data From The Web Socket
                    if(isSocketEvent(data)) on_event.current(data)
                }

                catch { }
            }

            // On Close Web Socket Event
            web_socket.onclose = () => {
                if(socket.current === web_socket) socket.current = null // Sets The Socket
                if(is_disposed) return

                setStatus("closed") // Sets The Status
                const delay:number = Math.min(MAX_RETRY_DELAY_MS, 1000 * 2 ** retry_count.current) // Gets The Delay (Waits Longer After Each Failure)
                retry_count.current += 1 // Increases The Retry Count
                retry_timeout = setTimeout(connect, delay) // Sets The Retry Timeout
            }

            web_socket.onerror = () => web_socket.close() // On Error Web Socket Event
        }

        connect() // Connects

        // Gets The Subscription
        const subscription:EventSubscription = AppState.addEventListener("change", (state:AppStateStatus) => {
            if(state === "active" && !socket.current) {
                if(retry_timeout) clearTimeout(retry_timeout) // Clears The Retry Timeout
                retry_count.current = 0 // Resets The Retry Count
                connect() // Connects
            }
        })

        return () => {
            is_disposed = true // Sets The Information That It Is Disposed
            if(retry_timeout) clearTimeout(retry_timeout) // Clears The Retry Timeout
            subscription.remove() // Removes The Subscription
            socket.current?.close() // Closes The Socket
            socket.current = null // Sets The Socket
        }
    }, [target_key, is_enabled])

    // Function For Send An Action
    const send = useCallback((payload:OutgoingChatAction):boolean => {
        if(!socket.current || socket.current.readyState !== WebSocket.OPEN) return false
        socket.current.send(JSON.stringify(payload)) // Sends The Data To The Web Socket
        return true
    }, [])

    return { status, send }
}