import i18n from "@/lib/i18n"

import type { OfficialTask } from "@/types/models"

export const BASE_XP_PER_HOUR:number = 100 // Defines The Base XP Per Hour
export const XP_BOOST_MULTIPLIER:number = 2 // Defines The XP Boost Multiplier
export const XP_BOOST_DURATION_MS:number = 30 * 60 * 1000 // Defines The XP Boost Duration MS

// Function For Calculate The Gained XP
export const calculateGainedXp = (elapsed_ms:number, xp_boost_expiration_time:string|null, start_time?:number, end_time?:number):number => {
    const activity_end:number = end_time ?? Date.now() // Gets The Activity End Time
    const activity_start:number = start_time ?? activity_end - elapsed_ms // Gets The Activity Start Time
    const xp_per_ms:number = BASE_XP_PER_HOUR / (60 * 60 * 1000) // Gets The XP Per MS

    let boosted_time:number = 0 // Stores The Boosted Time In MS

    if(xp_boost_expiration_time) {
        const boost_end:number = new Date(xp_boost_expiration_time).getTime() // Gets The Boost End
        if(boost_end > activity_start) boosted_time = Math.min(boost_end, activity_end) - activity_start // Sets The Boosted Time
    }

    boosted_time = Math.max(0, Math.min(boosted_time, elapsed_ms)) // Sets The Boosted Time
    return Math.round((elapsed_ms - boosted_time) * xp_per_ms + boosted_time * xp_per_ms * XP_BOOST_MULTIPLIER) // Sets The Boosted Time
}

export interface LiveProgressInput {
    elapsed_seconds:number,
    gained_xp:number,
    average_seconds:number
}

export interface ChallengeRule {
    label:string,
    icon:"stopwatch"|"bolt"|"chart-line"|"list-check"|"dumbbell"|"trophy"|"plus",
    live_progress?:(input:LiveProgressInput) => number
}

// Function For Get The Challenge Rules
export const getChallengeRule = (data:string):ChallengeRule => {
    // Gets The Rules
    const rules:Record<string, ChallengeRule> = {
        "30_minutes_activity": { label: i18n.t("Zaznamenaj 30 minút aktivity."), icon: "stopwatch", live_progress: ({ elapsed_seconds }) => elapsed_seconds / 1800 * 100 },
        "1_hour_activity": { label: i18n.t("Zaznamenaj 1h aktivity."), icon: "stopwatch", live_progress: ({ elapsed_seconds }) => elapsed_seconds / 3600 * 100 },
        "2_hours_activity": { label: i18n.t("Zaznamenaj 2h aktivity."), icon: "stopwatch", live_progress: ({ elapsed_seconds }) => elapsed_seconds / 7200 * 100 },
        "3_hours_activity": { label: i18n.t("Zaznamenaj 3h aktivity."), icon: "stopwatch", live_progress: ({ elapsed_seconds }) => elapsed_seconds / 10800 * 100 },
        "beat_average_activity_time": { label: i18n.t("Prekonaj týždenný priemer času aktivity."), icon: "chart-line", live_progress: ({ elapsed_seconds, average_seconds }) => average_seconds > 0 ? elapsed_seconds / average_seconds * 100 : 0 },
        "50_xp_activity": { label: i18n.t("Získaj 50 XP za aktivitu."), icon: "bolt", live_progress: ({ gained_xp }) => gained_xp / 50 * 100 },
        "100_xp_activity": { label: i18n.t("Získaj 100 XP za aktivitu."), icon: "bolt", live_progress: ({ gained_xp }) => gained_xp / 100 * 100 },
        "150_xp_activity": { label: i18n.t("Získaj 150 XP za aktivitu."), icon: "bolt", live_progress: ({ gained_xp }) => gained_xp / 150 * 100 },
        "complete_training_plan_activity": { label: i18n.t("Dokonči aktivitu podľa tréningového plánu."), icon: "dumbbell" },
        "2_activities": { label: i18n.t("Zaznamenaj 2 aktivity."), icon: "list-check" },
        "complete_all_official_tasks": { label: i18n.t("Splň všetky dnešné výzvy."), icon: "trophy" },
        "add_custom_task": { label: i18n.t("Pridaj vlastnú úlohu."), icon: "plus" }
    }

    return rules[data] ?? { label: data, icon: "trophy" }
}

// Function For Get The Challenge Progress
export const getChallengeProgress = (task:OfficialTask, input:LiveProgressInput|null):number => {
    if(task.is_completed) return 100

    const live_progress:number = input ? getChallengeRule(task.data).live_progress?.(input) ?? 0 : 0 // Gets The Live Progress
    return Math.min(100, Math.max(task.progress_percentage, live_progress))
}