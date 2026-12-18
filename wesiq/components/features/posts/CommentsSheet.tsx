import { useEffect, useMemo, useState } from "react"
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { useTranslation } from "react-i18next"
import { Avatar, Button, Card, Divider, EmptyState, ErrorState, Icon, IconButton, Sheet, Text, TextField, UserRowSkeleton } from "@/components/ui"
import { colors, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { getTimeAgo } from "@/utils/time"
import { REPORT_REASONS } from "@/lib/api/endpoints/posts"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { MenuRow, useReportReasonLabels } from "./PostMenuSheet"

import type { ListRenderItemInfo } from "react-native"
import type { AddedComment, CommentsPage, ReportReason } from "@/lib/api/endpoints/posts"
import type { ApiEnvelope, ApiError, ApiResult } from "@/types/api"
import type { PostComment } from "@/types/models"

export interface CommentsSource {
    key:string,
    comments_count:number,
    allow_comments:boolean,
    load:(page:number, signal?:AbortSignal) => Promise<ApiResult<CommentsPage>>,
    add:(comment:string, parent_id:number|null) => Promise<ApiResult<ApiEnvelope & { comment:AddedComment }>>,
    like:(comment_id:number) => Promise<ApiResult<ApiEnvelope>>,
    report:(comment_id:number, reason:ReportReason) => Promise<ApiResult<ApiEnvelope>>,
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
    post_id:string,
    comments:PostComment[],
    page:number,
    has_next:boolean,
    is_loading_more:boolean,
    error:ApiError|null,
    is_loaded:boolean
}

// Function For Collect A Comment And All Its Replies
const collectThread = (comments:PostComment[], root_id:number):Set<number> => {
    const ids:Set<number> = new Set([root_id]) // Gets The IDs
    let has_added:boolean = true // Checks If It Has Added

    while(has_added) {
        has_added = false

        comments.forEach((comment:PostComment) => {
            if(comment.parent_id !== null && ids.has(comment.parent_id) && !ids.has(comment.id)) {
                ids.add(comment.id)
                has_added = true
            }
        })
    }

    return ids
}

export default function CommentsSheet({ 
    source, 
    onClose, 
    onCommentsCountChange, 
    onRequireLogin 
}:CommentsSheetProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User

    const getReasonLabel = useReportReasonLabels() // Gets The Reason Labels

    const [shown_source, setShownSource] = useState<CommentsSource|null>(source) // Stores The Shown Source
    const [state, setState] = useState<CommentsState|null>(null) // Stores The State
    const [draft, setDraft] = useState<string>("") // Stores The Comment Draft
    const [reply_to, setReplyTo] = useState<PostComment|null>(null) // Stores The Comment Being Replied To
    const [expanded_roots, setExpandedRoots] = useState<ReadonlySet<number>>(new Set()) // Stores The Root Comments With Visible Replies
    const [is_sending, setIsSending] = useState<boolean>(false) // Stores The Information If The Comment Is Sending
    const [menu_comment, setMenuComment] = useState<PostComment|null>(null) // Stores The Comment With An Open Menu
    const [menu_view, setMenuView] = useState<"main"|"report">("main") // Stores The Menu View

    // Resets Everything For Another Post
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
        const post_id:string = source_key // Gets The Post ID

        // Sends The Request To The Get Post Comments API
        load_first_page(1, controller.signal).then((response:ApiResult<CommentsPage>) => {
            if(controller.signal.aborted) return

            // Sets The State
            setState(response.ok
                ? { post_id, comments: response.data.visible_comments, page: 1, has_next: response.data.has_next, is_loading_more: false, error: null, is_loaded: true }
                : { post_id, comments: [], page: 1, has_next: false, is_loading_more: false, error: response.error, is_loaded: true })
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

        const loaded_post_comments_response:ApiResult<CommentsPage> = await shown_source.load(state.page + 1) // Sends The Request To The Get Post Comments API

        // Sets The State
        setState((previous:CommentsState|null) => {
            if(!previous || previous.post_id !== shown_source.key) return previous

            if(!loaded_post_comments_response.ok) {
                return { 
                    ...previous, 
                    is_loading_more: false 
                }
            }

            const known:Set<number> = new Set(previous.comments.map((comment:PostComment) => comment.id)) // Gets The Known Comments

            return { 
                ...previous, 
                
                comments: [
                    ...previous.comments, 
                    ...loaded_post_comments_response.data.visible_comments.filter((one_comment:PostComment) => !known.has(one_comment.id))
                ], 

                page: previous.page + 1, 
                has_next: loaded_post_comments_response.data.has_next, 
                is_loading_more: false 
            }
        })
    }

    // Gets The Rows
    const rows:PostComment[] = useMemo(() => {
        if(!state) return []

        const children:Map<number, PostComment[]> = new Map() // Gets The Children

        state.comments.forEach((one_comment:PostComment) => {
            if(one_comment.parent_id === null) return

            children.set(one_comment.parent_id, [...(children.get(one_comment.parent_id) ?? []), one_comment])
        })

        const result:PostComment[] = [] // Stores The Result

        // Function For Add The Comment With Replies
        const addWithReplies = (comment:PostComment):void => {
            result.push(comment); // Pushes The Comment To The Result
            (children.get(comment.id) ?? []).forEach(addWithReplies)
        }

        state.comments.filter((comment:PostComment) => comment.parent_id === null).forEach((root:PostComment) => {
            result.push(root) // Pushes The Comment To The Result
            if(expanded_roots.has(root.id)) (children.get(root.id) ?? []).forEach(addWithReplies) // Adds The Comment With Replies
        })

        return result // Returns The Result
    }, [state, expanded_roots])

    // Counts The Replies
    const reply_counts:Map<number, number> = useMemo(() => {
        const counts:Map<number, number> = new Map() // Gets The Counts

        state?.comments.filter((comment:PostComment) => comment.parent_id === null).forEach((root:PostComment) => counts.set(root.id, collectThread(state.comments, root.id).size - 1))

        return counts
    }, [state])

    // Function For Find The Root ID Of A Comment
    const findRootId = (comment:PostComment):number => {
        let current:PostComment|undefined = comment // Gets The Current Comment

        while(current && current.parent_id !== null) {
            const parent_id:number = current.parent_id // Gets The Parent ID
            current = state?.comments.find((other:PostComment) => other.id === parent_id) // Sets The Current Comment
        }

        return current?.id ?? comment.id // Returns The Comment ID
    }

    // Function For Toggle Like
    const toggleLike = async (comment:PostComment):Promise<void> => {
        if(!logged_in_user) {
            onRequireLogin()
            return
        }

        const is_liked:boolean = comment.likes_from_users.includes(logged_in_user.id) // Checks If The Comment Is Liked

        const updateComment = (changes:Partial<PostComment>):void => setState((previous) => previous ? { ...previous, comments: previous.comments.map((other:PostComment) => other.id === comment.id ? { ...other, ...changes } : other) } : previous) // Function For Update The Comment

        haptics.light()

        // Updates The Comment
        updateComment({ 
            likes: Math.max(0, comment.likes + (is_liked ? -1 : 1)), 
            likes_from_users: is_liked ? comment.likes_from_users.filter((id:number) => id !== logged_in_user.id) : [...comment.likes_from_users, logged_in_user.id] 
        })

        if(!shown_source) return

        const toggle_post_comment_like_response:ApiResult<ApiEnvelope> = await shown_source.like(comment.id) // Sends The Request To The Toggle Post Comment Like API

        if(!toggle_post_comment_like_response.ok) {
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

        // Sends The Request To The Add Comment API
        const added_comment_response:ApiResult<ApiEnvelope & {
            comment:AddedComment
        }> = await shown_source.add(text, reply_to?.id ?? null)

        setIsSending(false) // Sets The Information That The Comment Isn't Sending

        if(!added_comment_response.ok) {
            haptics.error()
            showAlert(t("Chyba"), added_comment_response.error.message)
            return
        }

        // Gets The Added Comment
        const added_comment:PostComment = {
            id: added_comment_response.data.comment.id,
            user: { id: logged_in_user.id, username: logged_in_user.username, first_name: logged_in_user.first_name, last_name: logged_in_user.last_name, profile_picture_name: logged_in_user.profile_picture_name, subscription: logged_in_user.subscription },
            comment: text,
            likes: 0,
            likes_from_users: [],
            creation_time: String(added_comment_response.data.comment.creation_time),
            parent_id: reply_to?.id ?? null,
            level: added_comment_response.data.comment.level
        }

        haptics.success()
        setState((previous) => previous ? { ...previous, comments: added_comment.parent_id === null ? [added_comment, ...previous.comments] : [...previous.comments, added_comment] } : previous) // Sets The State
        if(reply_to) setExpandedRoots((previous) => new Set(previous).add(findRootId(reply_to)))
        setDraft("") // Sets The Draft
        setReplyTo(null) // Sets The Reply To
        onCommentsCountChange(1)
    }

    // Function For Remove A Comment
    const remove = async (comment:PostComment):Promise<void> => {
        setMenuComment(null) // Sets The Menu Comment

        const is_confirmed:boolean = await confirmAction({ title: t("Odstrániť komentár?"), message: t("Odstránia sa aj odpovede na tento komentár."), confirm_label: t("Odstrániť"), is_destructive: true }) // Checks If It Is Confirmed
        if(!is_confirmed || !state || !shown_source) return

        const deleted_post_comment_response:ApiResult<ApiEnvelope> = await shown_source.remove(comment.id) // Sends The Request To The Delete Post Comment API

        if(!deleted_post_comment_response.ok) {
            showAlert(t("Chyba"), deleted_post_comment_response.error.message) // Shows The Alert
            return
        }

        const removed_comments:Set<number> = collectThread(state.comments, comment.id) // Gets The Removed Comments
        setState((previous) => previous ? { ...previous, comments: previous.comments.filter((other:PostComment) => !removed_comments.has(other.id)) } : previous) // Sets The State
        onCommentsCountChange(-removed_comments.size)
    }

    // Function For Report A Comment
    const report = async (comment:PostComment, reason:ReportReason):Promise<void> => {
        setMenuComment(null) // Sets The Menu Comment
        if(!shown_source) return
        const reported_post_comment_response:ApiResult<ApiEnvelope> = await shown_source.report(comment.id, reason) // Sends The Request To The Report Post Comment API

        if(!reported_post_comment_response.ok) showAlert(t("Chyba"), reported_post_comment_response.error.message) // Shows The Alert
        else showAlert(t("Ďakujeme za nahlásenie"), t("Komentár skontrolujeme. Nahlasovateľ zostáva anonymný.")) // Shows The Alert
    }

    // Function For Render One Comment
    const renderComment = ({ item }:ListRenderItemInfo<PostComment>) => {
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

                        {item.level < MAX_REPLY_LEVEL && (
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

                            onPress = {() => {
                                setMenuView("main") // Sets The Menu View
                                setMenuComment(item) // Sets The Menu Comment
                            }}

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
                keyExtractor = {(comment:PostComment) => String(comment.id)}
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
                onClose = {() => menu_view === "report" ? setMenuView("main") : setMenuComment(null)}
                title = {menu_view === "report" ? t("Nahlásiť komentár") : t("Možnosti komentára")}
            >
                {!!menu_comment && (
                    <Card padding = "xs">
                        {menu_view === "report" ? REPORT_REASONS.map((reason:ReportReason, index:number) => (
                            <View key = {reason}>
                                {index > 0 &&
                                    <Divider inset = {spacing.md} />
                                }

                                <MenuRow
                                    icon = "flag"
                                    label = {getReasonLabel(reason)}
                                    onPress = {() => report(menu_comment, reason)}
                                />
                            </View>
                        )) : (
                            <>
                                {menu_comment.level < MAX_REPLY_LEVEL && (
                                    <MenuRow
                                        icon = "reply"
                                        label = {t("Odpovedať")}

                                        onPress = {() => {
                                            setReplyTo(menu_comment) // Sets The Reply To
                                            setMenuComment(null) // Sets The Menu Comment
                                        }}
                                    />
                                )}

                                {!is_own_menu_comment && (
                                    <>
                                        <Divider inset = {spacing.md} />

                                        <MenuRow
                                            icon = "flag"
                                            label = {t("Nahlásiť")}
                                            onPress = {() => setMenuView("report")}
                                            is_danger
                                        />
                                    </>
                                )}

                                {can_delete_menu_comment && (
                                    <>
                                        <Divider inset = {spacing.md} />

                                        <MenuRow
                                            icon = "trash"
                                            label = {t("Odstrániť komentár")}
                                            onPress = {() => remove(menu_comment)}
                                            is_danger
                                        />
                                    </>
                                )}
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