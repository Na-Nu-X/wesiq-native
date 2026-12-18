import { useEffect, useMemo, useState } from "react"
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { useTranslation } from "react-i18next"
import { Avatar, Button, Card, Divider, EmptyState, ErrorState, Icon, IconButton, Sheet, Text, TextField, UserRowSkeleton } from "@/components/ui"
import { colors, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { getTimeAgo } from "@/utils/time"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { MenuRow } from "../posts/PostMenuSheet"

import type { ListRenderItemInfo } from "react-native"
import type { ApiEnvelope, ApiError, ApiResult } from "@/types/api"
import type { FriendsActivityComment } from "@/types/models"
import type { AddedComment, CommentsPage } from "@/lib/api/endpoints/activity"

export interface CommentsSource {
    key:string,
    comments_count:number,
    allow_comments:boolean,
    load:(page:number, signal?:AbortSignal) => Promise<ApiResult<CommentsPage>>,
    add:(comment:string, parent_id:number|null) => Promise<ApiResult<ApiEnvelope & { comment:AddedComment }>>,
    like:(comment_id:number) => Promise<ApiResult<ApiEnvelope>>,
    remove:(comment_id:number) => Promise<ApiResult<ApiEnvelope>>
}

const MAX_COMMENT_LENGTH:number = 100 // Defines The Maximum Comment Length
const MAX_INDENT_LEVEL:number = 3 // Defines The Maximum Indent Level
const MAX_REPLY_LEVEL:number = 5 // Defines The Maximum Reply Level (Top Level Is 1)

interface CommentsSheetProps {
    source:CommentsSource|null,
    onClose:() => void,
    onCommentsCountChange:(delta:number) => void,
    onRequireLogin:() => void
}

interface CommentsState {
    activity_id:string,
    comments:FriendsActivityComment[],
    page:number,
    has_next:boolean,
    is_loading_more:boolean,
    error:ApiError|null,
    is_loaded:boolean
}

// Function For Collect A Comment And All Its Replies
const collectThread = (comments:FriendsActivityComment[], root_id:number):Set<number> => {
    const ids:Set<number> = new Set([root_id]) // Gets The IDs
    let has_added:boolean = true // Checks If It Has Added

    while(has_added) {
        has_added = false

        comments.forEach((one_comment:FriendsActivityComment) => {
            if(one_comment.parent_id !== null && ids.has(one_comment.parent_id) && !ids.has(one_comment.id)) {
                ids.add(one_comment.id)
                has_added = true
            }
        })
    }

    return ids // Returns The IDs
}

export default function CommentsSheet({ 
    source, 
    onClose, 
    onCommentsCountChange, 
    onRequireLogin 
}:CommentsSheetProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User

    const [shown_source, setShownSource] = useState<CommentsSource|null>(source) // Stores The Shown Source
    const [state, setState] = useState<CommentsState|null>(null) // Stores The State
    const [draft, setDraft] = useState<string>("") // Stores The Comment Draft
    const [reply_to, setReplyTo] = useState<FriendsActivityComment|null>(null) // Stores The Comment Being Replied To
    const [expanded_roots, setExpandedRoots] = useState<ReadonlySet<number>>(new Set()) // Stores The Root Comments With Visible Replies
    const [is_sending, setIsSending] = useState<boolean>(false) // Stores The Information If The Comment Is Sending
    const [menu_comment, setMenuComment] = useState<FriendsActivityComment|null>(null) // Stores The Comment With An Open Menu

    // Resets Everything For Another Activity
    if(source && source.key !== shown_source?.key) {
        setShownSource(source) // Sets The Shown Source
        setState(null) // Sets The State
        setDraft("") // Sets The Draft
        setReplyTo(null) // Sets The Reply To
        setExpandedRoots(new Set()) // Sets The Expanded Roots
    }

    else if(source && source !== shown_source) setShownSource(source) // Sets The Shown Source

    const source_key:string|null = source?.key ?? null // Gets The Source Key
    const load_first_page = source?.load // Loads The First Page

    // Initializes The Load Of The First Page
    useEffect(() => {
        if(!source_key || !load_first_page) return

        const controller:AbortController = new AbortController() // Gets The Controller
        const activity_id:string = source_key // Gets The Activity ID

        // Sends The Request To The Get Friends Activity Comments API
        load_first_page(1, controller.signal).then((loaded_friends_activity_comments_response:ApiResult<CommentsPage>) => {
            if(controller.signal.aborted) return

            // Sets The State
            setState(loaded_friends_activity_comments_response.ok
                ? { activity_id, comments: loaded_friends_activity_comments_response.data.visible_comments, page: 1, has_next: loaded_friends_activity_comments_response.data.has_next, is_loading_more: false, error: null, is_loaded: true }
                : { activity_id, comments: [], page: 1, has_next: false, is_loading_more: false, error: loaded_friends_activity_comments_response.error, is_loaded: true })
        })

        return () => controller.abort()
    }, [source_key])

    // Function For Load More Comments (Next Page)
    const loadMore = async ():Promise<void> => {
        if(!state || !state.has_next || state.is_loading_more || !shown_source) return

        // Sets The State
        setState({ 
            ...state, 
            is_loading_more: true 
        })

        const loaded_friends_activity_comments_response:ApiResult<CommentsPage> = await shown_source.load(state.page + 1) // Sends The Request To The Get Friends Activity Comments API

        // Sets The State
        setState((previous:CommentsState|null) => {
            if(!previous || previous.activity_id !== shown_source.key) return previous

            if(!loaded_friends_activity_comments_response.ok) {
                return { 
                    ...previous, 
                    is_loading_more: false 
                }
            }

            const known:Set<number> = new Set(previous.comments.map((comment:FriendsActivityComment) => comment.id)) // Gets The Known Comments

            return { 
                ...previous, 

                comments: [
                    ...previous.comments, 
                    ...loaded_friends_activity_comments_response.data.visible_comments.filter((one_comment:FriendsActivityComment) => !known.has(one_comment.id))
                ], 
                
                page: previous.page + 1, 
                has_next: loaded_friends_activity_comments_response.data.has_next, 
                is_loading_more: false 
            }
        })
    }

    // Gets The Rows
    const rows:FriendsActivityComment[] = useMemo(() => {
        if(!state) return []

        const children:Map<number, FriendsActivityComment[]> = new Map() // Gets The Children

        state.comments.forEach((one_comment:FriendsActivityComment) => {
            if(one_comment.parent_id === null) return

            children.set(one_comment.parent_id, [...(children.get(one_comment.parent_id) ?? []), one_comment])
        })

        const result:FriendsActivityComment[] = [] // Stores The Result

        // Function For Add The Comment With Replies
        const addWithReplies = (comment:FriendsActivityComment):void => {
            result.push(comment); // Pushes The Comment To The Result
            (children.get(comment.id) ?? []).forEach(addWithReplies)
        }

        state.comments.filter((one_comment:FriendsActivityComment) => one_comment.parent_id === null).forEach((root:FriendsActivityComment) => {
            result.push(root) // Pushes The Comment To The Result
            if(expanded_roots.has(root.id)) (children.get(root.id) ?? []).forEach(addWithReplies) // Adds The Comment With Replies
        })

        return result // Returns The Result
    }, [state, expanded_roots])

    // Counts The Replies
    const reply_counts:Map<number, number> = useMemo(() => {
        const counts:Map<number, number> = new Map() // Gets The Counts

        state?.comments.filter((one_comment:FriendsActivityComment) => one_comment.parent_id === null).forEach((root:FriendsActivityComment) => counts.set(root.id, collectThread(state.comments, root.id).size - 1))

        return counts
    }, [state])

    // Function For Find The Root ID Of A Comment
    const findRootId = (comment:FriendsActivityComment):number => {
        let current:FriendsActivityComment|undefined = comment // Stores The Current Comment

        while(current && current.parent_id !== null) {
            const parent_id:number = current.parent_id // Gets The Parent ID
            current = state?.comments.find((other:FriendsActivityComment) => other.id === parent_id) // Sets The Current Comment
        }

        return current?.id ?? comment.id // Returns The Comment ID
    }

    // Function For Toggle Like
    const toggleLike = async (comment:FriendsActivityComment):Promise<void> => {
        if(!logged_in_user) {
            onRequireLogin()
            return
        }

        const is_liked:boolean = comment.likes_from_users.includes(logged_in_user.id) // Checks If The Comment Is Liked

        const updateComment = (changes:Partial<FriendsActivityComment>):void => setState((previous:CommentsState|null) => previous ? { ...previous, comments: previous.comments.map((one_comment:FriendsActivityComment) => one_comment.id === comment.id ? { ...one_comment, ...changes } : one_comment) } : previous) // Function For Update The Comment

        haptics.light()

        // Updates The Comment
        updateComment({ 
            likes: Math.max(0, comment.likes + (is_liked ? -1 : 1)), 
            likes_from_users: is_liked ? comment.likes_from_users.filter((id:number) => id !== logged_in_user.id) : [...comment.likes_from_users, logged_in_user.id] 
        }) 

        if(!shown_source) return

        const toggle_friends_activity_comment_like_response:ApiResult<ApiEnvelope> = await shown_source.like(comment.id) // Sends The Request To The Toggle Friends Activity Comment Like API

        if(!toggle_friends_activity_comment_like_response.ok) {
            updateComment({ likes: comment.likes, likes_from_users: comment.likes_from_users }) // Updates The Comment
        }
    }

    // Function For Send The Comment
    const send = async ():Promise<void> => {
        if(!logged_in_user) {
            onRequireLogin()
            return
        }

        const text:string = draft.trim() // Gets The Text

        if(!text || !shown_source || is_sending) return

        setIsSending(true) // Sets The Information That The Comment Is Sending

        // Sends The Request To The Add Friends Activity Comment API
        const added_friends_activity_comment_response:ApiResult<ApiEnvelope & {
            comment:AddedComment
        }> = await shown_source.add(text, reply_to?.id ?? null)

        setIsSending(false) // Sets The Information That The Comment Isn't Sending

        if(!added_friends_activity_comment_response.ok) {
            haptics.error()
            showAlert(t("Chyba"), added_friends_activity_comment_response.error.message) // Shows The Alert
            return
        }

        // Gets The Added Comment
        const added_comment:FriendsActivityComment = {
            id: added_friends_activity_comment_response.data.comment.id,
            user: { id: logged_in_user.id, username: logged_in_user.username, first_name: logged_in_user.first_name, last_name: logged_in_user.last_name, profile_picture_name: logged_in_user.profile_picture_name, subscription: logged_in_user.subscription },
            comment: text,
            likes: 0,
            likes_from_users: [],
            creation_time: String(added_friends_activity_comment_response.data.comment.creation_time),
            parent_id: reply_to?.id ?? null,
            level: added_friends_activity_comment_response.data.comment.level
        }

        haptics.success()
        setState((previous:CommentsState|null) => previous ? { ...previous, comments: added_comment.parent_id === null ? [added_comment, ...previous.comments] : [...previous.comments, added_comment] } : previous) // Sets The State
        if(reply_to) setExpandedRoots((previous:ReadonlySet<number>) => new Set(previous).add(findRootId(reply_to)))
        setDraft("") // Sets The Draft
        setReplyTo(null) // Sets The Reply To
        onCommentsCountChange(1)
    }

    // Function For Remove A Comment
    const remove = async (comment:FriendsActivityComment):Promise<void> => {
        setMenuComment(null) // Sets The Menu Comment

        const is_confirmed:boolean = await confirmAction({ title: t("Odstrániť komentár?"), message: t("Odstránia sa aj odpovede na tento komentár."), confirm_label: t("Odstrániť"), is_destructive: true }) // Checks If It Is Confirmed
        if(!is_confirmed || !state || !shown_source) return

        const deleted_friends_activity_comment_response:ApiResult<ApiEnvelope> = await shown_source.remove(comment.id) // Sends The Request To The Delete Friends Activity Comment API

        if(!deleted_friends_activity_comment_response.ok) {
            showAlert(t("Chyba"), deleted_friends_activity_comment_response.error.message) // Shows The Alert
            return
        }

        const removed_comments:Set<number> = collectThread(state.comments, comment.id) // Gets The Removed Comments
        setState((previous:CommentsState|null) => previous ? { ...previous, comments: previous.comments.filter((other:FriendsActivityComment) => !removed_comments.has(other.id)) } : previous) // Sets The State
        onCommentsCountChange(-removed_comments.size)
    }

    // Function For Render The Comment
    const renderComment = ({ item }:ListRenderItemInfo<FriendsActivityComment>) => {
        const is_liked:boolean = logged_in_user ? item.likes_from_users.includes(logged_in_user.id) : false // Checks If The Comment Is Liked
        const indent:number = Math.min(Math.max(item.level - 1, 0), MAX_INDENT_LEVEL) // Gets The Indentation
        const replies:number = item.parent_id === null ? (reply_counts.get(item.id) ?? 0) : 0 // Gets The Replies

        return (
            <View style = {[styles.comment, { paddingLeft: indent * spacing.xxl }]}>
                <Pressable
                    onPress = {() => {
                        onClose()
                        router.push({ pathname: "/profile/[username]", params: { username: item.user.username } })
                    }}

                    accessibilityLabel = {item.user.username}
                >
                    <Avatar
                        user = {item.user}
                        size = {indent > 0 ? 28 : 34}
                        is_ring_hidden
                    />
                </Pressable>

                <View style = {styles.comment_body}>
                    <Text variant = "callout">
                        <Text variant = "body_strong">{item.user.username} </Text>
                        {item.comment}
                    </Text>

                    <View style = {styles.comment_meta}>
                        <Text variant = "caption" color = "text_muted">{getTimeAgo(item.creation_time)}</Text>

                        {item.level < MAX_REPLY_LEVEL && shown_source?.allow_comments && (
                            <Pressable
                                onPress = {() => setReplyTo(item)}
                                hitSlop = {8}
                                accessibilityRole = "button"
                            >
                                <Text variant = "label" color = "text_secondary">{t("Odpovedať")}</Text>
                            </Pressable>
                        )}

                        {replies > 0 && (
                            <Pressable
                                hitSlop = {8}
                                accessibilityRole = "button"

                                onPress = {() => setExpandedRoots((previous) => {
                                    const next:Set<number> = new Set(previous) // Gets The Next

                                    if(next.has(item.id)) next.delete(item.id)
                                    else next.add(item.id)
                                    return next
                                })}
                            >
                                <Text variant = "label" color = "primary_text">
                                    {expanded_roots.has(item.id) ? t("Skryť odpovede") : t("Zobraziť odpovede ({{count}})", { count: replies })}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                </View>

                <View style = {styles.comment_side}>
                    <Pressable
                        onPress = {() => toggleLike(item)}
                        hitSlop = {8}
                        accessibilityRole = "button"
                        accessibilityState = {{ selected: is_liked }}
                        accessibilityLabel = {`${t("Páči sa mi to")}: ${item.likes}`}
                        style = {styles.like}
                    >
                        <Icon
                            name = "heart"
                            size = {13}
                            color = {is_liked ? "danger" : "text_muted"}
                            is_solid = {is_liked}
                        />

                        {item.likes > 0 &&
                            <Text
                                variant = "caption"
                                color = "text_muted"
                                is_tabular
                            >
                                {item.likes}
                            </Text>
                        }
                    </Pressable>

                    {!!logged_in_user && (
                        <IconButton
                            icon = "ellipsis"
                            accessibility_label = {t("Možnosti komentára")}
                            onPress = {() => setMenuComment(item)}
                            size = {26}
                            icon_color = "text_muted"
                        />
                    )}
                </View>
            </View>
        )
    }

    if(!shown_source) return null

    const is_own_menu_comment:boolean = menu_comment !== null && logged_in_user?.id === menu_comment.user.id // Checks If It Is Own Menu Comment
    const can_delete_menu_comment:boolean = is_own_menu_comment || logged_in_user?.role === "admin" || logged_in_user?.role === "developer" // Checks If The Comment Can Be Deleted

    return (
        <Sheet
            visible = {source !== null}
            onClose = {onClose}
            title = {t("Komentáre")}
            subtitle = {shown_source.comments_count > 0 ? `${shown_source.comments_count}` : undefined}
            size = "large"
            is_scrollable = {false}

            footer = {shown_source.allow_comments ? (
                <View style = {styles.composer}>
                    {!!reply_to && (
                        <View style = {styles.reply_to}>
                            <Icon
                                name = "reply"
                                size = {11}
                                color = "text_muted"
                            />

                            <Text
                                variant = "caption"
                                color = "text_secondary"
                                style = {styles.flex}
                                numberOfLines = {1}
                            >
                                {t("Odpoveď používateľovi {{username}}", { username: reply_to.user.username })}
                            </Text>
                            
                            <IconButton
                                icon = "xmark"
                                accessibility_label = {t("Zrušiť odpoveď")}
                                onPress = {() => setReplyTo(null)}
                                size = {24}
                                icon_color = "text_muted"
                            />
                        </View>
                    )}

                    <View style = {styles.composer_row}>
                        <TextField
                            placeholder = {logged_in_user ? t("Pridať komentár...") : t("Prihláste sa a pridajte komentár")}
                            accessibilityLabel = {t("Pridať komentár...")}
                            value = {draft}
                            onChangeText = {setDraft}
                            maxLength = {MAX_COMMENT_LENGTH}
                            onFocus = {() => { if(!logged_in_user) onRequireLogin() }}
                            onSubmitEditing = {send}
                            returnKeyType = "send"
                            container_style = {styles.flex}
                        />

                        <IconButton
                            icon = "paper-plane"
                            accessibility_label = {t("Odoslať")}
                            onPress = {send}
                            is_disabled = {!draft.trim() || is_sending}
                            variant = "solid"
                            size = {46}
                        />
                    </View>
                </View>
            ) : undefined}
        >
            <FlatList
                data = {rows}
                keyExtractor = {(comment:FriendsActivityComment) => String(comment.id)}
                renderItem = {renderComment}
                style = {styles.flex}
                contentContainerStyle = {styles.list_content}
                keyboardShouldPersistTaps = "handled"
                onEndReached = {loadMore}
                onEndReachedThreshold = {0.4}

                ListEmptyComponent = {
                    !state ? <View>{[0, 1, 2].map((index:number) => <UserRowSkeleton key = {index} />)}</View>
                    : state.error ? <ErrorState error = {state.error} is_compact />
                    : shown_source.allow_comments ? <EmptyState
                        icon = "comments"
                        title = {t("Zatiaľ žiadne komentáre")}
                        message = {t("Buďte prvý, kto pridá komentár.")}
                        is_compact
                    />

                    : <EmptyState
                        icon = "comment-slash"
                        title = {t("Komentáre sú vypnuté")}
                        is_compact
                    />
                }

                ListFooterComponent = {state?.is_loading_more ? <ActivityIndicator color = {colors.spinner} style = {styles.loader} /> : undefined}
            />

            <Sheet
                visible = {menu_comment !== null}
                onClose = {() => setMenuComment(null)}
                title = {t("Možnosti komentára")}
            >
                {!!menu_comment && (
                    <Card padding = "xs">
                        {menu_comment.level < MAX_REPLY_LEVEL && shown_source.allow_comments && (
                            <MenuRow
                                icon = "reply"
                                label = {t("Odpovedať")}
                                onPress = {() => {
                                    setReplyTo(menu_comment) // Sets The Reply To
                                    setMenuComment(null) // Sets The Menu Comment
                                }}
                            />
                        )}

                        {can_delete_menu_comment && (
                            <>
                                {menu_comment.level < MAX_REPLY_LEVEL && shown_source.allow_comments &&
                                    <Divider inset = {spacing.md} />
                                }

                                <MenuRow
                                    icon = "trash"
                                    label = {t("Odstrániť komentár")}
                                    onPress = {() => remove(menu_comment)}
                                    is_danger
                                />
                            </>
                        )}
                    </Card>
                )}
            </Sheet>

            {state?.has_next && !state.is_loading_more && rows.length > 0 && (
                <View style = {styles.more}>
                    <Button
                        label = {t("Načítať ďalšie komentáre")}
                        variant = "ghost"
                        size = "sm"
                        onPress = {loadMore}
                    />
                </View>
            )}
        </Sheet>
    )
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
    },

    list_content: {
        flexGrow: 1,
        gap: spacing.lg,
        paddingHorizontal: spacing.xl,
        paddingBottom: spacing.xl,
    },

    comment: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.md,
    },

    comment_body: {
        flex: 1,
        gap: spacing.xs,
    },

    comment_meta: {
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: spacing.md,
    },

    comment_side: {
        alignItems: "center",
        gap: 2,
    },

    like: {
        minHeight: 28,
        alignItems: "center",
        justifyContent: "center",
    },

    composer: {
        gap: spacing.xs,
    },

    reply_to: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.sm,
        backgroundColor: colors.surface_raised,
        borderRadius: radii.sm,
    },

    composer_row: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.sm,
    },

    loader: {
        paddingVertical: spacing.lg,
    },

    more: {
        alignItems: "center",
        paddingBottom: spacing.sm,
    },
})