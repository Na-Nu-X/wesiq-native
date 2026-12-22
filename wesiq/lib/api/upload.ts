import { Platform } from "react-native"
import i18n from "@/lib/i18n"
import { buildApiUrl } from "@/lib/api/client"
import { isApiEnvelope, isRecord } from "@/lib/api/guards"
import { endSession, getAccessToken, recoverFromUnauthorized } from "@/lib/api/session"

import type { ApiEnvelope, ApiResult } from "@/types/api"

export interface UploadableFile {
    uri:string,
    name:string,
    mime_type:string,
    web_file?:File|Blob|null
}

// Function For Convert A Picked File To A Form Data File
export const toFormDataFile = async (file:UploadableFile):Promise<Blob|{ uri:string, name:string, type:string }> => {
    if(Platform.OS === "web") {
        if(file.web_file) return new File([file.web_file], file.name, { type: file.mime_type })

        const response:Response = await fetch(file.uri) // Gets The Response (Reads The Blob URL)
        const blob:Blob = await response.blob() // Gets The Blob

        // Creates The New File
        return new File(
            [blob], 
            file.name, 
            { type: file.mime_type }
        )
    }

    return { 
        uri: file.uri, 
        name: file.name, 
        type: file.mime_type 
    }
}

interface UploadOptions {
    onProgress:(progress:number) => void,
    signal?:AbortSignal
}

// Function For Upload The Form Data With Progress
export const uploadWithProgress = async <T extends ApiEnvelope>(path:string, form_data:FormData, { onProgress, signal }:UploadOptions, is_retry:boolean = false):Promise<ApiResult<T>> => {
    const user_token:string|null = await getAccessToken() // Gets The User Token

    return new Promise<ApiResult<T>>((resolve) => {
        const xhr:XMLHttpRequest = new XMLHttpRequest() // Gets The XHR

        // Function For Fail
        const fail = (kind:"network"|"aborted"|"server"|"invalid_response"|"unauthorized", status:number|null, message?:string):void => {
            const fallback:string = kind === "aborted" ? i18n.t("Požiadavka bola zrušená.") : kind === "network" ? i18n.t("Nepodarilo sa pripojiť k serveru. Skontrolujte pripojenie k internetu.") : i18n.t("Na serveri došlo k chybe. Skúste to znova.") // Gets The Fallback

            resolve({ 
                ok: false, 
                error: { kind, status, message: message || fallback } 
            })
        }

        xhr.upload.onprogress = (event:ProgressEvent) => {
            if(event.lengthComputable && event.total > 0) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100))) // Sets The Progress
        }

        xhr.onload = () => {
            let body:unknown = null // Stores The Body

            try {
                body = JSON.parse(xhr.responseText) // Sets The Body
            }

            catch {
                body = null // Sets The Body
            }

            const message:string|undefined = isRecord(body) && typeof body.message === "string" ? body.message : undefined // Gets The Message

            if(xhr.status === 401) {
                if(user_token && !is_retry) {
                    // Refreshes The Token And Uploads Again
                    recoverFromUnauthorized(user_token).then((recovery:"retry"|"logged_out"|"failed") => {
                        if(recovery === "retry") resolve(uploadWithProgress<T>(path, form_data, { onProgress, signal }, true))
                        else if(recovery === "failed") fail("network", null) // Fails
                        else fail("unauthorized", 401, message) // Fails
                    })

                    return
                }

                if(user_token) endSession() // Ends The Session
                fail("unauthorized", 401, message) // Fails
                return
            }

            if(!isApiEnvelope(body)) {
                fail(xhr.status >= 200 && xhr.status < 300 ? "invalid_response" : "server", xhr.status, message) // Fails
                return
            }

            if(xhr.status < 200 || xhr.status >= 300 || !body.success) {
                fail("server", xhr.status, body.message) // Fails
                return
            }

            onProgress(100) // Sets The Progress
            resolve({ ok: true, data: body as T, message: body.message ?? "", status: xhr.status })
        }

        xhr.onerror = () => fail("network", null) // Fails
        xhr.onabort = () => fail("aborted", null) // Fails

        signal?.addEventListener("abort", () => xhr.abort())

        xhr.open("POST", buildApiUrl(path))
        xhr.setRequestHeader("Accept", "application/json")
        if(user_token) xhr.setRequestHeader("Authorization", `Bearer ${user_token}`)
        xhr.send(form_data)
    })
}