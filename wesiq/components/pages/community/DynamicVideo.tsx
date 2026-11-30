import { useState, useEffect, useRef, RefObject, useMemo } from "react"
import { View, Image, StyleSheet, Pressable, Modal, AppState, AppStateStatus, NativeEventSubscription, Platform, useWindowDimensions } from "react-native"
import { PlainText as Text } from "@/components/ui/Text"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { API_URL, DOMAIN } from "@/constants/general"
import { BLUE_COLOR, LIGHT_BLUE_COLOR, MAIN_COLOR, SECONDARY_COLOR, transparentize } from "@/constants/colors"
import { FontAwesome6 } from "@expo/vector-icons"
import { BIG_BORDER_RADIUS, SMALL_BORDER_RADIUS } from "@/constants/borders"
import Icon from "@/components/Icon"
import { Card, Divider, Icon as UIIcon, Sheet, Text as UIText } from "@/components/ui"
import { MenuRow } from "@/components/features/posts/PostMenuSheet"
import { colors, radii, spacing } from "@/theme"
import * as ScreenOrientation from "expo-screen-orientation"
import { CustomVideoControls } from "../activity/CustomVideoControls"
import { getAccessToken } from "@/lib/api/session"
import { VideoScrubberPreview } from "./VideoScrubberPreview"
import { useTranslation } from "react-i18next"
import { SourceLoadEventPayload, useVideoPlayer, VideoPlayer, VideoView } from "expo-video"
import { useEventListener } from "expo"
import { needs_hls_library, useHlsSource } from "@/lib/hls"

import type { LoggedInUser } from "@/types/models"
import type { BasicResponse , Post, Media } from "@/components/pages/community/Feed"
import type { vtt } from "../activity/CustomVideoControls"

interface DynamicVideoProps {
    logged_in_user:LoggedInUser|null,
    one_post:Post,
    one_post_media:Media,
    onSetPlayingVideo:(id:number|null) => void,
    playing_video:number|null,
    data_saving_mode:boolean,
    onVideoDurationLoad:(video_duration:number) => void,
    onSetIsVideoInitialized:(is_video_initialized:boolean) => void,
    is_video_initialized:boolean,
    onShowControls:(show_controls:boolean) => void,
    show_controls:boolean,
    onIsScrubberDragged:(is_scrubber_dragged:boolean) => void,
    is_scrubber_dragged:boolean,
    onVttVideoScrubberPreviewUpdate:(video_scrubber_preview:vtt|null) => void,
    video_scrubber_preview:vtt|null,
    onVttVideoScrubberPreviewImageUpdate:(sprite_sheet:string) => void,
    video_scrubber_preview_image:string,
    onScrubberPositionUpdate:(scrubber_position:number) => void,
    scrubber_position:number,
    onSetScrubberWidth:(scrubber_width:number) => void,
    scrubber_width:number,
    onStopControlsTimer:() => void,
    onStartControlsTimer:() => void
}

// Function For Lock The Screen To Landscape (Fullscreen Landscape Video) Or Back To Portrait (The Rest Of The App)
const lockOrientation = (is_landscape:boolean):void => {
    if(Platform.OS === "web") return
    ScreenOrientation.lockAsync(is_landscape ? ScreenOrientation.OrientationLock.LANDSCAPE : ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {})
}

// Function For Get The Seconds Since A Timestamp (Called Only From Effects)
const getSecondsSince = (start_ms:number):number => (Date.now() - start_ms) / 1000

