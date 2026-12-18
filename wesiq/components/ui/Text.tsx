import { Text as NativeText, StyleSheet } from "react-native"
import { colors, typography, withBodyFont } from "@/theme"

import type { TextProps as NativeTextProps, TextStyle } from "react-native"
import type { ColorToken, TypographyVariant } from "@/theme"

export interface TextProps extends NativeTextProps {
    variant?:TypographyVariant,
    color?:ColorToken,
    align?:TextStyle["textAlign"],
    is_tabular?:boolean // Equal Width Digits (Counters, Timers)
}

export default function Text({
    variant = "body",
    color = "text",
    align,
    is_tabular = false,
    style,
    maxFontSizeMultiplier = 1.6, // Supports Dynamic Type Without Breaking Layouts
    ...props
}:TextProps) {
    return (
        <NativeText
            maxFontSizeMultiplier = {maxFontSizeMultiplier}

            // Flattened So The Final fontWeight (Variant Or Override) Picks The Poppins Family
            style = {withBodyFont(StyleSheet.flatten([
                styles.base,
                typography[variant],
                { color: colors[color] },
                align ? { textAlign: align } : null,
                is_tabular ? styles.tabular : null,
                style,
            ]) ?? {})}

            {...props}
        />
    )
}

// Function For Render A Plain Native Text In Poppins (No Variant Or Color, For Older Components With Their Own Styles)
export function PlainText({ style, ...props }:NativeTextProps) {
    return <NativeText style = {withBodyFont(StyleSheet.flatten(style) ?? {})} {...props} />
}

const styles = StyleSheet.create({
    base: {
        includeFontPadding: false,
    },

    tabular: {
        fontVariant: ["tabular-nums"],
    },
})
