import { apiPost } from "@/lib/api/client"
import { envelopeWith, isString } from "@/lib/api/guards"
import { saveSession } from "@/lib/api/session"

import type { ApiEnvelope, ApiResult } from "@/types/api"

export interface LoginResponse extends ApiEnvelope {
    access:string,
    refresh:string
}

const isLoginResponse = envelopeWith<{ access:string, refresh:string }>({ access: isString, refresh: isString }) // Checks If It Is Login Response

export const normalizeLoginIdentifier = (identifier:string):string => identifier.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim() // Function For Normalize A Login Identifier

// Function For Log In
export const login = async (identifier:string, password:string):Promise<ApiResult<LoginResponse>> => {
    const login_response:ApiResult<LoginResponse> = await apiPost<LoginResponse>("login/", { identifier: normalizeLoginIdentifier(identifier), password }, { is_authenticated: false, guard: isLoginResponse }) // Sends The Request To The Login API

    if(login_response.ok) await saveSession(login_response.data.access, login_response.data.refresh) // Keeps The Refresh Token, The Access Token Expires After 15 Minutes
    return login_response
}

// Function For Log In With Google
export const googleLogin = async (id_token:string, language:string):Promise<ApiResult<LoginResponse>> => {
    const google_login_response:ApiResult<LoginResponse> = await apiPost<LoginResponse>("auth/google/", { id_token, language },{ is_authenticated: false, guard: isLoginResponse }) // Sends The Request To The Google Login API

    if(google_login_response.ok) await saveSession(google_login_response.data.access, google_login_response.data.refresh)
    return google_login_response
}

// Function For Log In With Apple
export const appleLogin = async (
    identity_token:string, 
    first_name:string, 
    last_name:string, 
    language:string
):Promise<ApiResult<LoginResponse>> => {
    const apple_login_response:ApiResult<LoginResponse> = await apiPost<LoginResponse>("auth/apple/", { identity_token, first_name, last_name, language },{ is_authenticated: false, guard: isLoginResponse }) // Sends The Request To The Apple Login API

    if(apple_login_response.ok) await saveSession(apple_login_response.data.access, apple_login_response.data.refresh)
    return apple_login_response
}

export interface RegistrationData {
    first_name:string,
    last_name:string,
    username:string,
    email_address:string,
    phone_number:string,
    password:string,
    password_check:string,
    language:string,
    age_confirmation:boolean
}

// Function For Register
export const register = (data:RegistrationData):Promise<ApiResult<ApiEnvelope>> => {
    return apiPost("register/", data, { is_authenticated: false }) // Sends The Request To The Register API
}

// Function For Request A Password Reset Code
export const requestPasswordResetCode = (identifier:string):Promise<ApiResult<ApiEnvelope>> => {
    return apiPost("get-password-reset-code/", { identifier }, { is_authenticated: false }) // Sends The Request To The Get Password Reset Code API
}

// Function For Reset The Password
export const resetPassword = (identifier:string|null, password_reset_code:string, new_password:string):Promise<ApiResult<ApiEnvelope>> => {
    return apiPost("password-reset/", { identifier, password_reset_code, new_password }, { is_authenticated: false }) // Sends The Request To The Password Reset API
}

// Function For Convert To The Server Language Format
export const toServerLanguage = (app_language:string):string => {
    const normalized:string = app_language.toLowerCase().replace("_", "-") // Gets The Normalized Code
    const supported:string[] = ["sk", "cs", "en", "es", "fr", "uk", "ru", "pt-br", "zh-hans"] // Gets The Supported

    if(supported.includes(normalized)) return normalized
    if(normalized.startsWith("pt")) return "pt-br"
    if(normalized.startsWith("zh")) return "zh-hans"

    const base:string = normalized.split("-")[0] ?? "en" // Gets The Base Language
    return supported.includes(base) ? base : "en"
}