import { apiPost } from "@/lib/api/client"
import { envelopeWith, isArrayOf, isNumber, isRecord, isString } from "@/lib/api/guards"

import type { ApiEnvelope, ApiResult } from "@/types/api"
import type { FriendActivityId, PostId, UserListItem } from "@/types/models"

export interface SearchedUser extends UserListItem {
    friend_code?:string|null,
    followers?:number
}

const isSearchedUser = (value:unknown):value is SearchedUser => isRecord(value) && isNumber(value.id) && isString(value.username) // Function For Check If It Is Searched User
const usersGuard = envelopeWith({ users: (value:unknown):value is SearchedUser[] => isArrayOf(value, isSearchedUser) }) // Defines The Users Guard

// Function For Load The Recently Opened Users
export const loadFirstUsers = (history:string[], signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { users:SearchedUser[] }>> => {
    // Sends The Request To The Load First Users API
    return apiPost("load-first-users/", 
        history, 
        
        { 
            signal, 
            guard: usersGuard 
        }
    )
}

// Function For Search Users (By Name, Username Or Friend Code)
export const searchUsers = (searched_text:string, signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { users:SearchedUser[] }>> => {
    return apiPost("search-users/", { searched_text }, { signal, guard: usersGuard }) // Sends The Request To The Search Users API
}

// Function For Toggle Follow
export const toggleFollow = (user_to_follow_id:number):Promise<ApiResult<ApiEnvelope>> => {
    return apiPost("toggle-follow/", { user_to_follow_id }) // Sends The Request To The Toggle Follow API
}

// Function For Remove The Follower
export const removeFollower = (removed_follower_id:number):Promise<ApiResult<ApiEnvelope>> => {
    return apiPost("remove-follower/", { removed_follower_id }) // Sends The Request To The Remove Follower API
}

// Function For Approve The Follow Request
export const approveFollowRequest = (follow_request_id:number):Promise<ApiResult<ApiEnvelope>> => {
    return apiPost("approve-follow-request/", { follow_request_id }) // Sends The Request To The Approve Follow Request API
}

// Function For Reject The Follow Request
export const rejectFollowRequest = (follow_request_id:number):Promise<ApiResult<ApiEnvelope>> => {
    return apiPost("reject-follow-request/", { follow_request_id }) // Sends The Request To The Reject Follow Request API
}

const isLikingUser = (value:unknown):value is UserListItem => isRecord(value) && isNumber(value.id) && isString(value.username) // Function For Check If It Is Liking User
const likingUsersGuard = envelopeWith({ users: (value:unknown):value is UserListItem[] => isArrayOf(value, isLikingUser) }) // Defines The Liking Users Guard

// Function For Get The Users Who Liked The Post
export const getUsersWhoLikedPost = (post_id:PostId, signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { users:UserListItem[] }>> => {
    return apiPost("get-users-who-liked-post/", { post_id }, { signal, guard: likingUsersGuard }) // Sends The Request To The Get Users Who Liked Post API
}

// Function For Get The Users Who Liked The Activity
export const getUsersWhoLikedActivity = (activity_id:FriendActivityId, signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { users:UserListItem[] }>> => {
    return apiPost("get-users-who-liked-activity/", { activity_id }, { signal, guard: likingUsersGuard }) // Sends The Request To The Get Users Who Liked Activity API
}

export type FollowState = "not_following"|"following"|"requested"

export interface FollowRelationFlags {
    private_account?:boolean,
    has_follow?:boolean,
    has_pending_follow_request?:boolean
}

// Function For Get The Follow State
export const getFollowState = (user:FollowRelationFlags):FollowState => {
    if(user.has_follow) return "following"
    if(user.has_pending_follow_request) return "requested"
    return "not_following"
}

// Function For Get The Toggled Follow Flags
export const getToggledFollowFlags = (user:FollowRelationFlags):Required<Pick<FollowRelationFlags, "has_follow"|"has_pending_follow_request">> => {
    const state:FollowState = getFollowState(user) // Gets The Current State

    if(state === "following" || state === "requested") return { 
        has_follow: false, 
        has_pending_follow_request: false 
    }

    if(user.private_account) return { 
        has_follow: false, 
        has_pending_follow_request: true 
    }

    return { 
        has_follow: true, 
        has_pending_follow_request: false 
    }
}