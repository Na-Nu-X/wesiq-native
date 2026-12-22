import type { ComponentType, ReactNode } from "react"

type Resetter = ComponentType<{ children:ReactNode }>

const { VirtualizedListContextResetter } = require("react-native-web/dist/vendor/react-native/VirtualizedList/VirtualizedListContext") as { VirtualizedListContextResetter:Resetter } // Gets The Virtualized List Context Resetter

export default function ListContextReset({ children }:{ children:ReactNode }) {
    return (
        <VirtualizedListContextResetter>
            {children}
        </VirtualizedListContextResetter>
    )
}