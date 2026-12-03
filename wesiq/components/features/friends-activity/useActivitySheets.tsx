// The Sheets Every Activity List Needs (Comments, Options, Likes) Wired To The List's Update Functions

import { useCallback, useMemo, useState } from "react"
import CommentsSheet from "./CommentsSheet"
import ActivityMenuSheet from "./ActivityMenuSheet"
import UsersWhoLikedActivitySheet from "./UsersWhoLikedActivitySheet"
import { addFriendsActivityComment, deleteFriendsActivityComment, getFriendsActivityComments, toggleFriendsActivityCommentLike } from "@/lib/api/endpoints/activity"

import type { FriendActivity, FriendActivityAuthor, FriendActivityId, UserListItem } from "@/types/models"
import type { CommentsSource } from "./CommentsSheet"
import type { UsersWhoLikedActivityInfo } from "./UsersWhoLikedActivitySheet"

interface ActivitySheetsOptions {
    updateActivity:(activity:FriendActivity) => void,
    removeActivity:(activity_id:FriendActivityId) => void,
    updateAuthor?:(user_id:number, changes:Partial<FriendActivityAuthor>) => void, // Keeps The Author's Follow Button In Sync After A Follow From The Likes Sheet
    onRequireLogin:() => void
}

// Function For Create The Comments Source Of An Activity
const getActivityCommentsSource = (activity:FriendActivity):CommentsSource => ({
    key: `activity:${activity.id}`,
    comments_count: activity.comments_amount,
    allow_comments: activity.allow_comments,
    load: (page:number, signal?:AbortSignal) => getFriendsActivityComments(activity.id, page, signal),
    add: (comment:string, parent_id:number|null) => addFriendsActivityComment(activity.id, comment, parent_id),
    like: toggleFriendsActivityCommentLike,
    remove: deleteFriendsActivityComment,
})

// Function For The Activity Sheets Hook
export function useActivitySheets({ updateActivity, removeActivity, updateAuthor, onRequireLogin }:ActivitySheetsOptions) {
    const [comments_activity, setCommentsActivity] = useState<FriendActivity|null>(null) // Stores The Activity With Open Comments
    const [menu_activity, setMenuActivity] = useState<FriendActivity|null>(null) // Stores The Activity With Open Options
    const [users_who_liked_activity, setUsersWhoLikedActivity] = useState<UsersWhoLikedActivityInfo|null>(null) // Stores The Activity With Open Likes

    // Function For Update An Activity Everywhere (List And Open Sheets)
    const handleActivityChange = useCallback((activity:FriendActivity):void => {
        updateActivity(activity)
        setMenuActivity((current:FriendActivity|null) => current?.id === activity.id ? activity : current) // Sets The Menu Activity
        setCommentsActivity((current:FriendActivity|null) => current?.id === activity.id ? activity : current) // Sets The Comments Activity
    }, [updateActivity])

    const comments_source:CommentsSource|null = useMemo(() => comments_activity ? getActivityCommentsSource(comments_activity) : null, [comments_activity]) // Stable Between Renders

    // Gets The Sheets
    const sheets = (
        <>
            <CommentsSheet
                source = {comments_source}
                onClose = {() => setCommentsActivity(null)}
                onRequireLogin = {onRequireLogin}
                onCommentsCountChange = {(delta:number) => {
                    if(comments_activity) handleActivityChange({ ...comments_activity, comments_amount: Math.max(0, comments_activity.comments_amount + delta) })
                }}
            />

            <ActivityMenuSheet
                activity = {menu_activity}
                onClose = {() => setMenuActivity(null)}
                onActivityChange = {handleActivityChange}
                onActivityDeleted = {(activity:FriendActivity) => removeActivity(activity.id)}
            />

            <UsersWhoLikedActivitySheet
                activity = {users_who_liked_activity}
                onClose = {() => setUsersWhoLikedActivity(null)}
                onFollowChange = {(user:UserListItem) => updateAuthor?.(user.id, { has_follow: Boolean(user.has_follow), has_pending_follow_request: Boolean(user.has_pending_follow_request) })}
            />
        </>
    )

    return {
        sheets,
        handleActivityChange,
        openComments: useCallback((activity:FriendActivity) => setCommentsActivity(activity), []),
        openMenu: useCallback((activity:FriendActivity) => setMenuActivity(activity), []),
        openUsersWhoLikedActivity: useCallback((activity:FriendActivity) => setUsersWhoLikedActivity({ id: activity.id, author_username: activity.user.username }), []),
    }
}
