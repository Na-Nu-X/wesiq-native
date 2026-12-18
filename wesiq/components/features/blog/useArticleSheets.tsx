import { useCallback, useState } from "react"
import ShareArticleSheet from "./ShareArticleSheet"

import type { JSX } from "react"
import type { SharedArticleInfo } from "./ShareArticleSheet"
import type { Article } from "@/types/models"

export function useArticleSheets() {
    const [share_article, setShareArticle] = useState<SharedArticleInfo|null>(null) // Stores The Share Article

    // Gets The Sheets
    const sheets:JSX.Element = (
        <ShareArticleSheet article = {share_article} onClose = {() => setShareArticle(null)} />
    )

    return {
        sheets,
        openShare: useCallback((article:Article) => setShareArticle({ id: article.id, article_title: article.title, article_link: article.link }), [])
    }
}