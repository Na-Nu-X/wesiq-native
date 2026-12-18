import { useState } from "react"
import { FlatList, StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { useTranslation } from "react-i18next"
import { Button, Divider, EmptyState, ErrorState, Sheet, UserRow, UserRowSkeleton } from "@/components/ui"
import { spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { useApiQuery } from "@/hooks/useApiQuery"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { getFollowState, getToggledFollowFlags, getUsersWhoLikedActivity, toggleFollow } from "@/lib/api/endpoints/users"
import { formatUsername } from "@/lib/format"

import type { ListRenderItemInfo } from "react-native"
import type { FollowState } from "@/lib/api/endpoints/users"
import type { ApiEnvelope, ApiResult } from "@/types/api"
import type { FriendActivityId, UserListItem } from "@/types/models"
import type { JSX } from "react"

export interface UsersWhoLikedActivityInfo {
    id:FriendActivityId,
    author_username:string
}

interface UsersWhoLikedActivitySheetProps {
    activity:UsersWhoLikedActivityInfo|null,
    onClose:() => void,
    onFollowChange?:(user:UserListItem) => void
}

export default function UsersWhoLikedActivitySheet({ 
    activity, 
    onClose, 
    onFollowChange 
}:UsersWhoLikedActivitySheetProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User

    const [busy_ids, setBusyIds] = useState<ReadonlySet<number>>(new Set()) // Stores The Busy IDs (Users With A Running Request)
    const [shown_activity, setShownActivity] = useState<UsersWhoLikedActivityInfo|null>(activity) // Stores The Shown Activity

    if(activity && activity.id !== shown_activity?.id) {
        setShownActivity(activity) // Sets The Shown Activity
        setBusyIds(new Set()) // Sets The Busy IDs
    }

    // Loads The Users Who Liked The Activity
    const { state, refetch, setData } = useApiQuery(
        `activity_likes:${activity?.id ?? ""}`,

        async (signal:AbortSignal) => {
            // Sends The Request To The Get Users Who Liked Activity API
            const loaded_users_who_liked_activity_response:ApiResult<ApiEnvelope & {
                users:UserListItem[]
            }> = await getUsersWhoLikedActivity(activity?.id ?? "", signal)

            return (
                loaded_users_who_liked_activity_response.ok ? { 
                    ...loaded_users_who_liked_activity_response, 
                    data: loaded_users_who_liked_activity_response.data.users 
                } : loaded_users_who_liked_activity_response
            )
        },

        { is_enabled: activity !== null }
    )

    if(!shown_activity) return null

    const users:UserListItem[] = state.data ?? [] // Gets The Loaded Users

    // Function For Open The Profile
    const openProfile = (username:string):void => {
        onClose() // Closes The Sheet
        router.push({ pathname: "/profile/[username]", params: { username } }) // Redirects To The Profile Page
    }

    // Function For Handle Toggle Follow
    const handleToggleFollow = async (user:UserListItem):Promise<void> => {
        if(busy_ids.has(user.id)) return

        const state_before:FollowState = getFollowState(user) // Gets The Current State

        if(state_before === "following") {
            // Checks If It Is Confirmed
            const is_confirmed:boolean = await confirmAction({
                title: t("Prestať sledovať {{username}}?", { username: user.username }),
                message: user.private_account ? t("Ak je účet súkromný, budete musieť znova požiadať o sledovanie.") : undefined,
                confirm_label: t("Prestať sledovať"),
                is_destructive: true
            })

            if(!is_confirmed) return
        }

        setBusyIds((previous_ids:ReadonlySet<number>) => new Set(previous_ids).add(user.id)) // Sets The Busy IDs

        const toggle_follow_response:ApiResult<ApiEnvelope> = await toggleFollow(user.id) // Sends The Request To The Toggle Follow API

        setBusyIds((previous:ReadonlySet<number>) => {
            const next:Set<number> = new Set(previous) // Gets The Next
            next.delete(user.id)
            return next
        })

        if(!toggle_follow_response.ok) {
            haptics.error() // Plays The Error Haptic Feedback
            showAlert(t("Chyba"), toggle_follow_response.error.message) // Shows The Alert
            return
        }

        haptics.success() // Plays The Success Haptic Feedback

        const updated_user:UserListItem = { ...user, ...getToggledFollowFlags(user) } // Gets The Updated User

        setData((previous:UserListItem[]|null) => previous?.map((one_user:UserListItem) => one_user.id === user.id ? updated_user : one_user) ?? previous) // Sets The Data
        onFollowChange?.(updated_user)
    }

    // Function For Render Actions
    const renderActions = (user:UserListItem):JSX.Element|null => {
        if(!logged_in_user || user.id === logged_in_user.id) return null

        const is_busy:boolean = busy_ids.has(user.id) // Stores The Information If A Request Runs
        const follow_state:FollowState = getFollowState(user) // Gets The Follow State

        if(follow_state === "following") {
            return (
                <Button
                    label = {t("Sledujete")}
                    size = "sm"
                    variant = "secondary"
                    icon = "check"
                    onPress = {() => handleToggleFollow(user)}
                    is_loading = {is_busy}
                />
            )
        }

        if(follow_state === "requested") {
            return (
                <Button
                    label = {t("Požiadané")}
                    size = "sm"
                    variant = "secondary"
                    icon = "clock"
                    onPress = {() => handleToggleFollow(user)}
                    is_loading = {is_busy}
                    accessibility_hint = {t("Zrušiť žiadosť")}
                />
            )
        }

        return (
            <Button
                label = {t("Sledovať")}
                size = "sm"
                onPress = {() => handleToggleFollow(user)}
                is_loading = {is_busy}
            />
        )
    }

    // Function For Render Empty
    const renderEmpty = ():JSX.Element => {
        if(state.status === "loading") {
            return (
                <View>{[0, 1, 2].map((index:number) => <UserRowSkeleton key = {index} />)}</View>
            )
        }

        if(state.status === "error") {
            return (
                <ErrorState
                    error = {state.error}
                    onRetry = {refetch}
                    is_compact
                />
            )
        }

        return (
            <EmptyState
                icon = "heart"
                title = {t("Zatiaľ žiadne označenia páči sa mi to")}
                is_compact
            />
        )
    }

    return (
        <Sheet
            visible = {activity !== null}
            onClose = {onClose}
            title = {t("Označenia páči sa mi to")}
            subtitle = {formatUsername(shown_activity.author_username)}
            size = "large"
            is_scrollable = {false}
        >
            <FlatList
                data = {users}
                keyExtractor = {(user:UserListItem) => String(user.id)}
                style = {styles.list}
                contentContainerStyle = {styles.list_content}
                ItemSeparatorComponent = {() => <Divider inset = {56} />}
                ListEmptyComponent = {renderEmpty}
                initialNumToRender = {14}

                renderItem = {({ item }:ListRenderItemInfo<UserListItem>) => (
                    <UserRow
                        user = {item}
                        onPress = {() => openProfile(item.username)}
                        accessibility_hint = {t("Zobraziť užívateľa")}
                        trailing = {renderActions(item)}
                    />
                )}
            />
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
})