// Stopwatch For The Recorded Activity (Wall-Clock Based, So It Stays Correct While The App Is In The Background)

import { useCallback, useEffect, useRef, useState } from "react"

import type { RefObject } from "react"

export interface ActivityTimer {
    elapsed_time:number,
    is_running:boolean,
    is_started:boolean, // Started And Not Yet Finished (Also While Paused)
    start:() => void,
    pause:() => void,
    reset:() => number // Returns The Final Elapsed Time
}

// Function For The Activity Timer Hook
export function useActivityTimer():ActivityTimer {
    const [elapsed_time, setElapsedTime] = useState<number>(0) // Stores The Elapsed Time In MS
    const [is_running, setIsRunning] = useState<boolean>(false) // Stores The Information If It Is Running
    const [is_started, setIsStarted] = useState<boolean>(false) // Stores The Information If It Is Started

    const running_since:RefObject<number|null> = useRef<number|null>(null) // Stores The Start Of The Current Running Period
    const accumulated_time:RefObject<number> = useRef<number>(0) // Stores The Accumulated Time (Earlier Running Periods) In MS
   
    const getElapsedTime = useCallback(():number => accumulated_time.current + (running_since.current !== null ? Date.now() - running_since.current : 0), []) // Function For Get The Elapsed Time

    // Initializes The Tick While Running
    useEffect(() => {
        if(!is_running) return

        const interval:ReturnType<typeof setInterval> = setInterval(() => setElapsedTime(getElapsedTime()), 500) // Gets The Interval
        return () => clearInterval(interval)
    }, [is_running, getElapsedTime])

    // Function For Start
    const start = useCallback(():void => {
        if(running_since.current !== null) return

        running_since.current = Date.now() // Sets The Start Of The Current Running Period
        setIsRunning(true) // Sets The Information That It Is Running
        setIsStarted(true) // Sets The Information That It Is Started
    }, [])

    // Function For Pause
    const pause = useCallback(():void => {
        if(running_since.current === null) return

        accumulated_time.current += Date.now() - running_since.current // Sets The Accumulated Time
        running_since.current = null // Removes The Start Of The Current Running Period
        setIsRunning(false) // Sets The Information That It Isn't Running
        setElapsedTime(accumulated_time.current) // Sets The Elapsed Time
    }, [])

    // Function For Reset
    const reset = useCallback(():number => {
        const final_time:number = getElapsedTime() // Gets The Final Time In MS

        running_since.current = null // Removes The Start Of The Current Running Period
        accumulated_time.current = 0 // Sets The Accumulated Time
        setIsRunning(false) // Sets The Information That It Isn't Running
        setIsStarted(false) // Sets The Information That It Isn't Started
        setElapsedTime(0) // Sets The Elapsed Time

        return final_time
    }, [getElapsedTime])

    return { elapsed_time, is_running, is_started, start, pause, reset }
}