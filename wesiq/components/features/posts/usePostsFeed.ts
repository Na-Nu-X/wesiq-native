import { useCallback, useEffect, useRef, useState } from "react"
import { getPosts } from "@/lib/api/endpoints/posts"
import { onAppEvent } from "@/lib/events"

import type { ApiError, ApiResult } from "@/types/api"
import type { Post, PostAuthor } from "@/types/models"
import type { RefObject } from "react"
import type { PostsPage } from "@/lib/api/endpoints/posts"

interface FeedState {
    query:string,
    posts:Post[],
    page:number,
    has_next:boolean,
    error:ApiError|null
}

export function usePostsFeed(search_query:string) {
    const [state, setState] = useState<FeedState|null>(null) // Stores The State
    const [is_refreshing, setIsRefreshing] = useState<boolean>(false) // Stores The Information If It Is Refreshing
    const [is_loading_more, setIsLoadingMore] = useState<boolean>(false) // Stores The Information If It Is Loading More
    const [load_more_error, setLoadMoreError] = useState<ApiError|null>(null) // Stores The Load More Error
    const request_id:RefObject<number> = useRef<number>(0) // Gets The Request ID
    const is_loading_more_reference:RefObject<boolean> = useRef<boolean>(false) // Stores The Is Loading More Reference

    // Function For Load The First Page
    const loadFirstPage = useCallback(async (query:string):Promise<void> => {
        const id:number = ++request_id.current // Gets The ID
        const loaded_posts_response:ApiResult<PostsPage> = await getPosts(1, query) // Sends The Request To The Get Posts API

        if(id !== request_id.current) return

        setLoadMoreError(null) // Sets The Load More Error
        
        // Sets The State
        setState(loaded_posts_response.ok ? { 
            query, 
            posts: loaded_posts_response.data.posts, 
            page: 1, 
            has_next: loaded_posts_response.data.has_next, 
            error: null 
        } : { 
            query, 
            posts: [], 
            page: 1, 
            has_next: false, 
            error: loaded_posts_response.error 
        })
    }, [])

    // Initializes The Load Of The First Page
    useEffect(() => {
        loadFirstPage(search_query) // Loads The First Page
    }, [search_query, loadFirstPage])

    // Function For Pull To Refresh
    const refresh = useCallback(async ():Promise<void> => {
        setIsRefreshing(true) // Sets The Information That It Is Refreshing
        await loadFirstPage(search_query) // Loads The First Page
        setIsRefreshing(false) // Sets The Information That It Isn't Refreshing
    }, [search_query, loadFirstPage])

    useEffect(() => onAppEvent("posts_changed", () => { refresh() }), [refresh]) // Initializes The Silent Reload When The Post Is Uploaded, Processed Or Deleted

    // Function For Load More
    const loadMore = useCallback(async (is_retry:boolean = false):Promise<void> => {
        if(!state || !state.has_next || is_loading_more_reference.current || state.query !== search_query) return
        if(load_more_error && is_retry !== true) return

        is_loading_more_reference.current = true // Sets The Is Loading More Reference
        setIsLoadingMore(true) // Sets The Information That It Is Loading More
        setLoadMoreError(null) // Sets The Load More Error
        const id:number = request_id.current // Gets The ID
        const loaded_posts_response:ApiResult<PostsPage> = await getPosts(state.page + 1, search_query) // Sends The Request To The Get Posts API
        is_loading_more_reference.current = false // Sets The Is Loading More Reference
        setIsLoadingMore(false) // Sets The Information That It Isn't Loading More

        if(id !== request_id.current) return

        if(!loaded_posts_response.ok) {
            setLoadMoreError(loaded_posts_response.error) // Sets The Load More Error
            return
        }

        // Sets The State
        setState((previous:FeedState|null) => {
            if(!previous) return previous

            const known:Set<string> = new Set(previous.posts.map((post:Post) => post.id)) // Gets The Known Posts

            return { 
                ...previous, 
                
                posts: [
                    ...previous.posts, 
                    ...loaded_posts_response.data.posts.filter((one_post:Post) => !known.has(one_post.id))
                ], 
                    
                page: previous.page + 1, 
                has_next: loaded_posts_response.data.has_next 
            }
        })
    }, [state, load_more_error, search_query])

    // Function For Update The Post
    const updatePost = useCallback((post:Post):void => {
        setState((previous:FeedState|null) => previous ? { ...previous, posts: previous.posts.map((one_post:Post) => one_post.id === post.id ? post : one_post) } : previous) // Sets The State
    }, [])

    // Function For Update The Author
    const updateAuthor = useCallback((user_id:number, changes:Partial<PostAuthor>):void => {
        setState((previous:FeedState|null) => previous ? { ...previous, posts: previous.posts.map((post:Post) => post.user.id === user_id ? { ...post, user: { ...post.user, ...changes } } : post) } : previous) // Sets The State
    }, [])

    // Function For Remove The Post
    const removePost = useCallback((post_id:string):void => {
        setState((previous) => previous ? { ...previous, posts: previous.posts.filter((post:Post) => post.id !== post_id) } : previous) // Sets The State
    }, [])

    const is_loading:boolean = state === null || state.query !== search_query // Stores The Information If The First Page Is Loading

    return { 
        posts: is_loading || !state ? [] : state.posts, 
        error: state?.error ?? null, 
        has_next: state?.has_next ?? false, 
        is_loading, 
        is_refreshing, 
        is_loading_more, 
        load_more_error, 
        refresh, 
        loadMore, 
        updatePost, 
        updateAuthor, 
        removePost 
    }
}