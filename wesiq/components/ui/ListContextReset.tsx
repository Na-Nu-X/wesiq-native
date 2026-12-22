import type { ComponentType, ReactNode } from "react"

type Resetter = ComponentType<{ children:ReactNode }>

const lists = require("@react-native/virtualized-lists") as { default?:{ VirtualizedListContextResetter:Resetter }, VirtualizedListContextResetter?:Resetter } // Gets The Lists
const VirtualizedListContextResetter:Resetter = (lists.default ?? lists).VirtualizedListContextResetter as Resetter // Gets The Virtualized List Context Resetter

export default function ListContextReset({ children }:{ children:ReactNode }) {
    return (
        <VirtualizedListContextResetter>
            {children}
        </VirtualizedListContextResetter>
    )
}