export const DynamicVideo = ({ 
    logged_in_user,
    one_post, 
    one_post_media, 
    onSetPlayingVideo, 
    playing_video, 
    data_saving_mode, 
    onVideoDurationLoad,
    onSetIsVideoInitialized,
    is_video_initialized,
    onShowControls,
    show_controls,
    onIsScrubberDragged,
    is_scrubber_dragged,
    onVttVideoScrubberPreviewUpdate,
    video_scrubber_preview,
    onVttVideoScrubberPreviewImageUpdate,
    video_scrubber_preview_image,
    onScrubberPositionUpdate,
    scrubber_position,
    onSetScrubberWidth,
    scrubber_width,
    onStopControlsTimer,
    onStartControlsTimer
}:DynamicVideoProps) => {
    const { t } = useTranslation() // Initializes The Translations

    const [aspect_ratio, setAspectRatio] = useState<number>(16 / 9) // Stores The Aspect Ratio (16 / 9 By Default)
    const thumbnail_url:string = `${DOMAIN}/media/${one_post_media.thumbnail}` // Sets The Thumbnail URL

    const [active_quality, setActiveQuality] = useState<number>(data_saving_mode ? 480 : -1) // Stores The Active Video Quality (480p When The Data Saving Mode Is Enabled, Otherwise Auto By Default)
    const saved_position = useRef<number>(0) // Stores The Saved Video Position
    const [video_speed, setVideoSpeed] = useState<number>(1) // Stores The Video Speed

    const normal_video:RefObject<VideoPlayer|null> = useRef<VideoPlayer|null>(null) // Stores The Normal Video Reference
    const insets = useSafeAreaInsets() // Keeps The Fullscreen Controls Away From The Notch And Home Indicator
    const { width: window_width, height: window_height } = useWindowDimensions() // Gets The Window Width And Window Height
    const is_landscape:boolean = window_width > window_height // Checks If It Is Landscape
    const getCurrentVideo = ():VideoPlayer|null => normal_video.current // One Player Serves Both The Post And The Fullscreen View

    const [is_muted, setIsMuted] = useState<boolean>(false) // Stores The Information If The Video Is Muted
    const [volume, setVolume] = useState<number>(0) // Stores The Video Volume

    const [elapsed_time, setElapsedTime] = useState<number>(0) // Stores The Elapsed Video Time
    const [duration, setDuration] = useState<number>(0) // Stores The Video Duration
    const [buffered_time, setBufferedTime] = useState<number>(0) // Stores The Video Buffered Time

    const [is_settings_open, setIsSettingsOpen] = useState<boolean>(false) // Stores The Information If The Video Settings Are Open
    const [video_settings_sheet, setVideoSettingsSheet] = useState<"main"|"quality"|"speed">("main") // Stores The Active Video Settings Sheet

    const [is_fullscreen, setIsFullscreen] = useState<boolean>(false) // Stores The Information If The Video Is In Fullscreen Mode
    const [are_fullscreen_controls_visible, setAreFullscreenControlsVisible] = useState<boolean>(true) // Stores If The Fullscreen Controls Are Visible (Own Visibility, So Taps On The Post Behind Can't Hide Them)

    const start_time = useRef<number>(0) // Stores The Start Time Of The Video
    const total_watch_time = useRef<number>(0) // Stores The Total Watch Time Of The Video

    // Function For Get The Video URL
    const getVideoURL = (quality:number):string => {
        const base_url:string = `${API_URL}/stream-video/${one_post.user.id}/${one_post_media.id}` // API Route: Checks The Login Token, So Videos Of Private Posts Play Too (The Website Route Needs A Website Session)
        
        switch(quality) {
            case 1080: return `${base_url}/v2_index.m3u8` // Gets The URL For 1080p Quality
            case 720: return `${base_url}/v1_index.m3u8` // Gets The URL For 720p Quality
            case 480: return `${base_url}/v0_index.m3u8` // Gets The URL For 480p Quality
            default: return `${base_url}/index.m3u8` // Gets The URL For Auto Quality (Master Playlist)
        }
    }

    const [has_load_error, setHasLoadError] = useState<boolean>(false) // Stores The Information If The Stream Failed To Load
    const [retry_count, setRetryCount] = useState<number>(0) // Stores The Retry Count (A New URL On Retry Makes Every Player Load The Stream Again)

    const [user_token, setUserToken] = useState<string|null|undefined>(undefined) // Stores The User Token (Undefined While Loading, The Stream Waits For It)

    // Initializes The Token For The Stream Requests (Changes With The Logged In User)
    useEffect(() => {
        let is_active:boolean = true // Checks If It Is Active
        getAccessToken().then((token:string|null) => { if(is_active) setUserToken(token) })
        return () => { is_active = false }
    }, [logged_in_user?.id])

    // Stores The Video Source (With The Token, So The Server Can Check The Viewer's Access)
    const video_source = useMemo(
        () => user_token === undefined ? null : {
            uri: getVideoURL(active_quality) + (retry_count > 0 ? `?retry=${retry_count}` : ""),
            headers: user_token ? { Authorization: `Bearer ${user_token}` } : undefined,
        },
        [one_post.user.id, one_post_media.id, active_quality, retry_count, user_token]
    )

    // Creates The Video Player
    const video_player:VideoPlayer = useVideoPlayer(needs_hls_library ? null : video_source, (player) => { // Browsers Without Native HLS Get The Source From hls.js Instead
        player.playbackRate = video_speed
        player.loop = true
        player.muted = is_muted
        player.staysActiveInBackground = false

        normal_video.current = player // Sets The Current Video
        
        if(saved_position.current > 0) {
            player.currentTime = saved_position.current / 1000
            saved_position.current = 0
        }
    })

    useHlsSource(video_player, video_source?.uri ?? null, user_token ?? null) // Web: Plays The .m3u8 Stream Where The Browser Can't And Keeps The Position Between The Post And Fullscreen

    // Initializes The Play Of The Video
    useEffect(() => {
        if(playing_video === one_post_media.id) video_player.play() // Plays The Video
        else video_player.pause() // Pauses The Video
    }, [playing_video])

    // Initializes The Video Update (timeupdate Event Listener)
    useEffect(() => {
        let interval:ReturnType<typeof setInterval>|null = null // Stores The Interval

        if(playing_video === one_post_media.id) {
            // Updates The Interval Every 100 MS
            interval = setInterval(() => {
                if(video_player) {
                    const current_time:number = video_player.currentTime * 1000 // Gets The Current Time
                    setElapsedTime(current_time) // Sets The Elapsed Time

                    if((!duration || duration === 0) && video_player.duration) {
                        const total_duration:number = video_player.duration * 1000 // Gets The Total Duration
                        setDuration(total_duration) // Sets The Duration
                        onVideoDurationLoad(total_duration) // Sets The Duration
                    }

                    if(video_player.volume !== undefined) setVolume(video_player.volume) // Sets The Volume
                    if(video_player.bufferedPosition !== undefined) setBufferedTime(video_player.bufferedPosition * 1000) // Sets The Buffered Time
                }
            }, 100)
        } 
        
        else {
            if(interval) clearInterval(interval) // Deletes The Interval
        }

        return () => {
            if(interval) clearInterval(interval) // Deletes The Interval
        }
    }, [playing_video, video_player, duration])
    
    // Initializes The Error State (Missing Stream, Network Failure, Unsupported Format)
    useEventListener(video_player, "statusChange", ({ status }:{ status:string }) => {
        setHasLoadError(status === "error") // Sets The Load Error State
    })

    // Function For Load The Stream Again After An Error
    const retryVideo = ():void => {
        setHasLoadError(false) // Sets The Load Error State
        setRetryCount((previous:number) => previous + 1) // Sets The Retry Count
    }

    // Error Overlay (Shown Over The Post Video And In Fullscreen)
    const error_overlay = has_load_error ? (
        <View style = {styles.load_error}>
            <FontAwesome6
                name = "triangle-exclamation"
                size = {26}
                color = {LIGHT_BLUE_COLOR}
            />
            <Text style = {styles.load_error_text}>{t("Video sa nepodarilo načítať.")}</Text>

            <Pressable
                onPress = {retryVideo}
                accessibilityRole = "button"
                style = {({ pressed }) => [styles.load_error_button, pressed ? { opacity: 0.7 } : null]}
            >
                <Text style = {styles.load_error_button_text}>{t("Skúsiť znova")}</Text>
            </Pressable>
        </View>
    ) : null

    // Initializes The Video Duration Update
    useEventListener(video_player, "sourceLoad", (payload:SourceLoadEventPayload) => {
        if(payload.duration) {
            const duration:number = payload.duration * 1000 // Gets The Duration
            setDuration(duration) // Sets The Duration
            onVideoDurationLoad(duration) // Sets The Duration
        }
    })

    // Initializes The Load Of The Thumbnail Aspect Ratio
    useEffect(() => {
        if(thumbnail_url) {
            Image.getSize(
                thumbnail_url, 

                (width, height) => {
                    if(height > 0) setAspectRatio(width / height) // Sets The Aspect Ratio
                }, 

                (error) => {
                    console.warn(t("Nepodarilo sa zistiť veľkosť náhľadu videa:"), error)
                }
            )
        }
    }, [thumbnail_url])

    const [synced_data_saving_mode, setSyncedDataSavingMode] = useState<boolean>(data_saving_mode) // Stores The Last Data Saving Mode

    // Updates The Quality When The Data Saving Mode Changes
    if(synced_data_saving_mode !== data_saving_mode) {
        setSyncedDataSavingMode(data_saving_mode) // Sets The Synced Data Saving Mode
        setActiveQuality(data_saving_mode ? 480 : -1) // Sets The Active Quality
    }

    // Initializes The Auto Hide Of The Fullscreen Controls (Not While The Scrubber Is Dragged)
    useEffect(() => {
        if(!is_fullscreen || !are_fullscreen_controls_visible || is_scrubber_dragged || is_settings_open) return
        const timeout:ReturnType<typeof setTimeout> = setTimeout(() => setAreFullscreenControlsVisible(false), 4000) // Gets The Timeout
        return () => clearTimeout(timeout)
    }, [is_fullscreen, are_fullscreen_controls_visible, is_scrubber_dragged, is_settings_open])

    // Initializes The Return To Portrait When The Post Leaves The Screen While In Fullscreen
    useEffect(() => {
        if(!is_fullscreen) return
        return () => { lockOrientation(false) }
    }, [is_fullscreen])

    // Function For Initialize (Download) The Video
    const initializeVideo = ():void => {
        onSetIsVideoInitialized(true) // Sets The Information If The Video Is Initialized
        playPauseVideo(one_post_media.id) // Plays The Video
        onShowControls(true) // Sets The Information That The Custom Video Controls Are Visible
        startControlsTimer() // Starts The Controls Timer
    }

    // Function For Play Or Pause The Video
    const playPauseVideo = (post_media_id:number):void => {
        const current_video:VideoPlayer|null = getCurrentVideo() // Gets The Current Video (Normal / Fullscreen)
        
        if(playing_video !== null && playing_video === post_media_id) {
            if(current_video) current_video.pause() // Pauses The Video
            onSetPlayingVideo(null) // Sets The Current Playing Video
        } 
        
        else {
            if(current_video) current_video.play() // Plays The Video
            onSetPlayingVideo(post_media_id) // Sets The Current Playing Video
        }
    }

    // Function For Fast Forward The Video 5 Seconds
    const stepBack = (step:number = 5):void => {
        const current_video:VideoPlayer|null = getCurrentVideo() // Gets The Current Video (Normal / Fullscreen)

        if(current_video) {
            const current_time:number = current_video.currentTime // Gets The Current Video Time Position
            const new_time:number = Math.max(0, current_time - step) // Gets The New Video Time
            
            current_video.currentTime = new_time // Sets The New Current Video Time Position
            setElapsedTime(new_time * 1000) // Sets The Elapsed Time
            
            // // Step Back Indicator
            // step_back_indicator.classList.add("hidden")
            // void step_back_indicator.offsetWidth
            // step_back_indicator.classList.remove("hidden")

            // setTimeout(() => {
            //     step_back_indicator.classList.add("hidden")
            // }, 300)
        }
    }

    // Function For Fast Forward The Video 5 Seconds
    const stepFurther = (step:number = 5):void => {
        const current_video:VideoPlayer|null = getCurrentVideo() // Gets The Current Video (Normal / Fullscreen)

        if(current_video) {
            const current_time:number = current_video.currentTime // Gets The Current Video Time Position
            const max_duration:number = current_video.duration || (duration / 1000) // Gets The Max Duration
            const new_time:number = Math.min(max_duration, current_time + step) // Gets The New Video Time
            
            current_video.currentTime = new_time // Sets The New Current Video Time Position
            setElapsedTime(new_time * 1000) // Sets The Elapsed Time
            
            // // Step Back Indicator
            // step_back_indicator.classList.add("hidden")
            // void step_back_indicator.offsetWidth
            // step_back_indicator.classList.remove("hidden")

            // setTimeout(() => {
            //     step_back_indicator.classList.add("hidden")
            // }, 300)
        }
    }

    // Function For Mute Or Unmute The Video
    const muteUnmuteVideo = async ():Promise<void> => {
        const current_video:VideoPlayer|null = getCurrentVideo() // Gets The Current Video (Normal / Fullscreen)

        if(current_video) {
            const next_mute_state:boolean = !is_muted // Gets The Next Mute State
            current_video.muted = next_mute_state // Mutes / Unmutes The Video
            setIsMuted(next_mute_state) // Sets The Information If The Video Is Muted
        }
    }

    // Function For Change The Video Volume
    const changeVideoVolume = (value: number) => {
        const current_video:VideoPlayer|null = getCurrentVideo() // Gets The Current Video (Normal / Fullscreen)

        setVolume(value) // Sets The Volume
        
        if(current_video) {
            current_video.volume = value // Sets The New Video Volume

            if(value === 0 && !is_muted) {
                current_video.muted = true // Mutes The Video
                setIsMuted(true) // Sets The Information If The Video Is Muted
            } 
            
            else if(value > 0 && is_muted) {
                current_video.muted = false // Unmutes The Video
                setIsMuted(false) // Sets The Information If The Video Is Muted
            }
        }
    }

    // Function For Show The Video Settings
    const showVideoSettings = ():void => {
        setVideoSettingsSheet("main") // Sets The Video Settings Sheet
        setIsSettingsOpen(true) // Shows The Video Settings (Inside The Fullscreen View When It Is Open)
    }

    // Function For Close The Video Settings
    const hideVideoSettings = ():void => {
        setIsSettingsOpen(false) // Hides The Video Settings (The View Resets On The Next Open, So It Doesn't Jump While Closing)
    }

    // Function For Change The Video Quality
    const changeVideoQuality = (quality: number) => {
        const current_video:VideoPlayer|null = getCurrentVideo() // Gets The Current Video (Normal / Fullscreen)

        if(current_video) {
            saved_position.current = current_video.currentTime * 1000 // Saves The Video Position
        }
    
        setActiveQuality(quality) // Sets The Active Video Quality
        hideVideoSettings() // Closes The Video Settings
    }

    // Function For Change The Video Speed
    const changeVideoSpeed = (speed:number):void => {
        const current_video:VideoPlayer|null = getCurrentVideo() // Gets The Current Video (Normal / Fullscreen)

        setVideoSpeed(speed) // Sets The Video Speed

        if(current_video) {
            try {
                current_video.playbackRate = speed // Changes The Video Speed
            }
            
            catch {
                console.error(t("Chyba pri zmene rýchlosti videa."))
            }
        }

        hideVideoSettings() // Closes The Video Settings
    }

    // Function For Toggle The Video Fullscreen
    const toggleVideoFullscreen = ():void => {
        const next_is_fullscreen:boolean = !is_fullscreen // Gets The Next Is Fullscreen
        setIsFullscreen(next_is_fullscreen) // Sets The Fullscreen State
        setAreFullscreenControlsVisible(true) // Fullscreen Always Opens With The Controls Shown
        setIsSettingsOpen(false) // The Same Player Moves Between The Post And The Fullscreen View, So The Position Stays
        lockOrientation(next_is_fullscreen && aspect_ratio > 1) // Landscape Videos Rotate The Screen
    }

    // Function For Handle The Tap On The Video
    const handleTapVideo = ():void => {
        if(show_controls) {
            onShowControls(false) // Sets The Information That The Custom Video Controls Are Hidden
            onStopControlsTimer() // Stops The Controls Timer
        } 
        
        else {
            onShowControls(true) // Sets The Information That The Custom Video Controls Are Visible
            startControlsTimer() // Starts The Controls Timer
        }
    }

    const startControlsTimer = onStartControlsTimer // Hides The Controls After 5 Seconds

    // Initializes The Cleanup Of The Controls Timer On Unmount
    useEffect(() => {
        return () => {
            onStopControlsTimer() // Stops The Controls Timer
        }
    }, [])

    // Function For Initialize Record Video Watch Time
    const initializeRecordVideoWatchTime = ():void => {
        if(start_time.current === 0) return
    
        const elapsed_seconds:number = getSecondsSince(start_time.current) // Gets The Elapsed Seconds Of The Watched Sequence

        total_watch_time.current += elapsed_seconds // Increases The Total Watch Time
        start_time.current = 0 // Resets The Start Time
    
        if(total_watch_time.current >= 1) {
            recordVideoWatchTime(one_post_media.id, total_watch_time.current) // Records The Video Watch Time
            total_watch_time.current = 0 // Resets The Total Watch Time
        }
    }
    
    // Function For Record The Video Watch Time
    const recordVideoWatchTime = async (post_media_id:number, watch_time:number):Promise<void> => {
        try {
            if(!logged_in_user) {
                console.warn(t("Celkový čas pozerania nie je možné zaznamenať bez prihlásenia.")) // Shows The Alert
                return
            }

            const user_token:string|null = await getAccessToken() // Gets The User Token
    
            // Sends The POST Request To The Server
            const updated_video_watch_time_response:Response = await fetch(`${API_URL}/update-video-watch-time/`, {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "Authorization": `Bearer ${user_token}`
                },

                body: JSON.stringify({
                    post_media_id: post_media_id,
                    watch_time: watch_time
                })
            })

            // If The Response Isn't Success
            if(!updated_video_watch_time_response.ok) {
                console.warn(t("Pri zaznamenávaní času pozerania videa došlo k chybe.")) // Shows The Alert
                return
            }

            const updated_video_watch_time_data:BasicResponse = await updated_video_watch_time_response.json() // Gets The Updated Video Watch Time Data

            // If The Response Isn't Success
            if(!updated_video_watch_time_data.success) {
                console.warn(updated_video_watch_time_data.message) // Shows The Alert
                return
            }
        } 
        
        catch {
            console.warn(t("Pri zaznamenávaní času pozerania videa došlo k chybe.")) // Shows The Alert
        }
    }

    // Initializes Record Of Video Watch Time
    useEffect(() => {
        if(playing_video) start_time.current = Date.now() // Sets The Start Time
        else initializeRecordVideoWatchTime() // Initializes Record Of Video Watch Time
    
        return () => {
            initializeRecordVideoWatchTime() // Initializes Record Of Video Watch Time
        }
    }, [playing_video])

    // Initializes The Reset Of Record Of Video Watch Time
    useEffect(() => {
        // Gets The App State Subscription
        const app_state_subscription:NativeEventSubscription = AppState.addEventListener("change", (nextAppState:AppStateStatus) => {
            // When App Is On Background
            if(nextAppState.match(/inactive|background/)) {
                initializeRecordVideoWatchTime() // Initializes Record Of Video Watch Time
            } 
            
            // When App Is On Screen
            else if(nextAppState === "active" && playing_video) {
                start_time.current = Date.now() // Sets The Start Time
            }
        })
    
        return () => {
            app_state_subscription.remove()
        }
    }, [playing_video])

    // Gets The Qualities
    const QUALITIES:{ value:number, label:string }[] = [
        { value: -1, label: "auto" },
        { value: 1080, label: "1080p" },
        { value: 720, label: "720p" },
        { value: 480, label: `480p (${t("šetrenie dát")})` },
    ]

    // Gets The Speeds
    const SPEEDS:{ value:number, label:string }[] = [
        { value: 2, label: "2×" },
        { value: 1.5, label: "1,5×" },
        { value: 1, label: t("Normálna") },
        { value: 0.5, label: "0,5×" },
    ]

    const active_quality_label:string = active_quality === 480 ? "480p" : QUALITIES.find((quality) => quality.value === active_quality)?.label ?? "auto" // Gets The Active Quality Label
    const video_speed_label:string = SPEEDS.find((speed) => speed.value === video_speed)?.label ?? `${String(video_speed).replace(".", ",")}×` // Gets The Video Speed Label

    // Video Settings Sheet (Rendered Inside The Fullscreen View While It Is Open, The Sheet Would Open Behind It Otherwise)
    const settings_sheet = (
        <Sheet
            visible = {is_settings_open}
            onClose = {() => {
                if(video_settings_sheet !== "main") setVideoSettingsSheet("main") // Back Goes To The Main View First
                else hideVideoSettings()
            }}
            title = {video_settings_sheet === "quality" ? t("Kvalita") : video_settings_sheet === "speed" ? t("Rýchlosť") : t("Nastavenia videa")}
            supported_orientations = {["portrait", "landscape-left", "landscape-right"]}
        >
            {video_settings_sheet === "main" ? (
                <Card padding = "xs">
                    <MenuRow
                        icon = "sliders"
                        label = {t("Kvalita")}
                        value = {active_quality_label}
                        onPress = {() => setVideoSettingsSheet("quality")}
                    />
                    <Divider inset = {spacing.md} />
                    <MenuRow
                        icon = "gauge-high"
                        label = {t("Rýchlosť")}
                        value = {video_speed_label}
                        onPress = {() => setVideoSettingsSheet("speed")}
                    />
                </Card>
            ) : (
                <>
                    <Card padding = "xs">
                        {(video_settings_sheet === "quality" ? QUALITIES : SPEEDS).map((option, index:number) => (
                            <View key = {option.value}>
                                {index > 0 &&
                                    <Divider inset = {spacing.md} />
                                }

                                <ChoiceRow
                                    label = {option.label}
                                    is_selected = {video_settings_sheet === "quality" ? active_quality === option.value : video_speed === option.value}
                                    onPress = {() => video_settings_sheet === "quality" ? changeVideoQuality(option.value) : changeVideoSpeed(option.value)}
                                />
                            </View>
                        ))}
                    </Card>

                    <Card padding = "xs">
                        <MenuRow
                            icon = "chevron-left"
                            label = {t("Späť")}
                            onPress = {() => setVideoSettingsSheet("main")}
                        />
                    </Card>
                </>
            )}
        </Sheet>
    )

    return (
        <>
        <Pressable 
            className = "video_container" 
            onPress = {handleTapVideo}
            style = {styles.video_container}
        >
            {show_controls && is_video_initialized && (
                <>
                    <View className = "play_pause_indicator hidden" style = {styles.play_pause_indicator}>
                        <Icon
                            icon_name = {playing_video !== one_post_media.id ? "pause" : "play"}
                            accessibility_label = {playing_video === one_post_media.id ? t("Pozastaviť") : t("Prehrať")}
                            onPress = {() => playPauseVideo(one_post_media.id)}
                            size = {40}
                            style = {playing_video === one_post_media.id ? { marginLeft: 8 } : { marginLeft: 0 }}
                            pressed_color = {LIGHT_BLUE_COLOR}
                            color = {LIGHT_BLUE_COLOR}
                        />
                    </View>

                    <View className = "step_back_indicator hidden" style = {styles.step_back_indicator}>
                        <Icon
                            icon_name = "angle-left"
                            accessibility_label = {t("Späť o 5 sekúnd")}
                            onPress = {() => stepBack(5)}
                            size = {40}
                            pressed_color = {LIGHT_BLUE_COLOR}
                            color = {LIGHT_BLUE_COLOR}
                            // style={{ transition: opacity 0.5s ease, transform 0.2s ease-out; }}
                        />

                        <Text 
                            style = {{ 
                                color: SECONDARY_COLOR, 
                                fontSize: 25,
                            }}

                            // transition: opacity 0.3s ease, transform 0.3s ease-out
                        >
                            -5
                        </Text>
                    </View>

                    <View className = "step_further_indicator hidden" style = {styles.step_further_indicator}>
                        <Text 
                            style = {{ 
                                color: SECONDARY_COLOR, 
                                fontSize: 25,
                            }}

                            // transition: opacity 0.3s ease, transform 0.3s ease-out
                        >
                            +5
                        </Text>

                        <Icon
                            icon_name = "angle-right"
                            accessibility_label = {t("Dopredu o 5 sekúnd")}
                            onPress = {() => stepFurther(5)}
                            size = {40}
                            pressed_color = {LIGHT_BLUE_COLOR}
                            color = {LIGHT_BLUE_COLOR}
                            // style={{ transition: opacity 0.5s ease, transform 0.2s ease-out; }}
                        />
                    </View>
                </>
            )}

            <View 
                style = {{ 
                    width: "100%", 
                    aspectRatio: aspect_ratio, 
                    backgroundColor: MAIN_COLOR, 
                }}
            >
                {!is_video_initialized ? (
                    <View style = {StyleSheet.absoluteFill}>
                        <Image 
                            source = {{ uri: thumbnail_url }} 
                            style = {StyleSheet.absoluteFill} 
                            resizeMode = "cover"
                        />

                        <View style = {styles.play_pause_indicator}>
                            <Icon
                                icon_name = "download"
                                accessibility_label = {t("Načítať video")}
                                onPress = {initializeVideo}
                                size = {30}
                                pressed_color = {LIGHT_BLUE_COLOR}
                                color = {LIGHT_BLUE_COLOR}
                            />
                        </View>
                    </View>
                ) : (
                    !is_fullscreen && (
                        // <Video
                        //     ref={normal_video}
                        //     className="video"
                        //     source={video_source}
    
                        //     // @ts-ignore
                        //     initialStatus={{
                        //         positionMillis: saved_position.current,
                        //         shouldPlay: playing_video === one_post_media.id,
                        //     }}
                            
                        //     // @ts-ignore
                        //     selectedVideoTrack={{
                        //         type: active_quality === -1 ? "auto" : "resolution",
                        //         value: active_quality === -1 ? undefined : active_quality
                        //     }}
    
                        //     rate={video_speed} 
                        //     shouldCorrectPitch={true}
                        //     shouldPlay={playing_video === one_post_media.id}
                        //     useNativeControls={false}
                        //     isLooping={true}
                        //     isMuted={is_muted}
                        //     resizeMode={ResizeMode.CONTAIN} 
                        //     style={{ width: "100%", height: "100%" }}
                        //     videoStyle={{ width: "100%", height: "100%" }}
    
                        //     // onLoad={async () => {
                        //     //     if(normal_video.current && saved_position.current > 0) {
                        //     //         await normal_video.current.setPositionAsync(saved_position.current) // Jumps Back To The Watched Part
                        //     //         // await normal_video.current.playAsync() // Plays The Video Again
                        //     //         saved_position.current = 0 // Removes The Saved Video Position
                        //     //     }
                        //     // }}
                            
                        //     onPlaybackStatusUpdate={(status) => {
                        //         if(status.isLoaded) {
                        //             setElapsedTime(status.positionMillis) // Sets The Elapsed Time
                        //             setVolume(status.volume) // Sets The Volume
    
                        //             if(status.durationMillis) {
                        //                 setDuration(status.durationMillis) // Sets The Duration
                        //                 onVideoDurationLoad(status.durationMillis) // Sets The Duration
                        //             }
    
                        //             if(status.playableDurationMillis) setBufferedTime(status.playableDurationMillis) // Sets The Buffered Time
                        //         }
                        //     }}
                        // />

                        <>
                            <VideoView
                                player = {video_player}
                                nativeControls = {false}
                                style = {{ width: "100%", height: "100%" }}
                            />

                            {error_overlay}
                        </>
                    )
                )}

                <Modal
                    visible = {is_fullscreen}
                    animationType = "fade"
                    supportedOrientations = {["portrait", "landscape-left", "landscape-right"]}
                    statusBarTranslucent
                    navigationBarTranslucent
                    onRequestClose = {toggleVideoFullscreen} // Android Back Button Leaves Fullscreen
                >
                    <View style = {styles.fullscreen}>
                        {is_fullscreen && (
                            <VideoView
                                player = {video_player}
                                nativeControls = {false}
                                contentFit = "contain"
                                style = {StyleSheet.absoluteFill}
                            />
                        )}

                        <Pressable
                            style = {StyleSheet.absoluteFill}
                            onPress = {() => setAreFullscreenControlsVisible((previous:boolean) => !previous)}
                            accessibilityLabel = {are_fullscreen_controls_visible ? t("Skryť ovládanie") : t("Zobraziť ovládanie")}
                        />

                        {error_overlay}

                        {are_fullscreen_controls_visible && (
                            <View
                                pointerEvents = "box-none"
                                style = {[styles.fullscreen_controls, {
                                    left: Math.max(insets.left, is_landscape ? 16 : 0),
                                    right: Math.max(insets.right, is_landscape ? 16 : 0),
                                    bottom: Math.max(insets.bottom, 12),
                                }]}
                            >
<CustomVideoControls 
                                    one_post_media = {one_post_media}
                                    onPlayPauseVideo = {() => playPauseVideo(one_post_media.id)}
                                    playing_video = {playing_video}
                                    onStepBack = {(step:number) => stepBack(step)}
                                    onStepFurther = {(step:number) => stepFurther(step)}
                                    is_muted = {is_muted}
                                    volume = {volume}
                                    elapsed_time = {elapsed_time}
                                    duration = {duration}
                                    buffered_time = {buffered_time}
                                    onChangeVideoVolume = {(value:number) => changeVideoVolume(value)}
                                    onMuteUnmuteVideo = {muteUnmuteVideo}
                                    onShowVideoSettings = {showVideoSettings}
                                    is_fullscreen = {is_fullscreen}
                                    onToggleVideoFullscreen = {toggleVideoFullscreen}
                                    onSetScrubberWidth = {(scrubber_width:number) => onSetScrubberWidth(scrubber_width)}
                                    getCurrentVideo = {getCurrentVideo}
                                    onStartControlsTimer = {startControlsTimer}
                                    onStopControlsTimer = {onStopControlsTimer}
                                    onIsScrubberDragged = {onIsScrubberDragged}
                                    is_scrubber_dragged = {is_scrubber_dragged}
                                    onVttVideoScrubberPreviewUpdate = {onVttVideoScrubberPreviewUpdate}
                                    onVttVideoScrubberPreviewImageUpdate = {onVttVideoScrubberPreviewImageUpdate}
                                    onScrubberPositionUpdate = {(scrubber_position:number) => onScrubberPositionUpdate(scrubber_position)}
                                    scrubber_position = {scrubber_position}
                                    onElapsedTimeUpdate = {(elapsed_time:number) => setElapsedTime(elapsed_time)}
                                />

                                {!!video_scrubber_preview && is_scrubber_dragged && (
                                    <VideoScrubberPreview
                                        video_scrubber_preview = {video_scrubber_preview}
                                        video_scrubber_preview_image = {video_scrubber_preview_image}
                                        scrubber_position = {scrubber_position}
                                        scrubber_width = {scrubber_width}
                                        bottom = {BIG_BORDER_RADIUS / 2 + 5}
                                    />
                                )}
                            </View>
                        )}

                        {is_fullscreen && settings_sheet}
                    </View>
                </Modal>
            </View>

            {show_controls && (
                <CustomVideoControls 
                    one_post_media = {one_post_media}
                    onPlayPauseVideo = {is_video_initialized ? () => playPauseVideo(one_post_media.id) : initializeVideo}
                    playing_video = {playing_video}
                    onStepBack = {(step:number) => stepBack(step)}
                    onStepFurther = {(step:number) => stepFurther(step)}
                    is_muted = {is_muted}
                    volume = {volume}
                    elapsed_time = {elapsed_time}
                    duration = {duration}
                    buffered_time = {buffered_time}
                    onChangeVideoVolume = {(value:number) => changeVideoVolume(value)}
                    onMuteUnmuteVideo = {muteUnmuteVideo}
                    onShowVideoSettings = {showVideoSettings}
                    is_fullscreen = {is_fullscreen}
                    onToggleVideoFullscreen = {toggleVideoFullscreen}
                    onSetScrubberWidth = {(scrubber_width:number) => onSetScrubberWidth(scrubber_width)}
                    getCurrentVideo = {getCurrentVideo}
                    onStartControlsTimer = {startControlsTimer}
                    onStopControlsTimer = {onStopControlsTimer}
                    onIsScrubberDragged = {onIsScrubberDragged}
                    is_scrubber_dragged = {is_scrubber_dragged}
                    onVttVideoScrubberPreviewUpdate = {onVttVideoScrubberPreviewUpdate}
                    onVttVideoScrubberPreviewImageUpdate = {onVttVideoScrubberPreviewImageUpdate}
                    onScrubberPositionUpdate = {(scrubber_position:number) => onScrubberPositionUpdate(scrubber_position)}
                    scrubber_position = {scrubber_position}
                    onElapsedTimeUpdate = {(elapsed_time:number) => setElapsedTime(elapsed_time)}
                />
            )}

            {/* Frame Preview While Dragging The Scrubber (The Fullscreen Player Draws Its Own) */}
            {show_controls && !is_fullscreen && !!video_scrubber_preview && is_scrubber_dragged && (
                <VideoScrubberPreview
                    video_scrubber_preview = {video_scrubber_preview}
                    video_scrubber_preview_image = {video_scrubber_preview_image}
                    scrubber_position = {scrubber_position}
                    scrubber_width = {scrubber_width}
                    bottom = {BIG_BORDER_RADIUS / 2 + 5}
                />
            )}

        </Pressable>

        {!is_fullscreen && settings_sheet}
        </>
    )
}

