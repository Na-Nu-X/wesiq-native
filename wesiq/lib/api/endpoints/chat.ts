import { apiPost, apiRequest, apiGet } from "@/lib/api/client"
import { envelopeWith, isArrayOf, isBoolean, isNumber, isRecord, isString } from "@/lib/api/guards"
import { toFormDataFile } from "@/lib/api/upload"

import type { UploadableFile } from "@/lib/api/upload"
import type { ApiEnvelope, ApiResult } from "@/types/api"
import type { ChatListRoom, ChatMessage, ChatPoll, ChatPollOption, ChatReceiver, ChatRoom, SharedPost } from "@/types/models"

// Function For Get The Shared Post Of A Message
export const toSharedPost = (value:unknown):SharedPost|null => {
    return isRecord(value) && isString(value.id) && isRecord(value.user) && isString(value.user.username) ? value as unknown as SharedPost : null
}

// Function For Check If It Is Poll Option
const isPollOption = (value:unknown):value is ChatPollOption => {
    return isRecord(value) && isNumber(value.id) && isString(value.text) && isNumber(value.votes_count) && isArrayOf(value.voter_ids, isNumber)
}

// Function For Get The Poll Of A Message
export const toChatPoll = (value:unknown):ChatPoll|null => {
    return isRecord(value) && isNumber(value.id) && isString(value.question) && isArrayOf(value.options, isPollOption) ? value as unknown as ChatPoll : null
}

// Function For Check If It Is Message
const isMessage = (value:unknown):value is ChatMessage => {
    return isRecord(value) && isNumber(value.id) && (isString(value.content) || value.content === null) && typeof value.is_sender === "boolean" && Array.isArray(value.attachments)
}

export interface ChatPage extends ApiEnvelope {
    receiver:ChatReceiver,
    chats:ChatMessage[],
    has_next:boolean,
    room_id?:number|null
}

// Function For Get The Chat
export const getChat = (username:string, page:number, signal?:AbortSignal):Promise<ApiResult<ChatPage>> => {
    // Sends The Request To The Get Chat API
    return apiGet(`get-chat/${encodeURIComponent(username)}/`, {
        query: { page },
        signal,

        guard: envelopeWith<{ receiver:ChatReceiver, chats:ChatMessage[], has_next:boolean }>({
            receiver: (value:unknown):value is ChatReceiver => isRecord(value) && isNumber(value.id) && isString(value.username),
            chats: (value:unknown):value is ChatMessage[] => isArrayOf(value, isMessage),
            has_next: isBoolean
        })
    })
}

// Function For Check If It Is Chat Room
const isChatRoom = (value:unknown):value is ChatRoom => (
    isRecord(value) && isNumber(value.id) && isBoolean(value.is_group) && isNumber(value.members_count) && isArrayOf(value.members, (member:unknown):member is Record<string, unknown> => isRecord(member) && isNumber(member.id) && isString(member.username))
)

// Function For Check If It Is Chat List Room
export const isChatListRoom = (value:unknown):value is ChatListRoom => (
    isRecord(value) && isNumber(value.room_id) && isBoolean(value.is_group) && isNumber(value.unread_count) && isString(value.updated_at) && (value.user === null || (isRecord(value.user) && isString(value.user.username)))
)

export interface ChatRoomPage extends ApiEnvelope {
    room:ChatRoom,
    chats:ChatMessage[],
    has_next:boolean
}

// Function For Get The Chat Room
export const getChatRoom = (room_id:number, page:number, signal?:AbortSignal):Promise<ApiResult<ChatRoomPage>> => {
    // Sends The Request To The Get Chat Room API
    return apiGet(`get-chat-room/${room_id}/`, {
        query: { page },
        signal,

        guard: envelopeWith<{ room:ChatRoom, chats:ChatMessage[], has_next:boolean }>({
            room: isChatRoom,
            chats: (value:unknown):value is ChatMessage[] => isArrayOf(value, isMessage),
            has_next: isBoolean
        })
    })
}

export interface ChangedRoomResponse extends ApiEnvelope {
    room:ChatRoom,
    system_message:ChatMessage
}

const changedRoomGuard = envelopeWith<{ room:ChatRoom, system_message:ChatMessage }>({ room: isChatRoom, system_message: isMessage }) // Gets The Changed Room Guard

// Function For Create A Group Chat
export const createGroupChat = (name:string, member_ids:number[]):Promise<ApiResult<ChangedRoomResponse>> => {
    return apiPost("create-group-chat/", { name, member_ids }, { guard: changedRoomGuard }) // Sends The Request To The Create Group Chat API
}

// Function For Add People To A Group Chat (Any Member Can Add)
export const addChatRoomMembers = (room_id:number, user_ids:number[]):Promise<ApiResult<ChangedRoomResponse>> => {
    return apiPost("add-chat-room-members/", { room_id, user_ids }, { guard: changedRoomGuard }) // Sends The Request To The Add Chat Room Members API
}

