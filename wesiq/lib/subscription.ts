import type { LoggedInUser, SubscriptionInfo, SubscriptionPlan } from "@/types/models"

// Function For Get The Active Subscription Plan
export const getActiveSubscriptionPlan = (user:Pick<LoggedInUser, "subscription">|null|undefined):SubscriptionPlan => {
    const subscription:SubscriptionInfo|null|undefined = user?.subscription // Gets The Subscription
    if(!subscription || !subscription.is_active) return "free"

    return subscription.plan ?? "free"
}