import { useState } from "react"
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from "react-native"
import * as ImagePicker from "expo-image-picker"
import { router } from "expo-router"
import { useTranslation } from "react-i18next"
import { Button, Chip, Divider, Icon, IconButton, Sheet, Text, UserRow } from "@/components/ui"
import { colors, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { addChatRoomMembers, changeChatRoomAvatar, removeChatRoomMember } from "@/lib/api/endpoints/chat"
import { formatUsername } from "@/lib/format"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import GroupAvatar from "./GroupAvatar"
import UserPicker from "./UserPicker"

import type { ListRenderItemInfo } from "react-native"
import type { ChangedRoomResponse } from "@/lib/api/endpoints/chat"
import type { PickedUser } from "./UserPicker"
import type { ChatRoom, ChatRoomMember } from "@/types/models"
import type { ApiResult } from "@/types/api"
import type { JSX } from "react"

interface GroupInfoSheetProps {
    room:ChatRoom|null,
    onClose:() => void,
    onRoomChanged:(response:ChangedRoomResponse) => void
}

const AVATAR_SIZE:number = 84 // Defines The Avatar Size

export default function GroupInfoSheet({ room, onClose, onRoomChanged }:GroupInfoSheetProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User

    const [is_adding, setIsAdding] = useState<boolean>(false) // Stores The Information If The Picker Is Shown
    const [selected_users, setSelectedUsers] = useState<PickedUser[]>([]) // Stores The Selected Users
    const [is_submitting, setIsSubmitting] = useState<boolean>(false) // Stores The Information If It Is Submitting
    const [is_avatar_busy, setIsAvatarBusy] = useState<boolean>(false) // Stores The Information If The Avatar Is Busy
    const [removing_user_id, setRemovingUserId] = useState<number|null>(null) // Stores The Removing User ID
    const [shown_room, setShownRoom] = useState<ChatRoom|null>(room) // Stores The Shown Room

    if(room && room !== shown_room) setShownRoom(room) // Sets The Shown Room

    if(!shown_room) return null

    const member_ids:number[] = shown_room.members.map((member:ChatRoomMember) => member.id) // Gets The Member IDs
    const is_admin:boolean = shown_room.my_role === "admin" // Checks If The User Is An Admin

    // Function For Close
    const close = ():void => {
        if(is_submitting) return
        setIsAdding(false) // Sets The Information That The Picker Isn't Shown
        setSelectedUsers([]) // Sets The Selected Users
        onClose()
    }

    // Function For Cancel Adding
    const cancelAdding = ():void => {
        if(is_submitting) return
        setIsAdding(false) // Sets The Information That The Picker Isn't Shown
        setSelectedUsers([]) // Sets The Selected Users
    }

    // Function For Submit The Picked People
    const submit = async ():Promise<void> => {
        if(selected_users.length === 0 || is_submitting) return

        setIsSubmitting(true) // Sets The Information That It Is Submitting
        const added_chat_room_members_response:ApiResult<ChangedRoomResponse> = await addChatRoomMembers(shown_room.id, selected_users.map((one_user:PickedUser) => one_user.id)) // Sends The Request To The Add Chat Room Members API
        setIsSubmitting(false) // Sets The Information That It Isn't Submitting

        if(!added_chat_room_members_response.ok) {
            haptics.error()
            showAlert(t("Chyba"), added_chat_room_members_response.error.message) // Shows The Alert
            return
        }

        haptics.success()
        onRoomChanged(added_chat_room_members_response.data)
        setIsAdding(false) // Sets The Information That The Picker Isn't Shown
        setSelectedUsers([]) // Sets The Selected Users
    }

    // Function For Update The Avatar
    const updateAvatar = async (image:Parameters<typeof changeChatRoomAvatar>[1]):Promise<void> => {
        setIsAvatarBusy(true) // Sets The Information That The Avatar Is Busy
        const changed_chat_room_avatar_response:ApiResult<ChangedRoomResponse> = await changeChatRoomAvatar(shown_room.id, image) // Sends The Request To The Change Chat Room Avatar API
        setIsAvatarBusy(false) // Sets The Information That The Avatar Isn't Busy

        if(!changed_chat_room_avatar_response.ok) {
            haptics.error()
            showAlert(t("Chyba"), changed_chat_room_avatar_response.error.message) // Shows The Alert
            return
        }

        haptics.success()
        onRoomChanged(changed_chat_room_avatar_response.data)
    }

    // Function For Pick The Avatar
    const pickAvatar = async ():Promise<void> => {
        if(is_avatar_busy) return

        const result:ImagePicker.ImagePickerResult = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.85 }) // Gets The Result
        const asset:ImagePicker.ImagePickerAsset|null = result.canceled ? null : result.assets[0] // Gets The Image
        if(!asset) return

        // Updates The Avatar
        await updateAvatar({ 
            uri: asset.uri, 
            name: asset.fileName ?? `group_${Date.now()}.jpg`, 
            mime_type: asset.mimeType ?? "image/jpeg", web_file: asset.file ?? null 
        })
    }

    // Function For Remove The Avatar
    const removeAvatar = async ():Promise<void> => {
        const is_confirmed:boolean = await confirmAction({ title: t("Odstrániť fotku skupiny?"), confirm_label: t("Odstrániť"), is_destructive: true }) // Checks If It Is Confirmed
        if(is_confirmed) await updateAvatar(null) // Updates The Avatar
    }

    // Function For Remove The Member (Admins Only)
    const removeMember = async (member:ChatRoomMember):Promise<void> => {
        // Checks If It Is Confirmed
        const is_confirmed:boolean = await confirmAction({
            title: t("Odstrániť {{username}} zo skupiny?", { username: formatUsername(member.username) }),
            message: t("Prestane dostávať správy z tejto skupiny. Môžete ho neskôr znova pridať."),
            confirm_label: t("Odstrániť"),
            is_destructive: true
        })

        if(!is_confirmed) return

        setRemovingUserId(member.id) // Sets The Removing User ID
        const removed_chat_room_member_response:ApiResult<ChangedRoomResponse> = await removeChatRoomMember(shown_room.id, member.id) // Sends The Request To The Remove Chat Room Member API
        setRemovingUserId(null) // Sets The Removing User ID

        if(!removed_chat_room_member_response.ok) {
            haptics.error()
            showAlert(t("Chyba"), removed_chat_room_member_response.error.message) // Shows The Alert
            return
        }

        haptics.success()
        onRoomChanged(removed_chat_room_member_response.data)
    }

    // Function For Open The Profile
    const openProfile = (username:string):void => {
        close() // Closes
        router.push({ pathname: "/profile/[username]", params: { username } }) // Redirects To The Profile Page
    }

    // Function For Render The Member Actions
    const renderMemberActions = (member:ChatRoomMember) => {
        if(member.role === "admin") {
            return (
                <Chip
                    label = {t("Admin")}
                    icon = "crown"
                    tone = "premium"
                />
            )
        }

        if(!is_admin || member.id === logged_in_user?.id) return undefined

        if(removing_user_id === member.id) {
            return (
                <ActivityIndicator color = {colors.spinner} style = {styles.member_spinner} />
            )
        }

        return (
            <IconButton
                icon = "user-xmark"
                accessibility_label = {t("Odstrániť {{username}} zo skupiny?", { username: formatUsername(member.username) })}
                onPress = {() => removeMember(member)}
                variant = "soft"
                size = {34}
                is_disabled = {removing_user_id !== null}
            />
        )
    }

    // Function For Render The Member
    const renderMember = ({ item }:ListRenderItemInfo<ChatRoomMember>) => (
        <UserRow
            user = {item}
            onPress = {item.id === logged_in_user?.id ? undefined : () => openProfile(item.username)}
            accessibility_hint = {t("Zobraziť užívateľa")}
            subtitle = {item.id === logged_in_user?.id ? t("Vy") : undefined}
            trailing = {renderMemberActions(item)}
        />
    )

    // Gets The Avatar
    const avatar:JSX.Element = (
        <GroupAvatar
            avatar = {shown_room.avatar}
            name = {shown_room.name}
            size = {AVATAR_SIZE}
        />
    )

    return (
        <Sheet
            visible = {room !== null}
            onClose = {close}
            title = {is_adding ? t("Pridať členov") : t("Informácie o skupine")}
            subtitle = {is_adding ? shown_room.name ?? undefined : undefined}
            size = "large"
            is_scrollable = {false}
            is_dismissable = {!is_submitting}

            header_right = {
                is_adding ? <Button
                    label = {t("Späť")}
                    onPress = {cancelAdding}
                    variant = "ghost"
                    size = "sm"
                    is_disabled = {is_submitting}
                /> : undefined
            }

            footer = {is_adding ? (
                <Button
                    label = {selected_users.length > 0 ? t("Pridať ({{count}})", { count: selected_users.length }) : t("Pridať")}
                    onPress = {submit}
                    icon = "user-plus"
                    is_loading = {is_submitting}
                    is_disabled = {selected_users.length === 0}
                    is_full_width
                />
            ) : (
                <Button
                    label = {t("Pridať členov")}
                    onPress = {() => setIsAdding(true)}
                    icon = "user-plus"
                    variant = "secondary"
                    is_full_width
                />
            )}
        >
            {is_adding ? (
                <UserPicker
                    is_active = {room !== null}
                    selected_users = {selected_users}
                    onSelectedUsersChange = {setSelectedUsers}
                    excluded_user_ids = {member_ids}
                />
            ) : (
                <FlatList
                    data = {shown_room.members}
                    keyExtractor = {(member:ChatRoomMember) => String(member.id)}
                    renderItem = {renderMember}
                    style = {styles.list}
                    contentContainerStyle = {styles.list_content}
                    ItemSeparatorComponent = {() => <Divider inset = {56} />}

                    ListHeaderComponent = {
                        <View style = {styles.summary}>
                            {is_admin ? (
                                <Pressable
                                    onPress = {pickAvatar}
                                    disabled = {is_avatar_busy}
                                    accessibilityRole = "button"
                                    accessibilityLabel = {t("Zmeniť fotku skupiny")}
                                    style = {({ pressed }) => [styles.avatar, pressed ? styles.avatar_pressed : null]}
                                >
                                    {avatar}

                                    <View style = {styles.avatar_badge}>
                                        {is_avatar_busy ? <ActivityIndicator size = "small" color = {colors.on_primary} /> : <Icon
                                            name = "camera"
                                            size = {13}
                                            color = "on_primary"
                                        />}
                                    </View>
                                </Pressable>
                            ) : avatar}

                            <Text
                                variant = "title"
                                style = {styles.centered}
                                numberOfLines = {2}
                            >
                                {shown_room.name ?? t("Skupina")}
                            </Text>

                            <Text variant = "callout" color = "text_secondary">{t("Členovia: {{count}}", { count: shown_room.members_count })}</Text>

                            {is_admin && (
                                <View style = {styles.avatar_actions}>
                                    <Button
                                        label = {shown_room.avatar ? t("Zmeniť fotku") : t("Pridať fotku")}
                                        onPress = {pickAvatar}
                                        icon = "image"
                                        variant = "ghost"
                                        size = "sm"
                                        is_disabled = {is_avatar_busy}
                                    />

                                    {!!shown_room.avatar &&
                                        <Button
                                            label = {t("Odstrániť fotku")}
                                            onPress = {removeAvatar}
                                            icon = "trash"
                                            variant = "ghost"
                                            size = "sm"
                                            is_disabled = {is_avatar_busy}
                                        />
                                    }
                                </View>
                            )}
                        </View>
                    }
                />
            )}
        </Sheet>
    )
}

const styles = StyleSheet.create({
    list: {
        flex: 1,
    },

    list_content: {
        flexGrow: 1,
        paddingHorizontal: spacing.xl,
        paddingBottom: spacing.xxxl,
    },

    summary: {
        alignItems: "center",
        gap: spacing.sm,
        paddingTop: spacing.sm,
        paddingBottom: spacing.lg,
    },

    centered: {
        textAlign: "center",
    },

    avatar: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
    },

    avatar_pressed: {
        opacity: 0.8,
    },

    avatar_badge: {
        position: "absolute",
        right: -2,
        bottom: -2,
        width: 30,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.primary_solid,
        borderWidth: 3,
        borderColor: colors.surface_raised,
        borderRadius: 15,
    },

    avatar_actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: spacing.xs,
    },

    member_spinner: {
        width: 34,
    },
})