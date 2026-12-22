import { apiGet, apiPost } from "@/lib/api/client"
import { uploadWithProgress } from "@/lib/api/upload"
import { envelopeWith, isArrayOf, isBoolean, isNumber, isRecord, isString } from "@/lib/api/guards"

import type { ApiEnvelope, ApiResult } from "@/types/api"
import type { Activity, ActivitySummaryExercise, CustomTask, FriendActivity, FriendActivityId, FriendsActivityComment, OfficialTask } from "@/types/models"

export interface ActivityStats {
    latest_activity:Activity|null,
    longest_activity:Activity|null,
    average_activity_time:number,
    average_activity_time_formatted:string,
    activities_amount:number
}

const isActivity = (value:unknown):value is Activity => isRecord(value) && isString(value.end_time) && isNumber(value.elapsed_time) && isNumber(value.gained_xp) // Function For Check If It Is Activity

// Function For Get The Activity Stats
export const getActivityStats = (signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { activity:ActivityStats }>> => {
    return apiGet("get-activity/", { signal, guard: envelopeWith({ activity: (value:unknown):value is ActivityStats => isRecord(value) && isNumber(value.activities_amount) }) })
}

// Function For Get The Activity History
export const getActivityHistory = (signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { activity_history:Activity[] }>> => {
    return (
        // Sends The Request To The Get Activity History API
        apiGet("get-activity-history/", { 
            signal, 
            guard: envelopeWith({ activity_history: (value:unknown):value is Activity[] => isArrayOf(value, isActivity) }) 
        })
    )
}

export interface NewActivity {
    elapsed_time:number,
    gained_xp:number,
    type:string|null,
    day:number|null,
    training_plan_summary:ActivitySummaryExercise[]|null
}

export interface RecordedActivityResult extends ApiEnvelope {
    gained_xp:number,
    activity_id?:number|null
}

// Function For Record The Activity
export const recordActivity = (new_activity_data:NewActivity):Promise<ApiResult<RecordedActivityResult>> => (
    // Sends The Request To The New Activity API
    apiPost(
        "new-activity/", 
        { new_activity_data }
    )
)

export interface XpBoostState {
    xp_boost_expiration_time:string|null,
    is_xp_boost_available:boolean,
    is_xp_boost_active:boolean
}

// Function For Get The XP Boost
export const getXpBoost = (signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & XpBoostState>> => {
    return (
        // Sends The Request To The Get XP Boost API
        apiGet("get-xp-boost/", { 
            signal, 
            guard: envelopeWith({ is_xp_boost_available: isBoolean, is_xp_boost_active: isBoolean }) as (value:unknown) => value is ApiEnvelope & XpBoostState 
        })
    )
}

// Function For Activate XP Boost
export const activateXpBoost = ():Promise<ApiResult<ApiEnvelope & { xp_boost_expiration_time:string }>> => {
    return (
        // Sends The Request To The Use XP Boost API
        apiGet(
            "use-xp-boost/", 
            { guard: envelopeWith({ xp_boost_expiration_time: isString }) }
        )
    )
}

// Function For Get The Official Tasks
export const getOfficialTasks = (signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { official_tasks:OfficialTask[], official_tasks_remaining_hours:number }>> => {
    return (
        // Sends The Request To The Get Official Tasks API
        apiGet("get-official-tasks/", {
            signal,
            guard: envelopeWith({ official_tasks: (value:unknown):value is OfficialTask[] => isArrayOf(value, (task:unknown):task is OfficialTask => isRecord(task) && isString(task.data)), official_tasks_remaining_hours: isNumber })
        })
    )
}

export interface CompletedOfficialTask {
    progress_percentage:number,
    is_completed:boolean,
    first_completion:boolean,
    gained_xp:number
}

// Function For Complete The Official Task
export const completeOfficialTask = (task_data:string):Promise<ApiResult<ApiEnvelope & { task:CompletedOfficialTask }>> => {
    return (
        // Sends The Request To The Complete Official Task API
        apiPost("complete-official-task/", 
            { task_data }, 
            { guard: envelopeWith({ task: (value:unknown):value is CompletedOfficialTask => isRecord(value) && isNumber(value.progress_percentage) }) 
        })
    )
}

const isCustomTask = (value:unknown):value is CustomTask => isRecord(value) && isNumber(value.id) && isString(value.title) // Function For Check If It Is Custom Task

// Function For Get The Custom Tasks
export const getCustomTasks = (signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { custom_tasks:CustomTask[] }>> => {
    return (
        // Sends The Request To The Get Custom Tasks API
        apiGet("get-custom-tasks/", { 
            signal, 
            guard: envelopeWith({ custom_tasks: (value:unknown):value is CustomTask[] => isArrayOf(value, isCustomTask) }) 
        })
    )
}

// Function For Add The Custom Task
export const addCustomTask = (custom_task_title:string):Promise<ApiResult<ApiEnvelope & { custom_task:CustomTask }>> => {
    return (
        // Sends The Request To The Add Custom Task API
        apiPost(
            "add-custom-task/", 
            { custom_task_title }, 
            { guard: envelopeWith({ custom_task: isCustomTask }) }
        )
    )
}

// Function For Toggle The Custom Task
export const toggleCustomTask = (task_id:number):Promise<ApiResult<ApiEnvelope>> => (
    apiPost("toggle-complete-custom-task/", { task_id }) // Sends The Request To The Toggle Complete Custom Task API
)

// Function For Delete The Custom Task
export const deleteCustomTask = (task_id:number) => (
    apiPost("delete-custom-task/", { task_id }) // Sends The Request To The Delete Custom Task API
)

// Function For Delete The Completed Custom Tasks
export const deleteCompletedCustomTasks = (completed_custom_tasks_ids:number[]) => (
    apiPost("delete-completed-custom-tasks/", { completed_custom_tasks_ids }) // Sends The Request To The Delete Completed Custom Tasks API
)

// Function For Reorder Custom Tasks
export const reorderCustomTasks = (tasks_ids:number[]) => (
    apiPost("change-custom-tasks-order/", { tasks_ids }) // Sends The Request To The Change Custom Tasks Order API
)

// Function For Check If It Is Friend Activity
const isFriendActivity = (value:unknown):value is FriendActivity => {
    return isRecord(value) && isString(value.id) && isRecord(value.user) && isNumber(value.user.id) && isString(value.user.username) && Array.isArray(value.media) && isNumber(value.likes) && Array.isArray(value.likes_from_users) && isBoolean(value.allow_comments)
}

// Function For Check If It Is Comment
const isComment = (value:unknown):value is FriendsActivityComment => {
    return isRecord(value) && isNumber(value.id) && isString(value.comment) && isRecord(value.user) && isString(value.user.username) && isNumber(value.level)
}

export interface ActivityPage extends ApiEnvelope {
    activities:FriendActivity[],
    has_next:boolean
}

// Function For Get One Page Of The Friends Activity Feed (Own Activities And Activities Of Followed Users)
export const getFriendsActivity = (page:number, signal?:AbortSignal):Promise<ApiResult<ActivityPage>> => {
    // Sends The Request To The Get Friends Activity API
    return apiGet("get-friends-activity/", {
        query: { page },
        signal,
        guard: envelopeWith<{ activities:FriendActivity[], has_next:boolean }>({ activities: (value:unknown):value is FriendActivity[] => isArrayOf(value, isFriendActivity), has_next: isBoolean }),
    })
}

export interface ShareActivityResponse extends ApiEnvelope {
    activity_id:FriendActivityId
}

// Function For Share The Friends Activity
export const shareFriendsActivity = (form_data:FormData, onProgress:(progress:number) => void, signal?:AbortSignal):Promise<ApiResult<ShareActivityResponse>> => {
    return (
        // Sends The Request To The Upload Friends Activity API
        uploadWithProgress<ShareActivityResponse>(
            "upload-friends-activity/", 
            form_data, 
            { onProgress, signal }
        )
    )
}

// Function For Toggle The Friends Activity Like
export const toggleFriendsActivityLike = (activity_id:FriendActivityId) => (
    apiPost("toggle-friends-activity-like/", { activity_id }) // Sends The Request To The Toggle Friends Activity Like API
)

// Function For Delete The Friends Activity
export const deleteFriendsActivity = (activity_id:FriendActivityId) => (
    apiPost("delete-friends-activity/", { activity_id }) // Sends The Request To The Delete Friends Activity API
)

export type FriendsActivitySetting = "allow_comments"

// Function For Edit Friend Activity Settings
export const editFriendActivitySettings = (activity_id:FriendActivityId, setting:FriendsActivitySetting, value:boolean) => (
    // Sends The Request To The Edit Friends Activity Settings API
    apiPost("edit-friends-activity-settings/", { 
        activity_id, 
        setting, 
        action: value 
    })
)

export interface CommentsPage extends ApiEnvelope {
    visible_comments:FriendsActivityComment[],
    has_next:boolean
}

// Function For Get The Friend Activity Comments
export const getFriendsActivityComments = (activity_id:FriendActivityId, page:number, signal?:AbortSignal):Promise<ApiResult<CommentsPage>> => {
    // Sends The Request To The Get Friends Activity Comments API
    return apiGet("get-friends-activity-comments/", {
        query: { 
            activity_id, 
            page 
        },

        signal,
        guard: envelopeWith<{ visible_comments:FriendsActivityComment[], has_next:boolean }>({ visible_comments: (value:unknown):value is FriendsActivityComment[] => isArrayOf(value, isComment), has_next: isBoolean }),
    })
}

export interface AddedComment {
    id:number,
    user:{ id:number, username:string, profile_picture_name:string|null, subscription?:{ is_active:boolean }|null },
    creation_time:string,
    level:number
}

// Function For Add The Friends Activity Comment
export const addFriendsActivityComment = (activity_id:FriendActivityId, comment:string, parent_id:number|null):Promise<ApiResult<ApiEnvelope & { comment:AddedComment }>> => {
    // Sends The Request To The Add Friends Activity Comments API
    return apiPost("add-friends-activity-comment/", { activity_id, comment, parent_id }, {
        guard: envelopeWith({ comment: (value:unknown):value is AddedComment => isRecord(value) && isNumber(value.id) && isRecord(value.user) && isNumber(value.level) })
    })
}

// Function For Toggle The Friends Activity Comment Like
export const toggleFriendsActivityCommentLike = (comment_id:number) => (
    apiPost("toggle-friends-activity-comment-like/", { comment_id }) // Sends The Request To The Toggle Friends Activity Comment Like API
)

// Function For Delete The Friends Activity Comment
export const deleteFriendsActivityComment = (comment_id:number) => (
    apiPost("delete-friends-activity-comment/", { comment_id }) // Sends The Request To The Delete Friends Activity Comment API
)