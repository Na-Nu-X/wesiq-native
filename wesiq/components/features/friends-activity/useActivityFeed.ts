import { useCallback, useEffect, useRef, useState } from "react"
import { onAppEvent } from "@/lib/events"
import { getFriendsActivity } from "@/lib/api/endpoints/activity"

import type { ApiError, ApiResult } from "@/types/api"
import type { FriendActivity, FriendActivityAuthor, FriendActivityId } from "@/types/models"
import type { RefObject } from "react"
import type { ActivityPage } from "@/lib/api/endpoints/activity"

interface ActivityFeedState {
    activities:FriendActivity[],
    page:number,
    has_next:boolean,
    error:ApiError|null
}

export function useActivityFeed() {
    const [state, setState] = useState<ActivityFeedState|null>(null) // Stores The State
    const [is_refreshing, setIsRefreshing] = useState<boolean>(false) // Stores The Information If It Is Refreshing
    const [is_loading_more, setIsLoadingMore] = useState<boolean>(false) // Stores The Information If It Is Loading More
    const [load_more_error, setLoadMoreError] = useState<ApiError|null>(null) // Stores The Load More Error
    const request_id:RefObject<number> = useRef<number>(0) // Ignores Responses Of Outdated Requests
    const is_loading_more_reference:RefObject<boolean> = useRef<boolean>(false) // Stores The Is Loading More Reference

    // Function For Load The First Page
    const loadFirstPage = useCallback(async ():Promise<void> => {
        const id:number = ++request_id.current // Gets The ID
        const loaded_friends_activity_response:ApiResult<ActivityPage> = await getFriendsActivity(1) // Sends The Request To The Get Friends Activity API

        if(id !== request_id.current) return

        setLoadMoreError(null) // Sets The Load More Error

        // Sets The State
        setState(loaded_friends_activity_response.ok ? { 
            activities: loaded_friends_activity_response.data.activities, 
            page: 1, 
            has_next: loaded_friends_activity_response.data.has_next, 
            error: null 
        } : { 
            activities: [], 
            page: 1, 
            has_next: false, 
            error: loaded_friends_activity_response.error 
        })
    }, [])

    // Initializes The Load Of The First Page
    useEffect(() => {
        loadFirstPage() // Loads The First Page
    }, [loadFirstPage])

    // Function For Pull To Refresh
    const refresh = useCallback(async ():Promise<void> => {
        setIsRefreshing(true) // Sets The Information That It Is Refreshing
        await loadFirstPage() // Loads The First Page
        setIsRefreshing(false) // Sets The Information That It Isn't Refreshing
    }, [loadFirstPage])

    useEffect(() => onAppEvent("activities_changed", () => { loadFirstPage() }), [loadFirstPage]) // Initializes The Silent Reload When An Activity Is Shared Or Deleted

    // Function For Load More
    const loadMore = useCallback(async (is_retry:boolean = false):Promise<void> => {
        if(!state || !state.has_next || is_loading_more_reference.current) return
        if(load_more_error && is_retry !== true) return

        is_loading_more_reference.current = true // Sets The Is Loading More Reference
        setIsLoadingMore(true) // Sets The Information That It Is Loading More
        setLoadMoreError(null) // Sets The Load More Error
        const id:number = request_id.current // Gets The ID
        const loaded_friends_activity_response:ApiResult<ActivityPage> = await getFriendsActivity(state.page + 1) // Sends The Request To The Get Friends Activity API
        is_loading_more_reference.current = false // Sets The Is Loading More Reference
        setIsLoadingMore(false) // Sets The Information That It Isn't Loading More

        if(id !== request_id.current) return

        if(!loaded_friends_activity_response.ok) {
            setLoadMoreError(loaded_friends_activity_response.error) // Sets The Load More Error
            return
        }

        // Sets The State
        setState((previous:ActivityFeedState|null) => {
            if(!previous) return previous

            const known:Set<FriendActivityId> = new Set(previous.activities.map((activity:FriendActivity) => activity.id)) // Gets The Known Activities
            const new_activities:FriendActivity[] = loaded_friends_activity_response.data.activities.filter((activity:FriendActivity) => !known.has(activity.id)) // Gets The New Activities

            return { 
                ...previous, 
                
                activities: [
                    ...previous.activities, 
                    ...new_activities
                ], 
                
                page: previous.page + 1, 
                has_next: loaded_friends_activity_response.data.has_next 
            }
        })
    }, [state, load_more_error])

    // Function For Update The Activity
    const updateActivity = useCallback((activity:FriendActivity):void => {
        setState((previous:ActivityFeedState|null) => previous ? { ...previous, activities: previous.activities.map((one_activity:FriendActivity) => one_activity.id === activity.id ? activity : one_activity) } : previous) // Sets The State
    }, [])

    // Function For Update The Author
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