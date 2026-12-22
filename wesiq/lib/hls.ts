import type { VideoPlayer } from "expo-video"

export const needs_hls_library:boolean = false // Checks If It Needs HLS Library (Native Players Load The .m3u8 Source Themselves)

export const useHlsSource = (_player:VideoPlayer, _hls_uri:string|null, _user_token:string|null):void => {}