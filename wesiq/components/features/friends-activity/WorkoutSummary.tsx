// Recorded Workout Metrics (Duration, XP, Exercises) Of A Shared Activity

import { StyleSheet, View } from "react-native"
import { useTranslation } from "react-i18next"
import { Icon, Text } from "@/components/ui"
import { colors, radii, spacing } from "@/theme"
import { getMinimalistFormattedTime } from "@/utils/time"

import type { IconName } from "@/components/ui"
import type { ActivitySummaryExercise, FriendActivityWorkout } from "@/types/models"

const MAX_VISIBLE_EXERCISES:number = 4 // Defines How Many Exercises Are Listed Before "+N More"

interface WorkoutSummaryProps {
    workout:FriendActivityWorkout
}

export default function WorkoutSummary({ workout }:WorkoutSummaryProps) {
    const { t } = useTranslation() // Initializes The Translations

    const exercises:ActivitySummaryExercise[] = workout.training_plan_summary ?? [] // Gets The Exercises
    const total_seconds:number = exercises.reduce((sum:number, item:ActivitySummaryExercise) => sum + item.elapsed_time, 0) // Gets The Time Spent On Exercises
    const visible_exercises:ActivitySummaryExercise[] = exercises.slice(0, MAX_VISIBLE_EXERCISES) // Gets The Listed Exercises
    const hidden_count:number = exercises.length - visible_exercises.length // Gets The Amount Of Exercises Behind "+N More"

    return (
        <View style = {styles.container}>
            <View style = {styles.title_row}>
                <View style = {styles.title_icon}>
                    <Icon
                        name = {exercises.length > 0 ? "dumbbell" : "stopwatch"}
                        size = {13}
                        color = "primary"
                    />
                </View>

                <Text
                    variant = "body_strong"
                    numberOfLines = {1}
                    style = {styles.flex}
                >
                    {workout.type || t("Voľný tréning")}
                </Text>
            </View>

            <View style = {styles.stats}>
                <StatTile
                    icon = "stopwatch"
                    value = {getMinimalistFormattedTime(workout.elapsed_time)}
                    label = {t("Čas")}
                />

                <StatTile
                    icon = "bolt"
                    value = {`${workout.gained_xp} XP`}
                    label = {t("Získané XP")}
                />

                {exercises.length > 0 &&
                    <StatTile
                        icon = "dumbbell"
                        value = {String(exercises.length)}
                        label = {t("Cviky")}
                    />
                }
            </View>

            {exercises.length > 0 && (
                <View style = {styles.exercises}>
                    <View
                        style = {styles.bar}
                        accessibilityElementsHidden
                        importantForAccessibility = "no-hide-descendants"
                    >
                        {exercises.map((item:ActivitySummaryExercise, index:number) => (
                            <View
                                key = {`${item.exercise}:${index}`}
                                style = {{ flex: Math.max(item.elapsed_time, 1) / Math.max(total_seconds, 1), backgroundColor: item.color }}
                            />
                        ))}
                    </View>

                    {visible_exercises.map((item:ActivitySummaryExercise, index:number) => (
                        <View key = {`${item.exercise}:${index}`} style = {styles.exercise_row}>
                            <View style = {[styles.swatch, { backgroundColor: item.color }]} />

                            <Text
                                variant = "callout"
                                numberOfLines = {1}
                                style = {styles.flex}
                            >
                                {item.exercise}
                            </Text>

                            <Text
                                variant = "caption"
                                color = "text_secondary"
                                is_tabular
                            >
                                {getMinimalistFormattedTime(item.elapsed_time)}
                            </Text>
                        </View>
                    ))}

                    {hidden_count > 0 &&
                        <Text variant = "caption" color = "text_muted">{t("+{{count}} ďalších", { count: hidden_count })}</Text>
                    }
                </View>
            )}
        </View>
    )
}

// Function For Render One Workout Statistic
function StatTile({ icon, value, label }:{ icon:IconName, value:string, label:string }) {
    return (
        <View
            accessible
            accessibilityLabel = {`${label}: ${value}`}
            style = {styles.stat_tile}
        >
            <Icon
                name = {icon}
                size = {12}
                color = "text_secondary"
            />
            <Text
                variant = "body_strong"
                is_tabular
                numberOfLines = {1}
            >
                {value}
            </Text>
            <Text
                variant = "caption"
                color = "text_secondary"
                numberOfLines = {1}
            >
                {label}
            </Text>
        </View>
    )
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
    },

    container: {
        gap: spacing.md,
        padding: spacing.md,
        backgroundColor: colors.surface_raised,
        borderRadius: radii.md,
    },

    title_row: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },

    title_icon: {
        width: 26,
        height: 26,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.primary_soft,
        borderRadius: radii.pill,
    },

    stats: {
        flexDirection: "row",
        gap: spacing.sm,
    },

    stat_tile: {
        flex: 1,
        gap: 2,
        padding: spacing.sm,
        backgroundColor: colors.surface,
        borderRadius: radii.sm,
    },

    exercises: {
        gap: spacing.xs,
    },

    bar: {
        height: 6,
        flexDirection: "row",
        gap: 2,
        marginBottom: spacing.xs,
        overflow: "hidden",
        borderRadius: radii.pill,
    },

    exercise_row: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },

    swatch: {
        width: 8,
        height: 8,
        borderRadius: radii.pill,
    },
})
