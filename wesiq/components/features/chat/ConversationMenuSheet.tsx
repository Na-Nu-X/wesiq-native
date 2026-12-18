import { useState } from "react"
import { View } from "react-native"
import { router } from "expo-router"
import * as ImagePicker from "expo-image-picker"
import { useTranslation } from "react-i18next"
import { Card, Divider, Sheet, ToggleRow } from "@/components/ui"
import { spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { confirmAction, showAlert } from "@/lib/alert"
import { changeChatBackground, deleteChatBackground, toggleMuteUser } from "@/lib/api/endpoints/chat"
import { REPORT_REASONS } from "@/lib/api/endpoints/posts"
import { reportUser } from "@/lib/api/endpoints/profile"
import { MenuRow, useReportReasonLabels } from "@/components/features/posts/PostMenuSheet"
import { formatUsername } from "@/lib/format"
import ChatBackgroundMenu, { getChatBackgroundFile } from "./ChatBackgroundMenu"

import type { ReportReason } from "@/lib/api/endpoints/posts"
import type { ChatReceiver } from "@/types/models"
import type { UploadableFile } from "@/lib/api/upload"
import type { ApiEnvelope, ApiResult } from "@/types/api"

interface ConversationMenuSheetProps {
    visible:boolean,
    onClose:() => void,
    receiver:ChatReceiver,
    onReceiverChange:(receiver:ChatReceiver) => void,
    background_image:string|null,
    onBackgroundChanged:() => void
}

export default function ConversationMenuSheet({ 
    visible, 
    onClose, 
    receiver, 
    onReceiverChange, 
    background_image, 
    onBackgroundChanged 
}:ConversationMenuSheetProps) {
    const { t } = useTranslation() // Initializes The Translations

    const getReasonLabel = useReportReasonLabels() // Gets The Reason Labels
    const [view, setView] = useState<"main"|"report"|"background">("main") // Stores The View
    const [is_busy, setIsBusy] = useState<boolean>(false) // Stores The Information If It Is Busy
    const [selected_background_index, setSelectedBackgroundIndex] = useState<number|null>(null) // Stores The Selected Background Index

    // Function For Close
    const close = ():void => {
        setView("main") // Sets The View
        onClose()
    }

    // Function For Toggle Mute
    const toggleMute = async (value:boolean):Promise<void> => {
        onReceiverChange({ ...receiver, is_muted: value })
        const toggle_mute_user_response:ApiResult<ApiEnvelope> = await toggleMuteUser(receiver.id) // Sends The Request To The Toggle Mute User API

        if(!toggle_mute_user_response.ok) {
            onReceiverChange({ ...receiver, is_muted: !value })
            showAlert(t("Chyba"), toggle_mute_user_response.error.message) // Shows The Alert
        }
    }

    // Function For Apply The Background
    const applyBackground = async (image:UploadableFile):Promise<void> => {
        setIsBusy(true) // Sets The Information That It Is Busy
        const changed_chat_background_image_response:ApiResult<ApiEnvelope> = await changeChatBackground(receiver.id, image) // Sends The Request To The Change Chat Background Image API
        setIsBusy(false) // Sets The Information That It Isn't Busy
        setSelectedBackgroundIndex(null) // Sets The Selected Background Index

        if(!changed_chat_background_image_response.ok) {
            showAlert(t("Chyba"), changed_chat_background_image_response.error.message) // Shows The Alert
            return
        }

        haptics.success()
        onBackgroundChanged()
        close()
    }

    // Function For Pick The Background
    const pickBackground = async ():Promise<void> => {
        const result:ImagePicker.ImagePickerResult = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 }) // Gets The Result
        const asset:ImagePicker.ImagePickerAsset|null = result.canceled ? null : result.assets[0] // Gets The Image
        if(!asset) return

        await applyBackground({ uri: asset.uri, name: asset.fileName ?? `background_${Date.now()}.jpg`, mime_type: asset.mimeType ?? "image/jpeg", web_file: asset.file ?? null })
    }

    // Function For Select The Built-In Background
    const selectBuiltInBackground = async (index:number):Promise<void> => {
        setSelectedBackgroundIndex(index) // Sets The Selected Background Index
        setIsBusy(true) // Sets The Information That It Is Busy

        try {
            const image:UploadableFile = await getChatBackgroundFile(index) // Gets The Image
            await applyBackground(image)
        }

        catch {
            setIsBusy(false) // Sets The Information That It Isn't Busy
            setSelectedBackgroundIndex(null) // Sets The Selected Background Index
            showAlert(t("Chyba"), t("Pozadie sa nepodarilo načítať. Skúste to znova.")) // Shows The Alert
        }
    }

    // Function For Remove The Background
    const removeBackground = async ():Promise<void> => {
        if(!background_image) return

        const is_confirmed:boolean = await confirmAction({ title: t("Odstrániť pozadie chatu?"), confirm_label: t("Odstrániť"), is_destructive: true }) // Checks If It Is Confirmed
        if(!is_confirmed) return

        setIsBusy(true) // Sets The Information That It Is Busy
        const deleted_chat_background_image_response:ApiResult<ApiEnvelope> = await deleteChatBackground(receiver.id, background_image) // Sends The Request To The Delete Chat Background Image API
        setIsBusy(false) // Sets The Information That It Isn't Busy

        if(!deleted_chat_background_image_response.ok) showAlert(t("Chyba"), deleted_chat_background_image_response.error.message) // Shows The Alert

        else {
            onBackgroundChanged()
            close()
        }
    }

    // Function For Report The User
    const report = async (reason:ReportReason):Promise<void> => {
        setIsBusy(true) // Sets The Information That It Is Busy
        const reported_user_response:ApiResult<ApiEnvelope> = await reportUser(receiver.id, reason) // Sends The Request To The Report User API
        setIsBusy(false) // Sets The Information That It Isn't Busy

        if(!reported_user_response.ok) showAlert(t("Chyba"), reported_user_response.error.message) // Shows The Alert

        else {
            close()
            showAlert(t("Ďakujeme za nahlásenie"), t("Účet skontrolujeme. Nahlasovateľ zostáva anonymný.")) // Shows The Alert
        }
    }

    return (
        <Sheet
            visible = {visible}
            onClose = {() => view !== "main" ? setView("main") : close()}
            title = {view === "report" ? t("Nahlásiť účet") : view === "background" ? t("Pozadie chatu") : formatUsername(receiver.username)}
            is_dismissable = {!is_busy}
        >
            {view === "report" ? (
                <Card padding = "xs">
                    {REPORT_REASONS.map((reason:ReportReason, index:number) => (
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
                    ))}
                </Card>
            ) : view === "background" ? (
                <ChatBackgroundMenu
                    onPickFromDevice = {pickBackground}
                    onSelectBackground = {selectBuiltInBackground}
                    is_busy = {is_busy}
                    selected_index = {selected_background_index}
                />
            ) : (
                <>
                    <Card padding = "xs">
                        <ToggleRow
                            icon = "bell-slash"
                            label = {t("Stlmiť upozornenia")}
                            description = {t("Nebudete dostávať upozornenia na nové správy.")}
                            value = {receiver.is_muted}
                            onChange = {toggleMute}
                        />
                    </Card>

                    <Card padding = "xs">
                        <MenuRow
                            icon = "user"
                            label = {t("Zobraziť profil")}
                            onPress = {() => {
                                close()
                                router.push({ pathname: "/profile/[username]", params: { username: receiver.username } })
                            }}
                        />

                        <Divider inset = {spacing.md} />

                        <MenuRow
                            icon = "image"
                            label = {background_image ? t("Zmeniť pozadie chatu") : t("Nastaviť pozadie chatu")}
                            onPress = {() => setView("background")}
                            is_disabled = {is_busy}
                        />

                        {!!background_image && (
                            <>
                                <Divider inset = {spacing.md} />

                                <MenuRow
                                    icon = "eraser"
                                    label = {t("Odstrániť pozadie chatu")}
                                    onPress = {removeBackground}
                                    is_disabled = {is_busy}
                                />
                            </>
                        )}

                        <Divider inset = {spacing.md} />

                        <MenuRow
                            icon = "flag"
                            label = {t("Nahlásiť")}
                            onPress = {() => setView("report")}
                            is_danger
                        />
                    </Card>
                </>
            )}
        </Sheet>
    )
}