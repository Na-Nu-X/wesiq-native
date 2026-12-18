// Translated Slugs Of The Django "password_reset_url" Route
const PASSWORD_RESET_SLUGS:ReadonlySet<string> = new Set<string>([
    "obnova-hesla", // sk, cs
    "password-reset", // en
    "recuperacion-de-contrasena", // es
    "recuperation-de-mot-de-passe", // fr
    "vidnovlennya-parolya", // uk
    "vosstanovleniye-parolya", // ru
    "recuperacao-de-senha", // pt-br
    "passwortwiederherstellung" // de
])

// Function For Redirect A System Path To The Matching App Route
export function redirectSystemPath({ path }:{ path:string, initial:boolean }):string {
    try {
        const url:URL = new URL(path, "https://wesiq.com") // Accepts Both Full URLs And Bare Paths
        const segments:string[] = url.pathname.split("/").filter(Boolean) // For Example ["en", "password-reset"]
        const slug:string|undefined = segments[segments.length - 1] // Gets The Slug

        if(slug !== undefined && segments.length <= 2 && PASSWORD_RESET_SLUGS.has(slug)) {
            const code:string|null = url.searchParams.get("password-reset-code") ?? url.searchParams.get("code") // Gets The Code
            return code ? `/password-reset?code=${encodeURIComponent(code)}` : "/password-reset"
        }
    } 
    
    catch {
        
    }

    return path
}