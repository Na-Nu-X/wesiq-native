import { Platform } from "react-native"

import type { TextStyle } from "react-native"

// Defines The Poppins By Weight
const POPPINS_BY_WEIGHT = {
    "400": "Poppins_400Regular",
    "500": "Poppins_500Medium",
    "600": "Poppins_600SemiBold",
    "700": "Poppins_700Bold",
    "800": "Poppins_800ExtraBold"
} as const

// Defines The Font Families
export const fonts:{
    readonly body:string,
    readonly brand:string,
    readonly timer:string,
    readonly mono:string
} = {
    body: POPPINS_BY_WEIGHT["400"], // UI Text
    brand: "Bungee_400Regular", // Logo / Wordmark
    timer: "Orbitron_400Regular", // Workout Timers And Counters

    mono: Platform.select({ 
        ios: "Menlo", 
        android: "monospace", 
        default: "monospace" 
    })
} as const

// Function For Get The Body Font
export function bodyFont(weight:TextStyle["fontWeight"] = "400"):string {
    const numeric:number = weight === "bold" ? 700 : weight === "normal" || weight === undefined ? 400 : Number(weight) || 400 // Converts The Weight To The Number
    const clamped:number = Math.min(800, Math.max(400, Math.round(numeric / 100) * 100)) // Clamps It To The Loaded Weights (400 - 800)

    return POPPINS_BY_WEIGHT[String(clamped) as keyof typeof POPPINS_BY_WEIGHT]
}

// Function For Replace The Font Weight With The Matching Poppins Family
export function withBodyFont(style:TextStyle):TextStyle {
    if(style.fontFamily && (!style.fontFamily.startsWith("Poppins_") || style.fontWeight === undefined)) return style

    const { fontWeight, ...rest } = style // Removes The Weight

    return { ...rest, fontFamily: bodyFont(fontWeight) }
}

// Defines The Text Variants
export const typography:{
    readonly display:{
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string,
        readonly letterSpacing:number
    },

    readonly title:{
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string,
        readonly letterSpacing:number
    },

    readonly heading:{
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string,
        readonly letterSpacing:number
    },

    readonly subheading:{
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string
    },

    readonly body:{
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string
    },

    readonly body_strong:{ 
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string
    },

    readonly callout:{ 
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string
    },

    readonly label:{ 
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string,
        readonly letterSpacing:number
    },

    readonly caption:{ 
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string
    },

    readonly overline:{ 
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontWeight:string,
        readonly letterSpacing:number,
        readonly textTransform:string
    },

    readonly timer:{ 
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontFamily:string, 
        readonly fontVariant:readonly ("tabular-nums")[]
    },

    readonly timer_small:{ 
        readonly fontSize:number,
        readonly lineHeight:number,
        readonly fontFamily:string, 
        readonly fontVariant:readonly ("tabular-nums")[]
    }
} = {
    display: { 
        fontSize: 32, 
        lineHeight: 38, 
        fontWeight: "800", 
        letterSpacing: -0.5 
    },

    title: { 
        fontSize: 24, 
        lineHeight: 30, 
        fontWeight: "700", 
        letterSpacing: -0.3 
    },

    heading: { 
        fontSize: 19, 
        lineHeight: 25, 
        fontWeight: "700", 
        letterSpacing: -0.2 
    },

    subheading: { 
        fontSize: 16, 
        lineHeight: 22, 
        fontWeight: "600" 
    },

    body: { 
        fontSize: 15, 
        lineHeight: 22, 
        fontWeight: "400" 
    },

    body_strong: { 
        fontSize: 15, 
        lineHeight: 22, 
        fontWeight: "600" 
    },

    callout: { 
        fontSize: 14, 
        lineHeight: 20, 
        fontWeight: "400" 
    },

    label: { 
        fontSize: 13, 
        lineHeight: 18, 
        fontWeight: "600", 
        letterSpacing: 0.1 
    },

    caption: { 
        fontSize: 12, 
        lineHeight: 16, 
        fontWeight: "400" 
    },

    overline: { 
        fontSize: 11, 
        lineHeight: 14, 
        fontWeight: "700", 
        letterSpacing: 0.8, 
        textTransform: "uppercase" 
    },

    timer: { 
        fontSize: 44, 
        lineHeight: 52, 
        fontFamily: fonts.timer, 
        fontVariant: ["tabular-nums"] 
    },

    timer_small: { 
        fontSize: 22, 
        lineHeight: 28, 
        fontFamily: fonts.timer, 
        fontVariant: ["tabular-nums"] 
    }
} as const satisfies Record<string, TextStyle>

export type TypographyVariant = keyof typeof typography