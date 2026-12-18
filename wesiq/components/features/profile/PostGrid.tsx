import { useState } from "react"
import { StyleSheet, View } from "react-native"
import EnlargingPost from "./EnlargingPost"

import type { LayoutChangeEvent } from "react-native"
import type { ProfilePostPreview } from "@/types/models"

const COLUMNS:number = 3 // Defines The Columns
const GAP:number = 3 // Defines The Gap

interface PostGridProps {
    posts:ProfilePostPreview[], 
    author_username:string
}

export default function PostGrid({ posts, author_username }:PostGridProps) {
    const [width, setWidth] = useState<number>(0) // Stores The Grid Width
    const tile:number = width > 0 ? (width - GAP * (COLUMNS - 1)) / COLUMNS : 0 // Gets The Tile Size

    return (
        <View 
            onLayout = {(event:LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
            style = {styles.grid} 
        >
            {tile > 0 && posts.map((post:ProfilePostPreview) => (
                <EnlargingPost
                    key = {post.id}
                    post = {post}
                    size = {tile}
                    author_username = {author_username}
                />
            ))}
        </View>
    )
}

const styles = StyleSheet.create({
    grid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: GAP,
    },
})