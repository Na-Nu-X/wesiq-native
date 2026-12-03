// Group Chat Poll Inside A Message: The Question, Tappable Answers With Live Vote Bars, And Who Voted

import { Pressable, StyleSheet, View } from "react-native"
import { useTranslation } from "react-i18next"
import { Icon, Text } from "@/components/ui"
import { colors, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"

import type { IconName } from "@/components/ui"
import type { ChatPoll, ChatPollOption } from "@/types/models"

interface PollMessageCardProps {
    poll:ChatPoll,
    current_user_id:number|null,
    onVote:(option_id:number) => void, // Tapping The Own Vote Again Takes It Back
    is_disabled?:boolean // Not Connected (The Vote Couldn't Be Sent)
}

// Function For Get The Share Of Voters Who Picked An Option (0 - 100)
const getPercentage = (votes_count:number, total_voters:number):number => total_voters > 0 ? Math.round(votes_count / total_voters * 100) : 0

// Function For Get The Icon Of An Option (Round For A Single Choice, Square For Multiple Choice)
const getOptionIcon = (is_voted:boolean, allow_multiple:boolean):IconName => {
    if(allow_multiple) return is_voted ? "square-check" : "square"
    return is_voted ? "circle-check" : "circle"
}

export default function PollMessageCard({ poll, current_user_id, onVote, is_disabled = false }:PollMessageCardProps) {
    const { t } = useTranslation() // Initializes The Translations

    const has_voted:boolean = current_user_id !== null && poll.options.some((option:ChatPollOption) => option.voter_ids.includes(current_user_id)) // Checks If The Logged In User Voted
    const is_voting_disabled:boolean = poll.is_closed || is_disabled || current_user_id === null // Checks If Voting Is Disabled

    // Function For Vote For An Option
    const vote = (option_id:number):void => {
        if(is_voting_disabled) return

        haptics.selection()
        onVote(option_id)
    }

    return (
        <View style = {styles.card}>
            <View style = {styles.header}>
                <Icon
                    name = "square-poll-vertical"
                    size = {11}
                    color = "primary_text"
                />
                <Text variant = "overline" color = "primary_text">{t("Anketa")}</Text>
                <Text variant = "caption" color = "text_muted">{poll.allow_multiple ? t("Viac odpovedí") : t("Jedna odpoveď")}</Text>
            </View>

            <Text variant = "subheading" selectable>{poll.question}</Text>

            <View style = {styles.options}>
                {poll.options.map((option:ChatPollOption) => {
                    const is_voted:boolean = current_user_id !== null && option.voter_ids.includes(current_user_id) // Checks If The Logged In User Voted For It
                    const percentage:number = getPercentage(option.votes_count, poll.total_voters) // Gets The Percentage

                    return (
                        <Pressable
                            key = {option.id}
                            onPress = {() => vote(option.id)}
                            disabled = {is_voting_disabled}
                            accessibilityRole = {poll.allow_multiple ? "checkbox" : "radio"}
                            accessibilityState = {{ checked: is_voted, disabled: is_voting_disabled }}
                            accessibilityLabel = {`${option.text}, ${percentage} %, ${t("Hlasy: {{count}}", { count: option.votes_count })}`}
                            style = {({ pressed }) => [styles.option, is_voted ? styles.option_voted : null, pressed ? styles.option_pressed : null]}
                        >
                            <View style = {[styles.bar, is_voted ? styles.bar_voted : null, { width: `${percentage}%` }]} />

                            <Icon
                                name = {getOptionIcon(is_voted, poll.allow_multiple)}
                                size = {15}
                                color = {is_voted ? "primary" : "text_muted"}
                                is_solid = {is_voted}
                            />

                            <Text
                                variant = "callout"
                                numberOfLines = {3}
                                style = {styles.option_text}
                            >
                                {option.text}
                            </Text>

                            {(has_voted || poll.is_closed) &&
                                <Text
                                    variant = "caption"
                                    color = {is_voted ? "primary_text" : "text_secondary"}
                                    is_tabular
                                >
                                    {`${percentage} %`}
                                </Text>
                            }
                        </Pressable>
                    )
                })}
            </View>

            <View style = {styles.footer}>
                <Text
                    variant = "caption"
                    color = "text_muted"
                    is_tabular
                >
                    {t("Hlasujúci: {{count}}", { count: poll.total_voters })}
                </Text>

                {poll.is_closed &&
                    <View style = {styles.closed}>
                        <Icon
                            name = "lock"
                            size = {10}
                            color = "text_muted"
                        />
                        <Text variant = "caption" color = "text_muted">{t("Anketa je uzavretá")}</Text>
                    </View>
                }
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    card: {
        width: 260,
        gap: spacing.sm,
        padding: spacing.md,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.md,
        marginHorizontal: -spacing.xs,
    },

    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
    },

    options: {
        gap: spacing.xs,
    },

    option: {
        minHeight: 44, // Touch Target
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        overflow: "hidden",
        backgroundColor: colors.surface_raised,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.sm,
    },

    option_voted: {
        borderColor: colors.border_strong,
    },

    option_pressed: {
        backgroundColor: colors.surface_pressed,
    },

    bar: {
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        backgroundColor: colors.surface_pressed,
    },

    bar_voted: {
        backgroundColor: colors.primary_soft,
    },

    option_text: {
        flex: 1,
    },

    footer: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.sm,
    },

    closed: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
    },
})
