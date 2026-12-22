export type ISODateString = string
export type PostId = string
export type ExerciseUnit = "reps"|"seconds"|"steps"
export type Day = 0|1|2|3|4|5|6
export type SubscriptionPlan = "free"|"basic"|"premium"
export type UserRole = "user"|"admin"|"developer"

export interface SubscriptionInfo {
    plan?:SubscriptionPlan,
    is_active:boolean
}

export interface UserSummary {
    id:number,
    username:string,
    profile_picture_name:string|null,
    subscription?:SubscriptionInfo|null
}

export interface UserListItem extends UserSummary {
    first_name:string|null,
    last_name:string|null,
    private_account?:boolean,
    has_follow?:boolean,
    has_pending_follow_request?:boolean
}

export interface FollowRequest {
    id:number,
    from_user:UserListItem,
    status?:string,
    created_at:ISODateString
}

export interface LoggedInUser {
    id:number,
    first_name:string|null,
    last_name:string|null,
    username:string,
    role:UserRole,
    profile_picture_name:string|null,
    friend_code:string,
    saved_posts:PostId[],
    private_account:boolean,
    follow_requests:FollowRequest[]|null,
    followers_amount:number,
    subscription:SubscriptionInfo|null,
    data_saving_mode:boolean,
    saved_official_training_plans:string[]
}

export interface FollowerRelation {
    from_user:UserListItem,
    status:string,
    created_at:ISODateString
}

export interface MutualFollower {
    id:number,
    first_name?:string,
    last_name?:string,
    username:string,
    profile_picture_name:string,
    subscription?:SubscriptionInfo|null
}

export interface FollowingRelation {
    to_user:UserListItem,
    status:string,
    created_at:ISODateString
}

export interface BioLink {
    id:number,
    url:string
}

export interface Badge {
    title:string,
    data:string
}

export interface ProfilePostPreview {
    id:PostId,
    public_visibility?:boolean,
    allow_comments?:boolean,
    hide_likes?:boolean,
    created_at:ISODateString,
    media:PostMediaPreview[]
}

export interface Profile {
    id:number,
    first_name:string|null,
    last_name:string|null,
    username:string,
    email_address:string|null,
    phone_number:string|null,
    role:UserRole,
    profile_picture_name:string|null,
    creation_time:ISODateString,
    friend_code:string,
    bio:string|null,
    bio_links:BioLink[],
    xp:number,
    activity_streak:number,
    max_activity_streak:number,
    has_already_increased_activity_streak:boolean,
    private_account:boolean,
    data_saving_mode:boolean|null,
    followers:FollowerRelation[],
    following:FollowingRelation[],
    mutual_followers:MutualFollower[],
    mutual_followers_count:number,
    has_follow:boolean,
    has_pending_follow_request:boolean,
    posts:ProfilePostPreview[],
    saved_posts:ProfilePostPreview[]|null,
    unread_messages_amount:number|null,
    subscription:SubscriptionInfo|null,
    total_transactions_amount:number,
    level:number,
    years_since_registration:number,
    total_activities:number,
    total_received_likes:number,
    post_comments:unknown[],
    badges:Badge[]
}

export interface PostMediaPreview {
    id:number,
    file:string|null,
    thumbnail:string|null,
    is_video:boolean,
    is_muted?:boolean
}

export interface PostMedia extends PostMediaPreview {
    is_muted:boolean,
    average_watch_time:number|null,
    video_views:number|null,
    video_duration?:number|null,
    sprite_sheet:string|null,
    vtt_file:string|null
}

export interface PostAuthor extends UserListItem {
    following:number[],
    followers:number[],
    private_account:boolean,
    has_follow:boolean,
    has_pending_follow_request:boolean
}

export interface TaggedUser {
    id:number,
    first_name:string|null,
    last_name:string|null,
    username:string
}

export interface Coordinates {
    latitude:string,
    longitude:string
}

