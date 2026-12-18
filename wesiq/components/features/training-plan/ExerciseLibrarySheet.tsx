import { useMemo, useState } from "react"
import { FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native"
import { Image } from "expo-image"
import { useTranslation } from "react-i18next"
import { Button, Chip, Divider, EmptyState, ErrorState, Icon, Sheet, Skeleton, Text, TextField } from "@/components/ui"
import { colors, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { getExerciseImageUrl } from "@/lib/media"
import { useApiQuery } from "@/hooks/useApiQuery"
import { getExerciseLibrary } from "@/lib/api/endpoints/trainingPlans"
import { formatUnitLabels } from "./ExerciseCard"

import type { ListRenderItemInfo } from "react-native"
import type { Exercise, ExerciseUnit } from "@/types/models"
import type { JSX } from "react"

interface ExerciseLibrarySheetProps {
    visible:boolean,
    onClose:() => void,
    onAddExercise:(exercise:Exercise) => void,
    onAddCustom:() => void,
    onAddWarmUp:(() => void)|null,
    added_counts:ReadonlyMap<number, number>,
    can_add:boolean
}

export default function ExerciseLibrarySheet({ 
    visible, 
    onClose, 
    onAddExercise, 
    onAddCustom, 
    onAddWarmUp, 
    added_counts, 
    can_add 
}:ExerciseLibrarySheetProps) {
    const { t } = useTranslation() // Initializes The Translations

    // Gets The Unit Labels
    const unit_labels:{
        short:(unit:ExerciseUnit) => string,
        name:(unit:ExerciseUnit) => string,
        format:(value:number, unit:ExerciseUnit) => string
    } = formatUnitLabels() 

    const [query, setQuery] = useState<string>("") // Stores The Search Query
    const [category, setCategory] = useState<string|null>(null) // Stores The Category Filter
    const [added_in_session, setAddedInSession] = useState<number>(0) // Stores The Added In Session (Counts Exercises Added Since Opening)
    const [was_visible, setWasVisible] = useState<boolean>(visible) // Stores The Information If It Was Visible

    if(visible !== was_visible) {
        setWasVisible(visible) // Sets The Information That It Was Visible
        if(visible) setAddedInSession(0) // Sets The Added In Session
    }

    const { state, refetch } = useApiQuery("exercise_library", (signal:AbortSignal) => getExerciseLibrary(signal), { is_enabled: visible }) // Gets The State And Refetch
    const exercises:Exercise[] = useMemo(() => state.data?.exercises ?? [], [state.data]) // Gets The Exercises

    const categories:string[] = useMemo(() => [...new Set(exercises.flatMap((one_exercise:Exercise) => one_exercise.categories))].sort(), [exercises]) // Gets The Categories
    const normalized_query:string = query.trim().toLowerCase() // Gets The Normalized Query

    // Gets The Filtered Exercises
    const filtered:Exercise[] = exercises.filter((one_exercise:Exercise) =>
        (!category || one_exercise.categories.includes(category)) &&
        (!normalized_query || one_exercise.exercise.toLowerCase().includes(normalized_query))
    )

    // Function For Add And Count
    const add = (callback:() => void):void => {
        if(!can_add) return

        haptics.selection()
        callback()
        setAddedInSession((previous:number) => previous + 1) // Sets The Added In Session
    }

    // Function For Render The Exercise
    const renderExercise = ({ item }:ListRenderItemInfo<Exercise>) => {
        const added:number = added_counts.get(item.id) ?? 0 // Gets How Many Times It's Added
        const image_url:string|null = getExerciseImageUrl(item.image_filename) // Gets The Image URL

        return (
            <Pressable
                onPress = {() => add(() => onAddExercise(item))}
                disabled = {!can_add}
                accessibilityRole = "button"
                accessibilityLabel = {`${t("Pridať")}: ${item.exercise}`}
                accessibilityHint = {added > 0 ? t("V pláne: {{count}}×", { count: added }) : undefined}
                style = {({ pressed }) => [styles.row, pressed ? styles.row_pressed : null]}
            >
                <View style = {styles.thumbnail}>
                    {image_url ? (
                        <Image
                            source = {{ uri: image_url }}
                            style = {StyleSheet.absoluteFill}
                            contentFit = "cover"
                        />
                    ) : (
                        <Icon
                            name = "dumbbell"
                            size = {14}
                            color = "primary"
                        />
                    )}
                </View>

                <View style = {styles.flex}>
                    <Text variant = "body_strong" numberOfLines = {1}>{item.exercise}</Text>

                    <Text
                        variant = "caption"
                        color = "text_muted"
                        numberOfLines = {1}
                    >
                        {[unit_labels.name(item.unit), ...item.categories.map((one_category:string) => t(one_category))].join(" · ")}
                    </Text>
                </View>

                {added > 0 ? (
                    <View style = {styles.added_badge}>
                        <Icon
                            name = "check"
                            size = {10}
                            color = "success"
                        />

                        <Text
                            variant = "caption"
                            color = "success"
                            is_tabular
                        >
                            {added}×
                        </Text>
                    </View>
                ) : (
                    <Icon
                        name = "plus"
                        size = {16}
                        color = "primary"
                    />
                )}
            </Pressable>
        )
    }

    // Function For Render Empty
    const renderEmpty = ():JSX.Element => {
        if(state.status === "loading") return (
            <View style = {styles.skeletons}>
                {[0, 1, 2, 3].map((index:number) => (
                    <Skeleton
                        key = {index}
                        height = {44}
                        radius = {radii.md}
                    />
                ))}
            </View>
        )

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
                icon = "magnifying-glass"
                title = {t("Žiadny cvik sa nenašiel")}
                message = {t("Pridajte ho ako vlastný cvik.")}
                action = {{ label: t("Vlastný cvik"), onPress: () => add(onAddCustom) }}
                is_compact
            />
        )
    }

    return (
        <Sheet
            visible = {visible}
            onClose = {onClose}
            title = {t("Pridať cvik")}
            subtitle = {can_add ? undefined : t("Plán má maximálny počet cvikov.")}
            size = "large"
            is_scrollable = {false}

            footer = {
                <Button
                    label = {added_in_session > 0 ? t("Hotovo ({{count}} pridané)", { count: added_in_session }) : t("Hotovo")}
                    onPress = {onClose}
                    is_full_width
                />
            }
        >
            <View style = {styles.top}>
                <View style = {styles.quick_row}>
                    <Pressable
                        onPress = {() => add(onAddCustom)}
                        disabled = {!can_add}
                        accessibilityRole = "button"
                        style = {({ pressed }) => [styles.quick, pressed ? styles.row_pressed : null]}
                    >
                        <Icon
                            name = "pen"
                            size = {14}
                            color = "primary"
                        />

                        <Text variant = "label">{t("Vlastný cvik")}</Text>
                    </Pressable>

                    {!!onAddWarmUp && (
                        <Pressable
                            onPress = {() => add(onAddWarmUp)}
                            accessibilityRole = "button"
                            style = {({ pressed }) => [styles.quick, pressed ? styles.row_pressed : null]}
                        >
                            <Icon
                                name = "fire"
                                size = {14}
                                color = "warning"
                            />

                            <Text variant = "label">{t("Rozcvička")}</Text>
                        </Pressable>
                    )}
                </View>

                <TextField
                    icon = "magnifying-glass"
                    placeholder = {t("Hľadať cvik")}
                    accessibilityLabel = {t("Hľadať cvik")}
                    value = {query}
                    onChangeText = {setQuery}
                    autoCorrect = {false}
                    returnKeyType = "search"
                />

                {categories.length > 0 && (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator = {false}
                        contentContainerStyle = {styles.categories}
                        keyboardShouldPersistTaps = "handled"
                    >
                        <Chip
                            label = {t("Všetky")}
                            is_selected = {category === null}
                            onPress = {() => setCategory(null)}
                        />

                        {categories.map((one_category:string) => (
                            <Chip
                                key = {one_category}
                                label = {t(one_category)}
                                is_selected = {category === one_category}
                                onPress = {() => setCategory(category === one_category ? null : one_category)}
                            />
                        ))}
                    </ScrollView>
                )}
            </View>

            <FlatList
                data = {filtered}
                keyExtractor = {(exercise:Exercise) => String(exercise.id)}
                renderItem = {renderExercise}
                ItemSeparatorComponent = {() => <Divider inset = {56} />}
                ListEmptyComponent = {renderEmpty}
                keyboardShouldPersistTaps = "handled"
                keyboardDismissMode = "on-drag"
                style = {styles.flex}
                contentContainerStyle = {styles.list_content}
                initialNumToRender = {16}
            />
        </Sheet>
    )
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
    },

    top: {
        gap: spacing.md,
        paddingHorizontal: spacing.xl,
        paddingBottom: spacing.sm,
    },

    quick_row: {
        flexDirection: "row",
        gap: spacing.sm,
    },

    quick: {
        flex: 1,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        backgroundColor: colors.surface_raised,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.md,
    },

    categories: {
        gap: spacing.sm,
        paddingRight: spacing.xl,
    },

    list_content: {
        flexGrow: 1,
        paddingHorizontal: spacing.xl,
        paddingBottom: spacing.xl,
    },

    skeletons: {
        gap: spacing.sm,
        paddingTop: spacing.sm,
    },

    row: {
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.xs,
        marginHorizontal: -spacing.xs,
        borderRadius: radii.md,
    },

    row_pressed: {
        backgroundColor: colors.surface_pressed,
    },

    thumbnail: {
        width: 40,
        height: 40,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.primary_soft,
        borderRadius: radii.sm,
    },

    added_badge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        backgroundColor: colors.success_soft,
        borderRadius: radii.pill,
    },
})