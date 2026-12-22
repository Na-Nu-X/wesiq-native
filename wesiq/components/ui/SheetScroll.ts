import { createContext, useContext } from "react"

import type { HostInstance } from "react-native"
import type { Context } from "react"

export type RevealFocusedInput = (target?:HostInstance|null) => void

export const SheetScrollContext:Context<RevealFocusedInput|null> = createContext<RevealFocusedInput|null>(null)
export const useRevealFocusedInput = ():RevealFocusedInput|null => useContext(SheetScrollContext) // Function For Get The Reveal Function Of The Nearest Scrollable Sheet