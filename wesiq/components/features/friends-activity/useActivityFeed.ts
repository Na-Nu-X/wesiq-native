// Friends Activity Feed: First Page, Pull To Refresh, Infinite Scroll And Local Updates

import { useCallback, useEffect, useRef, useState } from "react"
import { onAppEvent } from "@/lib/events"
import { getFriendsActivity } from "@/lib/api/endpoints/activity"

import type { ApiError } from "@/types/api"
import type { FriendActivity, FriendActivityAuthor, FriendActivityId } from "@/types/models"

interface ActivityFeedState {
    activities:FriendActivity[],
    page:number,
    has_next:boolean,
    error:ApiError|null
}

// Function For The Activity Feed Hook
export function useActivityFeed() {
    const [state, setState] = useState<ActivityFeedState|null>(null) // Stores The State (Null Until The First Page Loads)
    const [is_refreshing, setIsRefreshing] = useState<boolean>(false) // Stores If It Is Refreshing
    const [is_loading_more, setIsLoadingMore] = useState<boolean>(false) // Stores If It Is Loading More
    const [load_more_error, setLoadMoreError] = useState<ApiError|null>(null) // Stores The Load More Error (Stops Automatic Loading Until The User Retries)
    const request_id = useRef<number>(0) // Ignores Responses Of Outdated Requests
    const is_loading_more_reference = useRef<boolean>(false) // Blocks A Second Request Before The State Updates (onEndReached Fires Several Times)

    // Function For Load The First Page
    const loadFirstPage = useCallback(async ():Promise<void> => {
        const id:number = ++request_id.current // Gets The ID
        const response = await getFriendsActivity(1) // Sends The Request
        if(id !== request_id.current) return

        setLoadMoreError(null) // Sets The Load More Error

        setState(response.ok
            ? { activities: response.data.activities, page: 1, has_next: response.data.has_next, error: null }
            : { activities: [], page: 1, has_next: false, error: response.error })
    }, [])

    // Initializes The Load Of The First Page (State Is Set Only After The Response)
    useEffect(() => {
        loadFirstPage()
    }, [loadFirstPage])

    // Function For Pull To Refresh
    const refresh = useCallback(async ():Promise<void> => {
        setIsRefreshing(true) // Sets The Refreshing State
        await loadFirstPage()
        setIsRefreshing(false) // Sets The Refreshing State
    }, [loadFirstPage])

    // Initializes The Silent Reload When An Activity Is Shared Or Deleted (refresh Would Scroll To The Top On iOS)
    useEffect(() => onAppEvent("activities_changed", () => { loadFirstPage() }), [loadFirstPage])

    // Function For Load The Next Page (is_retry Loads Again After A Failed Page)
    const loadMore = useCallback(async (is_retry:boolean = false):Promise<void> => {
        if(!state || !state.has_next || is_loading_more_reference.current) return
        if(load_more_error && is_retry !== true) return // A Failed Page Would Otherwise Be Requested Again On Every Scroll Event

        is_loading_more_reference.current = true
        setIsLoadingMore(true) // Sets The Loading More State
        setLoadMoreError(null) // Sets The Load More Error
        const id:number = request_id.current // Gets The ID
        const response = await getFriendsActivity(state.page + 1) // Sends The Request
        is_loading_more_reference.current = false
        setIsLoadingMore(false) // Sets The Loading More State

        if(id !== request_id.current) return

        if(!response.ok) {
            setLoadMoreError(response.error) // Sets The Load More Error
            return
        }

        setState((previous:ActivityFeedState|null) => {
            if(!previous) return previous

            const known:Set<FriendActivityId> = new Set(previous.activities.map((activity:FriendActivity) => activity.id)) // Gets The Already Loaded IDs
            const new_activities:FriendActivity[] = response.data.activities.filter((activity:FriendActivity) => !known.has(activity.id)) // Gets The New Activities (A New Activity Shifts The Pages)

            return { ...previous, activities: [...previous.activities, ...new_activities], page: previous.page + 1, has_next: response.data.has_next }
        })
    }, [state, load_more_error])

    // Function For Replace One Activity
    const updateActivity = useCallback((activity:FriendActivity):void => {
        setState((previous:ActivityFeedState|null) => previous ? { ...previous, activities: previous.activities.map((other:FriendActivity) => other.id === activity.id ? activity : other) } : previous) // Sets The State
    }, [])

    // Function For Update The Author On All Their Activities (Follow State)
    const updateAuthor = useCallback((user_id:number, changes:Partial<FriendActivityAuthor>):void => {
        setState((previous:ActivityFeedState|null) => previous ? { ...previous, activities: previous.activities.map((activity:FriendActivity) => activity.user.id === user_id ? { ...activity, user: { ...activity.user, ...changes } } : activity) } : previous) // Sets The State
    }, [])

    // Function For Remove An Activity
    const removeActivity = useCallback((activity_id:FriendActivityId):void => {
        setState((previous:ActivityFeedState|null) => previous ? { ...previous, activities: previous.activities.filter((activity:FriendActivity) => activity.id !== activity_id) } : previous) // Sets The State
    }, [])

    const is_loading:boolean = state === null // Stores The Information If The First Page Is Loading

    return {
        activities: state?.activities ?? [],
        error: state?.error ?? null,
        has_next: state?.has_next ?? false,
        is_loading,
        is_refreshing,
        is_loading_more,
        load_more_error,
        refresh,
        loadMore,
        updateActivity,
        updateAuthor,
        removeActivity,
    }
}
