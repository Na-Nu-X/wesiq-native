import { useTranslation } from "react-i18next"

// Function For Turn An Unknown Server Tag Into Readable Text ("lower_back" → "Lower back")
const prettifyTag = (tag:string):string => {
    const text:string = tag.replace(/[_-]+/g, " ").trim() // Gets The Text
    return text.charAt(0).toUpperCase() + text.slice(1)
}

// Function For Get The Official Plan Labels
export function useOfficialPlanLabels() {
    const { t } = useTranslation() // Initializes The Translations

    // Gets The Tag Labels
    const tag_labels:Record<string, string> = {
        all: t("Všetky kategórie"),
        gym: t("Posilňovňa"),
        calisthenics: t("Kalistenika"),
        full_body: t("Celé telo"),
        chest: t("Hrudník"),
        core: t("Stred tela"),
        push: t("Tlak"),
        pull: t("Ťah"),
        legs: t("Nohy"),
        back: t("Chrbát"),
        shoulders: t("Ramená"),
        biceps: t("Biceps"),
        triceps: t("Triceps"),
        quads: t("Predné stehná"),
        hamstrings: t("Zadné stehná"),
        glutes: t("Sedacie svaly"),
        calves: t("Lýtka"),
        forearms: t("Predlaktia"),
        hypertrophy: t("Hypertrofia"),
        strength: t("Sila"),
        endurance: t("Vytrvalosť"),
        fat_loss: t("Chudnutie"),
        general_fitness: t("Všeobecná kondícia")
    }

    const getTagLabel = (tag:string):string => tag_labels[tag.trim().toLowerCase().replace(/[\s-]+/g, "_")] ?? prettifyTag(tag) // Function For Get The Label Of A Tag

    return { getTagLabel }
}