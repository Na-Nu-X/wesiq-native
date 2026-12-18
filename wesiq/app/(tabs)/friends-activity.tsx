import { useCallback } from "react"
import { ActivityIndicator, FlatList, StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { useTranslation } from "react-i18next"
import { Button, EmptyState, ErrorState, Header, IconButton, Screen, Skeleton, Text, ThemedRefreshControl } from "@/components/ui"
import { colors, layout, radii, spacing } from "@/theme"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { useAuthSheet } from "@/components/features/auth/AuthSheetProvider"
import { PlayingVideoProvider } from "@/components/features/posts/PostVideo"
import ActivityCard from "@/components/features/friends-activity/ActivityCard"
import { useActivityFeed } from "@/components/features/friends-activity/useActivityFeed"
import { useActivitySheets } from "@/components/features/friends-activity/useActivitySheets"

import type { JSX } from "react"
import type { ListRenderItemInfo } from "react-native"
import type { FriendActivity } from "@/types/models"

export default function FriendsActivityScreen() {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User
    const auth_sheet = useAuthSheet() // Opens The Login Sheet

    // Function For Require Login
    const requireLogin = useCallback(() => auth_sheet.open("login_form"), [auth_sheet])

    if(!logged_in_user) {
        return (
            <Screen header = {<Header title = {t("Aktivita priateľov")} has_back_button />}>
                <EmptyState
                    icon = "user-group"
                    title = {t("Prihláste sa")}
                    message = {t("Aktivitu priateľov uvidíte po prihlásení.")}
                    action = {{ label: t("Prihlásiť sa"), onPress: requireLogin }}
                />
            </Screen>
        )
    }

    return (
        <FriendsActivityFeed onRequireLogin = {requireLogin} />
    )
}

// Function For Render The Feed
function FriendsActivityFeed({ onRequireLogin }:{ onRequireLogin:() => void }) {
    const { t } = useTranslation() // Initializes The Translations

    const feed = useActivityFeed() // Loads The Feed
    const sheets = useActivitySheets({ updateActivity: feed.updateActivity, removeActivity: feed.removeActivity, updateAuthor: feed.updateAuthor, onRequireLogin }) // Gets The Sheets

    // Function For Render One Activity
    const renderActivity = useCallback(({ item }:ListRenderItemInfo<FriendActivity>) => (
        <ActivityCard
            activity = {item}
            onActivityChange = {sheets.handleActivityChange}
            onOpenComments = {sheets.openComments}
            onOpenMenu = {sheets.openMenu}
            onShowLikes = {sheets.openUsersWhoLikedActivity}
            onRequireLogin = {onRequireLogin}
        />
    ), [sheets.handleActivityChange, sheets.openComments, sheets.openMenu, sheets.openUsersWhoLikedActivity, onRequireLogin])

    // Function For Render The Content When There Are No Activities
    const renderEmpty = ():JSX.Element => {
        if(feed.is_loading) {
            return (
                <View style = {styles.skeletons}>
                    {[0, 1].map((index:number) => (
                        <Skeleton
                            key = {index}
                            height = {380}
                            radius = {radii.lg}
                        />
                    ))}
                </View>
            )
        }

        if(feed.error) {
            return (
                <ErrorState error = {feed.error} onRetry = {feed.refresh} />
            )
        }

        return (
            <EmptyState
                icon = "dumbbell"
                title = {t("Zatiaľ tu nič nie je")}
                message = {t("Sledujte ľudí z komunity alebo zdieľajte svoju prvú aktivitu.")}
                action = {{ label: t("Začať tréning"), onPress: () => router.push("/activity") }}
            />
        )
    }

    // Function For Render The End Of The Feed
    const renderFooter = ():JSX.Element => (
        <View style = {styles.footer}>
            {feed.is_loading_more ? (
                <ActivityIndicator color = {colors.spinner} />
            ) : feed.load_more_error ? (
                <Button
                    label = {t("Skúsiť znova")}
                    icon = "rotate-right"
                    variant = "ghost"
                    size = "sm"
                    onPress = {() => feed.loadMore(true)}
                />
            ) : !feed.has_next ? (
                <Text
                    variant = "caption"
                    color = "text_muted"
                    align = "center"
                >
                    {t("Videli ste všetko.")}
                </Text>
            ) : null}
        </View>
    )

    return (
        <PlayingVideoProvider>
            <Screen
                is_scrollable = {false}
                is_padded = {false}

                header = {
                    <Header
                        title = {t("Aktivita priateľov")}
                        has_back_button

                        right = {
                            <IconButton
                                icon = "plus"
                                accessibility_label = {t("Začať tréning")}
                                onPress = {() => router.push("/activity")}
                                variant = "soft"
                                size = {38}
                            />
                        }
                    />
                }
            >
                <FlatList
                    data = {feed.activities}
                    keyExtractor = {(activity:FriendActivity) => activity.id}
                    renderItem = {renderActivity}
                    ListEmptyComponent = {renderEmpty}
                    ListFooterComponent = {feed.activities.length > 0 ? renderFooter : undefined}
                    onEndReached = {() => { feed.loadMore() }}
                    onEndReachedThreshold = {1.5}
                    refreshControl = {<ThemedRefreshControl refreshing = {feed.is_refreshing} onRefresh = {feed.refresh} />}
                    showsVerticalScrollIndicator = {false}
                    contentContainerStyle = {styles.list_content}
                    windowSize = {7}
                    initialNumToRender = {3}
                    maxToRenderPerBatch = {3}
                />
            </Screen>

            {sheets.sheets}
        </PlayingVideoProvider>
    )
}

const styles = StyleSheet.create({
    list_content: {
        flexGrow: 1,
        width: "100%",
        maxWidth: layout.max_content_width,
        alignSelf: "center",
        gap: spacing.lg,
        paddingHorizontal: layout.screen_padding,
        paddingTop: spacing.xs,
        paddingBottom: spacing.xxxl,
    },

    skeletons: {
        gap: spacing.lg,
    },

    footer: {
        height: 80,
        alignItems: "center",
        justifyContent: "center",
    },
})