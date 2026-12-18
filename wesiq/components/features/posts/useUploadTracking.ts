import { useCallback, useEffect, useRef, useState } from "react"
import { apiGet } from "@/lib/api/client"
import { isRecord } from "@/lib/api/guards"
import { emitAppEvent } from "@/lib/events"
import { getStoredJson, removeStoredValue, setStoredJson } from "@/lib/storage"
import { getProcessingPosts } from "@/lib/api/endpoints/posts"

import type { ProcessingPost } from "@/types/models"
import type { CompressTask } from "@/components/features/upload-post/UploadPostSheet"
import type { RefObject } from "react"
import type { ApiEnvelope, ApiResult } from "@/types/api"

export type TaskState = "PENDING"|"PROGRESS"|"SUCCESS"|"FAILURE"

export interface TrackedTask {
    task_id:string,
    post_id:string,
    post_media_id:number,
    progress:number,
    state:TaskState
}

const POLL_INTERVAL_MS:number = 1500 // Defines The Poll Interval MS

// Function For Check If Compress Task List
const isCompressTaskList = (value:unknown):value is CompressTask[] => {
    return (
        Array.isArray(value) && value.every((task) => isRecord(task) && typeof task.task_id === "string")
    )
}

const toTracked = (task:CompressTask):TrackedTask => ({ task_id: task.task_id, post_id: String(task.post_id), post_media_id: Number(task.post_media_id), progress: 0, state: "PENDING" }) // Function For Create A Tracked Task

export function useUploadTracking(is_enabled:boolean) {
    const [tasks, setTasks] = useState<CompressTask[]>([]) // Stores The Tasks
    const [tracked, setTracked] = useState<TrackedTask[]>([]) // Stores The Tracked Tasks
    const [processing_posts, setProcessingPosts] = useState<ProcessingPost[]>([]) // Stores The Processing Posts
    const is_polling:RefObject<boolean> = useRef<boolean>(false) // Stores The Information If It Is Polling (Prevents Overlapping Polls)

    // Function For Load The Processing Posts
    const loadProcessingPosts = useCallback(async ():Promise<void> => {
        // Sends The Request To The Get Processing Posts API
        const loaded_processing_posts_response:ApiResult<ApiEnvelope & {
            processing_posts:ProcessingPost[]
        }> = await getProcessingPosts()

        if(loaded_processing_posts_response.ok) setProcessingPosts(loaded_processing_posts_response.data.processing_posts) // Sets The Processing Posts
    }, [])

    // Initializes The Restore Of Stored Tasks And The First Load
    useEffect(() => {
        if(!is_enabled) return

        // Gets The Processing Posts From The Sotrage
        getStoredJson("processing_posts", isCompressTaskList, []).then((stored:CompressTask[]) => {
            setTasks(stored) // Sets The Tasks
            setTracked(stored.map(toTracked)) // Sets The Tracked Tasks
        })

        // Gets The Processing Posts
        getProcessingPosts().then((response:ApiResult<ApiEnvelope & {
            processing_posts:ProcessingPost[]
        }>) => {
            if(response.ok) setProcessingPosts(response.data.processing_posts) // Sets The Processing Posts
        })
    }, [is_enabled])

    // Initializes The Polling While Tasks Are Unfinished
    useEffect(() => {
        if(!is_enabled || tasks.length === 0) return

        // Creates The Interval
        const interval:ReturnType<typeof setInterval> = setInterval(async () => {
            if(is_polling.current) return

            is_polling.current = true // Sets The Information That It Is Polling

            try {
                const loaded_upload_progress_response:ApiResult<ApiEnvelope>[] = await Promise.all(tasks.map((one_task:CompressTask) => apiGet(`get-upload-progress/${encodeURIComponent(one_task.task_id)}/`))) // Sends The Request To The Get Upload Progress API
                const finished_ids:Set<string> = new Set() // Stores The Finished IDs
                const updates:Map<string, { state:TaskState, progress:number }> = new Map() // Gets The Updates

                loaded_upload_progress_response.forEach((result:ApiResult<ApiEnvelope>, index:number) => {
                    const task:CompressTask|undefined = tasks[index] // Gets The Task

                    if(!task || !result.ok) return

                    const upload_progress:unknown = (result.data as unknown as Record<string, unknown>).upload_progress // Gets The Upload Progress
                    if(!isRecord(upload_progress)) return

                    const state:TaskState = String(upload_progress.state).toUpperCase() as TaskState // Gets The State
                    const progress:number = state === "SUCCESS" ? 100 : typeof upload_progress.progress === "number" ? upload_progress.progress : 0 // Gets The Progress

                    updates.set(task.task_id, { state, progress })
                    if(state === "SUCCESS" || state === "FAILURE") finished_ids.add(task.task_id) // Adds The Finished Task
                })

                setTracked((previous:TrackedTask[]) => previous.map((one_task:TrackedTask) => updates.has(one_task.task_id) ? { ...one_task, ...updates.get(one_task.task_id) } : one_task)) // Sets The Tracked Tasks

                if(finished_ids.size > 0) {
                    const remaining_tasks:CompressTask[] = tasks.filter((one_task:CompressTask) => !finished_ids.has(one_task.task_id)) // Gets The Remaining Tasks
                    setTasks(remaining_tasks) // Sets The Tasks

                    if(remaining_tasks.length === 0) await removeStoredValue("processing_posts") // Removes The Processing Posts From The Sotrage
                    else await setStoredJson("processing_posts", remaining_tasks) // Sets The Processing Posts To The Sotrage

                    await loadProcessingPosts() // Loads The Processing Posts
                    emitAppEvent("posts_changed")
                }
            }

            finally {
                is_polling.current = false // Sets The Information That It Isn't Polling
            }
        }, POLL_INTERVAL_MS)

        return () => clearInterval(interval) // Clears The Interval
    }, [is_enabled, tasks, loadProcessingPosts])

    // Function For Add Tasks (After An Upload)
    const addTasks = useCallback(async (new_tasks:CompressTask[]):Promise<void> => {
        const stored_tasks:CompressTask[] = await getStoredJson("processing_posts", isCompressTaskList, []) // Gets The Stored Tasks
        const known_tasks:Set<string> = new Set(stored_tasks.map((one_task:CompressTask) => one_task.task_id)) // Gets The Known Tasks
        const combined_tasks:CompressTask[] = [...stored_tasks, ...new_tasks.filter((one_task:CompressTask) => !known_tasks.has(one_task.task_id))] // Gets The Combined Tasks

        await setStoredJson("processing_posts", combined_tasks) // Sets The Processing Posts To The Sotrage

        setTasks(combined_tasks) // Sets The Tasks

        // Sets The Tracked Tasks
        setTracked((previous:TrackedTask[]) => {
            const tracked_ids:Set<string> = new Set(previous.map((one_task:TrackedTask) => one_task.task_id)) // Gets The Tracked IDs

            return [
                ...previous, 
                ...new_tasks.filter((one_task:CompressTask) => !tracked_ids.has(one_task.task_id)).map(toTracked)
            ]
        })

        await loadProcessingPosts() // Loads The Processing Posts
    }, [loadProcessingPosts])

    return { 
        processing_posts, 
        tracked, 
        addTasks, 
        reloadProcessingPosts: loadProcessingPosts 
    }
}