import * as Crypto from "expo-crypto"
import { DOMAIN } from "@/constants/general"
import { apiGet, apiPost } from "@/lib/api/client"
import { envelopeWith, isArrayOf, isBoolean, isNumber, isRecord, isString } from "@/lib/api/guards"
import { getStoredString, setStoredString } from "@/lib/storage"

import type { ApiEnvelope, ApiResult } from "@/types/api"
import type { Article, PostComment } from "@/types/models"
import type { AddedComment, CommentsPage, ReportReason } from "./posts"

export type ArticleSort = "latest"|"popular"|"best"|"a-z"|"z-a"

export interface ArticleDetail extends Article {
    difficulty:number|null,
    time_to_learn:number|null,
    time_to_learn_text:string|null,
    rarity:number|null,
    strength:number|null,
    technique:number|null,
    given_rating:number|null,
    comments_amount:number
}

export const getArticleWebLink = (article:Pick<Article, "link">):string => `${DOMAIN}/sk/blog/${encodeURIComponent(article.link)}` // Function For Get The Website Link Of An Article

// Function For Get The Article Image URL
export const getArticleImageUrl = (article:Pick<Article, "image_name"|"image_version">):string|null => {
    if(!article.image_name) return null
    const url:string = `${DOMAIN}/static/images/articles/${encodeURIComponent(article.image_name)}` // Gets The URL
    return article.image_version ? `${url}?v=${article.image_version}` : url // Version Changes When The Image Is Replaced, So The Cached Copy Isn't Reused
}

const isArticle = (value:unknown):value is Article => isRecord(value) && isNumber(value.id) && isString(value.title) && isString(value.link) // Function For Check If It Is Article

// Function For Get The Articles
export const getArticles = (sort:ArticleSort, category:string, signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { articles:Article[] }>> => {
    return apiGet("get-articles/", { query: { sort, category }, signal, is_authenticated: false, guard: envelopeWith({ articles: (value:unknown):value is Article[] => isArrayOf(value, isArticle) }) }) // Sends The Request To The Get Articles API
}

// Function For Get The Device ID
const getDeviceId = async ():Promise<string> => {
    const stored_device_id:string|null = await getStoredString("device_id") // Gets The Device ID From The Storage

    if(stored_device_id) return stored_device_id

    const created_id:string = Crypto.randomUUID() // Creates A New ID

    await setStoredString("device_id", created_id) // Sets The Device ID To The Storage
    return created_id
}

// Function For Get The Article
export const getArticle = async (link:string, signal?:AbortSignal):Promise<ApiResult<ApiEnvelope & { article?:ArticleDetail, not_found:boolean }>> => {
    const device_id:string = await getDeviceId() // Gets The Device ID

    // Sends The Request To The Get Article API
    return apiGet(`get-article/${encodeURIComponent(link)}/`, {
        signal,
        headers: { "X-Device-ID": device_id },
        guard: envelopeWith({ not_found: isBoolean }) as (value:unknown) => value is ApiEnvelope & { article?:ArticleDetail, not_found:boolean }
    })
}

// Function For Rate The Article
export const rateArticle = (article_id:number, rating:number) => (
    apiPost("add-article-rating/", { article_id, rating }) // Sends The Request To The Add Article Rating API
)

// Function For Get The Article Comments
export const getArticleComments = (article_id:number, page:number, signal?:AbortSignal):Promise<ApiResult<CommentsPage>> => {
    // Sends The Request To The Get Article Comments API
    return apiGet("get-article-comments/", {
        query: { article_id, page },
        signal,
        guard: envelopeWith<{ visible_comments:PostComment[], has_next:boolean }>({ visible_comments: (value:unknown):value is PostComment[] => Array.isArray(value), has_next: isBoolean })
    })
}

// Function For Add The Article Comment
export const addArticleComment = (article_id:number, comment:string, parent_id:number|null):Promise<ApiResult<ApiEnvelope & { comment:AddedComment }>> => {
    return apiPost("add-article-comment/", { article_id, comment, parent_id }) // Sends The Request To The Add Article Comment API
}

// Function For Toggle The Article Comment Like
export const toggleArticleCommentLike = (comment_id:number) => (
    apiPost("toggle-article-comment-like/", { comment_id }) // Sends The Request To The Toggle Article Comment Like API
)

// Function For Report The Article Comment
export const reportArticleComment = (comment_id:number, reason:ReportReason) => (
    apiPost("report-article-comment/", { comment_id, reason }) // Sends The Request To The Report Article Comment API
)

// Function For Delete The Article Comment
export const deleteArticleComment = (comment_id:number) => (
    apiPost("delete-article-comment/", { comment_id }) // Sends The Request To The Delete Article Comment API
)