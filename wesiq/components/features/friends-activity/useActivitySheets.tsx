import { useCallback, useMemo, useState } from "react"
import CommentsSheet from "./CommentsSheet"
import ActivityMenuSheet from "./ActivityMenuSheet"
import UsersWhoLikedActivitySheet from "./UsersWhoLikedActivitySheet"
import { addFriendsActivityComment, deleteFriendsActivityComment, getFriendsActivityComments, toggleFriendsActivityCommentLike } from "@/lib/api/endpoints/activity"

import type { FriendActivity, FriendActivityAuthor, FriendActivityId, UserListItem } from "@/types/models"
import type { CommentsSource } from "./CommentsSheet"
import type { UsersWhoLikedActivityInfo } from "./UsersWhoLikedActivitySheet"
import type { JSX } from "react"

interface ActivitySheetsOptions {
    updateActivity:(activity:FriendActivity) => void,
    removeActivity:(activity_id:FriendActivityId) => void,
    updateAuthor?:(user_id:number, changes:Partial<FriendActivityAuthor>) => void,
    onRequireLogin:() => void
}

// Function For Get The Activity Comments Source
const getActivityCommentsSource = (activity:FriendActivity):CommentsSource => ({
    key: `activity:${activity.id}`,
    comments_count: activity.comments_amount,
    allow_comments: activity.allow_comments,
    load: (page:number, signal?:AbortSignal) => getFriendsActivityComments(activity.id, page, signal),
    add: (comment:string, parent_id:number|null) => addFriendsActivityComment(activity.id, comment, parent_id),
    like: toggleFriendsActivityCommentLike,
    remove: deleteFriendsActivityComment
})

export function useActivitySheets({ updateActivity, removeActivity, updateAuthor, onRequireLogin }:ActivitySheetsOptions) {
    const [comments_activity, setCommentsActivity] = useState<FriendActivity|null>(null) // Stores The Comments Activity
    const [menu_activity, setMenuActivity] = useState<FriendActivity|null>(null) // Stores The Menu Activity
    const [users_who_liked_activity, setUsersWhoLikedActivity] = useState<UsersWhoLikedActivityInfo|null>(null) // Stores The Users Who Liked Activity

    // Function For Handle The Activity Change
    const handleActivityChange = useCallback((activity:FriendActivity):void => {
        updateActivity(activity) // Updates The Activity
        setMenuActivity((current:FriendActivity|null) => current?.id === activity.id ? activity : current) // Sets The Menu Activity
        setCommentsActivity((current:FriendActivity|null) => current?.id === activity.id ? activity : current) // Sets The Comments Activity
    }, [updateActivity])

    const comments_source:CommentsSource|null = useMemo(() => comments_activity ? getActivityCommentsSource(comments_activity) : null, [comments_activity]) // Gets The Comments Source

    // Gets The Sheets
    const sheets:JSX.Element = (
        <>
            <CommentsSheet
                source = {comments_source}
                onClose = {() => setCommentsActivity(null)}
                onRequireLogin = {onRequireLogin}

                onCommentsCountChange = {(delta:number) => {
                    if(comments_activity) {
                        handleActivityChange({ 
                            ...comments_activity, 
                            comments_amount: Math.max(0, comments_activity.comments_amount + delta) 
                        })
                    }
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