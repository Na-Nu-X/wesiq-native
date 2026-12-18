import { useState } from "react"
import { View } from "react-native"
import * as Clipboard from "expo-clipboard"
import { useTranslation } from "react-i18next"
import { Card, Divider, Sheet } from "@/components/ui"
import { spacing } from "@/theme"
import { DOMAIN } from "@/constants/general"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { REPORT_REASONS } from "@/lib/api/endpoints/posts"
import { reportUser, suspendUser } from "@/lib/api/endpoints/profile"
import { MenuRow, useReportReasonLabels } from "@/components/features/posts/PostMenuSheet"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { formatUsername } from "@/lib/format"

import type { ApiResult, ReportReason } from "@/lib/api/endpoints/posts"
import type { Profile } from "@/types/models"
import type { ApiEnvelope } from "@/types/api"

export default function UserMenuSheet({ profile, visible, onClose }:{ profile:Profile, visible:boolean, onClose:() => void }) {
    const { t } = useTranslation() // Initializes The Translations
    const { logged_in_user } = useLoggedInUser() // Gets The Logged In User

    const getReasonLabel = useReportReasonLabels() // Gets The Reason Labels
    const [view, setView] = useState<"main"|"report">("main") // Stores The View
    const [is_busy, setIsBusy] = useState<boolean>(false) // Stores The Information If It Is Busy

    const is_staff:boolean = logged_in_user?.role === "admin" || logged_in_user?.role === "developer" // Stores The Information If The User Is Staff (Can Suspend Accounts)

    // Function For Close
    const close = ():void => {
        setView("main") // Sets The View
        onClose() // Closes
    }

    // Function For Report The User
    const report = async (reason:ReportReason):Promise<void> => {
        setIsBusy(true) // Sets The Information That It Is Busy
        const reported_user_response:ApiResult<ApiEnvelope> = await reportUser(profile.id, reason) // Sends The Request To The Report User API
        setIsBusy(false) // Sets The Information That It Isn't Busy

        if(!reported_user_response.ok) {
            showAlert(t("Chyba"), reported_user_response.error.message) // Shows The Alert
            return
        }

        haptics.success()
        close()
        showAlert(t("Ďakujeme za nahlásenie"), t("Účet skontrolujeme. Nahlasovateľ zostáva anonymný.")) // Shows The Alert
    }

    // Function For Suspend The User
    const suspend = async ():Promise<void> => {
        const is_confirmed:boolean = await confirmAction({ title: t("Obmedziť účet {{username}}?", { username: profile.username }), confirm_label: t("Obmedziť"), is_destructive: true }) // Checks If It Is Confirmed
        if(!is_confirmed) return

        setIsBusy(true) // Sets The Information That It Is Busy
        const suspended_user_response:ApiResult<ApiEnvelope> = await suspendUser(profile.id) // Sends The Request To The Suspend User API
        setIsBusy(false) // Sets The Information That It Isn't Busy

        if(!suspended_user_response.ok) showAlert(t("Chyba"), suspended_user_response.error.message) // Shows The Alert
        
        else {
            close()
            showAlert(t("Hotovo"), suspended_user_response.message) // Shows The Alert
        }
    }

    return (
        <Sheet
            visible = {visible}
            onClose = {() => view === "report" ? setView("main") : close()}
            title = {view === "report" ? t("Nahlásiť účet") : formatUsername(profile.username)}
            subtitle = {view === "report" ? t("Prečo tento účet nahlasujete?") : undefined}
            is_dismissable = {!is_busy}
        >
            <Card padding = "xs">
                {view === "report" ? REPORT_REASONS.map((reason:ReportReason, index:number) => (
                    <View key = {reason}>
                        {index > 0 &&
                            <Divider inset = {spacing.md} />
                        }

                        <MenuRow
                            icon = "flag"
                            label = {getReasonLabel(reason)}
                            onPress = {() => report(reason)}
                            is_disabled = {is_busy}
                        />
                    </View>
                )) : (
                    <>
                        <MenuRow
                            icon = "link"
                            label = {t("Kopírovať odkaz na profil")}

                            onPress = {async () => {
                                await Clipboard.setStringAsync(`${DOMAIN}/sk/profil/${encodeURIComponent(profile.username)}`)
                                haptics.success()
                                close()
                            }}
                        />

                        {!!logged_in_user && (
                            <>
                                <Divider inset = {spacing.md} />

                                <MenuRow
                                    icon = "flag"
                                    label = {t("Nahlásiť")}
                                    onPress = {() => setView("report")}
                                    is_danger
                                />
                            </>
                        )}

                        {is_staff && (
                            <>
                                <Divider inset = {spacing.md} />

                                <MenuRow
                                    icon = "ban"
                                    label = {t("Obmedziť účet")}
                                    onPress = {suspend}
                                    is_danger
                                    is_disabled = {is_busy}
                                />
                            </>
                        )}
                    </>
                )}
            </Card>
        </Sheet>
    )
}