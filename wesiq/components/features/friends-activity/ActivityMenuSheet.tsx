// Shared Activity Options: Allow Comments + Delete For The Author, Profile Link For Everyone Else

import { useState } from "react"
import { StyleSheet } from "react-native"
import { router } from "expo-router"
import { useTranslation } from "react-i18next"
import { Card, Sheet, ToggleRow } from "@/components/ui"
import { spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { emitAppEvent } from "@/lib/events"
import { formatUsername } from "@/lib/format"
import { deleteFriendsActivity, editFriendActivitySetting, FriendsActivitySetting } from "@/lib/api/endpoints/activity"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { MenuRow } from "../posts/PostMenuSheet"

import type { FriendActivity } from "@/types/models"

interface ActivityMenuSheetProps {
    activity:FriendActivity|null, // Null = Closed
    onClose:() => void,
    onActivityChange:(activity:FriendActivity) => void,
    onActivityDeleted:(activity:FriendActivity) => void
}

export default function ActivityMenuSheet({ activity, onClose, onActivityChange, onActivityDeleted }:ActivityMenuSheetProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User
    const [is_busy, setIsBusy] = useState<boolean>(false) // Stores If It Is Busy

    // Keeps The Last Activity While The Sheet Animates Closed, Follows Setting Changes And Resets The View For Another Activity (Adjusted During Render)
    const [shown_activity, setShownActivity] = useState<FriendActivity|null>(activity) // Stores The Shown Activity

    if(activity && activity !== shown_activity) {
        setShownActivity(activity) // Sets The Shown Activity
    }

    if(!shown_activity) return null

    const is_own:boolean = logged_in_user?.id === shown_activity.user.id // Stores The Information If The Activity Belongs To The Logged In User

    // Function For Change A Setting (Optimistic)
    const changeSetting = async (setting:FriendsActivitySetting, value:boolean):Promise<void> => {
        const previous:FriendActivity = shown_activity // Gets The Previous
        onActivityChange({ ...shown_activity, [setting]: value })

        const response = await editFriendActivitySetting(shown_activity.id, setting, value) // Sends The Request

        if(!response.ok) {
            onActivityChange(previous)
            showAlert(t("Chyba"), response.error.message)
        }
    }

    // Function For Delete The Activity
    const remove = async ():Promise<void> => {
        // Checks If It Is Confirmed
        const is_confirmed:boolean = await confirmAction({
            title: t("Odstrániť aktivitu?"),
            message: t("Aktivita sa natrvalo odstráni aj s fotkami, videami a komentármi."),
            confirm_label: t("Odstrániť"),
            is_destructive: true,
        })
        if(!is_confirmed) return

        setIsBusy(true) // Sets The Busy State
        const response = await deleteFriendsActivity(shown_activity.id) // Sends The Request
        setIsBusy(false) // Sets The Busy State

        if(!response.ok) {
            showAlert(t("Chyba"), response.error.message)
            return
        }

        haptics.success()
        onClose()
        onActivityDeleted(shown_activity)
        emitAppEvent("activities_changed")
    }

    return (
        <Sheet
            visible = {activity !== null}
            onClose = {onClose}
            title = {t("Možnosti aktivity")}
            subtitle = {formatUsername(shown_activity.user.username)}
            is_dismissable = {!is_busy}
        >
            {is_own && (
                <Card padding = "xs">
                    <ToggleRow
                        icon = "comment"
                        label = {t("Povoliť komentáre")}
                        value = {shown_activity.allow_comments}
                        onChange = {(value:boolean) => changeSetting("allow_comments", value)}
                    />
                </Card>
            )}

            <Card padding = "xs" style = {styles.card}>
                {!is_own && (
                    <MenuRow
                        icon = "user"
                        label = {t("Zobraziť profil")}
                        onPress = {() => {
                            onClose()
                            router.push({ pathname: "/profile/[username]", params: { username: shown_activity.user.username } })
                        }}
                    />
                )}

                {is_own && (
                    <MenuRow
                        icon = "trash"
                        label = {is_busy ? t("Odstraňuje sa...") : t("Odstrániť aktivitu")}
                        onPress = {remove}
                        is_danger
                        is_disabled = {is_busy}
                    />
                )}
            </Card>
        </Sheet>
    )
}

const styles = StyleSheet.create({
    card: {
        marginTop: spacing.xs,
    },
})
