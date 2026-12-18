import { useCallback, useEffect, useRef, useState } from "react"
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, View } from "react-native"
import { Image } from "expo-image"
import { router } from "expo-router"
import { File as ExpoFile, Paths } from "expo-file-system"
import * as Sharing from "expo-sharing"
import { useTranslation } from "react-i18next"
import { Avatar, EmptyState, ErrorState, IconButton, Screen, Text } from "@/components/ui"
import { colors, layout, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { getChat, getChatRoom, getChatSettings, sendVoiceMessage, toChatPoll, toSharedPost, uploadChatAttachments } from "@/lib/api/endpoints/chat"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { useAuthSheet } from "@/components/features/auth/AuthSheetProvider"
import { useChatSocket } from "./useChatSocket"
import MessageBubble, { getAttachmentUrl } from "./MessageBubble"
import Composer from "./Composer"
import MessageActionsSheet from "./MessageActionsSheet"
import ConversationMenuSheet from "./ConversationMenuSheet"
import GroupAvatar from "./GroupAvatar"
import GroupInfoSheet from "./GroupInfoSheet"
import CreatePollSheet from "./CreatePollSheet"
import PollMessageCard from "./PollMessageCard"
import SystemMessage, { GroupIntro } from "./SystemMessage"
import { toReplyPreview } from "./ReplyQuote"
import ImageViewer from "@/components/pages/chat/ImageViewer"
import { FullscreenVideoPlayer } from "@/components/pages/chat/FullscreenVideoPlayer"

import type { RefObject } from "react"
import type { ListRenderItemInfo } from "react-native"
import type { ChangedRoomResponse, ChatPage, ChatRoomPage, SentVoiceMessage } from "@/lib/api/endpoints/chat"
import type { OutgoingChatAction, SocketStatus } from "./useChatSocket"
import type { PendingAttachment } from "./Composer"
import type { NewPoll } from "./CreatePollSheet"
import type { ApiEnvelope, ApiError, ApiResult } from "@/types/api"
import type { ChatSocketTarget } from "@/lib/chat"
import type { Attachment, ChatMessage, ChatPoll, ChatReceiver, ChatRoom, ChatRoomMember, ChatSocketEvent, MessageReaction, UserSummary } from "@/types/models"
import type { UploadableFile } from "@/lib/api/upload"

interface ConversationState {
    key:string,
    receiver:ChatReceiver|null,
    room:ChatRoom|null,
    room_id:number|null,
    messages:ChatMessage[],
    page:number,
    has_next:boolean,
    error:ApiError|null,
    is_removed:boolean
}

export interface RecordedVoiceMessage {
    file:UploadableFile,
    duration:number,
    waveform:number[]
}

export type ConversationProps = { 
    username:string, 
    room_id?:undefined 
}|{ 
    room_id:number, 
    username?:undefined 
}

const MAX_REACTIONS:number = 3 // Defines The Maximum Reactions

const isSystemMessage = (message:ChatMessage|undefined):boolean => message?.message_type === "system" // Function For Get The Information If A Message Is A System Message

// Function For Get The Information If Two Messages Come From The Same User
const isSameSender = (first:ChatMessage|undefined, second:ChatMessage|undefined):boolean => {
    if(!first || !second || isSystemMessage(first) || isSystemMessage(second)) return false
    return first.is_sender === second.is_sender && (first.sender?.id ?? null) === (second.sender?.id ?? null)
}

// Function For Add A Message Unless It's Already In The List
const prependMessage = (messages:ChatMessage[], message:ChatMessage):ChatMessage[] => {
    return messages.some((one_message:ChatMessage) => one_message.id === message.id) ? messages : [message, ...messages]
}

// Function For Remove The Group Members
const removeMembers = (room:ChatRoom, user_ids:number[]):ChatRoom => {
    const members:ChatRoomMember[] = room.members.filter((one_member:ChatRoomMember) => !user_ids.includes(one_member.id)) // Gets The Members
    return members.length === room.members.length ? room : { ...room, members, members_count: members.length }
}

// Function For Add The Group Members
const addMembers = (room:ChatRoom, users:UserSummary[]):ChatRoom => {
    const known_members:Set<number> = new Set(room.members.map((one_member:ChatRoomMember) => one_member.id)) // Gets The Known Members
    const new_members:ChatRoomMember[] = users.filter((one_user:UserSummary) => !known_members.has(one_user.id)).map((user:UserSummary) => ({ ...user, first_name: null, last_name: null, role: "member" })) // Gets The New Members

    if(new_members.length === 0) return room
    return { ...room, members: [...room.members, ...new_members], members_count: room.members_count + new_members.length }
}

export default function Conversation({ username, room_id }:ConversationProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User
    const auth_sheet = useAuthSheet() // Opens The Login Sheet

    const conversation_key:string = room_id !== undefined ? `room:${room_id}` : `user:${username}` // Gets The Conversation Key

    const [state, setState] = useState<ConversationState|null>(null) // Stores The State
    const [is_loading_more, setIsLoadingMore] = useState<boolean>(false) // Stores The Information If It Is Loading More
    const [background, setBackground] = useState<string|null>(null) // Stores The Background
    const [draft, setDraft] = useState<string>("") // Stores The Draft
    const [attachments, setAttachments] = useState<PendingAttachment[]>([]) // Stores The Attachments
    const [voice_message, setVoiceMessage] = useState<RecordedVoiceMessage|null>(null) // Stores The Voice Message
    const [editing, setEditing] = useState<ChatMessage|null>(null) // Stores The Editing Message
    const [is_sending, setIsSending] = useState<boolean>(false) // Stores The Information If The Message Is Sending
    const [selected, setSelected] = useState<ChatMessage|null>(null) // Stores The Selected Message
    const [is_menu_open, setIsMenuOpen] = useState<boolean>(false) // Stores The Information If The Menu Is Open
    const [is_group_info_open, setIsGroupInfoOpen] = useState<boolean>(false) // Stores The Information If The Group Info Is Open
    const [is_create_poll_sheet_open, setIsCreatePollSheetOpen] = useState<boolean>(false) // Stores The Information If The Create Poll Sheet Is Open
    const [viewed_images, setViewedImages] = useState<{ urls:string[], index:number }|null>(null) // Stores The Viewed Images
    const [viewed_video, setViewedVideo] = useState<string|null>(null) // Stores The Viewed Video
    const [reply_on, setReplyOn] = useState<ChatMessage|null>(null) // Stores The Reply On Message
    const [highlighted_message_id, setHighlightedMessageId] = useState<number|null>(null) // Stores The Highlighted Message ID

    const list_reference:RefObject<FlatList<ChatMessage>|null> = useRef<FlatList<ChatMessage>>(null) // Stores The List Reference (Scrolls To The Original Message Of A Reply)
    const highlight_timeout:RefObject<number|null> = useRef<ReturnType<typeof setTimeout>|null>(null) // Stores The Highlight Timeout Reference (Removes The Highlight)

    // Initializes The Cleanup Of The Highlight Timeout
    useEffect(() => () => {
        if(highlight_timeout.current) clearTimeout(highlight_timeout.current) // Clears The Highlight Timeout
    }, [])

    const current:ConversationState|null = state && state.key === conversation_key ? state : null // Gets The Current Chat
    const receiver:ChatReceiver|null = current?.receiver ?? null // Gets The Receiver
    const room:ChatRoom|null = current?.room ?? null // Gets The Room
    const is_group:boolean = room?.is_group === true // Checks If It Is Group
    const is_loaded:boolean = receiver !== null || room !== null // Checks If It Is Loaded

    // Initializes The Load Of The First Page
    useEffect(() => {
        if(!logged_in_user || (room_id === undefined && !username)) return

        const controller:AbortController = new AbortController() // Gets The Controller

        if(room_id !== undefined) {
            // Sends The Request To The Get Chat Room API
            getChatRoom(room_id, 1, controller.signal).then((response:ApiResult<ChatRoomPage>) => {
                if(controller.signal.aborted) return

                // Sets The State
                setState(response.ok
                    ? { key: conversation_key, receiver: null, room: response.data.room, room_id, messages: response.data.chats, page: 1, has_next: response.data.has_next, error: null, is_removed: false }
                    : { key: conversation_key, receiver: null, room: null, room_id, messages: [], page: 1, has_next: false, error: response.error, is_removed: false })
            })
        }

        else if(username) {
            // Sends The Request To The Get Chat API
            getChat(username, 1, controller.signal).then((response:ApiResult<ChatPage>) => {
                if(controller.signal.aborted) return

                // Sets The State
                setState(response.ok
                    ? { key: conversation_key, receiver: response.data.receiver, room: null, room_id: response.data.room_id ?? null, messages: response.data.chats, page: 1, has_next: response.data.has_next, error: null, is_removed: false }
                    : { key: conversation_key, receiver: null, room: null, room_id: null, messages: [], page: 1, has_next: false, error: response.error, is_removed: false })
            })
        }

        return () => controller.abort()
    }, [conversation_key, username, room_id, logged_in_user])

    // Function For Load The Chat Background (DMs Only)
    const loadBackground = useCallback(async (receiver_id:number):Promise<void> => {
        // Sends The Request To The Get Chat Settings API
        const loaded_chat_settings_response:ApiResult<ApiEnvelope & {
            chat_settings:{
                background_image:string|null
            }|null
        }> = await getChatSettings(receiver_id)

        setBackground(loaded_chat_settings_response.ok ? loaded_chat_settings_response.data.chat_settings?.background_image ?? null : null) // Sets The Background
    }, [])

    const receiver_id:number|null = receiver?.id ?? null // Gets The Receiver ID

    // Initializes The Load Of The Background When The Receiver Is Known
    useEffect(() => {
        if(receiver_id === null) return

        // Sends The Request To The Get Chat Settings API
        getChatSettings(receiver_id).then((response:ApiResult<ApiEnvelope & {
            chat_settings:{
                background_image:string|null
            }|null
        }>) => {
            setBackground(response.ok ? response.data.chat_settings?.background_image ?? null : null) // Sets The Background
        })
    }, [receiver_id])

    const send_reference:RefObject<(payload:OutgoingChatAction) => boolean> = useRef<(payload:OutgoingChatAction) => boolean>(() => false) // Sends Through The Socket From The Event Handler

    // Function For Handle An Event From The Server
    const handleEvent = useCallback((event:ChatSocketEvent):void => {
        // Sets The State
        setState((previous:ConversationState|null) => {
            if(!previous || !logged_in_user) return previous

            // Function For Update The Message
            const updateMessage = (chat_id:number, update:(message:ChatMessage) => ChatMessage):ConversationState => ({
                ...previous,
                messages: previous.messages.map((message:ChatMessage) => message.id === chat_id ? update(message) : message)
            })

            switch(event.action) {
                // New
                case "new": {
                    if(previous.messages.some((one_message:ChatMessage) => one_message.id === event.chat_id)) return previous

                    const is_sender:boolean = event.sender_id === logged_in_user.id // Checks If It Is Sender
                    const member:ChatRoomMember|undefined = previous.room?.members.find((room_member:ChatRoomMember) => room_member.id === event.sender_id) // Gets The Member

                    // Gets The Sender
                    const sender:UserSummary = is_sender ? { 
                        id: logged_in_user.id, 
                        username: logged_in_user.username, 
                        profile_picture_name: logged_in_user.profile_picture_name, 
                        subscription: logged_in_user.subscription 
                    } : {
                        id: event.sender_id,
                        username: event.sender_username ?? member?.username ?? previous.receiver?.username ?? "",
                        profile_picture_name: event.sender_profile_picture_name,
                        subscription: member?.subscription ?? previous.receiver?.subscription ?? null
                    }

                    // Gets The Message
                    const message:ChatMessage = {
                        id: event.chat_id,
                        room_id: event.room_id ?? previous.room_id,
                        message_type: event.message_type ?? "text",
                        sender,
                        content: event.message ?? "",
                        attachments: event.attachments ?? [],
                        post: toSharedPost(event.post),
                        voice_message: event.voice_message,
                        article: event.article,
                        poll: toChatPoll(event.poll),
                        is_read: false,
                        is_edited: false,
                        formatted_time: event.formatted_time ?? "",
                        is_sender,
                        message_reactions: [],
                        is_older_than_15_minutes: false,
                        is_older_than_1_day: false,
                        reply_on: event.reply_on ?? null
                    }

                    return { 
                        ...previous, 
                        messages: [message, ...previous.messages] 
                    }
                }

                // System (Members Added / Removed Or The Photo Changed)
                case "system": {
                    const message_id:number = event.message_id ?? event.chat_id // Gets The Message ID

                    // Gets The Message
                    const message:ChatMessage = {
                        id: message_id,
                        room_id: event.room_id ?? previous.room_id,
                        message_type: "system",
                        sender: { id: event.sender_id, username: "", profile_picture_name: null },
                        content: event.message ?? "",
                        attachments: [],
                        post: null,
                        voice_message: null,
                        article: null,
                        is_read: true,
                        is_edited: false,
                        formatted_time: event.formatted_time ?? "",
                        is_sender: event.sender_id === logged_in_user.id,
                        message_reactions: [],
                        is_older_than_15_minutes: true,
                        is_older_than_1_day: true
                    }

                    const removed_user_ids:number[] = event.removed_user_ids ?? [] // Gets The Removed User IDs
                    let next_room:ChatRoom|null = previous.room ? removeMembers(addMembers(previous.room, event.added_users ?? []), removed_user_ids) : previous.room // Gets The Next Room

                    if(next_room && event.avatar_changed) next_room = { ...next_room, avatar: event.avatar ?? null }

                    return {
                        ...previous,
                        room: next_room,
                        messages: prependMessage(previous.messages, message),
                        is_removed: previous.is_removed || removed_user_ids.includes(logged_in_user.id)
                    }
                }

                // Edit
                case "edit": return {
                    ...previous,

                    messages: previous.messages.map((one_message:ChatMessage) => {
                        if(one_message.id === event.chat_id) return { ...one_message, content: event.message, is_edited: true }
                        if(one_message.reply_on?.id === event.chat_id) return { ...one_message, reply_on: { ...one_message.reply_on, content: event.message } }
                        return one_message
                    })
                }

                // Delete
                case "delete": return {
                    ...previous,

                    messages: previous.messages.filter(
                        (one_message:ChatMessage) => one_message.id !== event.chat_id
                    ).map(
                        (one_message:ChatMessage) => one_message.reply_on?.id === event.chat_id ? { ...one_message, reply_on: null } : one_message
                    )
                }

                // Add Reaction
                case "add_reaction": return updateMessage(event.chat_id, (message) => {
                    const emoji:string = event.emoji ?? "" // Gets The Emoji
                    const reaction_username:string = event.emoji_sender_username ?? "" // Gets The Reaction Username
                    const exists:boolean = message.message_reactions.some((reaction:MessageReaction) => reaction.emoji === emoji && reaction.user.username === reaction_username) // Checks If The Reaction Exists

                    if(exists) return message

                    const next_reaction:MessageReaction[] = [...message.message_reactions, { emoji, user: { username: reaction_username } }] // Gets The Next Reaction

                    return { 
                        ...message, 
                        message_reactions: next_reaction.slice(-MAX_REACTIONS) 
                    }
                })

                // Poll Updated
                case "poll_updated": {
                    const poll:ChatPoll|null = toChatPoll(event.poll) // Gets The Poll
                    if(!poll) return previous
                    return updateMessage(event.chat_id, (message) => ({ ...message, poll }))
                }

                // Remove Reaction
                case "remove_reaction": {
                    return updateMessage(event.chat_id, (message) => ({ ...message, message_reactions: message.message_reactions.filter((one_reaction:MessageReaction) => one_reaction.emoji !== event.emoji) }))
                }

                default: return previous
            }
        })

        if(event.action === "delete") {
            setReplyOn((previous:ChatMessage|null) => previous?.id === event.chat_id ? null : previous) // Stops Replying To A Deleted Message
        }

        if((event.action === "new" || event.action === "system") && logged_in_user && event.sender_id !== logged_in_user.id) {
            send_reference.current({ action: "mark_as_read" })
        }
    }, [logged_in_user])

    const socket_target:ChatSocketTarget|null = current?.room_id ? { room_id: current.room_id } : username ? { username } : null // Gets The Socket Target
    const is_removed:boolean = current?.is_removed === true // Checks If It Is Removed

    // Gets The Socket
    const socket:{
        status:SocketStatus,
        send:(payload:OutgoingChatAction) => boolean
    } = useChatSocket(socket_target, logged_in_user !== null && is_loaded && !is_removed, handleEvent)

    // Initializes The Update Of The Send Reference
    useEffect(() => {
        send_reference.current = socket.send
    }, [socket.send])

    // Function For Send The Message
    const send = async ():Promise<void> => {
        const text:string = draft.trim() // Gets The Text
        const reply_on_id:number|undefined = reply_on?.id // Gets The Reply On ID Message

        if(editing) {
            if(!text) return

            if(socket.send({ action: "edit", chat_id: editing.id, message: text })) {
                setEditing(null) // Sets The Editing Message
                setDraft("") // Sets The Draft
            }

            else showAlert(t("Chyba"), t("Spojenie sa neočakávane prerušilo.")) // Shows The Alert

            return
        }

        if(attachments.length > 0) {
            setIsSending(true) // Sets The Information That The Message Is Sending
            const response = await uploadChatAttachments(attachments) // Uploads The Files
            setIsSending(false) // Sets The Information That The Message Isn't Sending

            if(!response.ok) {
                haptics.error()
                showAlert(t("Chyba"), response.error.message) // Shows The Alert
                return
            }

            socket.send({ action: "send_attachment", attachment_ids: response.data.sent_attachments.map((attachment) => attachment.attachment_id), message: text || null, reply_on: reply_on_id })
            setAttachments([]) // Sets The Attachments
            setDraft("") // Sets The Draft
            setReplyOn(null) // Sets The Reply On Message
            haptics.light()
            return
        }

        if(voice_message) {
            setIsSending(true) // Sets The Information That The Message Is Sending

            // Sends The Request To The Send Voice Message API
            const sent_voice_message_response:ApiResult<ApiEnvelope & {
                sent_voice_message:SentVoiceMessage
            }> = await sendVoiceMessage({
                file: voice_message.file,
                duration: voice_message.duration,
                waveform: voice_message.waveform
            })

            setIsSending(false) // Sets The Information That The Message Isn't Sending

            if(!sent_voice_message_response.ok) {
                haptics.error()
                showAlert(t("Chyba"), sent_voice_message_response.error.message) // Shows The Alert
                return
            }

            socket.send({
                action: "send_voice_message",
                voice_message_id: sent_voice_message_response.data.sent_voice_message.voice_message_id,
                message: text || null,
                reply_on: reply_on_id
            })

            setVoiceMessage(null) // Sets The Voice Message
            setReplyOn(null) // Sets The Reply On Message
            haptics.light()
            return
        }

        if(!text) return

        if(socket.send({ action: "new", message: text, reply_on: reply_on_id })) {
            setDraft("") // Sets The Draft
            setReplyOn(null) // Sets The Reply On Message
            haptics.light()
        }

        else showAlert(t("Chyba"), t("Spojenie sa neočakávane prerušilo.")) // Shows The Alert
    }

    // Function For React
    const react = (message:ChatMessage, emoji:string):void => {
        const is_mine:boolean = message.message_reactions.some((one_reaction:MessageReaction) => one_reaction.emoji === emoji && one_reaction.user.username === logged_in_user?.username) // Checks If It Is Mine
        socket.send({ action: is_mine ? "remove_reaction" : "add_reaction", chat_id: message.id, emoji })
    }

    // Function For Create A Poll
    const createPoll = (new_poll:NewPoll):boolean => {
        if(!socket.send({ action: "create_poll", question: new_poll.question, options: new_poll.options, allow_multiple: new_poll.allow_multiple })) {
            showAlert(t("Chyba"), t("Spojenie sa neočakávane prerušilo.")) // Shows The Alert
            return false
        }

        return true
    }

    // Function For Vote In A Poll
    const votePoll = (message:ChatMessage, option_id:number):void => {
        if(!socket.send({ action: "vote_poll", chat_id: message.id, option_id })) {
            showAlert(t("Chyba"), t("Spojenie sa neočakávane prerušilo.")) // Shows The Alert
            return
        }
    }

    // Function For Delete A Message
    const deleteMessage = async (message:ChatMessage):Promise<void> => {
        const is_confirmed:boolean = await confirmAction({ title: t("Odstrániť správu?"), message: is_group ? t("Správa sa odstráni pre všetkých.") : t("Správa sa odstráni pre oboch."), confirm_label: t("Odstrániť"), is_destructive: true }) // Checks If The Deletion Is Confirmed
        if(!is_confirmed) return

        socket.send({ action: "delete", chat_id: message.id })
    }

    // Function For Open A File
    const openFile = async (attachment:Attachment):Promise<void> => {
        const url:string|null = getAttachmentUrl(attachment.attachment_url) // Gets The URL

        if(!url) return

        if(Platform.OS === "web") {
            window.open(url, "_blank", "noopener")
            return
        }

        try {
            const file:ExpoFile = await ExpoFile.downloadFileAsync(url, new ExpoFile(Paths.cache, attachment.original_filename)) // Gets The File
            if(await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { dialogTitle: t("Uložiť súbor") })
        }

        catch {
            showAlert(t("Chyba"), t("Pri sťahovaní súboru došlo k chybe.")) // Shows The Alert
        }
    }

    // Function For Start Editing A Message
    const startEditing = (message:ChatMessage):void => {
        setReplyOn(null) // Sets The Reply On Message
        setEditing(message) // Sets The Editing Message
        setDraft(message.content ?? "") // Sets The Draft
    }

    // Function For Reply To A Message
    const replyOnMessage = (message:ChatMessage):void => {
        if(editing) {
            setEditing(null) // Sets The Editing Message
            setDraft("") // Sets The Draft
        }

        setReplyOn(message) // Sets The Reply On Message
    }

    // Function For Jump To The Original Message Of A Reply And Highlight It
    const jumpToMessage = (message_id:number):void => {
        const index:number = messages.findIndex((message:ChatMessage) => message.id === message_id) // Gets The Index

        if(index === -1) {
            haptics.error()
            showAlert(t("Pôvodnú správu sa nepodarilo nájsť."), t("Je staršia ako načítané správy. Posuňte sa vyššie a skúste to znova."))
            return
        }

        list_reference.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true })
        haptics.selection()

        if(highlight_timeout.current) clearTimeout(highlight_timeout.current) // Clears The Highlight Timeout
        setHighlightedMessageId(message_id) // Sets The Highlighted Message ID
        highlight_timeout.current = setTimeout(() => setHighlightedMessageId(null), 1600) // Sets The Highlight Timeout
    }

    // Function For Load More Messages
    const loadMore = async ():Promise<void> => {
        if(!current || !current.has_next || is_loading_more) return

        setIsLoadingMore(true) // Sets The Information That It Is Loading More
        const response = room_id !== undefined ? await getChatRoom(room_id, current.page + 1) : username ? await getChat(username, current.page + 1) : null // Sends The Request
        setIsLoadingMore(false) // Sets The Information That It Isn't Loading More

        if(!response?.ok) return

        // Sets The State
        setState((previous:ConversationState|null) => {
            if(!previous || previous.key !== conversation_key) return previous
            const known_messages:Set<number> = new Set(previous.messages.map((message:ChatMessage) => message.id)) // Gets The Known Messages

            return { 
                ...previous, 

                messages: [
                    ...previous.messages, 
                    ...response.data.chats.filter((message:ChatMessage) => !known_messages.has(message.id))
                ], 

                page: previous.page + 1, 
                has_next: response.data.has_next 
            }
        })
    }

    // Function For Apply A Room Change
    const applyRoomChange = (response:ChangedRoomResponse):void => {
        // Sets The State
        setState((previous:ConversationState|null) => {
            if(!previous || previous.key !== conversation_key) return previous

            return { 
                ...previous, 
                room: response.room, 
                messages: prependMessage(previous.messages, response.system_message) 
            }
        })
    }

    const messages:ChatMessage[] = current?.messages ?? [] // Gets The Messages

    const [active_voice_id, setActiveVoiceId] = useState<number|null>(null) // Stores The Active Voice ID

    // Function For Toggle The Voice Message
    const toggleVoiceMessage = (voice_id:number):void => {
        setActiveVoiceId((previous_id:number|null) => previous_id === voice_id ? null : voice_id) // Sets The Active Voice ID
    }

    // Function For Render The Message
    const renderMessage = ({ item, index }:ListRenderItemInfo<ChatMessage>) => {
        if(isSystemMessage(item)) {
            const is_group_start:boolean = is_group && !!room && index === messages.length - 1 && !current?.has_next // Checks If The Message Is Group Start (The Oldest Message Of A Group Is "Group Created")

            if(is_group_start && room) {
                return (
                    <GroupIntro
                        room = {room}
                        text = {item.content ?? ""}
                        formatted_time = {item.formatted_time}
                    />
                )
            }

            return (
                <SystemMessage text = {item.content ?? ""} formatted_time = {item.formatted_time} />
            )
        }

        const is_grouped_with_previous:boolean = isSameSender(messages[index + 1], item) // Checks If It Is Grouped With Previous
        const poll:ChatPoll|null = item.message_type === "poll" ? item.poll ?? null : null // Gets The Poll

        return (
            <MessageBubble
                message = {item}
                is_grouped_with_previous = {is_grouped_with_previous}
                is_voice_active = {!!item.voice_message && active_voice_id === item.voice_message.id}
                onToggleVoice = {toggleVoiceMessage}
                onLongPress = {setSelected}
                onOpenImages = {(urls:string[], image_index:number) => setViewedImages({ urls, index: image_index })}
                onOpenVideo = {setViewedVideo}
                onOpenFile = {openFile}
                onSwipeEdit = {startEditing}
                onSwipeReply = {replyOnMessage}
                onOpenReply = {jumpToMessage}
                current_user_id = {logged_in_user?.id ?? null}
                is_highlighted = {highlighted_message_id === item.id}
                is_group = {is_group}
                is_sender_name_visible = {!is_grouped_with_previous}
                is_sender_avatar_visible = {!isSameSender(item, messages[index - 1])}
            >
                {!!poll &&
                    <PollMessageCard
                        poll = {poll}
                        current_user_id = {logged_in_user?.id ?? null}
                        onVote = {(option_id:number) => votePoll(item, option_id)}
                        is_disabled = {socket.status !== "open" || is_removed}
                    />
                }
            </MessageBubble>
        )
    }

    const go_back = ():void => router.canGoBack() ? router.back() : router.replace("/chat") // Function For Go Back

    // Gets The Header
    const header = is_group || room_id !== undefined ? (
        <View style = {styles.header}>
            <IconButton
                icon = "chevron-left"
                accessibility_label = {t("Späť")}
                onPress = {go_back}
                variant = "soft"
                size = {38}
            />

            <Pressable
                onPress = {() => room && setIsGroupInfoOpen(true)}
                disabled = {!room || is_removed}
                accessibilityRole = "button"
                accessibilityLabel = {room ? `${room.name ?? t("Skupina")}, ${t("Informácie o skupine")}` : t("Skupina")}
                style = {styles.header_user}
            >
                {!!room &&
                    <GroupAvatar
                        avatar = {room.avatar}
                        name = {room.name}
                        size = {36}
                    />
                }

                <View style = {styles.flex}>
                    <Text variant = "body_strong" numberOfLines = {1}>{room?.name ?? t("Skupina")}</Text>

                    {room && is_removed &&
                        <Text variant = "caption" color = "text_muted">{t("Už nie ste členom")}</Text>
                    }

                    {room && !is_removed && socket.status !== "open" &&
                        <Text variant = "caption" color = "warning">{t("Pripája sa...")}</Text>
                    }

                    {room && !is_removed && socket.status === "open" &&
                        <Text variant = "caption" color = "text_muted">{t("Členovia: {{count}}", { count: room.members_count })}</Text>
                    }
                </View>
            </Pressable>

            {!!room && !is_removed &&
                <IconButton
                    icon = "circle-info"
                    accessibility_label = {t("Informácie o skupine")}
                    onPress = {() => setIsGroupInfoOpen(true)}
                    variant = "soft"
                    size = {38}
                />
            }
        </View>
    ) : (
        <View style = {styles.header}>
            <IconButton
                icon = "chevron-left"
                accessibility_label = {t("Späť")}
                onPress = {go_back}
                variant = "soft"
                size = {38}
            />

            <Pressable
                onPress = {() => receiver && router.push({ pathname: "/profile/[username]", params: { username: receiver.username } })}
                accessibilityRole = "button"
                accessibilityLabel = {receiver ? `${receiver.username}, ${t("Zobraziť profil")}` : username}
                style = {styles.header_user}
            >
                {!!receiver &&
                    <Avatar user = {receiver} size = {36} />
                }

                <View style = {styles.flex}>
                    <Text variant = "body_strong" numberOfLines = {1}>{receiver?.username ?? username}</Text>

                    {socket.status !== "open" && receiver &&
                        <Text variant = "caption" color = "warning">{t("Pripája sa...")}</Text>
                    }

                    {socket.status === "open" && receiver?.is_muted &&
                        <Text variant = "caption" color = "text_muted">{t("Stlmené")}</Text>
                    }
                </View>
            </Pressable>

            {!!receiver &&
                <IconButton
                    icon = "ellipsis"
                    accessibility_label = {t("Možnosti")}
                    onPress = {() => setIsMenuOpen(true)}
                    variant = "soft"
                    size = {38}
                />
            }
        </View>
    )

    if(!logged_in_user) {
        return (
            <Screen header = {header}>
                <EmptyState
                    icon = "comments"
                    title = {t("Prihláste sa")}
                    message = {t("Po prihlásení si môžete písať s ľuďmi, ktorých sledujete.")}
                    action = {{ label: t("Prihlásiť sa"), onPress: () => auth_sheet.open("login_form") }}
                />
            </Screen>
        )
    }

    const is_locked:boolean = receiver !== null && receiver.private_account && !receiver.has_follow && (current?.messages.length ?? 0) === 0 // Checks If The Conversation Is Locked

    return (
        <>
            <Screen
                header = {header}
                is_scrollable = {false}
                is_padded = {false}
                is_keyboard_aware
                has_glow = {!background}
                edges = {["top", "left", "right"]}

                footer = {is_removed ? (
                    <View style = {styles.removed}>
                        <Text
                            variant = "callout"
                            color = "text_secondary"
                            style = {styles.removed_text}
                        >
                            {t("Boli ste odstránení z tejto skupiny. Nové správy už neuvidíte.")}
                        </Text>
                    </View>
                ) : is_loaded && !is_locked ? (
                    <Composer
                        value = {draft}
                        onChange = {setDraft}
                        attachments = {attachments}
                        onAttachmentsChange = {setAttachments}
                        onVoiceMessageUpdate = {setVoiceMessage}
                        voice_message = {voice_message}
                        editing = {editing}

                        onCancelEdit = {() => {
                            setEditing(null) // Sets The Editing Message
                            setDraft("") // Sets The Draft
                        }}

                        reply_on = {reply_on ? toReplyPreview(reply_on) : null}
                        onCancelReply = {() => setReplyOn(null)}
                        onSend = {send}
                        is_sending = {is_sending}
                        is_disabled = {socket.status !== "open"}
                        onOpenPoll = {is_group ? () => setIsCreatePollSheetOpen(true) : undefined}
                    />
                ) : undefined}
            >
                {!!background && !is_group && (
                    <View style = {StyleSheet.absoluteFill} pointerEvents = "none">
                        <Image
                            source = {{ uri: getAttachmentUrl(background) ?? undefined }}
                            style = {StyleSheet.absoluteFill}
                            contentFit = "cover"
                        />

                        <View style = {styles.background_dim} />
                    </View>
                )}

                {!current ? (
                    <ActivityIndicator color = {colors.spinner} style = {styles.loader} />
                ) : current.error ? (
                    <ErrorState error = {current.error} />
                ) : is_locked ? (
                    <EmptyState icon = "lock" title = {t("Účet používateľa je súkromný.")} />
                ) : (
                    <FlatList
                        ref = {list_reference}
                        data = {messages}
                        inverted
                        keyExtractor = {(message:ChatMessage) => String(message.id)}
                        renderItem = {renderMessage}
                        onEndReached = {loadMore}
                        onEndReachedThreshold = {0.3}

                        onScrollToIndexFailed = {(info) => {
                            list_reference.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })
                            setTimeout(() => list_reference.current?.scrollToIndex({ index: info.index, viewPosition: 0.5, animated: true }), 250) // Sets The Timeout
                        }}

                        keyboardShouldPersistTaps = "handled"
                        keyboardDismissMode = "interactive"
                        contentContainerStyle = {styles.list_content}
                        ListFooterComponent = {is_loading_more ? <ActivityIndicator color = {colors.spinner} style = {styles.loader} /> : undefined}

                        ListEmptyComponent = {
                            <View style = {styles.empty}>
                                <EmptyState
                                    icon = "hand"
                                    title = {t("Povedzte ahoj")}
                                    message = {is_group ? t("Toto je začiatok skupinovej konverzácie.") : t("Toto je začiatok vašej konverzácie.")}
                                    is_compact
                                />
                            </View>
                        }
                    />
                )}
            </Screen>

            <MessageActionsSheet
                message = {selected}
                current_username = {logged_in_user.username}
                onClose = {() => setSelected(null)}
                onReact = {react}
                onEdit = {startEditing}
                onReply = {replyOnMessage}
                onDelete = {deleteMessage}
            />

            {!!receiver && (
                <ConversationMenuSheet
                    visible = {is_menu_open}
                    onClose = {() => setIsMenuOpen(false)}
                    receiver = {receiver}
                    onReceiverChange = {(next:ChatReceiver) => setState((previous) => previous ? { ...previous, receiver: next } : previous)}
                    background_image = {background}
                    onBackgroundChanged = {() => loadBackground(receiver.id)}
                />
            )}

            {is_group && !is_removed && (
                <CreatePollSheet
                    visible = {is_create_poll_sheet_open}
                    onClose = {() => setIsCreatePollSheetOpen(false)}
                    onCreate = {createPoll}
                />
            )}

            {is_group && (
                <GroupInfoSheet
                    room = {is_group_info_open && !is_removed ? room : null}
                    onClose = {() => setIsGroupInfoOpen(false)}
                    onRoomChanged = {applyRoomChange}
                />
            )}

            <ImageViewer
                images = {(viewed_images?.urls ?? []).map((uri:string) => ({ uri }))}
                imageIndex = {viewed_images?.index ?? 0}
                visible = {viewed_images !== null}
                onRequestClose = {() => setViewedImages(null)}
            />

            {!!viewed_video &&
                <FullscreenVideoPlayer url = {viewed_video} onClose = {() => setViewedVideo(null)} />
            }
        </>
    )
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
    },

    header: {
        minHeight: layout.header_height,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: layout.screen_padding,
        borderBottomWidth: layout.hairline,
        borderBottomColor: colors.divider,
    },

    header_user: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },

    background_dim: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: "rgba(6, 11, 24, 0.72)",
    },

    list_content: {
        flexGrow: 1,
        paddingHorizontal: layout.screen_padding,
        paddingVertical: spacing.md,
    },

    loader: {
        paddingVertical: spacing.xl,
    },

    removed: {
        paddingHorizontal: layout.screen_padding,
        paddingTop: spacing.md,
        paddingBottom: spacing.xl,
        borderTopWidth: layout.hairline,
        borderTopColor: colors.divider,
        backgroundColor: colors.background_deep,
    },

    removed_text: {
        textAlign: "center",
    },

    empty: {
        flex: 1,
        transform: [{ scaleY: -1 }],
        justifyContent: "center",
    },
})