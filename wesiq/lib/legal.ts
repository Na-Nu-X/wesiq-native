import { Platform } from "react-native"
import * as WebBrowser from "expo-web-browser"
import { colors } from "@/theme"

export type LegalPage = "privacy"|"terms"

// Defines The Legal URLs
export const LEGAL_URLS:Record<LegalPage, string> = {
    privacy: "https://wesiq.com/privacy-policy/",
    terms: Platform.OS === "android" ? "https://play.google.com/about/play-terms/" : "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/"
}

// Function For Open A Legal Page
export const openLegalPage = async (page:LegalPage):Promise<void> => {
    if(Platform.OS === "web") {
        window.open(LEGAL_URLS[page], "_blank", "noopener")
        return
    }

    try {
        await WebBrowser.openBrowserAsync(LEGAL_URLS[page], { controlsColor: colors.primary, toolbarColor: colors.background_deep, presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET })
    }

    catch { }
}