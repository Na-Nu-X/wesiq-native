import { useState } from "react"
import { router } from "expo-router"
import { useTranslation } from "react-i18next"
import { Text } from "@/components/ui"

const TOKEN_PATTERN:RegExp = /([#@][\p{L}\p{N}_.]+)/gu // Defines The Token Pattern
const COLLAPSED_LINES:number = 3 // Defines The Collapsed Lines

interface CaptionProps {
    username:string,
    text:string,
    is_expanded_initially?:boolean
}

export default function Caption({ 
    username, 
    text, 
    is_expanded_initially = false 
}:CaptionProps) {
    const { t } = useTranslation() // Initializes The Translations

    const [is_expanded, setIsExpanded] = useState<boolean>(is_expanded_initially) // Stores The Information If The Whole Caption Is Expanded
    const [is_truncated, setIsTruncated] = useState<boolean>(false) // Stores The Information If The Text Is Truncated (Longer Than The Collapsed Lines)

    const parts:string[] = text.split(TOKEN_PATTERN).filter((one_part:string) => one_part.length > 0) // Splits The Text Into Plain Text And Tokens

    return (
        <>
            <Text
                variant = "callout"
                numberOfLines = {is_expanded ? undefined : COLLAPSED_LINES}

                onTextLayout = {(event) => {
                    if(!is_expanded && event.nativeEvent.lines.length >= COLLAPSED_LINES) setIsTruncated(true)
                }}
            >
                <Text variant = "body_strong" onPress = {() => router.push({ pathname: "/profile/[username]", params: { username } })}>{username}</Text>
                {"  "}

                {parts.map((one_part:string, index:number) => {
                    if(one_part.startsWith("@")) {
                        const mentioned:string = one_part.slice(1).replace(/\.$/, "") // Gets The Mentioned Username

                        return (
                            <Text
                                key = {index}
                                variant = "callout"
                                color = "primary_text"
                                onPress = {() => router.push({ pathname: "/profile/[username]", params: { username: mentioned } })}
                            >
                                {one_part}
                            </Text>
                        )
                    }

                    if(one_part.startsWith("#")) {
                        return (
                            <Text
                                key = {index}
                                variant = "callout"
                                color = "primary_text"
                            >
                                {one_part}
                            </Text>
                        )
                    }

                    return one_part
                })}
            </Text>

            {is_truncated && !is_expanded && (
                <Text
                    variant = "label"
                    color = "text_muted"
                    onPress = {() => setIsExpanded(true)}
                    accessibilityRole = "button"
                >
                    {t("viac")}
                </Text>
            )}
        </>
    )
}