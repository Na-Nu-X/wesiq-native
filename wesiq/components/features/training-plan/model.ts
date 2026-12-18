import { generateKey } from "@/utils/generateKey"

import type { Day, ExerciseUnit, OfficialTrainingPlanExercise, TrainingPlanExercise } from "@/types/models"

export type EditorMode = "new"|"edit"|"copy"

export interface SetGroup {
    value:number,
    count:number
}

export interface DraftExercise {
    local_id:string,
    library_id:number|null,
    name:string,
    unit:ExerciseUnit,
    is_custom:boolean,
    sets:SetGroup[]
}

export interface PlanDraft {
    key:string|null,
    title:string,
    day:Day|null,
    warm_up_seconds:number|null,
    exercises:DraftExercise[]
}

export const MAX_TITLE_LENGTH:number = 50 // Defines The Maximum Title Length
export const MAX_EXERCISE_NAME_LENGTH:number = 50 // Defines The Maximum Exercise Name Length
export const MAX_EXERCISES:number = 30 // Defines The Maximum Exercises
export const MAX_SETS_PER_EXERCISE:number = 20 // Defines The Maximum Sets Per Exercise
export const DEFAULT_WARM_UP_SECONDS:number = 300 // Defines The Default Warm Up Seconds
export const WARM_UP_NAME:string = "Warm Up" // Stored Name Of The Warm Up

// Value Steps And Ranges Per Unit
export const UNIT_RULES:Record<ExerciseUnit, { min:number, max:number, step:number, default_value:number, default_sets:number }> = {
    reps: { 
        min: 1, 
        max: 500, 
        step: 1, 
        default_value: 10, 
        default_sets: 3 
    },

    seconds: { 
        min: 5, 
        max: 3600, 
        step: 5, 
        default_value: 30, 
        default_sets: 3 
    },

    steps: { 
        min: 100, 
        max: 50000, 
        step: 100, 
        default_value: 1000, 
        default_sets: 1 
    }
}

// Defines The Empty Draft
export const EMPTY_DRAFT:PlanDraft = { 
    key: null, 
    title: "", 
    day: null, 
    warm_up_seconds: null, 
    exercises: [] 
} 

export const createLocalId = ():string => `local_${generateKey(12)}` // Function For Create A Local ID

// Function For Group Sets (From [12, 12, 10] To [{ 12 × 2 }, { 10 × 1 }])
export const groupSets = (periods:number[]):SetGroup[] => {
    return periods.reduce<SetGroup[]>((groups:SetGroup[], value:number) => {
        const last:SetGroup|undefined = groups[groups.length - 1] // Gets The Last Group

        if(last && last.value === value) last.count += 1
        else groups.push({ value, count: 1 })

        return groups // Returns The Groups
    }, [])
}

export const expandSets = (groups:SetGroup[]):number[] => groups.flatMap((group:SetGroup) => Array.from({ length: group.count }, () => group.value)) // Function For Expand The Sets (Groups To Periods)
export const countSets = (groups:SetGroup[]):number => groups.reduce((total:number, group:SetGroup) => total + group.count, 0) // Function For Count The Sets

// Function For Clamp A Value Into The Unit's Range
export const clampValue = (value:number, unit:ExerciseUnit):number => {
    // Gets The Rules
    const rules:{
        min:number,
        max:number,
        step:number,
        default_value:number,
        default_sets:number
    } = UNIT_RULES[unit]

    return Math.min(rules.max, Math.max(rules.min, Number.isFinite(value) ? Math.round(value) : rules.default_value))
}

export const createDefaultSets = (unit:ExerciseUnit):SetGroup[] => [{ value: UNIT_RULES[unit].default_value, count: UNIT_RULES[unit].default_sets }] // Function For Create The Default Sets For A Unit

type PlanRow = {
    [K in "exercise"|"periods"|"unit"|"order"|"is_warm_up"]:TrainingPlanExercise[K]|null
} & {
    id?:number,
    day?:Day|null,
    type:string|null,
    training_plan_key:string,
    is_custom_exercise?:boolean
}

type UnlockedPlanRow = PlanRow & {
    exercise:string,
    periods:number[],
    unit:ExerciseUnit
}

// Function For Check If It Is Unlocked Row
const isUnlockedRow = (row:PlanRow):row is UnlockedPlanRow => {
    return row.exercise !== null && row.periods !== null && row.unit !== null
}

