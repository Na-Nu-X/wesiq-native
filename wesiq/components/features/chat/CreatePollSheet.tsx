import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { useTranslation } from "react-i18next"
import { Button, IconButton, Sheet, Text, TextField, ToggleRow } from "@/components/ui"
import { spacing } from "@/theme"
import { haptics } from "@/lib/haptics"

export const MAX_POLL_QUESTION_LENGTH:number = 255 // Defines The Maximum Poll Question Length
export const MAX_POLL_OPTION_LENGTH:number = 100 // Defines The Maximum Poll Option Length
export const MIN_POLL_OPTIONS:number = 2 // Defines The Minimum Poll Options
export const MAX_POLL_OPTIONS:number = 8 // Defines The Maximum Poll Options

interface PollOptionDraft {
    key:string,
    text:string
}

export interface NewPoll {
    question:string,
    options:string[],
    allow_multiple:boolean
}

interface CreatePollSheetProps {
    visible:boolean,
    onClose:() => void,
    onCreate:(poll:NewPoll) => boolean
}

let option_key_counter:number = 0 // Stores The Option Key Counter

// Function For Create The Option
const createOption = ():PollOptionDraft => {
    option_key_counter += 1 // Increases The Option Key Counter

    return { 
        key: `option_${option_key_counter}`, 
        text: "" 
    }
}

const createStartingOptions = ():PollOptionDraft[] => Array.from({ length: MIN_POLL_OPTIONS }, createOption) // Function For Create The Starting Options

export default function CreatePollSheet({ visible, onClose, onCreate }:CreatePollSheetProps) {
    const { t } = useTranslation() // Initializes The Translations

    const [question, setQuestion] = useState<string>("") // Stores The Question
    const [options, setOptions] = useState<PollOptionDraft[]>(createStartingOptions) // Stores The Options
    const [allow_multiple, setAllowMultiple] = useState<boolean>(false) // Stores The Information If Members Can Pick Multiple Options

    const trimmed_question:string = question.trim() // Gets The Trimmed Question
    const filled_options:string[] = options.map((option:PollOptionDraft) => option.text.trim()).filter((text:string) => text.length > 0) // Gets The Filled Options
    const has_duplicates:boolean = new Set(filled_options.map((text:string) => text.toLocaleLowerCase())).size !== filled_options.length // Checks If Two Options Are The Same
    const can_add_option:boolean = options.length < MAX_POLL_OPTIONS // Checks If It Can Add Option
    const can_remove_option:boolean = options.length > MIN_POLL_OPTIONS // Checks If It Can Remove Option
    const can_submit:boolean = trimmed_question.length > 0 && filled_options.length >= MIN_POLL_OPTIONS && !has_duplicates // Checks If It Can Submit

    // Function For Reset The Form
    const reset = ():void => {
        setQuestion("") // Sets The Question
        setOptions(createStartingOptions()) // Sets The Options
        setAllowMultiple(false) // Sets The Information That Members Can't Pick Multiple Options
    }

    // Function For Change The Option
    const changeOption = (key:string, text:string):void => {
        setOptions((previous_options:PollOptionDraft[]) => previous_options.map((one_option:PollOptionDraft) => one_option.key === key ? { ...one_option, text } : one_option)) // Sets The Options
    }

    // Function For Add The Option
    const addOption = ():void => {
        if(!can_add_option) return

        haptics.selection()
        setOptions((previous_options:PollOptionDraft[]) => [...previous_options, createOption()]) // Sets The Options
    }

    // Function For Remove The Option
    const removeOption = (key:string):void => {
        if(!can_remove_option) return

        haptics.selection()
        setOptions((previous_options:PollOptionDraft[]) => previous_options.filter((one_option:PollOptionDraft) => one_option.key !== key)) // Sets The Options
    }

    // Function For Submit The Poll
    const submit = ():void => {
        if(!can_submit) return

        const is_sent:boolean = onCreate({ question: trimmed_question, options: filled_options, allow_multiple }) // Sends The Poll
        if(!is_sent) return

        haptics.success()
        reset() // Resets
        onClose()
    }

    return (
        <Sheet
            visible = {visible}
            onClose = {onClose}
            title = {t("Nová anketa")}
            size = "large"

            footer = {
                <Button
                    label = {t("Vytvoriť anketu")}
                    onPress = {submit}
                    icon = "square-poll-vertical"
                    is_disabled = {!can_submit}
                    is_full_width
                />
            }
        >
            <View style = {styles.form}>
                <TextField
                    label = {t("Otázka")}
                    placeholder = {t("Napr. Kedy si dáme spoločný tréning?")}
                    value = {question}
                    onChangeText = {setQuestion}
                    maxLength = {MAX_POLL_QUESTION_LENGTH}
                    is_counter_visible
                    multiline
                    returnKeyType = "next"
                />

                <View style = {styles.options}>
                    <Text variant = "label" color = "text_secondary">{t("Možnosti odpovede")}</Text>

                    {options.map((option:PollOptionDraft, index:number) => (
                        <TextField
                            key = {option.key}
                            placeholder = {t("Možnosť {{number}}", { number: index + 1 })}
                            accessibilityLabel = {t("Možnosť {{number}}", { number: index + 1 })}
                            value = {option.text}
                            onChangeText = {(text:string) => changeOption(option.key, text)}
                            maxLength = {MAX_POLL_OPTION_LENGTH}
                            returnKeyType = "next"

                            trailing = {can_remove_option ? (
                                <IconButton
                                    icon = "xmark"
                                    accessibility_label = {t("Odstrániť možnosť {{number}}", { number: index + 1 })}
                                    onPress = {() => removeOption(option.key)}
                                    size = {28}
                                    icon_color = "text_muted"
                                />
                            ) : undefined}
                        />
                    ))}

                    {has_duplicates &&
                        <Text
                            variant = "caption"
                            color = "danger"
                            accessibilityLiveRegion = "polite"
                        >
                            {t("Možnosti sa nesmú opakovať.")}
                        </Text>
                    }

                    <Button
                        label = {can_add_option ? t("Pridať možnosť") : t("Najviac {{count}} možností", { count: MAX_POLL_OPTIONS })}
                        icon = "plus"
                        variant = "ghost"
                        size = "sm"
                        onPress = {addOption}
                        is_disabled = {!can_add_option}
                        style = {styles.add_option}
                    />
                </View>

                <ToggleRow
                    label = {t("Viac odpovedí")}
                    description = {t("Členovia môžu označiť viac možností.")}
                    icon = "list-check"
                    value = {allow_multiple}
                    onChange = {setAllowMultiple}
                />
            </View>
        </Sheet>
    )
}

const styles = StyleSheet.create({
    form: {
        gap: spacing.lg,
        paddingTop: spacing.xs,
    },

    options: {
        gap: spacing.sm,
    },

    add_option: {
        alignSelf: "flex-start",
    },
})