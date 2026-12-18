import { createContext, useContext, useMemo, useState } from "react"
import AuthSheet from "./AuthSheet"

import type { Context, ReactNode } from "react"
import type { AuthForm } from "./AuthSheet"

export interface AuthSheetContextValue {
    open:(form?:AuthForm) => void
}

const AuthSheetContext:Context<AuthSheetContextValue> = createContext<AuthSheetContextValue>({ open: () => {} })

export function AuthSheetProvider({ children }:{ children:ReactNode }) {
    const [active_form, setActiveForm] = useState<AuthForm|null>(null) // Stores The Active Form

    const value:AuthSheetContextValue = useMemo(() => ({ open: (form:AuthForm = "login_form") => setActiveForm(form) }), []) // Gets The Value

    return (
        <AuthSheetContext.Provider value = {value}>
            {children}
            <AuthSheet active_form = {active_form} onActiveFormChange = {setActiveForm} />
        </AuthSheetContext.Provider>
    )
}

export const useAuthSheet = ():AuthSheetContextValue => useContext(AuthSheetContext)