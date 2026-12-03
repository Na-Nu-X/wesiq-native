// Video Of A Shared Activity (Compressed MP4): Shows The Cover Until Tapped, Only One Video Plays At A Time

import { Pressable, StyleSheet, View } from "react-native"
import { Image } from "expo-image"
import { useVideoPlayer, VideoPlayer, VideoView } from "expo-video"
import { useTranslation } from "react-i18next"
import { Icon } from "@/components/ui"
import { colors, radii } from "@/theme"
import { getMediaUrl } from "@/lib/media"
import { usePlayingVideo } from "@/components/features/posts/PostVideo"

import type { FriendActivityMedia } from "@/types/models"

// Activity Media IDs Are Offset So They Never Match A Post Video In The Shared "Playing Video" Context
const PLAYING_ID_OFFSET:number = 1_000_000_000 // Defines The Playing ID Offset

interface ActivityVideoProps {
    media:FriendActivityMedia,
    width:number,
    height:number
}

export default function ActivityVideo({ media, width, height }:ActivityVideoProps) {
    const { t } = useTranslation() // Initializes The Translations
    const { playing_media_id, setPlayingMediaId } = usePlayingVideo() // Gets The Playing Video

    const playing_id:number = PLAYING_ID_OFFSET + media.id // Gets The ID Of This Video In The Playing Video Context
    const is_playing:boolean = playing_media_id === playing_id // Checks If This Video Plays
    const video_uri:string|null = getMediaUrl(media.file) // Gets The Video URL
    const thumbnail_uri:string|null = getMediaUrl(media.thumbnail) // Gets The Cover URL

    if(is_playing && video_uri) {
        return (
            <VideoPlayerView
                uri = {video_uri}
                is_muted = {media.is_muted}
                width = {width}
                height = {height}
            />
        )
    }

    return (
        <Pressable
            onPress = {() => setPlayingMediaId(playing_id)}
            disabled = {!video_uri}
            accessibilityRole = "button"
            accessibilityLabel = {t("Prehrať video")}
            style = {[styles.poster, { width, height }]}
        >
            {!!thumbnail_uri &&
                <Image
                    source = {{ uri: thumbnail_uri }}
                    style = {StyleSheet.absoluteFill}
                    contentFit = "cover"
                    transition = {200}
                    recyclingKey = {`activity_video_${media.id}`}
                />
            }

            <View style = {styles.play_button}>
                <Icon
                    name = "play"
                    size = {22}
                    color = "white"
                />
            </View>
        </Pressable>
    )
}

// Function For Render The Player (Mounted Only While Playing, So The Feed Doesn't Keep A Player Per Video)
function VideoPlayerView({ uri, is_muted, width, height }:{ uri:string, is_muted:boolean, width:number, height:number }) {
    // Creates The Video Player
    const video_player:VideoPlayer = useVideoPlayer(uri, (player:VideoPlayer) => {
        player.muted = is_muted // Muted Videos Have No Audio Track Anyway
        player.loop = true
        player.play()
    })

    return (
        <VideoView
            player = {video_player}
            style = {{ width, height }}
            contentFit = "contain"
            nativeControls
        />
    )
}

const styles = StyleSheet.create({
    poster: {
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.background_deep,
    },

    play_button: {
        width: 56,
        height: 56,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.overlay,
        borderRadius: radii.pill,
    },
})
