import { useState } from "react"
import { Pressable, Animated } from "react-native"
import FontAwesome6 from "@expo/vector-icons/FontAwesome6"
import { BLUE_COLOR, DARK_BLUE_COLOR } from "@/constants/colors"

import type { StyleProp, ViewStyle, GestureResponderEvent } from "react-native"

type IconProps = {
    icon_name:string,
    onPress?:() => void,
    size?:number,
    is_regular?:boolean,
    style?:StyleProp<ViewStyle>,
    pressed_style?:StyleProp<ViewStyle>,
    color?:string,
    pressed_color?:string,
    accessibility_label?:string // Required For Screen Readers When The Icon Is A Button
}

const AnimatedIcon = Animated.createAnimatedComponent(FontAwesome6) // Creates The Animated Icon

export default function Icon({ 
    icon_name, 
    onPress, 
    size = 20, 
    is_regular = false, 
    style, 
    pressed_style, 
    color = BLUE_COLOR, 
    pressed_color = DARK_BLUE_COLOR,
    accessibility_label
}:IconProps) {
    const [is_pressed, setIsPressed] = useState<boolean>(false) // Stores The Information If The Button Is Pressed
    const animation_value = useState(() => new Animated.Value(0))[0] // Stores The Animation Value

    // Function For Handle Press In
    const handlePressIn = () => {
        setIsPressed(true) // Sets The Pressed State

        Animated.timing(animation_value, {
            toValue: 1,
            duration: 200,
            useNativeDriver: false,
        }).start()
    }

    // Function For Handle Press Out
    const handlePressOut = () => {
        setIsPressed(false) // Sets The Pressed State

        Animated.timing(animation_value, {
            toValue: 0,
            duration: 0,
            useNativeDriver: false,
        }).start()
    }

    // Animates The Color
    const animated_color = animation_value.interpolate({
        inputRange: [0, 1],
        outputRange: [color, pressed_color]
    })

    return (
        <Pressable
            onPress = {onPress ? (event:GestureResponderEvent) => { event.stopPropagation() /* Keeps The Tap From Reaching The Video Behind (Web Bubbles Nested Presses) */; onPress() } : undefined}
            onPressIn = {handlePressIn}
            onPressOut = {handlePressOut}
            hitSlop = {{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole = {onPress ? "button" : undefined}
            accessibilityLabel = {accessibility_label}
            style = {[style, is_pressed && pressed_style]}
        >
            <AnimatedIcon
                name = {icon_name}
                size = {size}
                solid = {!is_regular}
                color = {animated_color}
            />
        </Pressable>
    )
}