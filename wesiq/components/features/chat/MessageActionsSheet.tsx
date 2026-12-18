import { Pressable, StyleSheet, View } from "react-native"
import * as Clipboard from "expo-clipboard"
import { useTranslation } from "react-i18next"
import { Card, Divider, Sheet, Text } from "@/components/ui"
import { colors, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { MenuRow } from "@/components/features/posts/PostMenuSheet"

import type { ChatMessage, MessageReaction } from "@/types/models"

export const REACTION_EMOJIS:readonly string[] = ["👍", "👎", "👏", "💪", "😀", "😂", "😍", "🙌", "🙏", "🤝", "🤣", "🤯"] // Defines The Reaction Emojis

export const canEditMessage = (message:ChatMessage):boolean => message.is_sender && !message.is_older_than_15_minutes && !!message.content && message.message_type !== "poll" // Function For Check If A Message Can Be Edited

interface MessageActionsSheetProps {
    message:ChatMessage|null,
    current_username:string|null,
    onClose:() => void,
    onReact:(message:ChatMessage, emoji:string) => void,
    onEdit:(message:ChatMessage) => void,
    onReply:(message:ChatMessage) => void,
    onDelete:(message:ChatMessage) => void
}

export default function MessageActionsSheet({ 
    message, 
    current_username, 
    onClose, 
    onReact, 
    onEdit, 
    onReply,
    onDelete
}:MessageActionsSheetProps) {
    const { t } = useTranslation() // Initializes The Translations

    const can_edit:boolean = message !== null && canEditMessage(message) // Checks If The Message Can Be Edited
    const can_delete:boolean = message !== null && message.is_sender && !message.is_older_than_1_day // Checks If The Message Can Be Deleted

    return (
        <Sheet
            visible = {message !== null}
            onClose = {onClose}
            title = {t("Možnosti správy")}
        >
            {!!message && (
                <>
                    <View
                        style = {styles.reactions}
                        accessibilityRole = "toolbar"
                        accessibilityLabel = {t("Reakcie")}
                    >
                        {REACTION_EMOJIS.map((emoji:string) => {
                            const is_mine:boolean = message.message_reactions.some((one_reaction:MessageReaction) => one_reaction.emoji === emoji && one_reaction.user.username === current_username) // Checks If The Reaction Is Mine

                            return (
                                <Pressable
                                    key = {emoji}

                                    onPress = {() => {
                                        haptics.selection()
                                        onReact(message, emoji)
                                        onClose()
                                    }}

                                    accessibilityRole = "button"
                                    accessibilityState = {{ selected: is_mine }}
                                    accessibilityLabel = {emoji}
                                    style = {({ pressed }) => [styles.reaction, is_mine ? styles.reaction_selected : null, pressed ? styles.reaction_pressed : null]}
                                >
                                    <Text style = {styles.emoji}>{emoji}</Text>
                                </Pressable>
                            )
                        })}
                    </View>

                    <Card padding = "xs">
                        {!!message.content && (
                            <MenuRow
                                icon = "copy"
                                label = {t("Kopírovať text")}

                                onPress = {async () => {
                                    await Clipboard.setStringAsync(message.content ?? "")
                                    haptics.success()
                                    onClose()
                                }}
                            />
                        )}

                        {can_edit && (
                            <>
                                <Divider inset = {spacing.md} />

                                <MenuRow
                                    icon = "pen"
                                    label = {t("Upraviť")}

                                    onPress = {() => {
                                        onEdit(message)
                                        onClose()
                                    }}
                                />
                            </>
                        )}

                        <>
                            <Divider inset = {spacing.md} />

                            <MenuRow
                                icon = "reply"
                                label = {t("Odpovedať")}

                                onPress = {() => {
                                    onReply(message)
                                    onClose()
                                }}
                            />
                        </>

                        {can_delete && (
                            <>
                                <Divider inset = {spacing.md} />

                                <MenuRow
                                    icon = "trash"
                                    label = {t("Odstrániť správu")}

                                    onPress = {() => {
                                        onDelete(message)
                                        onClose()
                                    }}

                                    is_danger
                                />
                            </>
                        )}
                    </Card>

                    {message.is_sender && (message.is_older_than_15_minutes || message.is_older_than_1_day) && (
                        <Text
                            variant = "caption"
                            color = "text_muted"
                            align = "center"
                        >
                            {message.is_older_than_1_day ? t("Správy staršie ako deň už nie je možné upraviť ani odstrániť.") : t("Správu je možné upraviť len do 15 minút.")}
                        </Text>
                    )}
                </>
            )}
        </Sheet>
    )
}

const styles = StyleSheet.create({
    reactions: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: spacing.sm,
    },

    reaction: {
        width: 46,
        height: 46,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface_raised,
        borderRadius: radii.pill,
    },

    reaction_selected: {
        backgroundColor: colors.primary_soft,
        borderWidth: 1,
        borderColor: colors.border_strong,
    },

    reaction_pressed: {
        transform: [{ scale: 0.92 }],
    },

    emoji: {
        fontSize: 22,
        lineHeight: 28,
    },
})