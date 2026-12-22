import { RefreshControl } from "react-native"
import { colors } from "@/theme"

import type { RefreshControlProps } from "react-native"

export default function ThemedRefreshControl(props:RefreshControlProps) {
    return (
        <RefreshControl
            tintColor = {colors.spinner}
            colors = {[colors.spinner]}
            progressBackgroundColor = {colors.surface_raised}
            {...props}
        />
    )
}