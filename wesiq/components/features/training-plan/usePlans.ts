import { useEffect, useMemo } from "react"
import { useApiQuery } from "@/hooks/useApiQuery"
import { onAppEvent } from "@/lib/events"
import { getOfficialTrainingPlans, getTrainingPlans } from "@/lib/api/endpoints/trainingPlans"
import { groupPlans, sortPlans } from "./model"

import type { PlanSummary } from "./model"
import type { Day, OfficialTrainingPlanExercise, TrainingPlanExercise } from "@/types/models"
import type { ApiEnvelope } from "@/types/api"
import type { UseApiQueryResult } from "@/hooks/useApiQuery"

// Function For Use My Plans
export function useMyPlans(is_enabled:boolean = true) {
    // Gets The Query
    const query:UseApiQueryResult<ApiEnvelope & {
        training_plans:TrainingPlanExercise[]
    }> = useApiQuery("my_training_plans", (signal:AbortSignal) => getTrainingPlans(signal), { is_enabled }) 

    const { refetch } = query // Gets The Refetch

    useEffect(() => onAppEvent("training_plans_changed", () => { refetch() }), [refetch]) // Initializes The Reload When Plans Change

    const plans:PlanSummary<TrainingPlanExercise>[] = useMemo(() => sortPlans(groupPlans(query.state.data?.training_plans ?? [])), [query.state.data]) // Gets The Plans

    return { 
        ...query, 
        plans 
    }
}

// Function For Use Official Training Plans
export function useOfficialPlans() {
    // Gets The Query
    const query: UseApiQueryResult<ApiEnvelope & {
        official_training_plans: OfficialTrainingPlanExercise[];
    }> = useApiQuery("official_training_plans", (signal:AbortSignal) => getOfficialTrainingPlans(signal)) 

    const plans:PlanSummary<OfficialTrainingPlanExercise>[] = useMemo(() => groupPlans(query.state.data?.official_training_plans ?? []), [query.state.data]) // Gets The Plans

    return { 
        ...query, 
        plans 
    }
}

// Function For Get The Taken Days
export const getTakenDays = (plans:readonly PlanSummary[], except_key:string|null = null):Map<Day, string> => {
    const taken:Map<Day, string> = new Map() // Gets The Taken

    plans.forEach((one_plan:PlanSummary) => {
        if(one_plan.day !== null && one_plan.key !== except_key && !taken.has(one_plan.day)) taken.set(one_plan.day, one_plan.title)
    })

    return taken
}