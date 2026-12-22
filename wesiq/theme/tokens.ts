import { Platform } from "react-native"

import type { ViewStyle } from "react-native"

// Defines The Palette
const PALETTE: {
    readonly ink_950:string,
    readonly ink_900:string,
    readonly ink_850:string,
    readonly ink_800:string,
    readonly ink_750:string,
    readonly ink_700:string,
    readonly ink_600:string,
    readonly blue_300:string,
    readonly blue_400:string,
    readonly blue_500:string,
    readonly blue_600:string,
    readonly blue_700:string,
    readonly slate_200:string,
    readonly slate_400:string,
    readonly slate_500:string,
    readonly green_500:string,
    readonly red_500:string,
    readonly yellow_500:string,
    readonly white:string,
    readonly black:string
} = {
    ink_950: "#03060e",
    ink_900: "#060b18",
    ink_850: "#0a1121",
    ink_800: "#0e1528",
    ink_750: "#141d36",
    ink_700: "#1a2544",
    ink_600: "#26345c",

    blue_300: "#c2e0fa",
    blue_400: "#7ea4ff",
    blue_500: "#5b8cff",
    blue_600: "#2f5fe8",
    blue_700: "#2753d4",

    slate_200: "#f2f5ff",
    slate_400: "#a9b6d6",
    slate_500: "#8190b5",

    green_500: "#3dd68c",
    red_500: "#ff5c6a",
    yellow_500: "#f0c14a",

    white: "#ffffff",
    black: "#000000"
} as const

// Defines The Colors
export const colors: {
    readonly background:string,
    readonly background_deep:string,
    readonly surface:string,
    readonly surface_raised:string,
    readonly surface_pressed:string,
    readonly surface_strong:string,
    readonly border:string,
    readonly border_strong:string,
    readonly divider:string,
    readonly primary:string,
    readonly primary_text:string,
    readonly primary_solid:string,
    readonly primary_solid_pressed:string,
    readonly primary_soft:string,
    readonly on_primary:string,
    readonly text:string,
    readonly text_secondary:string,
    readonly text_muted:string,
    readonly text_accent:string,
    readonly spinner:string,
    readonly success:string,
    readonly success_soft:string,
    readonly danger:string,
    readonly danger_soft:string,
    readonly warning:string,
    readonly warning_soft:string,
    readonly premium:string,
    readonly premium_soft:string,
    readonly overlay:string,
    readonly transparent:string,
    readonly white:string,
    readonly black: string
} = {
    background: PALETTE.ink_900, // Screen Background
    background_deep: PALETTE.ink_950, // Behind Sheets, Tab Bar
    surface: PALETTE.ink_800, // Cards, List Rows
    surface_raised: PALETTE.ink_750, // Inputs, Nested Cards, Sheets
    surface_pressed: PALETTE.ink_700, // Pressed State Of Surfaces
    surface_strong: PALETTE.ink_600, // Skeletons, Disabled Fills

    border: "rgba(91, 140, 255, 0.14)", // Hairline Borders Of Cards And Inputs
    border_strong: "rgba(91, 140, 255, 0.32)", // Focused Inputs, Outlined Buttons
    divider: "rgba(169, 182, 214, 0.10)", // Separators Inside Lists

    primary: PALETTE.blue_500, // Icons, Links, Active Tab
    primary_text: PALETTE.blue_400, // Small Accent Text
    primary_solid: PALETTE.blue_600, // Filled Buttons Behind White Text
    primary_solid_pressed: PALETTE.blue_700, // Pressed Filled Buttons
    primary_soft: "rgba(91, 140, 255, 0.14)", // Tinted Chips, Selected Rows
    on_primary: PALETTE.white,

    text: PALETTE.slate_200, // Main Text
    text_secondary: PALETTE.slate_400, // Supporting Text
    text_muted: PALETTE.slate_500, // Placeholders, Timestamps
    text_accent: PALETTE.blue_300, // Soft Light Blue Highlights

    spinner: "#999999", // Every Loading Spinner And Pull-To-Refresh

    success: PALETTE.green_500,
    success_soft: "rgba(61, 214, 140, 0.14)",
    danger: PALETTE.red_500,
    danger_soft: "rgba(255, 92, 106, 0.14)",
    warning: PALETTE.yellow_500,
    warning_soft: "rgba(240, 193, 74, 0.14)",
    premium: PALETTE.yellow_500, // Subscriber Highlights
    premium_soft: "rgba(240, 193, 74, 0.16)",

    overlay: "rgba(3, 6, 14, 0.72)", // Backdrop Behind Dialogs And Sheets
    transparent: "transparent",
    white: PALETTE.white,
    black: PALETTE.black
} as const

export type ColorToken = keyof typeof colors

// Defines The Spacing
export const spacing:{
    readonly none:number,
    readonly xxs:number,
    readonly xs:number,
    readonly sm:number,
    readonly md:number,
    readonly lg:number,
    readonly xl:number,
    readonly xxl:number,
    readonly xxxl:number,
    readonly huge:number
} = {
    none: 0,
    xxs: 2,
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    xxxl: 32,
    huge: 48
} as const

export type SpacingToken = keyof typeof spacing

// Defines The Corner Radii
export const radii:{
    readonly xs:number,
    readonly sm:number,
    readonly md:number,
    readonly lg:number,
    readonly xl:number,
    readonly pill:number
} = {
    xs: 6,
    sm: 10,
    md: 14,
    lg: 20,
    xl: 28,
    pill: 999
} as const

export type RadiusToken = keyof typeof radii

// Defines The Layout
export const layout:{
    readonly screen_padding:number,
    readonly max_content_width:number,
    readonly max_dialog_width:number,
    readonly min_touch_target:number,
    readonly header_height:number,
    readonly hairline:number
} = {
    screen_padding: spacing.lg, // Horizontal Padding Of Screens
    max_content_width: 580, // Max Width Of Content On Tablets And Web
    max_dialog_width: 480, // Max Width Of Centered Dialogs (Web, Tablets)
    min_touch_target: 44, // Minimum Touch Target
    header_height: 52, // Height Of The Screen Header (Without The Safe Area)
    hairline: 1
} as const

// Function For Create The Shadow
const createShadow = (
    elevation:number, 
    opacity:number, 
    radius:number, 
    offset_y:number, 
    color:string = PALETTE.black
):ViewStyle => Platform.select<ViewStyle>({
    ios: {
        shadowColor: color,
        shadowOffset: { width: 0, height: offset_y },
        shadowOpacity: opacity,
        shadowRadius: radius
    },

    android: {
        elevation,
        shadowColor: color
    },

    default: {
        boxShadow: `0px ${offset_y}px ${radius * 2}px rgba(0, 0, 0, ${opacity})`
    }
}) ?? {}

// Defines The Shadows
export const shadows:{
    readonly none:ViewStyle,
    readonly sm:ViewStyle,
    readonly md:ViewStyle,
    readonly lg:ViewStyle,
    readonly glow:ViewStyle
} = {
    none: {} as ViewStyle,
    sm: createShadow(2, 0.25, 4, 2),
    md: createShadow(6, 0.35, 12, 6),
    lg: createShadow(12, 0.45, 24, 12),
    glow: createShadow(8, 0.35, 16, 4, PALETTE.blue_500)
} as const

// Defines The Motion Durations In MS
export const durations = {
    fast: 150,
    normal: 250,
    slow: 400
} as const

export const DISABLED_OPACITY:number = 0.45 // Defines The Disabled Opacity