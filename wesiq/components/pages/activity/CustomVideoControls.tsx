import { useEffect, useRef, useState } from "react"
import { View, StyleSheet, Platform } from "react-native"
import { PlainText as Text } from "@/components/ui/Text"
import { SECONDARY_COLOR, BLUE_COLOR, transparentize, LIGHT_BLUE_COLOR, DARK_BLUE_COLOR, MAIN_COLOR } from "@/constants/colors"
import { BIG_BORDER_RADIUS } from "@/constants/borders"
import Icon from "@/components/Icon"
import { getFormattedTime } from "@/utils/time"
import { formatDuration } from "@/lib/format"
import { Slider } from "@miblanchard/react-native-slider"
import { FontAwesome6 } from "@expo/vector-icons"
import { useTranslation } from "react-i18next"
import { DOMAIN } from "@/constants/general"
import i18n from "@/lib/i18n"

import type { LayoutChangeEvent, GestureResponderEvent } from "react-native"
import type { VideoPlayer } from "expo-video"
import type { Media } from "@/components/pages/community/Feed"

export interface vtt {
    start:number,
    end:number,
    image:string,
    x:number,
    y:number,
    w:number,
    h:number
}

interface CustomVideoControlsProps {
    one_post_media:Media,
    onPlayPauseVideo:(post_media_id:number) => void,
    playing_video:number|null,
    onStepBack:(step:number) => void,
    onStepFurther:(step:number) => void,
    is_muted:boolean,
    volume:number,
    elapsed_time:number,
    duration:number,
    buffered_time:number,
    onChangeVideoVolume:(value:number) => void,
    onMuteUnmuteVideo:() => void,
    onShowVideoSettings:() => void,
    is_fullscreen:boolean,
    onToggleVideoFullscreen:() => void,
    onSetScrubberWidth:(scrubber_width:number) => void,
    getCurrentVideo:() => VideoPlayer|null,
    onStartControlsTimer:() => void,
    onStopControlsTimer:() => void,
    onIsScrubberDragged:(is_scrubber_dragged:boolean) => void,
    is_scrubber_dragged:boolean,
    onVttVideoScrubberPreviewUpdate:(video_scrubber_preview:vtt|null) => void,
    onVttVideoScrubberPreviewImageUpdate:(sprite_sheet:string) => void,
    onScrubberPositionUpdate:(scrubber_position:number) => void,
    scrubber_position:number,
    onElapsedTimeUpdate:(elapsed_time:number) => void
}

// Function For Parse The VTT Time
const parseVttTime = (time:string):number => {
    const parts:string[] = time.split(":") // Gets The Parts
    const seconds_parts:string[] = (parts[2] as string).split(".") // Gets The Seconds Parts

    return parseInt(parts[0] as string) * 3600 + parseInt(parts[1] as string) * 60 + parseInt(seconds_parts[0] as string) + parseFloat("0." + seconds_parts[1])
}

// Function For Load The VTT Scrubber Previews
const loadVttPreviews = async (vtt_url:string):Promise<vtt[]> => {
    try {
        const response:Response = await fetch(`${DOMAIN}/media/${vtt_url}`) // Sends The GET Request To The Server
        const text:string = await response.text() // Gets The Text Content Of The VTT File
        const regex:RegExp = /(\d{2}:\d{2}:\d{2}\.\d{3}) --> (\d{2}:\d{2}:\d{2}\.\d{3})\s+(.+)#xywh=(\d+),(\d+),(\d+),(\d+)/g // Gets The Regex

        return [...text.matchAll(regex)].map((match:RegExpMatchArray):vtt => ({
            start: parseVttTime(match[1] as string),
            end: parseVttTime(match[2] as string),
            image: match[3] as string,
            x: parseInt(match[4] as string),
            y: parseInt(match[5] as string),
            w: parseInt(match[6] as string),
            h: parseInt(match[7] as string),
        }))
    }

    catch {
        console.warn(i18n.t("Pri získavaní náhľadov pre video došlo k chybe."))
        return []
    }
}

const COMPACT_CONTROLS_WIDTH:number = 480 // Below This The Full Row Doesn't Fit

