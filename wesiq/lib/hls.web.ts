import { useEffect } from "react"
import HlsJs, { ErrorTypes, Events } from "hls.js"

import type { ErrorData } from "hls.js"
import type { VideoPlayer } from "expo-video"

export const needs_hls_library:boolean = typeof window !== "undefined" && HlsJs.isSupported() // Checks If It Needs HLS Library

interface WebVideoPlayer {
    _mountedVideos?:Set<HTMLVideoElement>,
    _error:{ message:string }|null,
    status:string,
    play:() => void,
    mountVideoView:(video:HTMLVideoElement) => void,
    unmountVideoView:(video:HTMLVideoElement) => void
}

interface PlaybackState {
    time:number,
    is_playing:boolean
}

const last_states:WeakMap<object, PlaybackState> = new WeakMap() // Gets The Last States

const MAX_NETWORK_RETRIES:number = 2 // Defines The Maximum Network Retries

// Function For Attach The Player
const attachPlayer = (player:VideoPlayer, hls_uri:string|null, user_token:string|null):(() => void) => {
    const web_player:WebVideoPlayer = player as unknown as WebVideoPlayer // Gets The Web Player
    const instances:Map<HTMLVideoElement, HlsJs|null> = new Map() // Gets The Instances

    // Function For Attach To One Video Element
    const attach = (video:HTMLVideoElement):void => {
        if(instances.has(video)) return

        const resume:PlaybackState|undefined = last_states.get(player) // Gets The Resume (Position Of The Previous View / Quality)

        last_states.delete(player)

        if(resume) {
            video.addEventListener("loadedmetadata", () => {
                if(resume.time > 0) video.currentTime = resume.time
                if(resume.is_playing) video.play().catch(() => {})
            }, { once: true })
        }

        if(!hls_uri) {
            instances.set(video, null)
            return
        }

        // Creates The HLS
        const hls:HlsJs = new HlsJs({
            xhrSetup: (xhr:XMLHttpRequest) => {
                if(user_token) xhr.setRequestHeader("Authorization", `Bearer ${user_token}`)
            },
        })

        let network_retries:number = 0 // Stores The Network Retries

        if(web_player.status === "error") web_player.status = "loading"

        hls.on(Events.ERROR, (_event:Events.ERROR, data:ErrorData) => {
            if(!data.fatal) return

            const is_manifest_error:boolean = data.details.startsWith("manifest") // Checks If It Is Manifest Error

            if(data.type === ErrorTypes.NETWORK_ERROR && !is_manifest_error && network_retries < MAX_NETWORK_RETRIES) {
                network_retries += 1 // Increases The Network Retries
                hls.startLoad()
            }

            else if(data.type === ErrorTypes.MEDIA_ERROR) hls.recoverMediaError()

            else {
                hls.destroy()
                instances.set(video, null)
                web_player._error = { message: data.details }
                web_player.status = "error"
            }
        })

        hls.loadSource(hls_uri)
        hls.attachMedia(video)
        instances.set(video, hls)
    }

    // Function For Detach From One Video Element
    const detach = (video:HTMLVideoElement):void => {
        if(!instances.has(video)) return
        last_states.set(player, { time: video.currentTime, is_playing: !video.paused })
        instances.get(video)?.destroy()
        instances.delete(video)
    }

    web_player._mountedVideos?.forEach(attach)

    const play = web_player.play.bind(web_player) // Gets The Play

    web_player.play = ():void => {
        web_player._mountedVideos?.forEach((video:HTMLVideoElement) => { video.play().catch(() => {}) })
    }

    const mountVideoView = web_player.mountVideoView.bind(web_player) // Gets The Mount Video View
    const unmountVideoView = web_player.unmountVideoView.bind(web_player) // Gets The Unmount Video View

    web_player.mountVideoView = (video:HTMLVideoElement):void => {
        mountVideoView(video)
        attach(video)
    }

    web_player.unmountVideoView = (video:HTMLVideoElement):void => {
        detach(video)
        unmountVideoView(video)
    }

    return () => {
        web_player.mountVideoView = mountVideoView
        web_player.unmountVideoView = unmountVideoView
        web_player.play = play
        instances.forEach((_hls, video:HTMLVideoElement) => detach(video))
    }
}

// Function For Use The HLS Source
export const useHlsSource = (player:VideoPlayer, hls_uri:string|null, user_token:string|null):void => {
    useEffect(() => attachPlayer(player, needs_hls_library ? hls_uri : null, user_token), [player, hls_uri, user_token]) // Initializes The Attachment Of The HLS Source To The Player
}