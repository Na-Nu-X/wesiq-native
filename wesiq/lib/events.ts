type EventMap = {
    training_plans_changed:void,
    posts_changed:void,
    activities_changed:void
}

type Listener<T> = (payload:T) => void

const listeners:{ [K in keyof EventMap]?:Set<Listener<EventMap[K]>> } = {} // Defines The Listeners

// Function For Subscribe To An Event
export const onAppEvent = <K extends keyof EventMap>(event:K, listener:Listener<EventMap[K]>):(() => void) => {
    const set:Set<Listener<EventMap[K]>> = (listeners[event] ??= new Set()) as Set<Listener<EventMap[K]>> // Gets The Set

    set.add(listener)

    return () => {
        set.delete(listener)
    }
}

// Function For Emit An Event
export const emitAppEvent = <K extends keyof EventMap>(event:K, ...payload:EventMap[K] extends void ? [] : [EventMap[K]]):void => {
    const set:Set<Listener<EventMap[K]>>|undefined = listeners[event] as Set<Listener<EventMap[K]>>|undefined // Gets The Set

    set?.forEach((listener) => listener(payload[0] as EventMap[K]))
}