// Function For Remove A Member From A Group Chat (Admins Only)
export const removeChatRoomMember = (room_id:number, user_id:number):Promise<ApiResult<ChangedRoomResponse>> => {
    return apiPost("remove-chat-room-member/", { room_id, user_id }, { guard: changedRoomGuard }) // Sends The Request To The Remove Chat Room Member API
}

// Function For Change The Chat Room Avatar
export const changeChatRoomAvatar = async (room_id:number, image:UploadableFile|null):Promise<ApiResult<ChangedRoomResponse>> => {
    const form_data:FormData = new FormData() // Gets The Form Data

    form_data.append("room_id", String(room_id)) // Appends The Room ID To The Form Data
    if(image) form_data.append("avatar", await toFormDataFile(image) as Blob) // Appends The Avatar To The Form Data
    else form_data.append("remove", "true") // Appends The Remove To The Form Data

    // Sends The Request To The Change Chat Room Avatar API
    return apiRequest("change-chat-room-avatar/", { 
        method: "POST", 
        form_data, 
        timeout_ms: 60000, 
        guard: changedRoomGuard 
    })
}

// Function For Get The Chat Settings
export const getChatSettings = (receiver_id:number):Promise<ApiResult<ApiEnvelope & { chat_settings:{ background_image:string|null }|null }>> => {
    return apiPost("get-chat-settings/", { receiver_id }) // Sends The Request To The Get Chat Settings API
}

// Function For Change The Chat Background
export const changeChatBackground = async (receiver_id:number, image:UploadableFile):Promise<ApiResult<ApiEnvelope>> => {
    const form_data:FormData = new FormData() // Gets The Form Data

    form_data.append("receiver_id", String(receiver_id)) // Appends The Receiver ID To The Form Data
    form_data.append("selected_chat_background_image", await toFormDataFile(image) as Blob) // Appends The Selected Chat Background Image To The Form Data

    // Sends The Request To The Change Chat Background Image API
    return apiRequest("change-chat-background-image/", { 
        method: "POST", 
        form_data 
    })
}

// Function For Delete The Chat Background
export const deleteChatBackground = (receiver_id:number, background_image:string):Promise<ApiResult<ApiEnvelope>> => (
    // Sends The Request To The Delete Chat Background Image API
    apiPost("delete-chat-background-image/", { 
        receiver_id, 
        background_image 
    })
)

// Function For Toggle Mute User
export const toggleMuteUser = (receiver_id:number):Promise<ApiResult<ApiEnvelope>> => (
    apiPost("toggle-mute-user/", { receiver_id }) // Sends The Request To The Toggle Mute User API
)

export interface SentAttachment {
    attachment_id:number,
    attachment_url:string,
    attachment_thumbnail:string|null,
    attachment_type:string
}

// Function For Upload The Chat Attachments
export const uploadChatAttachments = async (files:UploadableFile[]):Promise<ApiResult<ApiEnvelope & { sent_attachments:SentAttachment[] }>> => {
    const form_data:FormData = new FormData() // Gets The Form Data

    for(const file of files) form_data.append("selected_files", await toFormDataFile(file) as Blob) // Appends The Selected Files To The Form Data

    // Sends The Request To The Send Chat Attachment API
    return apiRequest("send-chat-attachment/", {
        method: "POST",
        form_data,
        timeout_ms: 120000,
        guard: envelopeWith({ sent_attachments: (value:unknown):value is SentAttachment[] => isArrayOf(value, (item:unknown):item is SentAttachment => isRecord(item) && isNumber(item.attachment_id)) })
    })
}

export interface SentVoiceMessage {
    voice_message_id:number,
    voice_message_url:string,
    duration:number,
    waveform:number[]
}

export interface SendVoiceMessagePayload {
    file:UploadableFile,
    duration:number,
    waveform:number[]
}

// Function For Send The Voice Message
export const sendVoiceMessage = async ({ file, duration, waveform }:SendVoiceMessagePayload):Promise<ApiResult<ApiEnvelope & { sent_voice_message:SentVoiceMessage }>> => {
    const form_data:FormData = new FormData() // Creates The Form Data

    form_data.append("voice_message_file", await toFormDataFile(file) as Blob) // Appends The Voice Message File To The Form Data
    form_data.append("voice_message_duration", String(Math.round(duration))) // Appends The Voice Message Duration To The Form Data
    form_data.append("voice_message_waveform", JSON.stringify(waveform)) // Appends The Voice Message Waveform To The Form Data

    // Sends The Request To The Send Voice Message API
    return apiRequest("send-voice-message/", {
        method: "POST",
        form_data,
        timeout_ms: 15000,

        guard: envelopeWith({
            sent_voice_message:(value:unknown):value is SentVoiceMessage =>
                isRecord(value) &&
                isNumber(value.voice_message_id) &&
                typeof value.voice_message_url === "string" &&
                isNumber(value.duration) &&
                Array.isArray(value.waveform)
        })
    })
}