// Function For Build A Draft From Rows
export const draftFromRows = (rows:readonly PlanRow[], mode:EditorMode, library_ids:ReadonlyMap<string, number> = new Map()):PlanDraft => {
    const first:PlanRow|undefined = rows[0] // Gets The First Row
    const ordered:UnlockedPlanRow[] = rows.filter(isUnlockedRow).sort((a:UnlockedPlanRow, b:UnlockedPlanRow) => (a.order ?? 0) - (b.order ?? 0)) // Orders And Filters The Rows
    const warm_up:UnlockedPlanRow|undefined = ordered.find((one_row:UnlockedPlanRow) => one_row.is_warm_up) // Gets The Warm Up

    return {
        key: mode === "edit" ? (first?.training_plan_key ?? null) : null,
        title: first?.type ?? "",
        day: mode === "edit" ? (first?.day ?? null) : null,
        warm_up_seconds: warm_up ? clampValue(warm_up.periods[0] ?? DEFAULT_WARM_UP_SECONDS, "seconds") : null,

        exercises: ordered.filter((one_row:UnlockedPlanRow) => !one_row.is_warm_up).map((one_row:UnlockedPlanRow):DraftExercise => {
            const sets:SetGroup[] = groupSets(one_row.periods.map((value:number) => clampValue(value, one_row.unit))) // Groups The Sets

            return {
                local_id: createLocalId(),
                library_id: one_row.is_custom_exercise ? null : (library_ids.get(one_row.exercise.toLowerCase()) ?? null),
                name: one_row.exercise,
                unit: one_row.unit,
                is_custom: one_row.is_custom_exercise === true,
                sets: sets.length > 0 ? sets : createDefaultSets(one_row.unit)
            }
        })
    }
}

export type ManageTrainingPlanRow = {
    action:"new_training_plan"|"edited_training_plan",
    previous_training_plan_key:string|null,
    training_plan_key:string,
    day:Day|null,
    type:string,
    exercise:string,
    periods:number[],
    unit:ExerciseUnit,
    order:number,
    is_warm_up:boolean,
    is_custom_exercise:boolean
}

// Function For Convert The Draft To The Rows
export const draftToRows = (draft:PlanDraft):ManageTrainingPlanRow[] => {
    const is_edit:boolean = draft.key !== null // Stores The Information If An Existing Plan Is Edited
    const key:string = draft.key ?? generateKey(50) // Gets The Plan Key
    const title:string = draft.title.trim() // Gets The Title

    // Gets The Base
    const base:{
        action:"new_training_plan"|"edited_training_plan",
        previous_training_plan_key:string|null,
        training_plan_key:string,
        day:Day|null,
        type:string
    } = {
        action: is_edit ? "edited_training_plan" as const : "new_training_plan" as const,
        previous_training_plan_key: is_edit ? key : null,
        training_plan_key: key,
        day: draft.day,
        type: title
    }

    const rows:ManageTrainingPlanRow[] = [] // Gets The Rows

    if(draft.warm_up_seconds !== null) {
        rows.push({ 
            ...base, 
            exercise: WARM_UP_NAME, 
            periods: [clampValue(draft.warm_up_seconds, "seconds")], 
            unit: "seconds", 
            order: 1, 
            is_warm_up: true, 
            is_custom_exercise: false 
        })
    }

    draft.exercises.forEach((one_exercise:DraftExercise) => {
        rows.push({
            ...base,
            exercise: one_exercise.name.trim(),
            periods: expandSets(one_exercise.sets.map((group:SetGroup) => ({ value: clampValue(group.value, one_exercise.unit), count: group.count }))),
            unit: one_exercise.unit,
            order: rows.length + 1,
            is_warm_up: false,
            is_custom_exercise: one_exercise.is_custom,
        })
    })

    return rows // Returns The Rows
}

export type DraftIssue =
    | { kind:"missing_title" }
    | { kind:"no_exercises" }
    | { kind:"missing_exercise_name", local_id:string }
    | { kind:"no_sets", local_id:string }

// Function For Validate The Draft
export const validateDraft = (draft:PlanDraft):DraftIssue[] => {
    const issues:DraftIssue[] = [] // Gets The Issues

    if(!draft.title.trim()) issues.push({ kind: "missing_title" }) // Pushes An Issue To The Issues
    if(draft.exercises.length === 0) issues.push({ kind: "no_exercises" }) // Pushes An Issue To The Issues

    draft.exercises.forEach((exercise:DraftExercise) => {
        if(!exercise.name.trim()) issues.push({ kind: "missing_exercise_name", local_id: exercise.local_id }) // Pushes An Issue To The Issues
        if(countSets(exercise.sets) === 0) issues.push({ kind: "no_sets", local_id: exercise.local_id }) // Pushes An Issue To The Issues
    })

    return issues // Returns The Issues
}

