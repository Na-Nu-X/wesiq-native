import { useEffect } from "react"
import { StyleSheet } from "react-native"
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"
import { Icon } from "@/components/ui"

import type { SharedValue } from "react-native-reanimated"
import type { AnimatedStyleHandle } from "react-native-reanimated/lib/typescript/hook/commonTypes"

export interface HeartParticle {
    id:number,
    x:number,
    y:number,
    duration:number,
    is_regular:boolean
}

// Function For Create Heart Particles
export const createHeartParticles = ():HeartParticle[] => {
    const amount:number = Math.floor(Math.random() * 5) + 1 // Gets The Amount (Between 1 And 5)

    return Array.from({ length: amount }, (_, index:number):HeartParticle => ({
        id: Date.now() + index + Math.random(),
        x: (Math.random() * 90 + 20) * (Math.random() < 0.5 ? 1 : -1), // Gets The X (20 - 110 To The Left Or Right)
        y: -(Math.random() * 90 + 20), // Gets The Y (20 - 110 Up)
        duration: 800 + Math.random() * 200, // Gets The Duration (800 - 1000 MS)
        is_regular: Math.random() > 0.5
    }))
}

// Function For Animate The Particle
function Particle({ particle, onComplete }:{ particle:HeartParticle, onComplete:(id:number) => void }) {
    const progress:SharedValue<number> = useSharedValue<number>(0) // Gets The Progress

    // Initializes The Flight
    useEffect(() => {
        progress.set(withTiming(1, { duration: particle.duration }, (is_finished?:boolean) => {
            if(is_finished) scheduleOnRN(onComplete, particle.id)
        }))
    }, [progress, particle, onComplete])

    // Gets The Animated Style
    const animated_style:AnimatedStyleHandle<{
        opacity:number,

        transform:({
            translateX:number,
            translateY?:undefined,
            scale?:undefined
        }|{
            translateY:number,
            translateX?:undefined,
            scale?:undefined
        }|{
            scale:number,
            translateX?:undefined,
            translateY?:undefined
        })[]
    }> = useAnimatedStyle(() => ({
        opacity: interpolate(progress.get(), [0, 0.7, 1], [1, 1, 0]),

        transform: [
            { translateX: progress.get() * particle.x },
            { translateY: progress.get() * particle.y },
            { scale: interpolate(progress.get(), [0, 0.2, 1], [0.5, 1, 0.8]) }
        ]
    }))

    return (
        <Animated.View pointerEvents = "none" style = {[styles.particle, animated_style]}>
            <Icon
                name = "heart"
                size = {20}
                color = "danger"
                is_solid = {!particle.is_regular}
            />
        </Animated.View>
    )
}

export default function HeartParticles({ particles, onComplete }:{ particles:HeartParticle[], onComplete:(id:number) => void }) {
    return particles.map((one_particle:HeartParticle) => (
        <Particle
            key = {one_particle.id}
            particle = {one_particle}
            onComplete = {onComplete}
        />
    ))
}

const styles = StyleSheet.create({
    particle: {
        position: "absolute",
        zIndex: 10,
    },
})