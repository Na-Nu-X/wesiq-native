import { useReducer, useRef } from "react"
import { ScrollView, StyleSheet, View } from "react-native"
import * as ImagePicker from "expo-image-picker"
import { useTranslation } from "react-i18next"
import { Button, Card, Icon, Sheet, Text, TextField, ToggleRow } from "@/components/ui"
import { colors, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { getActiveSubscriptionPlan } from "@/lib/subscription"
import { toFormDataFile } from "@/lib/api/upload"
import { shareFriendsActivity } from "@/lib/api/endpoints/activity"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import MediaTile, { TILE_HEIGHT, TILE_WIDTH } from "@/components/features/upload-post/MediaTile"
import LocationField from "@/components/features/upload-post/LocationField"
import { makeUniqueName, toDraftMedia } from "@/components/features/upload-post/UploadPostSheet"
import { formatDuration, formatMegabytes, getMediaIssue, getMediaLimits, MAX_CAPTION_LENGTH, MAX_MEDIA_COUNT } from "@/components/features/upload-post/mediaRules"
import WorkoutSummary from "./WorkoutSummary"

import type { PostLocation } from "@/components/features/upload-post/LocationField"
import type { DraftMedia, MediaLimits } from "@/components/features/upload-post/mediaRules"
import type { ApiError, ApiResult } from "@/types/api"
import type { FriendActivityId, FriendActivityWorkout } from "@/types/models"
import type { JSX, RefObject } from "react"
import type { ShareActivityResponse } from "@/lib/api/endpoints/activity"

export interface PublishableWorkout extends FriendActivityWorkout {
    activity_id:number
}

interface PublishState {
    media:DraftMedia[],
    description:string,
    location:PostLocation,
    allow_comments:boolean,
    is_uploading:boolean,
    progress:number,
    error:ApiError|null
}

type PublishAction =
    | { type:"add_media", media:DraftMedia[] }
    | { type:"remove_media", key:string }
    | { type:"move_media", key:string, direction:-1|1 }
    | { type:"update_media", key:string, changes:Partial<DraftMedia> }
    | { type:"set_description", description:string }
    | { type:"set_location", location:PostLocation }
    | { type:"set_allow_comments", value:boolean }
    | { type:"upload_started" }
    | { type:"upload_progress", progress:number }
    | { type:"upload_failed", error:ApiError|null }
    | { type:"reset" }

// Defines The Initial State
const INITIAL_STATE:PublishState = {
    media: [],
    description: "",
    location: { name: "", latitude: null, longitude: null },
    allow_comments: true,
    is_uploading: false,
    progress: 0,
    error: null
}

// Function For Publish The Reducer (Update The Draft)
function publishReducer(state:PublishState, action:PublishAction):PublishState {
    switch(action.type) {
        case "add_media": 
            return { 
                ...state, 

                media: [
                    ...state.media, 
                    ...action.media
                ].slice(0, MAX_MEDIA_COUNT) 
            }

        case "remove_media": 
            return { 
                ...state, 
                media: state.media.filter((one_media:DraftMedia) => one_media.key !== action.key) 
            }

        case "move_media": {
            const index:number = state.media.findIndex((one_media:DraftMedia) => one_media.key === action.key) // Gets The Current Index
            const target:number = index + action.direction // Gets The Target Index

            if(index === -1 || target < 0 || target >= state.media.length) return state

            const media:DraftMedia[] = [...state.media] // Gets The Media
            const [moved] = media.splice(index, 1) // Gets The Moved Media
            if(moved) media.splice(target, 0, moved)

            return { 
                ...state, 
                media 
            }
        }

        case "update_media": 
            return { 
                ...state, 
                media: state.media.map((one_media:DraftMedia) => one_media.key === action.key ? { ...one_media, ...action.changes } : one_media) 
            }

        case "set_description": 
            return { 
                ...state, 
                description: action.description.slice(0, MAX_CAPTION_LENGTH) 
            }

        case "set_location": 
            return { 
                ...state, 
                location: action.location 
            }

        case "set_allow_comments": 
            return { 
                ...state, 
                allow_comments: action.value 
            }

        case "upload_started": 
            return { 
                ...state, 
                is_uploading: true, 
                progress: 0, 
                error: null 
            }

        case "upload_progress": 
            return { 
                ...state, 
                progress: action.progress 
            }

        case "upload_failed": 
            return { 
                ...state, 
                is_uploading: false, 
                error: action.error 
            }

        case "reset": 
            return INITIAL_STATE
    }
}

interface PublishActivitySheetProps {
    visible:boolean,
    workout:PublishableWorkout|null,
    onClose:() => void,
    onPublished:(activity_id:FriendActivityId) => void
}

export default function PublishActivitySheet({ visible, workout, onClose, onPublished }:PublishActivitySheetProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User

    const [state, dispatch] = useReducer(publishReducer, INITIAL_STATE) // Stores The Draft
    const upload_controller:RefObject<AbortController|null> = useRef<AbortController|null>(null) // Stores The Upload Controller

    const limits:MediaLimits = getMediaLimits(getActiveSubscriptionPlan(logged_in_user)) // Gets The Upload Limits
    const has_invalid_media:boolean = state.media.some((item:DraftMedia) => getMediaIssue(item, limits) !== null) // Stores The Information If Some Media Can't Be Uploaded
    const can_publish:boolean = workout !== null && !has_invalid_media // Stores The Information If There Is Something Valid To Share
    const is_dirty:boolean = state.media.length > 0 || state.description.trim().length > 0 || state.location.name.length > 0 // Stores The Information If There Is Something To Discard

    const getUsedNames = ():Set<string> => new Set(state.media.flatMap((one_media:DraftMedia) => [one_media.file_name, one_media.cover?.file_name ?? ""])) // Function For Get The Used File Names

    // Function For Pick Media
    const pickMedia = async ():Promise<void> => {
        const remaining:number = MAX_MEDIA_COUNT - state.media.length // Gets The Remaining Media Amount

        if(remaining <= 0) return

        try {
            // Gets The Result
            const result:ImagePicker.ImagePickerResult = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["images", "videos"],
                allowsMultipleSelection: true,
                selectionLimit: remaining,
                orderedSelection: true,
                quality: 1
            })

            if(result.canceled) return

            const used_names:Set<string> = getUsedNames() // Gets The Used Names
            const supported:ImagePicker.ImagePickerAsset[] = result.assets.filter((asset:ImagePicker.ImagePickerAsset) => !asset.mimeType || asset.mimeType.startsWith("image/") || asset.mimeType.startsWith("video/")) // Gets The Supported Files

            if(supported.length < result.assets.length) showAlert(t("Nepodporovaný formát"), t("Niektoré súbory boli vynechané, pretože nie sú fotkou ani videom.")) // Shows The Alert
            if(supported.length > 0) dispatch({ type: "add_media", media: supported.slice(0, remaining).map((asset:ImagePicker.ImagePickerAsset, index:number) => toDraftMedia(asset, index, used_names)) })
        }

        catch {
            showAlert(t("Chyba"), t("Pri výbere súborov došlo k chybe.")) // Shows The Alert
        }
    }

    // Function For Pick A Video Cover
    const pickCover = async (media:DraftMedia):Promise<void> => {
        try {
            const result:ImagePicker.ImagePickerResult = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 }) // Gets The Result
            const asset:ImagePicker.ImagePickerAsset|null = result.canceled ? null : (result.assets[0] ?? null) // Gets The Image

            if(!asset) return

            dispatch({
                type: "update_media",
                key: media.key,

                changes: {
                    cover: {
                        uri: asset.uri,
                        file_name: makeUniqueName(`cover_${asset.fileName ?? `${Date.now()}.jpg`}`, getUsedNames()),
                        mime_type: asset.mimeType ?? "image/jpeg",
                        web_file: asset.file ?? null
                    }
                }
            })
        }

        catch {
            showAlert(t("Chyba"), t("Pri výbere súborov došlo k chybe.")) // Shows The Alert
        }
    }

    // Function For Publish The Activity
    const publish = async ():Promise<void> => {
        if(!workout || !can_publish || state.is_uploading) return

        dispatch({ type: "upload_started" })

        const controller:AbortController = new AbortController() // Gets The Controller

        upload_controller.current = controller // Sets The Upload Controller

        const form_data:FormData = new FormData() // Gets The Form Data

        form_data.append("activity_id", String(workout.activity_id)) // Appends The Activity ID To The Form Data
        form_data.append("description", state.description.trim()) // Appends The Description To The Form Data
        form_data.append("location", state.location.name.trim()) // Appends The Location To The Form Data

        if(state.location.latitude !== null && state.location.longitude !== null) {
            form_data.append("latitude", String(state.location.latitude)) // Appends The Latitude To The Form Data
            form_data.append("longitude", String(state.location.longitude)) // Appends The Longitude To The Form Data
        }

        form_data.append("allow_comments", state.allow_comments ? "True" : "False") // Appends The Allow Comments To The Form Data

        // Appends The Media Data To The Form Data
        form_data.append("media_data", JSON.stringify(state.media.map((one_media:DraftMedia, order:number) => ({
            filename: one_media.file_name,
            order,
            is_muted: one_media.type === "video" && one_media.is_muted,
            thumbnail_filename: one_media.cover?.file_name ?? ""
        }))))

        try {
            for(const one_media of state.media) {
                form_data.append("selected_media", await toFormDataFile({ uri: one_media.uri, name: one_media.file_name, mime_type: one_media.mime_type, web_file: one_media.web_file }) as Blob) // Appends The Selected Media To The Form Data

                if(one_media.cover) {
                    form_data.append("select_thumbnail", await toFormDataFile({ uri: one_media.cover.uri, name: one_media.cover.file_name, mime_type: one_media.cover.mime_type, web_file: one_media.cover.web_file }) as Blob) // Appends The Selected Thumbnail To The Form Data
                }
            }
        }

        catch {
            dispatch({ 
                type: "upload_failed", 

                error: { 
                    kind: "invalid_response", 
                    status: null, 
                    message: t("Niektorý zo súborov sa nepodarilo načítať.") 
                } 
            })

            return
        }

        const uploaded_friends_activity_response:ApiResult<ShareActivityResponse> = await shareFriendsActivity(form_data, (progress:number) => dispatch({ type: "upload_progress", progress }), controller.signal) // Sends The Request To The Upload Friends Activity API

        upload_controller.current = null

        if(!uploaded_friends_activity_response.ok) {
            if(uploaded_friends_activity_response.error.kind !== "aborted") haptics.error()

            dispatch({ 
                type: "upload_failed", 
                error: uploaded_friends_activity_response.error.kind === "aborted" ? null : uploaded_friends_activity_response.error 
            })

            return
        }

        haptics.success()
        dispatch({ type: "reset" })
        onPublished(uploaded_friends_activity_response.data.activity_id)
    }

    // Function For Close
    const requestClose = async ():Promise<void> => {
        if(state.is_uploading) return

        if(is_dirty) {
            // Checks If It Is Confirmed
            const is_confirmed:boolean = await confirmAction({
                title: t("Zahodiť zdieľanie?"),
                message: t("Aktivita zostane uložená, len sa nezdieľa s priateľmi."),
                confirm_label: t("Zahodiť"),
                cancel_label: t("Pokračovať v úpravách"),
                is_destructive: true
            })

            if(!is_confirmed) return
        }

        dispatch({ type: "reset" })
        onClose()
    }

    return (
        <Sheet
            visible = {visible}
            onClose = {requestClose}
            title = {t("Zdieľať aktivitu")}
            subtitle = {t("Uvidia ju ľudia, ktorí vás sledujú.")}
            size = "large"
            is_dismissable = {!state.is_uploading}
            footer = {renderFooter()}
        >
            {state.is_uploading ? renderUploadProgress() : renderForm()}
        </Sheet>
    )

    // Function For Render The Form
    function renderForm() {
        return (
            <>
                {!!state.error && (
                    <Card
                        variant = "outlined"
                        padding = "md"
                        style = {styles.error_card}
                    >
                        <View style = {styles.notice_row}>
                            <Icon
                                name = "triangle-exclamation"
                                size = {14}
                                color = "danger"
                            />

                            <Text
                                variant = "callout"
                                color = "danger"
                                style = {styles.flex}
                            >
                                {state.error.message}
                            </Text>
                        </View>
                    </Card>
                )}

                {!!workout &&
                    <WorkoutSummary workout = {workout} />
                }

                <TextField
                    label = {t("Popis aktivity")}
                    placeholder = {t("Ako sa vám trénovalo?")}
                    value = {state.description}
                    onChangeText = {(description:string) => dispatch({ type: "set_description", description })}
                    multiline
                    maxLength = {MAX_CAPTION_LENGTH}
                    is_counter_visible
                    autoCapitalize = "sentences"
                />

                <LocationField value = {state.location} onChange = {(location:PostLocation) => dispatch({ type: "set_location", location })} />

                <Text variant = "overline" color = "text_muted">{t("Fotky a videá z tréningu")}</Text>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator = {false}
                    contentContainerStyle = {styles.tiles}
                >
                    {state.media.map((item:DraftMedia, index:number) => (
                        <MediaTile
                            key = {item.key}
                            media = {item}
                            index = {index}
                            count = {state.media.length}
                            issue = {getMediaIssue(item, limits)}
                            onRemove = {() => dispatch({ type: "remove_media", key: item.key })}
                            onMove = {(direction:-1|1) => dispatch({ type: "move_media", key: item.key, direction })}
                            onToggleMute = {() => dispatch({ type: "update_media", key: item.key, changes: { is_muted: !item.is_muted } })}
                            onPickCover = {() => pickCover(item)}
                        />
                    ))}

                    {state.media.length < MAX_MEDIA_COUNT && (
                        <Card
                            variant = "outlined"
                            padding = "none"
                            onPress = {pickMedia}
                            accessibility_label = {t("Pridať fotky alebo videá")}
                            style = {styles.add_tile}
                        >
                            <Icon
                                name = "images"
                                size = {22}
                                color = "primary"
                            />

                            <Text variant = "label" color = "primary_text">{t("Pridať")}</Text>
                            <Text variant = "caption" color = "text_muted">{state.media.length}/{MAX_MEDIA_COUNT}</Text>
                        </Card>
                    )}
                </ScrollView>

                <View style = {styles.notice_row}>
                    <Icon
                        name = "circle-info"
                        size = {12}
                        color = "text_secondary"
                    />

                    <Text
                        variant = "caption"
                        color = "text_secondary"
                        style = {styles.flex}
                    >
                        {t("Fotky do {{image_size}}, videá do {{video_size}} a {{duration}} min.", {
                            image_size: formatMegabytes(limits.max_image_bytes),
                            video_size: formatMegabytes(limits.max_video_bytes),
                            duration: formatDuration(limits.max_video_seconds),
                        })}
                    </Text>
                </View>

                <Card padding = "xs">
                    <ToggleRow
                        icon = "comment"
                        label = {t("Povoliť komentáre")}
                        value = {state.allow_comments}
                        onChange = {(value:boolean) => dispatch({ type: "set_allow_comments", value })}
                    />
                </Card>
            </>
        )
    }

    // Function For Render The Upload Progress
    function renderUploadProgress():JSX.Element {
        return (
            <View style = {styles.status} accessibilityLiveRegion = "polite">
                <Text
                    variant = "display"
                    color = "primary"
                    is_tabular
                >
                    {state.progress}%
                </Text>

                <View
                    style = {styles.progress_track}
                    accessibilityRole = "progressbar"
                    accessibilityValue = {{ min: 0, max: 100, now: state.progress }}
                >
                    <View style = {[styles.progress_fill, { width: `${state.progress}%` }]} />
                </View>

                <Text
                    variant = "callout"
                    color = "text_secondary"
                    align = "center"
                >
                    {state.progress < 100 ? t("Nechajte aplikáciu otvorenú, kým sa súbory nahrajú.") : t("Dokončuje sa...")}
                </Text>
            </View>
        )
    }

    // Function For Render The Footer
    function renderFooter() {
        if(state.is_uploading) {
            return (
                <Button
                    label = {t("Zrušiť nahrávanie")}
                    variant = "danger"
                    onPress = {() => upload_controller.current?.abort()}
                    is_full_width
                />
            )
        }

        return (
            <View style = {styles.footer_row}>
                <Button
                    label = {t("Teraz nie")}
                    variant = "secondary"
                    onPress = {requestClose}
                />

                <Button
                    label = {has_invalid_media ? t("Odstráňte označené súbory") : state.error ? t("Skúsiť znova") : t("Zdieľať")}
                    icon = "paper-plane"
                    onPress = {publish}
                    is_disabled = {!can_publish}
                    style = {styles.flex}
                />
            </View>
        )
    }
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
    },

    error_card: {
        borderColor: colors.danger,
    },

    notice_row: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },

    tiles: {
        gap: spacing.sm,
    },

    add_tile: {
        width: TILE_WIDTH,
        height: TILE_HEIGHT,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
    },

    status: {
        alignItems: "center",
        gap: spacing.lg,
        paddingVertical: spacing.xxl,
    },

    progress_track: {
        width: "100%",
        height: 8,
        overflow: "hidden",
        backgroundColor: colors.surface_raised,
        borderRadius: radii.pill,
    },

    progress_fill: {
        height: "100%",
        backgroundColor: colors.primary,
        borderRadius: radii.pill,
    },

    footer_row: {
        flexDirection: "row",
        gap: spacing.sm,
    },
})