export interface PlanSummary<T extends PlanRow = PlanRow> {
    key:string,
    title:string,
    day:Day|null,
    rows:T[],
    exercise_count:number,
    set_count:number
}

// Function For Group The Plans
export function groupPlans<T extends PlanRow>(rows:readonly T[]):PlanSummary<T>[] {
    const by_key:Map<string, T[]> = new Map() // Gets The By Key

    rows.forEach((row:T) => {
        const group:T[] = by_key.get(row.training_plan_key) ?? [] // Gets The Group
        group.push(row)
        by_key.set(row.training_plan_key, group)
    })

    return [...by_key.entries()].map(([key, plan_rows]) => {
        const ordered:T[] = [...plan_rows].sort((a:T, b:T) => (a.order ?? 0) - (b.order ?? 0)) // Gets The Ordered Rows
        const exercises:T[] = ordered.filter((row:T) => row.exercise !== null && !row.is_warm_up) // Gets The Exercises

        return {
            key,
            title: ordered.find((row:T) => row.type)?.type ?? "",
            day: ordered[0]?.day ?? null,
            rows: ordered,
            exercise_count: exercises.length,
            set_count: exercises.reduce((total:number, row:T) => total + (row.periods?.length ?? 0), 0)
        }
    })
}

export const WEEK_DAYS:readonly Day[] = [1, 2, 3, 4, 5, 6, 0] // Defines The Week Days

// Function For Sort The Plans
export const sortPlans = <T extends PlanRow>(plans:PlanSummary<T>[]):PlanSummary<T>[] => {
    const dayRank = (day:Day|null):number => day === null ? 99 : WEEK_DAYS.indexOf(day) // Function For Day Rank
    return [...plans].sort((a, b) => dayRank(a.day) - dayRank(b.day) || a.title.localeCompare(b.title))
}

export type OfficialPlanSort = "default"|"duration"|"difficulty"|"for_subscribers"

const normalizeTag = (value:string):string => value.trim().toLowerCase().replace(/[\s-]+/g, "_") // Function For Normalize The Tag (From "Full Body" / "full-body" To "full_body")

// Function For Get The Official Plan Tags
export const getOfficialPlanTags = (plan:PlanSummary<OfficialTrainingPlanExercise>):Set<string> => {
    const first:OfficialTrainingPlanExercise|undefined = plan.rows[0] // Gets The First Row
    const tags:string[] = [...(first?.target_muscles ?? []), ...(first?.goal ? [first.goal] : [])] // Gets The Tags
    return new Set(tags.map(normalizeTag))
}

// Function For Check If The Official Plan Is In A Category
export const isOfficialPlanInCategory = (plan:PlanSummary<OfficialTrainingPlanExercise>, category:string):boolean => {
    return category === "all" || getOfficialPlanTags(plan).has(category)
}

// Function For Check If The Official Plan Matches A Search Query
export const isOfficialPlanMatchingQuery = (plan:PlanSummary<OfficialTrainingPlanExercise>, query:string):boolean => {
    if(!query) return true

    const first:OfficialTrainingPlanExercise|undefined = plan.rows[0] // Gets The First Row
    const texts:(string|null|undefined)[] = [plan.title, first?.description, first?.requirements, first?.goal, ...(first?.target_muscles ?? []), ...plan.rows.map((row:OfficialTrainingPlanExercise) => row.exercise)] // Gets The Texts

    return texts.some((text:string|null|undefined) => text?.toLowerCase().includes(query))
}

// Function For Sort Official Plans
export const sortOfficialPlans = (plans:readonly PlanSummary<OfficialTrainingPlanExercise>[], sort:OfficialPlanSort):PlanSummary<OfficialTrainingPlanExercise>[] => {
    if(sort === "default") return [...plans]

    // Function For Rank
    const rank = (plan:PlanSummary<OfficialTrainingPlanExercise>):number => {
        const first:OfficialTrainingPlanExercise|undefined = plan.rows[0] // Gets The First Row

        if(sort === "for_subscribers") return first?.is_for_subscribers ? 0 : 1
        return (sort === "duration" ? first?.duration : first?.difficulty) ?? Number.POSITIVE_INFINITY
    }

    return [...plans].sort((a, b) => rank(a) - rank(b))
}

export type { OfficialTrainingPlanExercise }