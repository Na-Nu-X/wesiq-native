// Share A Finished Workout With Friends (Description, Location, Photos / Videos, Allow Comments)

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
import LocationField, { PostLocation } from "@/components/features/upload-post/LocationField"
import { makeUniqueName, toDraftMedia } from "@/components/features/upload-post/UploadPostSheet"
import { DraftMedia, formatDuration, formatMegabytes, getMediaIssue, getMediaLimits, MAX_CAPTION_LENGTH, MAX_MEDIA_COUNT, MediaLimits } from "@/components/features/upload-post/mediaRules"
import WorkoutSummary from "./WorkoutSummary"

import type { ApiError } from "@/types/api"
import type { FriendActivityId, FriendActivityWorkout } from "@/types/models"

// Workout Saved By new-activity/ That Can Be Shared (The Server Copies The Metrics From Its Own Record)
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
    error: null,
}

// Function For Update The Draft
function publishReducer(state:PublishState, action:PublishAction):PublishState {
    switch(action.type) {
        case "add_media": return { ...state, media: [...state.media, ...action.media].slice(0, MAX_MEDIA_COUNT) }
        case "remove_media": return { ...state, media: state.media.filter((item:DraftMedia) => item.key !== action.key) }

        case "move_media": {
            const index:number = state.media.findIndex((item:DraftMedia) => item.key === action.key) // Gets The Current Index
            const target:number = index + action.direction // Gets The Target Index
            if(index === -1 || target < 0 || target >= state.media.length) return state

            const media:DraftMedia[] = [...state.media] // Gets The Media
            const [moved] = media.splice(index, 1) // Gets The Moved Media
            if(moved) media.splice(target, 0, moved)
            return { ...state, media }
        }

        case "update_media": return { ...state, media: state.media.map((item:DraftMedia) => item.key === action.key ? { ...item, ...action.changes } : item) }
        case "set_description": return { ...state, description: action.description.slice(0, MAX_CAPTION_LENGTH) }
        case "set_location": return { ...state, location: action.location }
        case "set_allow_comments": return { ...state, allow_comments: action.value }
        case "upload_started": return { ...state, is_uploading: true, progress: 0, error: null }
        case "upload_progress": return { ...state, progress: action.progress }
        case "upload_failed": return { ...state, is_uploading: false, error: action.error }
        case "reset": return INITIAL_STATE
    }
}

interface PublishActivitySheetProps {
    visible:boolean,
    workout:PublishableWorkout|null, // Null = Closed (Only A Finished Workout Can Be Shared)
    onClose:() => void,
    onPublished:(activity_id:FriendActivityId) => void
}

