import { Platform } from "react-native"

type InteractionTask = (() => void)|{ run:() => void }|{ gen:() => Promise<void> }

interface CancellableTask {
    then:Promise<void>["then"],
    done:(...args:unknown[]) => void,
    cancel:() => void
}

// Function For Run A Task On The Next Tick
const runAfterInteractions = (task?:InteractionTask):CancellableTask => {
    let is_cancelled:boolean = false // Checks If It Is Cancelled

    // Gets The Promise
    const promise:Promise<void> = new Promise<void>((resolve) => {
        setTimeout(() => {
            if(is_cancelled) return

            if(typeof task === "function") task()
            else if(task && "run" in task) task.run()
            else if(task && "gen" in task) task.gen().catch(() => {})

            resolve()
        }, 0)
    })

    return {
        then: promise.then.bind(promise),
        done: () => {},
        cancel: () => {
            is_cancelled = true
        }
    }
}

// Defines The Interaction Manager
const interaction_manager:{
    runAfterInteractions:(task?:InteractionTask|undefined) => CancellableTask,
    createInteractionHandle:() => number,
    clearInteractionHandle:() => void,
    setDeadline:() => void
} = {
    runAfterInteractions,
    createInteractionHandle: ():number => 0,
    clearInteractionHandle: ():void => {},
    setDeadline: ():void => {}
}

// Function For Install The Interaction Manager Shim
export const installInteractionManagerShim = ():void => {
    if(Platform.OS === "web") return

    const react_native = require("react-native") as Record<string, unknown> // Gets The React Native

    Object.defineProperty(react_native, "InteractionManager", {
        configurable: true,
        enumerable: true,
        value: interaction_manager
    })
}