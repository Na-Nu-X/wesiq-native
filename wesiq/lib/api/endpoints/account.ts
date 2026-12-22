import { apiRequest } from "@/lib/api/client"
import { toFormDataFile } from "@/lib/api/upload"

import type { UploadableFile } from "@/lib/api/upload"
import type { ApiEnvelope, ApiResult } from "@/types/api"
import type { SubscriptionInfo } from "@/types/models"

export interface AccountChanges {
    first_name:string,
    last_name:string,
    bio:string,
    bio_links:string[],
    email_address:string,
    phone_number:string,
    private_account:boolean,
    data_saving_mode:boolean,
    new_profile_picture:UploadableFile|null,
    delete_profile_picture:boolean
}

const booleanToString = (value:boolean):string => value ? "True" : "False" // Function For Convert Boolean To String

// Function For Save The Account Changes
export const saveAccount = async (changes:AccountChanges):Promise<ApiResult<ApiEnvelope>> => {
    const form_data:FormData = new FormData() // Gets The Form Data

    form_data.append("delete_account", booleanToString(false)) // Appends The Delete Account To The Form Data
    form_data.append("delete_profile_picture", booleanToString(changes.delete_profile_picture)) // Appends The Delete Profile Picture To The Form Data
    form_data.append("data_saving_mode", booleanToString(changes.data_saving_mode)) // Appends The Data Saving Mode To The Form Data
    form_data.append("private_account", booleanToString(changes.private_account)) // Appends The Private Account To The Form Data
    form_data.append("bio", changes.bio) // Appends The Bio To The Form Data
    form_data.append("bio_links", JSON.stringify(changes.bio_links)) // Appends The Bio Links To The Form Data
    form_data.append("first_name", changes.first_name) // Appends The First Name To The Form Data
    form_data.append("last_name", changes.last_name) // Appends The Last Name To The Form Data
    form_data.append("email_address", changes.email_address) // Appends The E-mail Address To The Form Data
    form_data.append("phone_number", changes.phone_number) // Appends The Phone Number To The Form Data

    if(changes.new_profile_picture) form_data.append("selected_profile_picture", await toFormDataFile(changes.new_profile_picture) as Blob) // Appends The Selected Profile Picture To The Form Data

    // Sends The Request To The Edit Account API
    return apiRequest(
        "edit-account/", 

        { 
            method: "POST", 
            form_data 
        }
    ) 
}

// Function For Request For Account Deletion
export const requestAccountDeletion = ():Promise<ApiResult<ApiEnvelope>> => {
    const form_data:FormData = new FormData() // Gets The Form Data
    form_data.append("delete_account", booleanToString(true)) // Appends The Delete Account To The Form Data

    // Sends The Request To The Edit Account API
    return apiRequest(
        "edit-account/", 

        { 
            method: "POST", 
            form_data 
        }
    ) 
}

// Function For Sync The Google Play / App Store Subscription Right After A Purchase Or Restore (The Server Asks RevenueCat)
export const syncSubscription = ():Promise<ApiResult<ApiEnvelope & { subscription:SubscriptionInfo|null }>> => {
    // Sends The Request To The Sync Subscription API
    return apiRequest(
        "sync-subscription/", 
        
        { 
            method: "POST", 
            timeout_ms: 30000 
        }
    )
}