import i18n from "@/lib/i18n"
import { cancelLocalNotification, requestNotificationPermission, scheduleLocalNotification } from "@/lib/notifications"

// Function For Schedule The Break Alarm
export const scheduleBreakAlarm = async (seconds:number):Promise<string|null> => {
    if(seconds <= 0 || !(await requestNotificationPermission("break-alarm"))) return null

    return await scheduleLocalNotification("break-alarm", { title: i18n.t("Čas prestávky vypršal!"), body: i18n.t("Je čas pokračovať v tréningu. Poďme na to!") }, seconds) // Schedules The Local Notification
}

export const cancelBreakAlarm = (id:string|null):void => cancelLocalNotification(id) // Function For Cancel The Break Alarm