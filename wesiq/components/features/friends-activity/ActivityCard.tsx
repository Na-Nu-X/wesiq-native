// One Shared Activity In The Friends Activity Feed (Author, Workout, Photos / Videos, Description, Likes And Comments)

import { memo, useEffect, useRef, useState } from "react"
import { Image as NativeImage, LayoutChangeEvent, Linking, NativeScrollEvent, NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native"
import { Image } from "expo-image"
import { router } from "expo-router"
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated"
import { useTranslation } from "react-i18next"
import { Avatar, Icon, IconButton, Text } from "@/components/ui"
import { colors, layout, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { formatUsername } from "@/lib/format"
import { getMediaUrl } from "@/lib/media"
import { getTimeAgo } from "@/utils/time"
import { toggleFriendsActivityLike } from "@/lib/api/endpoints/activity"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { usePlayingVideo } from "@/components/features/posts/PostVideo"
import HeartParticles, { createHeartParticles, HeartParticle } from "@/components/features/posts/HeartParticles"
import Caption from "@/components/features/posts/Caption"
import ActivityVideo from "./ActivityVideo"
import WorkoutSummary from "./WorkoutSummary"

import type { FriendActivity, FriendActivityMedia } from "@/types/models"

const DEFAULT_IMAGE_RATIO:number = 4 / 5 // Defines The Ratio Until The Photo Size Is Known
const DEFAULT_VIDEO_RATIO:number = 16 / 9 // Defines The Ratio Of Videos Without A Cover
const MIN_MEDIA_RATIO:number = 9 / 16 // Defines The Tallest Frame (Vertical Phone Photo / Video)
const MAX_MEDIA_RATIO:number = 1.91 // Defines The Widest Frame (Landscape)
const DOUBLE_TAP_MS:number = 280 // Defines The Double Tap Interval

const aspect_ratio_cache:Map<string, number> = new Map() // Keeps Measured Sizes While Scrolling The Feed

// Function For Get The URL Whose Size Gives The Shape Of One Media (The Cover For Videos)
const getRatioUri = (media:FriendActivityMedia):string|null => getMediaUrl(media.is_video ? media.thumbnail : media.file)

// Function For Get The Ratio Used Before The Size Of One Media Is Known
const getFallbackRatio = (media:FriendActivityMedia):number => media.is_video ? DEFAULT_VIDEO_RATIO : DEFAULT_IMAGE_RATIO

// Function For Measure The Shape Of Every Photo / Video Cover (Each Slide Gets Its Own Frame Shape)
function useMediaAspectRatios(media:FriendActivityMedia[]):number[] {
    const [measured, setMeasured] = useState<Record<string, number>>({}) // Stores The Measured Ratios
    const uris_key:string = media.map((item:FriendActivityMedia) => getRatioUri(item) ?? "").join("|") // Gets The Key Of All URIs

    // Initializes The Measurement Of Every Media
    useEffect(() => {
        let is_active:boolean = true // Checks If The Component Is Still Mounted

        for(const uri of uris_key.split("|")) {
            if(!uri || aspect_ratio_cache.has(uri)) continue

            NativeImage.getSize(uri, (width:number, height:number) => {
                if(height <= 0) return

                const ratio:number = Math.min(MAX_MEDIA_RATIO, Math.max(MIN_MEDIA_RATIO, width / height)) // Gets The Ratio
                aspect_ratio_cache.set(uri, ratio)
                if(is_active) setMeasured((previous:Record<string, number>) => ({ ...previous, [uri]: ratio }))
            }, () => {})
        }

        return () => { is_active = false }
    }, [uris_key])

    return media.map((item:FriendActivityMedia) => {
        const uri:string|null = getRatioUri(item) // Gets The URI
        if(!uri) return getFallbackRatio(item)
        return aspect_ratio_cache.get(uri) ?? measured[uri] ?? getFallbackRatio(item)
    })
}

interface ActivityCardProps {
    activity:FriendActivity,
    onActivityChange:(activity:FriendActivity) => void,
    onOpenComments:(activity:FriendActivity) => void,
    onOpenMenu:(activity:FriendActivity) => void,
    onShowLikes:(activity:FriendActivity) => void,
    onRequireLogin:() => void
}

function ActivityCard({
    activity,
    onActivityChange,
    onOpenComments,
    onOpenMenu,
    onShowLikes,
    onRequireLogin
}:ActivityCardProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User
    const { playing_media_id, setPlayingMediaId } = usePlayingVideo() // Pauses A Video That Was Swiped Away

    const [media_width, setMediaWidth] = useState<number>(0) // Stores The Width Of The Media Frame
    const [media_index, setMediaIndex] = useState<number>(0) // Stores The Visible Media
    const [particles, setParticles] = useState<HeartParticle[]>([]) // Stores The Particles (Small Hearts Bursting From The Like Button)
    const last_tap = useRef<number>(0) // Detects Double Taps
    const heart_scale = useSharedValue<number>(0) // Big Heart On Double Tap

    const media_ratios:number[] = useMediaAspectRatios(activity.media) // Gets The Shape Of Every Slide
    const active_media_index:number = Math.min(media_index, Math.max(0, activity.media.length - 1)) // Guards Against A Shorter Media List After A Reload
    const media_ratio:number = media_ratios[active_media_index] ?? DEFAULT_IMAGE_RATIO // The Frame Follows The Visible Slide
    const media_height:number = media_width > 0 ? media_width / media_ratio : 0 // Gets The Media Height

    const is_liked:boolean = logged_in_user ? activity.likes_from_users.includes(logged_in_user.id) : false // Checks If It Is Liked
    const full_name:string = [activity.user.first_name, activity.user.last_name].filter(Boolean).join(" ") // Gets The Full Name Of The Author

    // ---------- Actions ----------

    // Function For Like / Unlike (Optimistic, Rolled Back On Failure)
    const toggleLike = async (force_like:boolean = false):Promise<void> => {
        if(!logged_in_user) {
            onRequireLogin()
            return
        }

        if(force_like && is_liked) return

        const next_liked:boolean = !is_liked // Gets The Next Liked State
        haptics.light()
        if(next_liked) setParticles(createHeartParticles()) // Bursts The Hearts (Only When Liking)

        // Gets The Updated Activity
        const updated:FriendActivity = {
            ...activity,
            likes: Math.max(0, activity.likes + (next_liked ? 1 : -1)),
            likes_from_users: next_liked ? [...activity.likes_from_users, logged_in_user.id] : activity.likes_from_users.filter((id:number) => id !== logged_in_user.id),
        }

        onActivityChange(updated)

        const response = await toggleFriendsActivityLike(activity.id) // Sends The Request
        if(!response.ok) onActivityChange(activity)
    }

    // Function For Handle A Tap On A Photo (Double Tap Likes)
    const handleMediaPress = ():void => {
        const now:number = Date.now() // Gets The Time

        if(now - last_tap.current < DOUBLE_TAP_MS) {
            last_tap.current = 0
            heart_scale.set(withSequence(withSpring(1, { damping: 9 }), withTiming(1, { duration: 350 }), withTiming(0, { duration: 200 })))
            toggleLike(true)
            return
        }

        last_tap.current = now
    }

    // Function For Open The Location In Maps
    const openLocation = ():void => {
        if(!activity.coordinates) return

        const { latitude, longitude } = activity.coordinates // Gets The Latitude And Longitude
        const label:string = encodeURIComponent(activity.location ?? "") // Gets The Label
        const web_url:string = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=15/${latitude}/${longitude}` // Gets The Fallback URL
        const url:string = Platform.OS === "ios" ? `maps:0,0?q=${label}@${latitude},${longitude}` : Platform.OS === "android" ? `geo:${latitude},${longitude}?q=${latitude},${longitude}(${label})` : web_url // Gets The URL

        Linking.openURL(url).catch(() => Linking.openURL(web_url))
    }

    // Function For Switch The Visible Slide (Stops The Video Of The Previous Slide)
    const changeMediaIndex = (event:NativeSyntheticEvent<NativeScrollEvent>):void => {
        const next_index:number = Math.max(0, Math.min(activity.media.length - 1, Math.round(event.nativeEvent.contentOffset.x / media_width))) // Gets The Next Index
        if(next_index === media_index) return

        if(playing_media_id !== null && activity.media.some((media:FriendActivityMedia) => media.is_video)) setPlayingMediaId(null)
        setMediaIndex(next_index) // Sets The Media Index
    }

    const heart_style = useAnimatedStyle(() => ({ opacity: heart_scale.get(), transform: [{ scale: 0.6 + heart_scale.get() * 0.6 }] })) // Gets The Big Heart Style

    return (
        <View style = {styles.card}>
            {/* ---------- Header ---------- */}
            <View style = {styles.header}>
                <Pressable
                    onPress = {() => router.push({ pathname: "/profile/[username]", params: { username: activity.user.username } })}
                    accessibilityRole = "button"
                    accessibilityLabel = {full_name || activity.user.username}
                    style = {styles.author}
                >
                    <Avatar user = {activity.user} size = {40} />

                    <View style = {styles.flex}>
                        <View style = {styles.name_row}>
                            <Text
                                variant = "body_strong"
                                numberOfLines = {1}
                                style = {styles.shrink}
                            >
                                {full_name || formatUsername(activity.user.username)}
                            </Text>

                            {activity.user.subscription?.is_active &&
                                <Icon
                                    name = "crown"
                                    size = {11}
                                    color = "premium"
                                />
                            }
                        </View>

                        <Text
                            variant = "caption"
                            color = "text_muted"
                            numberOfLines = {1}
                        >
                            {full_name ? `${formatUsername(activity.user.username)} · ` : ""}{getTimeAgo(activity.created_at)}
                        </Text>
                    </View>
                </Pressable>

                <IconButton
                    icon = "ellipsis"
                    accessibility_label = {t("Možnosti aktivity")}
                    onPress = {() => onOpenMenu(activity)}
                    size = {36}
                    icon_color = "text_secondary"
                />
            </View>

            {!!activity.location && (
                <Pressable
                    onPress = {openLocation}
                    disabled = {!activity.coordinates}
                    hitSlop = {6}
                    accessibilityRole = {activity.coordinates ? "link" : undefined}
                    accessibilityLabel = {`${t("Miesto")}: ${activity.location}`}
                    style = {styles.location}
                >
                    <Icon
                        name = "location-dot"
                        size = {11}
                        color = {activity.coordinates ? "primary" : "text_secondary"}
                    />

                    <Text
                        variant = "caption"
                        color = {activity.coordinates ? "primary_text" : "text_secondary"}
                        numberOfLines = {1}
                        style = {styles.shrink}
                    >
                        {activity.location}
                    </Text>
                </Pressable>
            )}

            {/* ---------- Workout ---------- */}
            {!!activity.workout &&
                <View style = {styles.workout}>
                    <WorkoutSummary workout = {activity.workout} />
                </View>
            }

            {/* ---------- Media ---------- */}
            {activity.media.length > 0 && (
                <View
                    style = {[styles.media_frame, { aspectRatio: media_ratio }]}
                    onLayout = {(event:LayoutChangeEvent) => setMediaWidth(event.nativeEvent.layout.width)}
                >
                    {media_width > 0 && (
                        <ScrollView
                            horizontal
                            pagingEnabled
                            showsHorizontalScrollIndicator = {false}
                            scrollEnabled = {activity.media.length > 1}
                            onMomentumScrollEnd = {changeMediaIndex}
                            onScroll = {Platform.OS === "web" ? changeMediaIndex : undefined}
                            scrollEventThrottle = {64}
                        >
                            {activity.media.map((media:FriendActivityMedia, index:number) => {
                                const item_height:number = media_width / (media_ratios[index] ?? media_ratio) // Each Slide Keeps Its Own Shape (No Cropping)

                                return (
                                    <View key = {media.id} style = {[styles.media_page, { width: media_width, height: media_height }]}>
                                        {media.is_video ? (
                                            <ActivityVideo
                                                media = {media}
                                                width = {media_width}
                                                height = {item_height}
                                            />
                                        ) : (
                                            <Pressable
                                                onPress = {handleMediaPress}
                                                accessibilityLabel = {t("Fotka {{position}} z {{count}}", { position: index + 1, count: activity.media.length })}
                                                accessibilityHint = {t("Dvojitým ťuknutím označíte páči sa mi to")}
                                            >
                                                <ActivityImage
                                                    media = {media}
                                                    width = {media_width}
                                                    height = {item_height}
                                                />
                                            </Pressable>
                                        )}
                                    </View>
                                )
                            })}
                        </ScrollView>
                    )}

                    <Animated.View pointerEvents = "none" style = {[styles.big_heart, heart_style]}>
                        <Icon
                            name = "heart"
                            size = {84}
                            color = "white"
                        />
                    </Animated.View>

                    {activity.media.length > 1 && (
                        <View style = {styles.counter} pointerEvents = "none">
                            <Text
                                variant = "caption"
                                color = "white"
                                is_tabular
                            >
                                {active_media_index + 1}/{activity.media.length}
                            </Text>
                        </View>
                    )}
                </View>
            )}

            {activity.media.length > 1 && (
                <View
                    style = {styles.dots}
                    accessibilityElementsHidden
                    importantForAccessibility = "no-hide-descendants"
                >
                    {activity.media.map((media:FriendActivityMedia, index:number) => (
                        <View key = {media.id} style = {[styles.dot, index === active_media_index ? styles.dot_active : null]} />
                    ))}
                </View>
            )}

            {activity.processing_media_amount > 0 && (
                <View style = {styles.processing}>
                    <Icon
                        name = "hourglass-half"
                        size = {11}
                        color = "text_muted"
                    />
                    <Text variant = "caption" color = "text_muted">{t("Spracovávajú sa ďalšie súbory: {{count}}", { count: activity.processing_media_amount })}</Text>
                </View>
            )}

            {/* ---------- Actions ---------- */}
            <View style = {styles.actions}>
                <View style = {styles.action}>
                    <Pressable
                        onPress = {() => toggleLike()}
                        onLongPress = {activity.likes > 0 ? () => onShowLikes(activity) : undefined}
                        hitSlop = {8}
                        accessibilityRole = "button"
                        accessibilityState = {{ selected: is_liked }}
                        accessibilityLabel = {is_liked ? t("Zrušiť páči sa mi to") : t("Páči sa mi to")}
                        style = {styles.heart}
                    >
                        <Icon
                            name = "heart"
                            size = {21}
                            color = {is_liked ? "danger" : "text"}
                            is_solid = {is_liked}
                        />
                        <HeartParticles particles = {particles} onComplete = {(id:number) => setParticles((previous:HeartParticle[]) => previous.filter((particle:HeartParticle) => particle.id !== id))} />
                    </Pressable>

                    <Pressable
                        onPress = {() => onShowLikes(activity)}
                        disabled = {activity.likes === 0}
                        hitSlop = {8}
                        accessibilityRole = "button"
                        accessibilityLabel = {t("Zobraziť označenia páči sa mi to")}
                    >
                        <Text variant = "body_strong" is_tabular>{activity.likes}</Text>
                    </Pressable>
                </View>

                <Pressable
                    onPress = {() => onOpenComments(activity)}
                    disabled = {!activity.allow_comments}
                    hitSlop = {8}
                    accessibilityRole = "button"
                    accessibilityLabel = {activity.allow_comments ? `${t("Komentáre")}: ${activity.comments_amount}` : t("Komentáre sú vypnuté")}
                    style = {[styles.action, !activity.allow_comments ? styles.disabled : null]}
                >
                    <Icon
                        name = {activity.allow_comments ? "comment" : "comment-slash"}
                        size = {20}
                        color = "text"
                        is_solid = {false}
                    />

                    {activity.allow_comments &&
                        <Text variant = "body_strong" is_tabular>{activity.comments_amount}</Text>
                    }
                </Pressable>
            </View>

            {/* ---------- Description ---------- */}
            {!!activity.description && (
                <View style = {styles.caption}>
                    <Caption
                        username = {activity.user.username}
                        text = {activity.description}
                    />
                </View>
            )}
        </View>
    )
}

export default memo(ActivityCard)

// Function For Render One Photo (Shows A Placeholder Instead Of The Browser's Broken Image Icon When Loading Fails)
function ActivityImage({ media, width, height }:{ media:FriendActivityMedia, width:number, height:number }) {
    const [has_failed, setHasFailed] = useState<boolean>(false) // Stores The Information If The Image Failed To Load
    const uri:string|null = getMediaUrl(media.file) // Gets The URL

    if(has_failed || !uri) {
        return (
            <View style = {[styles.image, styles.image_fallback, { width, height }]}>
                <Icon
                    name = "image"
                    size = {28}
                    color = "text_muted"
                />
            </View>
        )
    }

    return (
        <Image
            source = {{ uri }}
            style = {[styles.image, { width, height }]}
            contentFit = "cover"
            transition = {200}
            recyclingKey = {`activity_image_${media.id}`}
            onError = {() => setHasFailed(true)}
        />
    )
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
    },

    shrink: {
        flexShrink: 1,
    },

    card: {
        paddingVertical: spacing.md,
        backgroundColor: colors.surface,
        borderWidth: layout.hairline,
        borderColor: colors.border,
        borderRadius: radii.lg,
        overflow: "hidden",
    },

    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingBottom: spacing.sm,
    },

    author: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
    },

    name_row: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs + 2,
    },

    location: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        maxWidth: "90%",
        gap: spacing.xs,
        marginHorizontal: spacing.md,
        marginBottom: spacing.sm,
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
        backgroundColor: colors.surface_raised,
        borderRadius: radii.pill,
    },

    workout: {
        paddingHorizontal: spacing.md,
        paddingBottom: spacing.md,
    },

    media_frame: {
        width: "100%",
        backgroundColor: colors.background_deep,
        justifyContent: "center",
    },

    media_page: {
        justifyContent: "center", // Centers A Slide Whose Shape Differs From The Frame While Swiping
        overflow: "hidden", // Keeps Video Controls And Taller Slides Inside Their Own Page
    },

    image: {
        backgroundColor: colors.surface_pressed,
    },

    image_fallback: {
        alignItems: "center",
        justifyContent: "center",
    },

    big_heart: {
        position: "absolute",
        alignSelf: "center",
        top: "40%",
    },

    counter: {
        position: "absolute",
        top: spacing.md,
        right: spacing.md,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        backgroundColor: colors.overlay,
        borderRadius: radii.pill,
    },

    dots: {
        flexDirection: "row",
        justifyContent: "center",
        gap: 5,
        paddingTop: spacing.sm,
    },

    dot: {
        width: 6,
        height: 6,
        backgroundColor: colors.surface_strong,
        borderRadius: radii.pill,
    },

    dot_active: {
        backgroundColor: colors.primary,
    },

    processing: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
    },

    actions: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.lg,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
    },

    heart: {
        alignItems: "center",
        justifyContent: "center",
        overflow: "visible",
    },

    action: {
        minHeight: 32,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs + 2,
    },

    disabled: {
        opacity: 0.45,
    },

    caption: {
        gap: spacing.xs,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
    },
})