export default function PublishActivitySheet({ visible, workout, onClose, onPublished }:PublishActivitySheetProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User
    const [state, dispatch] = useReducer(publishReducer, INITIAL_STATE) // Stores The Draft
    const upload_controller = useRef<AbortController|null>(null) // Cancels The Upload

    const limits:MediaLimits = getMediaLimits(getActiveSubscriptionPlan(logged_in_user)) // Gets The Upload Limits
    const has_invalid_media:boolean = state.media.some((item:DraftMedia) => getMediaIssue(item, limits) !== null) // Stores The Information If Some Media Can't Be Uploaded
    const can_publish:boolean = workout !== null && !has_invalid_media // Stores The Information If There Is Something Valid To Share
    const is_dirty:boolean = state.media.length > 0 || state.description.trim().length > 0 || state.location.name.length > 0 // Stores The Information If There Is Something To Lose

    // ---------- Media ----------

    // Function For Get The File Names Already Used (The Server Matches Files And Covers By Name)
    const getUsedNames = ():Set<string> => new Set(state.media.flatMap((item:DraftMedia) => [item.file_name, item.cover?.file_name ?? ""]))

    // Function For Pick Photos And Videos From The Training (The System Picker Needs No Permission Prompt)
    const pickMedia = async ():Promise<void> => {
        const remaining:number = MAX_MEDIA_COUNT - state.media.length // Gets The Remaining Slots
        if(remaining <= 0) return

        try {
            // Gets The Result
            const result:ImagePicker.ImagePickerResult = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["images", "videos"],
                allowsMultipleSelection: true,
                selectionLimit: remaining,
                orderedSelection: true,
                quality: 1,
            })

            if(result.canceled) return

            const used_names:Set<string> = getUsedNames() // Gets The Used Names
            const supported:ImagePicker.ImagePickerAsset[] = result.assets.filter((asset:ImagePicker.ImagePickerAsset) => !asset.mimeType || asset.mimeType.startsWith("image/") || asset.mimeType.startsWith("video/")) // Gets The Supported Files

            if(supported.length < result.assets.length) showAlert(t("Nepodporovaný formát"), t("Niektoré súbory boli vynechané, pretože nie sú fotkou ani videom."))
            if(supported.length > 0) dispatch({ type: "add_media", media: supported.slice(0, remaining).map((asset:ImagePicker.ImagePickerAsset, index:number) => toDraftMedia(asset, index, used_names)) })
        }

        catch {
            showAlert(t("Chyba"), t("Pri výbere súborov došlo k chybe."))
        }
    }

    // Function For Pick A Video Cover
    const pickCover = async (media:DraftMedia):Promise<void> => {
        try {
            const result:ImagePicker.ImagePickerResult = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 }) // Gets The Result
            const asset:ImagePicker.ImagePickerAsset|null = result.canceled ? null : (result.assets[0] ?? null) // Gets The Picked Image
            if(!asset) return

            dispatch({
                type: "update_media",
                key: media.key,
                changes: {
                    cover: {
                        uri: asset.uri,
                        file_name: makeUniqueName(`cover_${asset.fileName ?? `${Date.now()}.jpg`}`, getUsedNames()),
                        mime_type: asset.mimeType ?? "image/jpeg",
                        web_file: asset.file ?? null,
                    },
                },
            })
        }

        catch {
            showAlert(t("Chyba"), t("Pri výbere súborov došlo k chybe."))
        }
    }

    // ---------- Publish ----------

    // Function For Share The Activity
    const publish = async ():Promise<void> => {
        if(!workout || !can_publish || state.is_uploading) return

        dispatch({ type: "upload_started" })

        const controller:AbortController = new AbortController() // Gets The Controller
        upload_controller.current = controller

        const form_data:FormData = new FormData() // Gets The Form Data
        form_data.append("activity_id", String(workout.activity_id))
        form_data.append("description", state.description.trim())
        form_data.append("location", state.location.name.trim())

        if(state.location.latitude !== null && state.location.longitude !== null) {
            form_data.append("latitude", String(state.location.latitude))
            form_data.append("longitude", String(state.location.longitude))
        }

        form_data.append("allow_comments", state.allow_comments ? "True" : "False")

        form_data.append("media_data", JSON.stringify(state.media.map((item:DraftMedia, order:number) => ({
            filename: item.file_name,
            order,
            is_muted: item.type === "video" && item.is_muted,
            thumbnail_filename: item.cover?.file_name ?? "",
        }))))

        try {
            for(const item of state.media) {
                // React Native's FormData Accepts { uri, name, type } Objects, Which TypeScript's DOM Types Don't Know
                form_data.append("selected_media", await toFormDataFile({ uri: item.uri, name: item.file_name, mime_type: item.mime_type, web_file: item.web_file }) as Blob)

                if(item.cover) {
                    form_data.append("select_thumbnail", await toFormDataFile({ uri: item.cover.uri, name: item.cover.file_name, mime_type: item.cover.mime_type, web_file: item.cover.web_file }) as Blob)
                }
            }
        }

        catch {
            dispatch({ type: "upload_failed", error: { kind: "invalid_response", status: null, message: t("Niektorý zo súborov sa nepodarilo načítať.") } })
            return
        }

        const response = await shareFriendsActivity(form_data, (progress:number) => dispatch({ type: "upload_progress", progress }), controller.signal) // Sends The Request
        upload_controller.current = null

        if(!response.ok) {
            if(response.error.kind !== "aborted") haptics.error()
            dispatch({ type: "upload_failed", error: response.error.kind === "aborted" ? null : response.error })
            return
        }

        haptics.success()
        dispatch({ type: "reset" })
        onPublished(response.data.activity_id)
    }

    // ---------- Closing ----------

    // Function For Close The Sheet (Asks Before Throwing Away A Draft)
    const requestClose = async ():Promise<void> => {
        if(state.is_uploading) return

        if(is_dirty) {
            // Checks If It Is Confirmed
            const is_confirmed:boolean = await confirmAction({
                title: t("Zahodiť zdieľanie?"),
                message: t("Aktivita zostane uložená, len sa nezdieľa s priateľmi."),
                confirm_label: t("Zahodiť"),
                cancel_label: t("Pokračovať v úpravách"),
                is_destructive: true,
            })

            if(!is_confirmed) return
        }

        dispatch({ type: "reset" })
        onClose()
    }

    // ---------- Rendering ----------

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
            {state.is_uploading ? renderUploading() : renderForm()}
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
    function renderUploading() {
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

    // Function For Render The Footer Buttons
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