// Function For Render One Choice Of The Video Settings (Quality / Speed)
function ChoiceRow({ label, is_selected, onPress }:{ label:string, is_selected:boolean, onPress:() => void }) {
    return (
        <Pressable
            onPress = {onPress}
            accessibilityRole = "radio"
            accessibilityState = {{ selected: is_selected, checked: is_selected }}
            style = {({ pressed }) => [styles.choice_row, is_selected ? styles.choice_row_selected : null, pressed ? styles.choice_row_pressed : null]}
        >
            <UIText
                variant = "body_strong"
                color = {is_selected ? "primary_text" : "text"}
                style = {styles.choice_label}
            >
                {label}
            </UIText>
            {is_selected &&
                <UIIcon
                    name = "check"
                    size = {14}
                    color = "primary"
                />
            }
        </Pressable>
    )
}

const styles = StyleSheet.create({
    load_error: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        padding: 20,
        backgroundColor: "rgba(0, 0, 0, 0.75)",
        zIndex: 50,
    },

    load_error_text: {
        color: "white",
        fontSize: 15,
        textAlign: "center",
    },

    load_error_button: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: BLUE_COLOR,
    },

    load_error_button_text: {
        color: "white",
        fontSize: 14,
        fontWeight: "600",
    },

    fullscreen: {
        flex: 1,
        backgroundColor: "black",
    },



    fullscreen_controls: {
        position: "absolute",
        top: 0,
    },

    video_container: {
        position: "relative",
    },

    play_pause_indicator: {
        position: "absolute",
        top: "50%",
        left: "50%",

        transform: [
            { translateX: "-50%" },
            { translateY: "-50%" }
        ],

        alignItems: "center",
        justifyContent: "center",

        // pointerEvents: "none",
        opacity: 1,
        width: 50,
        height: 50,
        backgroundColor: transparentize(MAIN_COLOR, 0.8),
        borderRadius: BIG_BORDER_RADIUS,
        // transition: opacity 0.3s ease;
        zIndex: 50,

        // &.hidden {
        //     opacity: 0;
        // }
    },

    step_back_indicator: {
        position: "absolute",
        top: "50%",
        left: 50,
        transform: [{ translateY: "-50%" }],
        // pointerEvents: "none",
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        height: 50,
        zIndex: 50,

        // &.hidden {
        //     span {
        //         opacity: 0;
        //         transform: scale(1.1);
        //     }
        // }

        // &.hidden {
        //     .fa-angle-left {
        //         opacity: 0;
        //         transform: translateX(-10px);
        //     }
        // }
    },

    step_further_indicator: {
        position: "absolute",
        top: "50%",
        right: 50,
        transform: [{ translateY: "-50%" }],
        // pointerEvents: "none",
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        height: 50,
        zIndex: 50,

        // &.hidden {
        //     span {
        //         opacity: 0;
        //         transform: scale(1.1);
        //     }
        // }

        // &.hidden {
        //     .fa-angle-right {
        //         opacity: 0;
        //         transform: translateX(10px);
        //     }
        // }
    },

    video_scrubber_preview: {
        position: "absolute",
        width: 160,
        height: 90,
        borderWidth: 1,
        borderColor: "#cccccc",
        borderRadius: SMALL_BORDER_RADIUS,
        opacity: 0.9,
        overflow: "hidden",
        zIndex: 200,
    },
    
    triangle: {
        position: "absolute",
        width: 0,
        height: 0,
        backgroundColor: "transparent",
        borderTopWidth: 10,
        borderRightWidth: 10,
        borderRightColor: "transparent",
        borderLeftWidth: 10,
        borderLeftColor: "transparent",
        borderTopColor: "#cccccc",
    },

    choice_row: {
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        borderRadius: radii.md,
    },

    choice_row_selected: {
        backgroundColor: colors.primary_soft,
    },

    choice_row_pressed: {
        backgroundColor: colors.surface_pressed,
    },

    choice_label: {
        flex: 1,
    },
})
