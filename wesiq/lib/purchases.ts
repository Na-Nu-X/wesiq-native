import { Platform } from "react-native"
import Purchases from "react-native-purchases"

import type { CustomerInfo, PurchasesError, PurchasesOfferings, PurchasesPackage } from "react-native-purchases"

export type PaidPlan = "basic"|"premium"

export const ENTITLEMENT_IDS:Record<PaidPlan, string> = { basic: "basic_access", premium: "premium_access" } // Defines The Entitlement IDs

export const are_purchases_supported:boolean = Platform.OS === "ios" || Platform.OS === "android" // Checks If The Purchases Are Supported

export type PurchaseResult =
    | { status:"purchased" }
    | { status:"cancelled" }
    | { status:"error" }

// Function For Get The Plan Packages
export const getPlanPackages = async ():Promise<Partial<Record<PaidPlan, PurchasesPackage>>> => {
    if(!are_purchases_supported) return {}

    try {
        if(!(await Purchases.isConfigured())) return {}

        const offerings:PurchasesOfferings = await Purchases.getOfferings() // Gets The Offerings
        const packages:PurchasesPackage[] = offerings.current?.availablePackages ?? [] // Gets The Packages

        const result:Partial<Record<PaidPlan, PurchasesPackage>> = {} // Gets The Result
        const basic:PurchasesPackage|undefined = packages.find((one_package:PurchasesPackage) => one_package.identifier === "basic") // Gets The Basic
        const premium:PurchasesPackage|undefined = packages.find((one_package:PurchasesPackage) => one_package.identifier === "premium") // Gets The Premium

        if(basic) result.basic = basic
        if(premium) result.premium = premium

        return result
    }

    catch {
        return {}
    }
}

const hasEntitlement = (customer_info:CustomerInfo):boolean => Object.values(ENTITLEMENT_IDS).some((entitlement_id:string) => customer_info.entitlements.active[entitlement_id] !== undefined) // Function For Check If It Has Entitlement

type ProductChangeInfo = Parameters<typeof Purchases.purchasePackage>[2]

// Function For Get The Product Change Info
const getProductChangeInfo = async (store_package:PurchasesPackage, plan:PaidPlan):Promise<ProductChangeInfo> => {
    if(Platform.OS !== "android") return null

    const customer_info:CustomerInfo = await Purchases.getCustomerInfo() // Gets The Customer Info

    const current_plan:PaidPlan|undefined = (["premium", "basic"] as const).find((one_plan:PaidPlan) => customer_info.entitlements.active[ENTITLEMENT_IDS[one_plan]]?.store === "PLAY_STORE") // Gets The Current Plan

    if(!current_plan) return null

    const old_product_id:string = customer_info.entitlements.active[ENTITLEMENT_IDS[current_plan]]?.productIdentifier ?? "" // Gets The Old Product ID

    const getSubscriptionId = (product_id:string):string => product_id.split(":")[0] ?? product_id // Function For Get The Subscription ID

    if(!old_product_id || getSubscriptionId(old_product_id) === getSubscriptionId(store_package.product.identifier)) return null

    return {
        oldProductIdentifier: getSubscriptionId(old_product_id),
        replacementMode: current_plan === "basic" && plan === "premium" ? Purchases.STORE_REPLACEMENT_MODE.CHARGE_PRORATED_PRICE : Purchases.STORE_REPLACEMENT_MODE.DEFERRED
    }
}

// Function For Purchase The Package
export const purchasePackage = async (store_package:PurchasesPackage, plan:PaidPlan, user_id:number):Promise<PurchaseResult> => {
    try {
        if(!(await isIdentifiedAs(user_id))) return { status: "error" } // An Anonymous Purchase Would Never Reach The Wesiq Account

        const product_change_info:ProductChangeInfo = await getProductChangeInfo(store_package, plan) // Gets The Product Change Info
        const { customerInfo } = await Purchases.purchasePackage(store_package, null, product_change_info) // Opens The Store Sheet

        return hasEntitlement(customerInfo) ? { status: "purchased" } : { status: "error" }
    }

    catch(error) {
        return (error as PurchasesError).userCancelled ? { status: "cancelled" } : { status: "error" }
    }
}

// Function For Restore The Earlier Purchases
export const restorePurchases = async (user_id:number):Promise<boolean|null> => {
    try {
        if(!(await isIdentifiedAs(user_id))) return null
        return hasEntitlement(await Purchases.restorePurchases())
    }

    catch {
        return null
    }
}

export const getAppUserId = (user_id:number):string => String(user_id) // Function For Get The App User ID (RevenueCat User ID Of A Wesiq User)

// Function For Sync The Purchases User
export const syncPurchasesUser = async (api_key:string, user_id:number|null):Promise<void> => {
    if(!are_purchases_supported) return

    const is_real_key:boolean = /^(appl|goog)_/.test(api_key) // Cheks If It Is A Real Key

    try {
        if(user_id === null) {
            if(await Purchases.isConfigured() && !(await Purchases.isAnonymous())) await Purchases.logOut()
            return
        }

        const app_user_id:string = getAppUserId(user_id) // Gets The App User ID

        if(!(await Purchases.isConfigured())) {
            if(!is_real_key) return

            Purchases.configure({ 
                apiKey: api_key, 
                appUserID: app_user_id 
            })
        }

        else if((await Purchases.getAppUserID()) !== app_user_id) await Purchases.logIn(app_user_id)
    }

    catch { }
}

// Function For Check That RevenueCat's Customer Is Exactly The Logged In User
const isIdentifiedAs = async (user_id:number):Promise<boolean> => {
    if(!(await Purchases.isConfigured()) || await Purchases.isAnonymous()) return false
    return (await Purchases.getAppUserID()) === getAppUserId(user_id)
}