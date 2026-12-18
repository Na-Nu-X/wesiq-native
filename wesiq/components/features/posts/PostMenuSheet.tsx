import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { router } from "expo-router"
import * as Clipboard from "expo-clipboard"
import { useTranslation } from "react-i18next"
import { Card, Divider, Icon, Sheet, Text, ToggleRow } from "@/components/ui"
import { colors, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { emitAppEvent } from "@/lib/events"
import { deletePost, editPostSetting, REPORT_REASONS, reportPost } from "@/lib/api/endpoints/posts"
import { getPostLink } from "./SharePostSheet"
import { formatDuration, formatUsername } from "@/lib/format"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"

import type { ApiResult, PostSetting, ReportReason } from "@/lib/api/endpoints/posts"
import type { IconName } from "@/components/ui"
import type { Post, PostMedia } from "@/types/models"
import type { ApiEnvelope } from "@/types/api"

interface PostMenuSheetProps {
    post:Post|null,
    onClose:() => void,
    onPostChange:(post:Post) => void,
    onPostDeleted:(post:Post) => void
}

interface StatTileProps {
    icon:IconName, 
    value:string, 
    label:string
}

// Function For Get The Label Of A Report Reason
export const useReportReasonLabels = () => {
    const { t } = useTranslation() // Initializes The Translations

    return (reason:ReportReason):string => ({
        spam: t("Spam"),
        harassment: t("Obťažovanie"),
        hate_speech: t("Nenávistné prejavy"),
        misinformation: t("Dezinformácie"),
        explicit_content: t("Nevhodný obsah"),
        other: t("Iné")
    })[reason]
}

export default function PostMenuSheet({ 
    post, 
    onClose, 
    onPostChange, 
    onPostDeleted 
}:PostMenuSheetProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User

    const getReasonLabel = useReportReasonLabels() // Gets The Reason Labels
    const [view, setView] = useState<"main"|"report">("main") // Stores The Menu View
    const [is_busy, setIsBusy] = useState<boolean>(false) // Stores The Information If It Is Busy
    const [shown_post, setShownPost] = useState<Post|null>(post) // Stores The Shown Post

    if(post && post !== shown_post) {
        if(post.id !== shown_post?.id) setView("main") // Sets The View
        setShownPost(post) // Sets The Shown Post
    }

    if(!shown_post) return null

    const is_own:boolean = logged_in_user?.id === shown_post.user.id // Stores The Information If The Post Belongs To The Logged In User

    // Function For Change A Setting
    const changeSetting = async (setting:PostSetting, value:boolean):Promise<void> => {
        const previous:Post = shown_post // Gets The Previous

        onPostChange({ 
            ...shown_post, 
            [setting]: value 
        })

        const edited_post_settings_response:ApiResult<ApiEnvelope> = await editPostSetting(shown_post.id, setting, value) // Sends The Request To The Edit Post Settings API

        if(!edited_post_settings_response.ok) {
            onPostChange(previous)
            showAlert(t("Chyba"), edited_post_settings_response.error.message) // Shows The Alert
        }
    }

    // Function For Remove The Post
    const remove = async ():Promise<void> => {
        // Checks If It Is Confirmed
        const is_confirmed:boolean = await confirmAction({ 
            title: t("Odstrániť príspevok?"), 
            message: t("Príspevok sa natrvalo odstráni aj s komentármi."), 
            confirm_label: t("Odstrániť"), 
            is_destructive: true 
        }) 

        if(!is_confirmed) return

        setIsBusy(true) // Sets The Information That It Is Busy
        const delete_post_response:ApiResult<ApiEnvelope> = await deletePost(shown_post.id) // Sends The Request To The Delete Post API
        setIsBusy(false) // Sets The Information That It Isn't Busy

        if(!delete_post_response.ok) {
            showAlert(t("Chyba"), delete_post_response.error.message) // Shows The Alert
            return
        }

        haptics.success()
        onClose()
        onPostDeleted(shown_post)
        emitAppEvent("posts_changed")
    }

    // Function For Report The Post
    const report = async (reason:ReportReason):Promise<void> => {
        setIsBusy(true) // Sets The Information That It Is Busy
        const report_post_response:ApiResult<ApiEnvelope> = await reportPost(shown_post.id, reason) // Sends The Request To The Report Post API
        setIsBusy(false) // Sets The Information That It Isn't Busy

        if(!report_post_response.ok) {
            showAlert(t("Chyba"), report_post_response.error.message) // Shows The Alert
            return
        }

        haptics.success()
        onClose()
        showAlert(t("Ďakujeme za nahlásenie"), t("Príspevok skontrolujeme. Nahlasovateľ zostáva anonymný.")) // Shows The Alert
    }

    // Function For Copy The Link
    const copyLink = async ():Promise<void> => {
        await Clipboard.setStringAsync(getPostLink(shown_post.id))
        haptics.success()
        onClose()
    }

    return (
        <Sheet
            visible = {post !== null}

            onClose = {() => {
                if(view === "report") setView("main")
                else onClose()
            }}

            title = {view === "report" ? t("Nahlásiť príspevok") : t("Možnosti príspevku")}
            subtitle = {view === "report" ? t("Prečo tento príspevok nahlasujete?") : formatUsername(shown_post.user.username)}
            is_dismissable = {!is_busy}
        >
            {view === "report" ? (
                <Card padding = "xs">
                    {REPORT_REASONS.map((reason:ReportReason, index:number) => (
                        <View key = {reason}>
                            {index > 0 &&
                                <Divider inset = {spacing.md} />
                            }

                            <MenuRow
                                icon = "flag"
                                label = {getReasonLabel(reason)}
                                onPress = {() => report(reason)}
                                is_disabled = {is_busy}
                            />
                        </View>
                    ))}
                </Card>
            ) : (
                <>
                    {is_own && shown_post.media.some((one_media:PostMedia) => one_media.is_video) && (
                        <Card padding = "md" style = {styles.stats}>
                            <Text variant = "overline" color = "text_muted">{t("Štatistiky videa")}</Text>

                            {shown_post.media.filter((one_media:PostMedia) => one_media.is_video).map((one_media:PostMedia, index:number, videos) => (
                                <View key = {one_media.id} style = {styles.stat_group}>
                                    {videos.length > 1 &&
                                        <Text variant = "caption" color = "text_secondary">{t("Video {{position}}", { position: index + 1 })}</Text>
                                    }

                                    <View style = {styles.stat_tiles}>
                                        <StatTile
                                            icon = "eye"
                                            value = {String(one_media.video_views ?? 0)}
                                            label = {t("Zobrazenia")}
                                        />

                                        <StatTile
                                            icon = "clock"
                                            value = {formatDuration(one_media.average_watch_time ?? 0)}
                                            label = {t("Priemerný čas pozerania")}
                                        />
                                    </View>
                                </View>
                            ))}
                        </Card>
                    )}

                    {is_own && (
                        <Card padding = "xs">
                            <ToggleRow
                                icon = "earth-europe"
                                label = {t("Viditeľné pre všetkých")}
                                description = {shown_post.public_visibility ? undefined : t("Vidia ho len vaši sledovatelia.")}
                                value = {shown_post.public_visibility}
                                onChange = {(value:boolean) => changeSetting("public_visibility", value)}
                            />

                            <ToggleRow
                                icon = "comment"
                                label = {t("Povoliť komentáre")}
                                value = {shown_post.allow_comments}
                                onChange = {(value:boolean) => changeSetting("allow_comments", value)}
                            />

                            <ToggleRow
                                icon = "heart"
                                label = {t("Skryť počet označení páči sa mi to")}
                                value = {shown_post.hide_likes}
                                onChange = {(value:boolean) => changeSetting("hide_likes", value)}
                            />
                        </Card>
                    )}

                    <Card padding = "xs">
                        <MenuRow
                            icon = "link"
                            label = {t("Kopírovať odkaz")}
                            onPress = {copyLink}
                        />

                        {!is_own && (
                            <>
                                <Divider inset = {spacing.md} />

                                <MenuRow
                                    icon = "user"
                                    label = {t("Zobraziť profil")}

                                    onPress = {() => {
                                        onClose()
                                        router.push({ pathname: "/profile/[username]", params: { username: shown_post.user.username } })
                                    }}
                                />
                            </>
                        )}

                        {!is_own && logged_in_user && (
                            <>
                                <Divider inset = {spacing.md} />

                                <MenuRow
                                    icon = "flag"
                                    label = {t("Nahlásiť")}
                                    onPress = {() => setView("report")}
                                    is_danger
                                />
                            </>
                        )}

                        {is_own && (
                            <>
                                <Divider inset = {spacing.md} />

                                <MenuRow
                                    icon = "trash"
                                    label = {is_busy ? t("Odstraňuje sa...") : t("Odstrániť príspevok")}
                                    onPress = {remove}
                                    is_danger
                                    is_disabled = {is_busy}
                                />
                            </>
                        )}
                    </Card>
                </>
            )}
        </Sheet>
    )
}

// Function For Render The Statistic Title
function StatTile({ icon, value, label }:StatTileProps) {
    return (
        <View
            accessible
            accessibilityLabel = {`${label}: ${value}`}
            style = {styles.stat_tile}
        >
            <Icon
                name = {icon}
                size = {14}
                color = "primary"
            />

            <Text
                variant = "heading"
                is_tabular
                numberOfLines = {1}
            >
                {value}
            </Text>

            <Text
                variant = "caption"
                color = "text_secondary"
                numberOfLines = {2}
            >
                {label}
            </Text>
        </View>
    )
}

// Function For Render The Menu Row
export function MenuRow({ 
    icon, 
    label, 
    value, 
    onPress, 
    is_danger = false, 
    is_disabled = false 
}:{ 
    icon:IconName, 
    label:string, 
    value?:string, 
    onPress:() => void, 
    is_danger?:boolean, 
    is_disabled?:boolean 
}) {
    return (
        <Pressable
            onPress = {onPress}
            disabled = {is_disabled}
            accessibilityRole = "button"
            accessibilityLabel = {value ? `${label}, ${value}` : undefined}
            style = {({ pressed }) => [styles.row, pressed ? styles.row_pressed : null, is_disabled ? styles.disabled : null]}
        >
            <Icon
                name = {icon}
                size = {15}
                color = {is_danger ? "danger" : "text_secondary"}
            />

            <Text
                variant = "body_strong"
                color = {is_danger ? "danger" : "text"}
                style = {styles.flex}
            >
                {label}
            </Text>

            {!!value &&
                <Text
                    variant = "callout"
                    color = "text_secondary"
                    is_tabular
                >
                    {value}
                </Text>
            }

            <Icon
                name = "chevron-right"
                size = {12}
                color = "text_muted"
            />
        </Pressable>
    )
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
    },

    row: {
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        borderRadius: radii.md,
    },

    row_pressed: {
        backgroundColor: colors.surface_pressed,
    },

    disabled: {
        opacity: 0.5,
    },

    stats: {
        gap: spacing.md,
    },

    stat_group: {
        gap: spacing.xs,
    },

    stat_tiles: {
        flexDirection: "row",
        gap: spacing.sm,
    },

    stat_tile: {
        flex: 1,
        gap: spacing.xxs,
        padding: spacing.md,
        backgroundColor: colors.surface_raised,
        borderRadius: radii.md,
    },
})