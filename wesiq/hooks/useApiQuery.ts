import { useCallback, useEffect, useRef, useState } from "react"

import type { ApiError, ApiResult } from "@/types/api"
import type { RefObject } from "react"

export type QueryState<T> =
    | { 
        status:"loading", 
        data:T|null, 
        error:null 
    } | { 
        status:"success", 
        data:T, 
        error:null 
    } | { 
        status:"error", 
        data:T|null, 
        error:ApiError 
    }

interface StoredResult<T> {
    key:string,
    data:T|null,
    error:ApiError|null
}

interface UseApiQueryOptions {
    is_enabled?:boolean
}

export interface UseApiQueryResult<T> {
    state:QueryState<T>,
    refetch:() => Promise<void>,
    reload:() => Promise<void>,
    is_refreshing:boolean,
    setData:(updater:(previous:T|null) => T|null) => void
}

// Function For The API Query Hook
export function useApiQuery<T>(
    key:string,
    fetcher:(signal:AbortSignal) => Promise<ApiResult<T>>,
    { is_enabled = true }:UseApiQueryOptions = {}
):UseApiQueryResult<T> {
    const [result, setResult] = useState<StoredResult<T>|null>(null) // Stores The Result
    const [is_refreshing, setIsRefreshing] = useState<boolean>(false) // Stores The Information If It Is Refreshing
    const fetcher_reference:RefObject<(signal:AbortSignal) => Promise<ApiResult<T>>> = useRef(fetcher) // Stores The Fetcher Reference
    const request_counter:RefObject<number> = useRef<number>(0) // Ignores Responses Of Older Requests

    // Initializes The Update Of The Fetcher Reference
    useEffect(() => {
        fetcher_reference.current = fetcher // Sets The Fetcher Reference
    })

    // Function For Run The Request
    const run = useCallback(async (request_key:string, signal:AbortSignal):Promise<void> => {
        const request_id:number = ++request_counter.current // Gets The Request ID
        const response:ApiResult<T> = await fetcher_reference.current(signal) // Sends The Request

        if(signal.aborted || request_id !== request_counter.current) return

        // Sets The Result
        setResult((previous:StoredResult<T>|null) => response.ok
            ? { 
                key: request_key, 
                data: response.data, 
                error: null 
            } : { 
                key: request_key, 
                data: previous?.key === request_key ? previous.data : null, 
                error: response.error 
            }
        )
    }, [])

    // Initializes The Load When The Key Changes
    useEffect(() => {
        if(!is_enabled) return

        const controller:AbortController = new AbortController() // Gets The Controller
        run(key, controller.signal) // Runs The Request

        return () => controller.abort()
    }, [key, is_enabled, run])

    // Function For Refetch
    const refetch = useCallback(async ():Promise<void> => {
        if(!is_enabled) return

        setIsRefreshing(true) // Sets The Information That It Is Refreshing

        try {
            await run(key, new AbortController().signal) // Runs The Request
        }

        finally {
            setIsRefreshing(false) // Sets The Information That It Isn't Refreshing
        }
    }, [key, is_enabled, run])

    // Function For Reload
    const reload = useCallback(async ():Promise<void> => {
        if(!is_enabled) return
        await run(key, new AbortController().signal)
    }, [key, is_enabled, run])

    // Function For Set The Data
    const setData = useCallback((updater:(previous:T|null) => T|null):void => {
        // Sets The Result
        setResult((previous:StoredResult<T>|null) => ({
            key,
            data: updater(previous?.key === key ? previous.data : null),
            error: null
        }))
    }, [key])

    const is_current:boolean = result !== null && result.key === key // Checks If It Is Current
    let state:QueryState<T> // Stores The State

    if(!is_current || !result) {
        state = { 
            status: "loading", 
            data: null, 
            error: null 
        }
    }

    else if(result.error) {
        state = { 
            status: "error", 
            data: result.data, 
            error: result.error 
        }
    }

    else if(result.data !== null) {
        state = { 
            status: "success", 
            data: result.data, 
            error: null 
        }
    }

    else {
        state = { 
            status: "loading", 
            data: null, 
            error: null 
        }
    }

    return { 
        state, 
        refetch, 
        reload, 
        is_refreshing, 
        setData 
    }
}