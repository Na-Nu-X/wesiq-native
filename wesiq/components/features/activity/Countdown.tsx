import { useEffect, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import Svg, { Circle } from "react-native-svg"
import { useTranslation } from "react-i18next"
import { Button, Text } from "@/components/ui"
import { colors, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { formatDuration } from "@/lib/format"
import { cancelBreakAlarm, scheduleBreakAlarm } from "@/lib/breakAlarm"

const SIZE:number = 168 // Defines The Size
const STROKE:number = 8 // Defines The Stroke
const RADIUS:number = (SIZE - STROKE) / 2 // Defines The Radius
const CIRCUMFERENCE:number = 2 * Math.PI * RADIUS // Defines The Circumference
const ADDED_SECONDS:number = 30 // Defines The Added Seconds

interface CountdownProps {
    seconds:number,
    title:string,
    skip_label:string,
    onSkip:() => void,
    can_add_time?:boolean,
    has_alarm?:boolean
}

export default function Countdown({ 
    seconds, 
    title, 
    skip_label, 
    onSkip, 
    can_add_time = false, 
    has_alarm = false 
}:CountdownProps) {
    const { t } = useTranslation() // Initializes The Translations

    const [ends_at, setEndsAt] = useState<number>(() => Date.now() + seconds * 1000) // Stores The Ends At Time
    const [total_time, setTotalTime] = useState<number>(seconds * 1000) // Stores The Total Time In MS
    const [now, setNow] = useState<number>(() => Date.now()) // Stores The Current Time
    const alarm_id = useRef<string|null>(null) // Stores The Alarm ID
    const has_finished = useRef<boolean>(false) // Stores The Information If The Countdown Has Finished

    const remaining_time:number = Math.max(0, ends_at - now) // Gets The Remaining Time In MS
    const remaining_seconds:number = Math.ceil(remaining_time / 1000) // Gets The Remaining Seconds

    // Initializes The Tick
    useEffect(() => {
        const interval:ReturnType<typeof setInterval> = setInterval(() => setNow(Date.now()), 250) // Gets The Interval
        return () => clearInterval(interval) // Clears The Interval
    }, [])

    // Initializes The Alarm For The Current End Time
    useEffect(() => {
        if(!has_alarm) return

        let is_active:boolean = true // Checks If It Is Active

        scheduleBreakAlarm((ends_at - Date.now()) / 1000).then((id:string|null) => {
            if(is_active) alarm_id.current = id // Sets The Alarm ID
            else cancelBreakAlarm(id) // Cancels The Break Alarm
        })

        return () => {
            is_active = false
            cancelBreakAlarm(alarm_id.current) // Cancels The Break Alarm
            alarm_id.current = null // Sets The Alarm ID
        }
    }, [ends_at, has_alarm])

    // Initializes The Haptic Feedback When The Countdown Finishes
    useEffect(() => {
        if(remaining_time > 0 || has_finished.current) return

        has_finished.current = true // Sets The Information That The Countdown Has Finished
        haptics.success()
    }, [remaining_time])

    // Function For Add Time
    const addTime = ():void => {
        haptics.light()
        has_finished.current = false // Sets The Information That The Countdown Hasn't Finished
        const next_end:number = Math.max(ends_at, Date.now()) + ADDED_SECONDS * 1000 // Gets The Next End Time
        setEndsAt(next_end) // Sets The Ends At Time
        setTotalTime((previous:number) => Math.max(previous, next_end - Date.now())) // Sets The Total Time
    }

    const progress:number = total_time > 0 ? remaining_time / total_time : 0 // Gets The Progress
    const is_done:boolean = remaining_time === 0 // Checks If It Is Done
    const ring_color:string = is_done ? colors.success : remaining_seconds <= 10 ? colors.warning : colors.primary // Gets The Ring Color

    return (
        <View style = {styles.root}>
            <Text variant = "overline" color = "text_muted">{title}</Text>

            <View
                style = {styles.ring}
                accessible
                accessibilityRole = "timer"
                accessibilityLabel = {is_done ? t("Hotovo") : t("Zostáva {{time}}", { time: formatDuration(remaining_seconds) })}
            >
                <Svg
                    width = {SIZE}
                    height = {SIZE}
                    style = {StyleSheet.absoluteFill}
                >
                    <Circle
                        cx = {SIZE / 2}
                        cy = {SIZE / 2}
                        r = {RADIUS}
                        stroke = {colors.surface_strong}
                        strokeWidth = {STROKE}
                        fill = "none"
                    />

                    <Circle
                        cx = {SIZE / 2}
                        cy = {SIZE / 2}
                        r = {RADIUS}
                        stroke = {ring_color}
                        strokeWidth = {STROKE}
                        fill = "none"
                        strokeLinecap = "round"
                        strokeDasharray = {CIRCUMFERENCE}
                        strokeDashoffset = {CIRCUMFERENCE * (1 - progress)}
                        transform = {`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
                    />
                </Svg>

                <Text variant = "timer" color = {is_done ? "success" : "text"}>{formatDuration(remaining_seconds)}</Text>
            </View>

            <View style = {styles.actions}>
                {can_add_time &&
                    <Button
                        label = {`+${ADDED_SECONDS} s`}
                        icon = "plus"
                        variant = "secondary"
                        onPress = {addTime}
                    />
                }

                <Button
                    label = {skip_label}
                    icon = "forward"
                    variant = {is_done ? "primary" : "secondary"}
                    onPress = {onSkip}
                />
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    root: {
        alignItems: "center",
        gap: spacing.md,
    },

    ring: {
        width: SIZE,
        height: SIZE,
        alignItems: "center",
        justifyContent: "center",
    },

    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: spacing.sm,
    },
})