export const CustomVideoControls = ({ 
    one_post_media,
    onPlayPauseVideo, 
    playing_video, 
    onStepBack, 
    onStepFurther, 
    is_muted, 
    volume, 
    elapsed_time, 
    duration, 
    buffered_time, 
    onChangeVideoVolume,
    onMuteUnmuteVideo,
    onShowVideoSettings,
    is_fullscreen,
    onToggleVideoFullscreen,
    onSetScrubberWidth,
    getCurrentVideo,
    onStartControlsTimer,
    onStopControlsTimer,
    onIsScrubberDragged,
    is_scrubber_dragged,
    onVttVideoScrubberPreviewUpdate,
    onVttVideoScrubberPreviewImageUpdate,
    onScrubberPositionUpdate,
    scrubber_position,
    onElapsedTimeUpdate
}:CustomVideoControlsProps) => {
    const { t } = useTranslation() // Initializes The Translations

    const [controls_width, setControlsWidth] = useState<number>(0) // Stores The Width Of The Controls (For The Compact Layout)
    const [scrubber_progress, setScrubberProgress] = useState<number>(0) // Stores The Scrubber Progress
    
    const [scrubber_time, setScrubberTime] = useState<number>(0) // Stores The Scrubber Time
    const [vtt_video_previews, setVttVideoPreviews] = useState<vtt[]>([]) // Stores The VTT Video Previews

    const scrubber_width_reference = useRef<number>(0) // Stores The Scrubber Width Reference


    const [local_volume, setLocalVolume] = useState<number>(volume) // Stores The Slider Position While Dragging
    const [synced_volume, setSyncedVolume] = useState<number>(volume) // Stores The Last Volume From The Player

    // Follows The Player Volume When It Changes Outside Of The Slider
    if(synced_volume !== volume) {
        setSyncedVolume(volume) // Sets The Synced Volume
        setLocalVolume(volume) // Sets The Local Volume
    }

    // Function For Get The Volume Icon
    const getVolumeIcon = ():string => {
        const current_volume:number = is_muted ? 0 : volume // Gets The Current Volume (0 If The Video Is Muted)

        if(current_volume === 0) return "volume-xmark"
        if(current_volume <= 0.5) return "volume-low"
        return "volume-high"
    }

    // Function For Handle Set Scrubber Width
    const handleSetScrubberWidth = (event:LayoutChangeEvent):void => {
        const scrubber_width:number = event.nativeEvent.layout.width // Gets The Scrubber Width
        scrubber_width_reference.current = scrubber_width // Sets The Scrubber Width Reference
        onSetScrubberWidth(event.nativeEvent.layout.width) // Sets The Scrubber Width
    }

    // Initializes The Load Of The VTT File Data
    useEffect(() => {
        if(!one_post_media.vtt_file) return
        let is_active:boolean = true // Checks If It Is Active

        loadVttPreviews(one_post_media.vtt_file).then((previews:vtt[]) => {
            if(is_active) setVttVideoPreviews(previews) // Replaces The Previews (They Were Appended Again On Every Media Change)
        })

        return () => { is_active = false }
    }, [one_post_media.vtt_file])

    // Function For Initialize The Video Preview
    const initializeVideoPreview = ():void => {
        const current_video_preview:vtt|null = vtt_video_previews.find(one_vtt_video_preview => (scrubber_time / 1000) >= one_vtt_video_preview.start && (scrubber_time / 1000) <= one_vtt_video_preview.end) || null // Gets The Current Video Preview
        onVttVideoScrubberPreviewUpdate(current_video_preview) // Sets The VTT Video Scrubber Preview
        if(one_post_media.sprite_sheet) onVttVideoScrubberPreviewImageUpdate(`media/${one_post_media.sprite_sheet}`) // Sets The VTT Video Scrubber Preview
    }

    // Initializes The Load Of The VTT File Data
    useEffect(() => {
        initializeVideoPreview() // Loads The VTT File Data
    }, [scrubber_time, vtt_video_previews, one_post_media, scrubber_position])

    // Function For Calculate And Set The Scrubber Progress (Works On Web And Native)
    const calculateAndSetScrubberProgress = (event:GestureResponderEvent):number|undefined => {
        const scrubber_width:number = scrubber_width_reference.current // Gets The Scrubber Width

        if(scrubber_width === 0) return
    
        const native_event:any = event.nativeEvent as any // Gets The Native Event (iOS / Android)
        const scrubber_position:number|undefined = native_event.locationX ?? native_event.offsetX // Gets Current Clicked Scrubber Position
    
        if(scrubber_position === undefined) return
    
        const clamped_position:number = Math.min(Math.max(0, scrubber_position), scrubber_width) // Gets The Clamped Position
        const scrubber_progress:number = clamped_position / scrubber_width // Calculates The Current Scrubber Progress

        setScrubberProgress(scrubber_progress) // Sets The Scrubber Progress
        onScrubberPositionUpdate(scrubber_position) // Sets The Scrubber Position
        setScrubberTime(duration * scrubber_progress) // Sets The Scrubber Time
        
        return scrubber_progress // Returns The Scrubber Progress
    }

    // Scrubber Touch Handling (Plain Responder Props, So Every Render Uses The Current Duration)
    const scrubber_responder = {
        onStartShouldSetResponder: ():boolean => true, // Enables The Tap
        onMoveShouldSetResponder: ():boolean => true, // Enables The Move
        onResponderTerminationRequest: ():boolean => false, // Keeps The Drag When A Parent List Wants To Scroll

        // Tap Start (mousedown / touchstart)
        onResponderGrant: (event:GestureResponderEvent):void => {
            onStopControlsTimer() // Stops The Controls Timer
            onIsScrubberDragged(true) // Sets The Information That The Scrubber Is Dragged
            calculateAndSetScrubberProgress(event) // Calculate End Set The Scrubber Progress
        },

        // Move (mousemove / touchmove)
        onResponderMove: (event:GestureResponderEvent):void => {
            calculateAndSetScrubberProgress(event) // Calculate End Set The Scrubber Progress
        },

        // Tap End (mouseup / touchend)
        onResponderRelease: (event:GestureResponderEvent):void => {
            onIsScrubberDragged(false) // Sets The Information That The Scrubber Isn't Dragged

            const scrubber_progress:number|undefined = calculateAndSetScrubberProgress(event) // Calculate End Set The Scrubber Progress

            const current_video:VideoPlayer|null = getCurrentVideo() // Gets The Current Video (Normal / Fullscreen)

            if(scrubber_progress !== undefined && duration > 0 && current_video) {
                const video_time:number = scrubber_progress * duration // Gets The Video Time
                current_video.currentTime = video_time / 1000 // Sets The New Current Video Time Position
                onElapsedTimeUpdate(video_time) // Sets The Elapsed Time
            }

            onStartControlsTimer() // Starts The Controls Timer
        },

        // Drag Taken Over By The System
        onResponderTerminate: ():void => {
            onIsScrubberDragged(false)
            onStartControlsTimer()
        },
    }

    const is_compact:boolean = controls_width > 0 && controls_width < COMPACT_CONTROLS_WIDTH // Narrow Post: Drops The Volume Slider And Step Buttons So Settings And Fullscreen Stay Visible

    return (
        <View
            className = "controls"
            style = {styles.controls}
            onLayout = {(event:LayoutChangeEvent) => setControlsWidth(event.nativeEvent.layout.width)}
        >
            <View className = "buttons" style = {styles.buttons}>
                <View 
                    className = "play_pause" 
                   
                    style = {styles.play_pause}
                >
                    <Icon
                        icon_name = {playing_video === one_post_media.id ? "pause" : "play"}
                        accessibility_label = {playing_video === one_post_media.id ? t("Pozastaviť") : t("Prehrať")}
                        onPress = {() => onPlayPauseVideo(one_post_media.id)}
                        pressed_style = {{ transform: [{ scale: 1.1 }] }}
                        color = {SECONDARY_COLOR}
                        pressed_color = {SECONDARY_COLOR}
                    />
                </View>

                {Platform.OS === "web" && !is_compact && (
                    <>
                        <View 
                            className = "step_back" 
                        >
                            <Icon
                                icon_name = "arrow-rotate-left"
                                accessibility_label = {t("Späť o 5 sekúnd")}
                                onPress = {() => onStepBack(5)}
                                pressed_style = {{ transform: [{ scale: 1.1 }] }}
                                color = {SECONDARY_COLOR}
                                pressed_color = {SECONDARY_COLOR}
                            />
                        </View>

                        <View 
                            className = "step_further" 
                        >
                            <Icon
                                icon_name = "arrow-rotate-right"
                                accessibility_label = {t("Dopredu o 5 sekúnd")}
                                onPress = {() => onStepFurther(5)}
                                pressed_style = {{ transform: [{ scale: 1.1 }] }}
                                color = {SECONDARY_COLOR}
                                pressed_color = {SECONDARY_COLOR}
                            />
                        </View>
                    </>
                )}

                <View 
                    className = "timer" 

                    style = {[
                        styles.timer,
                        Platform.OS === "web" ? { paddingLeft: 10 } : { paddingLeft: 0 },
                    ]}
                >
                    <Text 
                        className = "elapsed"

                        style = {[
                            {
                                // width: "4ch"
                                textAlign: "center",
                                color: SECONDARY_COLOR,
                            },

                            Platform.OS === "web" ? { 
                                width: 40,
                                fontSize: 15,
                            } : { 
                                width: 30,
                                fontSize: 12,
                            },
                        ]}
                    >
                        {!is_scrubber_dragged ? (
                            `${getFormattedTime("minutes", elapsed_time / 1000)}:${getFormattedTime("seconds", elapsed_time / 1000, true)}`
                        ) : (
                            `${getFormattedTime("minutes", scrubber_time / 1000)}:${getFormattedTime("seconds", scrubber_time / 1000, true)}`
                        )}
                    </Text>

                    <Text
                        style = {[
                            {
                                // width: 40,
                                width: 10,
                                // width: "4ch"
                                textAlign: "center",
                                color: SECONDARY_COLOR,
                            },

                            Platform.OS === "web" ? { fontSize: 15 } : { fontSize: 12 },
                        ]}
                    >
                        /
                    </Text>

                    <Text 
                        className = "total"
                        
                        style = {[
                            {
                                // width: "4ch"
                                textAlign: "center",
                                color: SECONDARY_COLOR,
                            },
                            
                            Platform.OS === "web" ? { 
                                width: 40,
                                fontSize: 15,
                            } : { 
                                width: 30,
                                fontSize: 12,
                            },
                        ]}
                    >
                        {`${getFormattedTime("minutes", duration / 1000)}:${getFormattedTime("seconds", duration / 1000, true)}`}
                    </Text>
                </View>

                <View className = "volume_container" style = {styles.volume_container}>
                    {!one_post_media.is_muted && (
                        <>
                            {!is_compact &&
                                <View style = {{ flexDirection: "row", alignItems: "center" }}>
                                    <Slider
                                        minimumValue = {0}
                                        maximumValue = {1}
                                        step = {0.01}
                                        value = {is_muted ? 0 : local_volume}
                                        onValueChange = {(value:number[]) => setLocalVolume(value[0])} 
                                        onSlidingComplete = {(value:number[]) => onChangeVideoVolume(value[0])} // Changes The Video Volume
                              
                                        minimumTrackTintColor = {DARK_BLUE_COLOR}
                                        maximumTrackTintColor = {BLUE_COLOR}
                                        thumbTintColor = {DARK_BLUE_COLOR}
                                        thumbTouchSize = {{ width: 50, height: 50 }}

                                        thumbStyle = {{ 
                                            width: 15,
                                            height: 15,
                                            borderRadius: 15 / 2,
                                        }}
                                    
                                        trackStyle = {{
                                            height: 5,
                                            borderRadius: 5 / 2,
                                        }}
                                    
                                        containerStyle = {{ 
                                            justifyContent: "center",
                                            width: 80,
                                            height: 40,
                                        }}
                                    />

                                    <Text 
                                        className = "volume_label" 

                                        style = {[
                                            styles.volume_label,
                                            Platform.OS === "web" ? { fontSize: 15 } : { fontSize: 12 },
                                        ]}
                                    >
                                        {is_muted ? "0%" : `${Math.round(volume * 100)}%`}
                                    </Text>
                                </View>
                            }

                            <View 
                                className = "mute_unmute" 
                                accessibilityLabel = {t("Hlasitosť...")} 
                                style = {styles.mute_unmute}
                            >
                                <Icon
                                    icon_name = {getVolumeIcon()}
                                    accessibility_label = {is_muted || volume === 0 ? t("Zapnúť zvuk") : t("Stlmiť")}
                                    onPress = {onMuteUnmuteVideo}
                                    pressed_style = {{ transform: [{ scale: 1.1 }] }}
                                    color = {SECONDARY_COLOR}
                                    pressed_color = {SECONDARY_COLOR}
                                />
                            </View>
                        </>
                    )}

                    {one_post_media.is_muted && (
                        <View className = "volume_container">
                            <View 
                                className = "muted" 
                                accessibilityLabel = {t("Video nemá zvuk")} 
                                style = {styles.muted}
                            >
                                <FontAwesome6
                                    name = "volume-xmark"
                                    color = {"#999999"}
                                />
                            </View>
                        </View>
                    )}
                </View>

                <View 
                    className = "show_video_settings_button" 
                    style = {Platform.OS === "web" ? { marginLeft: 10 } : { marginLeft: 0 }}
                >
                    <Icon
                        icon_name = "gear"
                        accessibility_label = {t("Nastavenia videa")}
                        onPress = {onShowVideoSettings}
                        pressed_style = {{ transform: [{ scale: 1.1 }] }}
                        color = {SECONDARY_COLOR}
                        pressed_color = {SECONDARY_COLOR}
                    />
                </View>

                <View 
                    className = "fullscreen" 
                    style = {Platform.OS === "web" ? { marginLeft: 10 } : { marginLeft: 0 }}
                >
                    <Icon
                        icon_name = {is_fullscreen ? "compress" : "expand"}
                        accessibility_label = {is_fullscreen ? t("Ukončiť celú obrazovku") : t("Na celú obrazovku")}
                        onPress = {onToggleVideoFullscreen}
                        pressed_style = {{ transform: [{ scale: 1.1 }] }}
                        color = {SECONDARY_COLOR}
                        pressed_color = {SECONDARY_COLOR}
                    />
                </View>
            </View>

            <View 
                className = "scrubber_hitbox" 
                onLayout = {(event:LayoutChangeEvent) => handleSetScrubberWidth(event)} 
                style = {styles.scrubber_hitbox}
                {...scrubber_responder}
                accessible
                accessibilityRole = "adjustable"
                accessibilityLabel = {t("Priebeh videa")}
                accessibilityValue = {{ text: t("{{elapsed}} z {{duration}}", { elapsed: formatDuration(elapsed_time / 1000), duration: formatDuration(duration / 1000) }) }}
                accessibilityActions = {[{ name: "increment" }, { name: "decrement" }]}
                onAccessibilityAction = {(event) => event.nativeEvent.actionName === "increment" ? onStepFurther(5) : onStepBack(5)} 
            />

            <View className = "scrubber" style = {styles.scrubber}>
                <View 
                    className = "scrubber_track" 

                    style = {[
                        styles.scrubber_track,

                        { 
                            width: duration > 0 
                                ? (is_scrubber_dragged ? `${scrubber_progress * 100}%` : `${(elapsed_time / duration) * 100}%`) 
                                : "0%" 
                        }
                    ]}
                />

                <View 
                    className = "scrubber_thumb" 

                    style = {[
                        styles.scrubber_thumb,

                        { 
                            marginLeft: duration > 0 
                                ? (is_scrubber_dragged ? `${scrubber_progress * 100}%` : `${(elapsed_time / duration) * 100}%`) 
                                : "0%" 
                        }
                    ]}
                />

                <View 
                    className = "buffering_bar" 

                    style = {[
                        styles.buffering_bar,
                        { width: duration > 0 ? `${(buffered_time / duration) * 100}%` : "0%" }
                    ]}
                />
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    controls: {
        // display: "none",
        // opacity: 0,
        position: "absolute",
        bottom: BIG_BORDER_RADIUS / 2,
        gap: 10,
        width: "100%",
        paddingBottom: 18, // Keeps The Buttons Above The Scrubber (It Is Absolute At The Bottom And Its Thumb Reaches 5px Above The Bar)
        // transition: display 0.3s ease allow-discrete 1s, opacity 0.3s ease 1s;
        zIndex: 100,
    },

    buttons: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: BIG_BORDER_RADIUS / 2,
    },

    play_pause: {
        width: 15,
    },

    timer: {
        flexDirection: "row",
        alignItems: "center",
        marginRight: "auto",
        paddingVertical: 5,
        paddingHorizontal: 10,
        // font-family: $article-heading-font;
        // font-variant-numeric: tabular-nums;
        fontSize: 15,
        backgroundColor: transparentize(MAIN_COLOR, 0.8),
        borderRadius: 28 / 2,
    },

    volume_container: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 5,
        paddingHorizontal: 10,
        backgroundColor: transparentize(MAIN_COLOR, 0.8),
        borderRadius: 28 / 2,
    },

    volume: {
        // direction: "rtl",
        position: "relative",
        height: 5,
        borderRadius: 5 / 2,
    },

    volume_label: {
        position: "absolute",
        bottom: "50%",
        left: -45,
        transform: [{ translateY: "50%" }],
        // width: 4ch;
        width: 40,
        textAlign: "right",
        color: SECONDARY_COLOR,
        // font-variant-numeric: tabular-nums;
        fontSize: 15,
    },

    mute_unmute: {
        width: 25,
        textAlign: "right",
        // transition: transform 0.3s ease;

        // &:hover {
        //     transform: scale(1.1);
        //     cursor: pointer;
        // }
    },

    muted: {
        width: 22.5,
        textAlign: "right",
        // transition: transform 0.3s ease;

        // &:hover {
        //     transform: scale(1.1);
        //     cursor: pointer;
        // }
    },

    scrubber_hitbox: {
        position: "absolute",
        bottom: -10 + (5 / 2),
        left: 12.5,
        right: 12.5,
        // width: "100%",
        height: 20,
        // marginHorizontal: "auto",
        paddingVertical: 5,
    },

    scrubber: {
        position: "absolute",
        bottom: 0,
        left: 12.5,
        right: 12.5,
        // width: "100%",
        height: 5,
        backgroundColor: LIGHT_BLUE_COLOR,
        borderRadius: 8 / 2,
        pointerEvents: "none",

        // &:hover {
        //     // height: 8px;

        //     &::after {
        //         background-color: $dark-blue-color;
        //         transform: translateY(-50%) scale(1.2);
        //     }
        // }
    },

    scrubber_track: {
        position: "absolute",
        width: 0,
        maxWidth: "100%",
        height: 5,
        backgroundColor: DARK_BLUE_COLOR,
        borderRadius: 8 / 2,
        // transition: width 0.1s linear;
        zIndex: 100,
        pointerEvents: "none",
    },

    scrubber_thumb: {
        position: "absolute",
        top: "50%",

        transform: [
            { translateX: "-50%" },
            { translateY: "-50%" }
        ],

        width: 15,
        height: 15,
        marginLeft: 0,
        backgroundColor: DARK_BLUE_COLOR,
        borderRadius: "50%",
        // transition: transform 0.3s ease, margin-left 0.1s linear, background-color 0.3s ease;
        zIndex: 100,
        pointerEvents: "none",
    },

    buffering_bar: {
        position: "relative",
        width: 0,
        maxWidth: "100%",
        height: 5,
        backgroundColor: BLUE_COLOR,
        borderRadius: 8 / 2,
        // transition: width 0.1s linear;
        zIndex: 50,
        pointerEvents: "none",
    },
})