export interface Post {
    id:PostId,
    user:PostAuthor,
    description:string|null,
    tagged_users:TaggedUser[],
    added_hashtags:string[],
    location:string|null,
    coordinates:Coordinates|null,
    public_visibility:boolean,
    allow_comments:boolean,
    hide_likes:boolean,
    likes:number,
    likes_from_users:number[],
    created_at:ISODateString,
    media:PostMedia[],
    views:number,
    comments_amount:number
}

export interface PostComment {
    id:number,
    user:UserListItem,
    comment:string,
    likes:number,
    likes_from_users:number[],
    creation_time:ISODateString,
    parent_id:number|null,
    reports_from_users?:number[],
    level:number
}

export interface ProcessingMedia {
    id:number,
    file:string|null,
    thumbnail:string|null,
    is_video:boolean,
    original_filename:string,
    original_size:number
}

export interface ProcessingPost extends Omit<Post, "media"|"likes"|"likes_from_users"|"views"|"comments_amount"> {
    media:ProcessingMedia[]
}

export interface SharedPost {
    id:PostId,
    user:UserSummary,
    description:string|null,
    public_visibility:boolean,
    allow_comments:boolean,
    hide_likes:boolean,
    likes:number,
    comments:number,
    created_at:ISODateString,
    media:PostMediaPreview|null
}

export type AttachmentType = "image"|"video"|"audio"|"pdf"|"doc"|"excel"|"powerpoint"|"archive"|"text"|"file"

export interface Attachment {
    attachment_url:string,
    attachment_thumbnail:string|null,
    attachment_type:AttachmentType,
    original_filename:string,
    original_size:number,
    compressed_size:number
}

export interface VoiceMessage {
    id:number,
    file:string,
    duration:number,
    waveform:number[]
}

export interface MessageReaction {
    user:{ username:string },
    emoji:string
}

export type ChatMessageType = "text"|"post"|"article"|"voice"|"system"|"poll"

export interface ChatPollOption {
    id:number,
    text:string,
    votes_count:number,
    voter_ids:number[]
}

export interface ChatPoll {
    id:number,
    question:string,
    allow_multiple:boolean,
    is_closed:boolean,
    total_voters:number,
    options:ChatPollOption[]
}

export interface ChatReplyPreview {
    id:number,
    message_type:ChatMessageType,
    content:string|null,
    has_attachments:boolean,
    sender:{ id:number, username:string }|null
}

export interface ChatMessage {
    id:number,
    room_id?:number|null,
    message_type?:ChatMessageType,
    sender:UserSummary,
    content:string|null,
    attachments:Attachment[],
    post:SharedPost|null,
    voice_message:VoiceMessage|null,
    article:Article|null,
    poll?:ChatPoll|null,
    is_read:boolean,
    is_edited:boolean,
    formatted_time:string,
    is_sender:boolean,
    message_reactions:MessageReaction[],
    is_older_than_15_minutes:boolean,
    is_older_than_1_day:boolean,
    reply_on?:ChatReplyPreview|null
}

export interface ChatReceiver extends UserListItem {
    private_account:boolean,
    has_follow:boolean,
    is_muted:boolean
}

export interface ChatPreview {
    id:number,
    sender:UserSummary,
    content?:string|null
}

export type ChatRoomRole = "admin"|"member"

export interface ChatRoomMember extends UserSummary {
    first_name:string|null,
    last_name:string|null,
    role:ChatRoomRole
}

export interface ChatRoom {
    id:number,
    is_group:boolean,
    name:string|null,
    avatar:string|null,
    created_by_id:number|null,
    my_role:ChatRoomRole|null,
    members_count:number,
    members:ChatRoomMember[]
}

export interface ChatRoomLastMessage {
    id:number,
    message_type:ChatMessageType,
    content:string|null,
    has_attachments:boolean,
    is_sender:boolean,
    sender:{ id:number, username:string }|null,
    created_at:ISODateString
}

export interface ChatListRoom {
    room_id:number,
    is_group:boolean,
    name:string|null,
    avatar:string|null,
    members_count:number,
    unread_count:number,
    updated_at:ISODateString,
    user:UserListItem|null,
    last_message:ChatRoomLastMessage|null
}

