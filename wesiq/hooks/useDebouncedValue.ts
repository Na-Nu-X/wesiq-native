import { useEffect, useState } from "react"

// Function For The Debounced Value Hook
export function useDebouncedValue<T>(value:T, delay:number):T {
    const [debounced, setDebounced] = useState<T>(value) // Stores The Debounced

    // Initializes The Delayed Update
    useEffect(() => {
        const timeout:ReturnType<typeof setTimeout> = setTimeout(() => setDebounced(value), delay) // Gets The Timeout
        return () => clearTimeout(timeout) // Clears The Timeout
    }, [value, delay])

    return debounced
}