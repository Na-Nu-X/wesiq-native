import { useState } from "react"
import { StyleSheet, View } from "react-native"
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated"
import { useAudioPlayer } from "expo-audio"
import { Icon, Text } from "@/components/ui"
import { colors, radii, shadows, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"

import type { JSX, ReactNode } from "react"
import type { SharedValue } from "react-native-reanimated"
import type { AudioPlayer } from "expo-audio"
import type { AnimatedStyleHandle } from "react-native-reanimated/lib/typescript/hook/commonTypes"

export function useXpToast():{ show:(xp:number, label?:string) => void, element:ReactNode } {
    const [content, setContent] = useState<{ xp:number, label?:string }|null>(null) // Stores The Content
    const progress:SharedValue<number> = useSharedValue<number>(0) // Stores The Progress (0 Hidden, 1 Shown)
    const audio_player:AudioPlayer = useAudioPlayer(require("@/assets/sounds/success.mp3")) // Gets The Audio Player

    // Function For Show
    const show = (xp:number, label?:string):void => {
        setContent({ xp, label }) // Sets The Content
        haptics.success()

        try {
            audio_player.seekTo(0).catch(() => {}) // Goes To The Beginning Of The Audio
            audio_player.play() // Plays The Audio
        }

        catch { }

        // Animates
        progress.set(
            withSequence(
                withTiming(1, { duration: 260 }), 

                withDelay(2200, 
                    withTiming(0, { duration: 400 })
                )
            )
        )
    }

    // Gets The Animated Style
    const animated_style:AnimatedStyleHandle<{
        opacity:number,

        transform:({
            translateY:number,
            scale?:undefined
        }|{
            scale:number,
            translateY?:undefined
        })[]
    }> = useAnimatedStyle(() => ({
        opacity: progress.get(),
        transform: [{ translateY: (1 - progress.get()) * -24 }, { scale: 0.9 + progress.get() * 0.1 }]
    }))

    // Gets The Element
    const element:JSX.Element = (
        <View pointerEvents = "none" style = {styles.layer}>
            <Animated.View style = {[styles.toast, animated_style]} accessibilityLiveRegion = "polite">
                <Icon
                    name = "bolt"
                    size = {14}
                    color = "premium"
                />

                <Text variant = "body_strong">+{content?.xp ?? 0} XP</Text>

                {content?.label ? <Text
                    variant = "callout"
                    color = "text_secondary"
                    numberOfLines = {1}
                    style = {styles.label}
                >
                    {content.label}
                </Text> : null}
            </Animated.View>
        </View>
    )

    return { show, element }
}

const styles = StyleSheet.create({
    layer: {
        position: "absolute",
        top: spacing.md,
        left: spacing.lg,
        right: spacing.lg,
        alignItems: "center",
    },

    toast: {
        maxWidth: 420,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm + 2,
        backgroundColor: colors.surface_raised,
        borderWidth: 1,
        borderColor: colors.premium_soft,
        borderRadius: radii.pill,
        ...shadows.md,
    },

    label: {
        flexShrink: 1,
    },
})