export type ChatSocketAction = "new"|"edit"|"delete"|"add_reaction"|"remove_reaction"|"new_message_notification"|"system"|"poll_updated"|"error"

export interface ChatSocketEvent {
    action:ChatSocketAction,
    chat_id:number,
    room_id?:number|null,
    is_group?:boolean,
    room_name?:string|null,
    message_type?:ChatMessageType,
    message_id?:number,
    added_users?:UserSummary[],
    removed_user_ids?:number[],
    avatar_changed?:boolean,
    avatar?:string|null,
    message:string|null,
    attachments:Attachment[],
    post:SharedPost|null,
    voice_message:VoiceMessage|null,
    article:Article,
    poll?:ChatPoll|null,
    formatted_time?:string,
    sender_id:number,
    sender_username?:string,
    sender_profile_picture_name:string|null,
    emoji?:string,
    emoji_sender_username?:string,
    reply_on?:ChatReplyPreview|null
}

export interface Exercise {
    id:number,
    exercise:string,
    unit:ExerciseUnit,
    categories:string[],
    requires_weight:boolean,
    image_filename:string|null
}

export interface TrainingPlanExercise {
    id:number,
    training_plan_key:string,
    day:Day|null,
    type:string|null,
    exercise:string,
    periods:number[],
    unit:ExerciseUnit,
    order:number,
    is_warm_up:boolean,
    is_custom_exercise:boolean
}

export interface OfficialTrainingPlanExercise {
    id:number,
    training_plan_key:string,
    type:string|null,
    exercise:string|null,
    periods:number[]|null,
    unit:ExerciseUnit|null,
    order:number|null,
    is_warm_up:boolean|null
    is_for_subscribers:boolean,
    duration:number|null,
    difficulty:number|null,
    requirements:string|null,
    description:string|null,
    goal:string|null,
    target_muscles:string[],
    is_locked:boolean
}

export interface TrainingPlan {
    key:string,
    day:Day|null,
    exercises:TrainingPlanExercise[]
}

export interface ActivitySummaryExercise {
    color:string,
    exercise:string,
    gained_xp:number,
    elapsed_time:number
}

export interface Activity {
    end_time:ISODateString,
    elapsed_time:number,
    gained_xp:number,
    type:string,
    training_plan_day:number,
    training_plan_summary:ActivitySummaryExercise[]
}

export interface OfficialTask {
    title:string,
    data:string,
    xp:number,
    progress_percentage:number,
    is_completed:boolean
}

export interface CustomTask {
    id:number,
    title:string,
    is_completed:boolean,
    order:number,
    created_at:ISODateString
}

export interface Article {
    id:number,
    title:string,
    description:string,
    image_name:string|null,
    image_version?:number|null,
    html_filename:string|null,
    link:string,
    categories:string[],
    visitors:number,
    creation_time:ISODateString,
    average_rating:number|null,
    user?:{ username:string }
}

export type FriendActivityId = string

export interface FriendActivityAuthor extends UserListItem {
    private_account:boolean,
    has_follow:boolean,
    has_pending_follow_request:boolean
}

export interface FriendActivityMedia {
    id:number,
    file:string|null,
    thumbnail:string|null,
    is_video:boolean,
    is_muted:boolean
}

export interface FriendActivityWorkout {
    elapsed_time:number,
    gained_xp:number,
    type:string|null,
    training_plan_summary:ActivitySummaryExercise[]
}

export interface FriendActivity {
    id:FriendActivityId,
    user:FriendActivityAuthor,
    description:string|null,
    location:string|null,
    coordinates:Coordinates|null,
    workout:FriendActivityWorkout|null,
    media:FriendActivityMedia[],
    processing_media_amount:number,
    allow_comments:boolean,
    likes:number,
    likes_from_users:number[],
    comments_amount:number,
    created_at:ISODateString
}

export interface FriendsActivityComment {
    id:number,
    user:UserListItem,
    comment:string,
    likes:number,
    likes_from_users:number[],
    creation_time:ISODateString,
    parent_id:number|null,
    level:number
}