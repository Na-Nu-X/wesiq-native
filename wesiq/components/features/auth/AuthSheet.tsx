import { useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { router } from "expo-router"
import * as Clipboard from "expo-clipboard"
import { AsYouType, isValidPhoneNumber, parsePhoneNumberFromString } from "libphonenumber-js"
import { useTranslation } from "react-i18next"
import { Button, Card, Chip, Icon, Sheet, Text, TextField } from "@/components/ui"
import { colors, fonts, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { setStoredString } from "@/lib/storage"
import { login, register, requestPasswordResetCode, toServerLanguage } from "@/lib/api/endpoints/auth"
import { generateKey } from "@/utils/generateKey"
import { useLoggedInUser } from "@/contexts/LoggedInUserContext"
import { openLegalPage } from "@/lib/legal"
import { SocialAuthButtons } from "./SocialAuthButtons"

import type { ComponentRef, RefObject } from "react"
import type { TextInput, TextInputInstance } from "react-native"
import type { LoggedInUser } from "@/types/models"
import type { ApiEnvelope, ApiResult } from "@/types/api"
import type { LoginResponse } from "@/lib/api/endpoints/auth"

export type AuthForm = "login_form"|"registration_form"

interface AuthSheetProps {
    active_form:AuthForm|null, // Null = Closed
    onActiveFormChange:(form:AuthForm|null) => void,
    onUserLogin?:(user:LoggedInUser) => void
}

type InputRef = ComponentRef<typeof TextInput>

const MIN_PASSWORD_LENGTH:number = 8 // Defines The Minimum Password Length
const EMAIL_PATTERN:RegExp = /^[^\s@]+@[^\s@]+\.[^\s@]+$/ // Defines The E-mail Pattern

// Defines The Phone Languages
const PHONE_LANGUAGES:[string, string][] = [
    ["+421", "sk"], 
    ["+420", "cs"], 
    ["+44", "en"], 
    ["+1", "en"], 
    ["+34", "es"], 
    ["+33", "fr"], 
    ["+380", "uk"], 
    ["+7", "ru"], 
    ["+55", "pt-br"], 
    ["+86", "zh-hans"]
]

// Function For Get The Flag Emoji Of A Country Code
const getFlagEmoji = (country_code:string):string => {
    return country_code.toUpperCase().replace(/./g, (letter:string) => String.fromCodePoint(127397 + letter.charCodeAt(0)))
}

interface RegistrationErrors {
    username?:string,
    email_address?:string,
    phone_number?:string,
    password?:string,
    password_check?:string,
    age_confirmation?:string
}

export default function AuthSheet({ 
    active_form, 
    onActiveFormChange, 
    onUserLogin 
}:AuthSheetProps) {
    const { t, i18n } = useTranslation() // Initializes The Translations
    const { refreshLoggedInUser } = useLoggedInUser() // Gets The Function For Refresh The Logged In User

    const [shown_form, setShownForm] = useState<AuthForm>(active_form ?? "login_form") // Stores The Shown Form
    if(active_form !== null && active_form !== shown_form) setShownForm(active_form)

    const [is_submitting, setIsSubmitting] = useState<boolean>(false) // Stores The Information If A Request Is Submitting
    const [form_error, setFormError] = useState<string|null>(null) // Stores The Error Of The Whole Form

    const [identifier, setIdentifier] = useState<string>("") // Stores The Identifier (Username Or E-mail)
    const [password, setPassword] = useState<string>("") // Stores The Password
    const [is_sending_password_reset_code, setIsSendingPasswordResetCode] = useState<boolean>(false) // Stores The Information If The Password Reset Code Is Being Sent
    const password_input:RefObject<TextInputInstance|null> = useRef<InputRef>(null) // Stores The Password Input Reference

    const [first_name, setFirstName] = useState<string>("") // Stores The First Name
    const [last_name, setLastName] = useState<string>("") // Stores The Last Name
    const [username, setUsername] = useState<string>("") // Stores The Username
    const [email_address, setEmailAddress] = useState<string>("") // Stores The E-mail Address
    const [phone_number, setPhoneNumber] = useState<string>("") // Stores The Phone Number
    const [new_password, setNewPassword] = useState<string>("") // Stores The New Password
    const [password_check, setPasswordCheck] = useState<string>("") // Stores The Password Check
    const [generated_password, setGeneratedPassword] = useState<string|null>(null) // Stores The Generated Password
    const [is_age_confirmed, setIsAgeConfirmed] = useState<boolean>(false) // Stores The Confirmation That The User Is At Least 13 Years Old
    const [registration_errors, setRegistrationErrors] = useState<RegistrationErrors>({}) // Stores The Registration Errors
    const [registered_email, setRegisteredEmail] = useState<string|null>(null) // Stores The Registered E-mail

    const is_login:boolean = shown_form === "login_form" // Stores The Information If The Login Form Is Shown

    // Function For Switch Between Login And Registration
    const switchForm = (form:AuthForm):void => {
        setFormError(null) // Sets The Form Error
        onActiveFormChange(form)
    }

    // Function For Close The Sheet
    const close = ():void => {
        if(is_submitting) return

        setFormError(null) // Sets The Form Error
        onActiveFormChange(null)
    }

    // Function For Handle Log In
    const handleLogin = async ():Promise<void> => {
        if(!identifier.trim() || !password) {
            setFormError(t("Vyplnte všetky potrebné údaje pre prihlásenie.")) // Sets The Form Error
            return
        }

        setIsSubmitting(true) // Sets The Information That The Request Is Submitting
        setFormError(null) // Sets The Form Error

        const login_response:ApiResult<LoginResponse> = await login(identifier.trim(), password) // Sends The Request To The Login API

        if(!login_response.ok) {
            setIsSubmitting(false) // Sets The Information That The Request Isn't Submitting
            haptics.error()
            setFormError(login_response.error.message) // Sets The Form Error
            return
        }

        const logged_in_user:LoggedInUser|null = await refreshLoggedInUser() // Loads The Logged In User
        setIsSubmitting(false) // Sets The Information That The Request Isn't Submitting

        if(!logged_in_user) {
            setFormError(t("Pri prihlasovaní došlo k chybe.")) // Sets The Form Error
            return
        }

        haptics.success()
        onUserLogin?.(logged_in_user)
        setPassword("") // Sets The Password
        onActiveFormChange(null)
    }

    // Function For Handle Google / Apple Login
    const handleSocialLogin = async ():Promise<void> => {
        setIsSubmitting(true) // Sets The Information That The Request Is Submitting
        setFormError(null) // Sets The Form Error

        const logged_in_user:LoggedInUser|null = await refreshLoggedInUser() // Loads The Logged In User
        setIsSubmitting(false) // Sets The Information That The Request Isn't Submitting

        if(!logged_in_user) {
            haptics.error()
            setFormError(t("Pri prihlasovaní došlo k chybe.")) // Sets The Form Error
            return
        }

        haptics.success()
        onUserLogin?.(logged_in_user)
        onActiveFormChange(null)
    }

    // Function For Handle The Forgot Password
    const handleForgotPassword = async ():Promise<void> => {
        if(!identifier.trim()) {
            setFormError(t("Zadajte používateľské meno alebo e-mail.")) // Sets The Form Error
            return
        }

        setIsSendingPasswordResetCode(true) // Sets The Information That The Password Reset Code Is Being Sent
        setFormError(null) // Sets The Form Error

        const response = await requestPasswordResetCode(identifier.trim()) // Sends The Request
        setIsSendingPasswordResetCode(false) // Sets The Sending Reset Code State

        if(!response.ok) {
            setFormError(response.error.message) // Sets The Form Error
            return
        }

        await setStoredString("identifier", identifier.trim()) // Stores The Identifier To The Storage
        await setStoredString("password_reset_start_time", JSON.stringify(Date.now())) // Stores The Password Reset Start Time To The Storage

        onActiveFormChange(null)
        router.push("/password-reset") // Redirects To The Password Reset Page
    }

    const phone_country:string|undefined = parsePhoneNumberFromString(phone_number)?.country // Gets The Phone Country

    // Function For Validate The Registration Form
    const validateRegistration = ():RegistrationErrors => {
        const errors:RegistrationErrors = {} // Gets The Errors

        if(!username.trim()) errors.username = t("Zadajte používateľské meno.")
        if(!EMAIL_PATTERN.test(email_address.trim())) errors.email_address = t("Zadajte platný e-mail.")
        if(phone_number.trim() && !isValidPhoneNumber(phone_number)) errors.phone_number = t("Telefónne číslo nie je platné.")
        if(new_password.length < MIN_PASSWORD_LENGTH) errors.password = t("Heslo musí mať aspoň {{count}} znakov.", { count: MIN_PASSWORD_LENGTH })
        if(password_check !== new_password) errors.password_check = t("Heslá sa nezhodujú")
        if(!is_age_confirmed) errors.age_confirmation = t("Pre registráciu musíte potvrdiť, že máte aspoň 13 rokov.")

        return errors
    }

    // Function For Handle Registration
    const handleRegistration = async ():Promise<void> => {
        const errors:RegistrationErrors = validateRegistration() // Validates The Form

        setRegistrationErrors(errors) // Sets The Registration Errors
        setFormError(null) // Sets The Form Error

        if(Object.keys(errors).length > 0) {
            haptics.error()
            return
        }

        const phone_language:string|undefined = PHONE_LANGUAGES.find(([prefix]) => phone_number.startsWith(prefix))?.[1] // Gets The Phone Language

        setIsSubmitting(true) // Sets The Information That The Request Is Submitting

        // Sends The Request To The Register API
        const register_response:ApiResult<ApiEnvelope> = await register({
            first_name: first_name.trim(),
            last_name: last_name.trim(),
            username: username.trim(),
            email_address: email_address.trim(),
            phone_number: phone_number.trim(),
            password: new_password,
            password_check,
            language: phone_language ?? toServerLanguage(i18n.language),
            age_confirmation: is_age_confirmed
        })

        setIsSubmitting(false) // Sets The Information That The Request Isn't Submitting

        if(!register_response.ok) {
            haptics.error()
            setFormError(register_response.error.message) // Sets The Form Error
            return
        }

        haptics.success()
        setRegisteredEmail(email_address.trim()) // Sets The Registered E-mail
        setIdentifier(username.trim()) // Sets The Identifier
        setNewPassword("") // Sets The New Password
        setPasswordCheck("") // Sets The Password Check
        setIsAgeConfirmed(false) // Sets The Confirmation That The User Is At Least 13 Years Old
        setGeneratedPassword(null) // Sets The Generated Password
    }

    // Function For Generate A Strong Password
    const generatePassword = ():void => {
        const generated_password:string = generateKey(16) // Generates The Password

        setNewPassword(generated_password) // Sets The New Password
        setPasswordCheck(generated_password) // Sets The Password Check
        setGeneratedPassword(generated_password) // Sets The Generated Password
        setRegistrationErrors((previous:RegistrationErrors) => ({ ...previous, password: undefined, password_check: undefined })) // Sets The Registration Errors
        haptics.selection()
    }

    // Function For Go To Login
    const goToLogin = ():void => {
        setRegisteredEmail(null) // Sets The Registered E-mail
        switchForm("login_form") // Switches To The Login Form
    }

    const title:string = registered_email && !is_login ? t("Potvrďte svoj e-mail") : is_login ? t("Vitajte späť") : t("Vytvoriť účet") // Gets The Title
    const subtitle:string|undefined = registered_email && !is_login ? undefined : is_login ? t("Prihláste sa do svojho účtu Wesiq") : t("Pridajte sa ku komunite Wesiq") // Gets The Subtitle

    return (
        <Sheet
            visible = {active_form !== null}
            onClose = {close}
            title = {title}
            subtitle = {subtitle}
            is_dismissable = {!is_submitting}
            footer = {renderFooter()}
        >
            {!!form_error && (
                <Card
                    variant = "outlined"
                    padding = "md"
                    style = {styles.error_card}
                >
                    <View style = {styles.row}>
                        <Icon
                            name = "circle-exclamation"
                            size = {14}
                            color = "danger"
                        />

                        <Text
                            variant = "callout"
                            color = "danger"
                            style = {styles.flex}
                            accessibilityLiveRegion = "assertive"
                        >
                            {form_error}
                        </Text>
                    </View>
                </Card>
            )}

            {is_login ? renderLogin() : registered_email ? renderRegistrationConfirmation() : renderRegistration()}
        </Sheet>
    )

    // Function For Render The Login Form
    function renderLogin() {
        return (
            <>
                <TextField
                    label = {t("Používateľské meno alebo e-mail")}
                    placeholder = {t("Vaše používateľské meno alebo e-mail")}
                    icon = "user"
                    value = {identifier}
                    onChangeText = {setIdentifier}
                    autoCapitalize = "none"
                    autoCorrect = {false}
                    autoComplete = "username"
                    textContentType = "username"
                    keyboardType = "email-address"
                    returnKeyType = "next"
                    onSubmitEditing = {() => password_input.current?.focus()}
                    maxLength = {254}
                />

                <View style = {styles.password_block}>
                    <TextField
                        ref = {password_input}
                        label = {t("Heslo")}
                        placeholder = {t("Vaše heslo")}
                        icon = "lock"
                        value = {password}
                        onChangeText = {setPassword}
                        is_password
                        autoCapitalize = "none"
                        autoComplete = "current-password"
                        textContentType = "password"
                        returnKeyType = "go"
                        onSubmitEditing = {handleLogin}
                        maxLength = {128}
                    />

                    <Pressable
                        onPress = {handleForgotPassword}
                        disabled = {is_sending_password_reset_code}
                        accessibilityRole = "button"
                        accessibilityHint = {t("Pošle kód na obnovenie hesla na váš e-mail")}
                        hitSlop = {8}
                        style = {styles.link}
                    >
                        <Text variant = "label" color = "primary_text">{is_sending_password_reset_code ? t("Odosiela sa...") : t("Zabudli ste heslo?")}</Text>
                    </Pressable>
                </View>
            </>
        )
    }

    // Function For Render The Registration Form
    function renderRegistration() {
        return (
            <>
                <View style = {styles.name_row}>
                    <TextField
                        label = {t("Meno")}
                        placeholder = {t("Vaše meno")}
                        value = {first_name}
                        onChangeText = {setFirstName}
                        autoComplete = "given-name"
                        textContentType = "givenName"
                        maxLength = {50}
                        container_style = {styles.flex}
                    />

                    <TextField
                        label = {t("Priezvisko")}
                        placeholder = {t("Vaše priezvisko")}
                        value = {last_name}
                        onChangeText = {setLastName}
                        autoComplete = "family-name"
                        textContentType = "familyName"
                        maxLength = {50}
                        container_style = {styles.flex}
                    />
                </View>

                <TextField
                    label = {t("Používateľské meno")}
                    placeholder = {t("napr. jan_novak")}
                    icon = "at"
                    value = {username}
                    onChangeText = {(text:string) => setUsername(text.replace(/\s/g, ""))}
                    autoCapitalize = "none"
                    autoCorrect = {false}
                    autoComplete = "username-new"
                    textContentType = "username"
                    maxLength = {30}
                    error = {registration_errors.username}
                />

                <TextField
                    label = {t("E-mail")}
                    placeholder = {t("vas@priklad.sk")}
                    icon = "envelope"
                    value = {email_address}
                    onChangeText = {setEmailAddress}
                    autoCapitalize = "none"
                    autoCorrect = {false}
                    autoComplete = "email"
                    textContentType = "emailAddress"
                    keyboardType = "email-address"
                    maxLength = {254}
                    error = {registration_errors.email_address}
                    helper = {t("Pošleme vám odkaz na potvrdenie účtu.")}
                />

                <TextField
                    label = {`${t("Telefónne číslo")} (${t("nepovinné")})`}
                    icon = "phone"
                    placeholder = "+421 900 123 456"
                    value = {phone_number}
                    onChangeText = {(text:string) => setPhoneNumber(new AsYouType().input(text))}
                    autoComplete = "tel"
                    textContentType = "telephoneNumber"
                    keyboardType = "phone-pad"
                    maxLength = {20}
                    error = {registration_errors.phone_number}
                    helper = {phone_country ? `${getFlagEmoji(phone_country)} ${phone_country}` : undefined}
                />

                <TextField
                    label = {t("Heslo")}
                    placeholder = {t("Aspoň {{count}} znakov", { count: MIN_PASSWORD_LENGTH })}
                    icon = "lock"
                    value = {new_password}

                    onChangeText = {(text:string) => {
                        setNewPassword(text) // Sets The New Password
                        setGeneratedPassword(null) // Sets The Generated Password
                    }}

                    is_password
                    autoCapitalize = "none"
                    autoComplete = "new-password"
                    textContentType = "newPassword"
                    passwordRules = {`minlength: ${MIN_PASSWORD_LENGTH};`}
                    maxLength = {128}
                    error = {registration_errors.password}
                    helper = {new_password.length > 0 && new_password.length < MIN_PASSWORD_LENGTH ? t("Heslo musí mať aspoň {{count}} znakov.", { count: MIN_PASSWORD_LENGTH }) : undefined}
                />

                <TextField
                    label = {t("Zopakujte heslo")}
                    placeholder = {t("Zadajte heslo znova")}
                    icon = "lock"
                    value = {password_check}
                    onChangeText = {setPasswordCheck}
                    is_password
                    autoCapitalize = "none"
                    autoComplete = "new-password"
                    textContentType = "newPassword"
                    maxLength = {128}
                    error = {registration_errors.password_check}
                    helper = {password_check.length > 0 && password_check === new_password ? t("Heslá sa zhodujú") : undefined}
                />

                {generated_password ? (
                    <Card variant = "highlighted" padding = "md">
                        <View style = {styles.row}>
                            <View style = {styles.flex}>
                                <Text variant = "caption" color = "text_secondary">{t("Vygenerované heslo - uložte si ho")}</Text>

                                <Text
                                    variant = "body_strong"
                                    selectable
                                    style = {styles.mono}
                                >
                                    {generated_password}
                                </Text>
                            </View>

                            <Chip
                                label = {t("Kopírovať")}
                                icon = "copy"
                                onPress = {() => Clipboard.setStringAsync(generated_password).then(() => haptics.success())}
                            />
                        </View>
                    </Card>
                ) : (
                    <Chip
                        label = {t("Vygenerovať silné heslo")}
                        icon = "wand-magic-sparkles"
                        onPress = {generatePassword}
                        style = {styles.align_start}
                    />
                )}

                {renderAgeConfirmation()}
            </>
        )
    }

    // Function For Render The Age Confirmation
    function renderAgeConfirmation() {
        const label:string = t("Potvrdzujem, že mám aspoň 13 rokov.") // Gets The Label

        // Function For Toggle
        const toggle = ():void => {
            haptics.selection()
            setIsAgeConfirmed(!is_age_confirmed) // Sets The Confirmation That The User Is At Least 13 Years Old
            setRegistrationErrors((previous:RegistrationErrors) => ({ ...previous, age_confirmation: undefined })) // Sets The Registration Errors
        }

        return (
            <View style = {styles.age_confirmation}>
                <Pressable
                    onPress = {toggle}
                    disabled = {is_submitting}
                    accessibilityRole = "checkbox"
                    accessibilityLabel = {label}
                    accessibilityState = {{ checked: is_age_confirmed, disabled: is_submitting }}
                    hitSlop = {6}
                    style = {styles.row}
                >
                    <Icon
                        name = {is_age_confirmed ? "square-check" : "square"}
                        is_solid = {is_age_confirmed}
                        size = {20}
                        color = {registration_errors.age_confirmation ? "danger" : is_age_confirmed ? "primary" : "text_muted"}
                    />

                    <Text
                        variant = "callout"
                        color = "text_secondary"
                        style = {styles.flex}
                    >
                        {label}
                    </Text>
                </Pressable>

                {!!registration_errors.age_confirmation && (
                    <View style = {styles.row}>
                        <Icon
                            name = "circle-exclamation"
                            size = {12}
                            color = "danger"
                        />

                        <Text
                            variant = "caption"
                            color = "danger"
                            style = {styles.flex}
                        >
                            {registration_errors.age_confirmation}
                        </Text>
                    </View>
                )}
            </View>
        )
    }

    // Function For Render The Registration Confirmation
    function renderRegistrationConfirmation() {
        return (
            <View style = {styles.registered}>
                <View style = {styles.registered_icon}>
                    <Icon
                        name = "envelope-circle-check"
                        size = {30}
                        color = "success"
                    />
                </View>

                <Text
                    variant = "callout"
                    color = "text_secondary"
                    align = "center"
                >
                    {t("Poslali sme odkaz na potvrdenie na adresu")}
                </Text>

                <Text variant = "body_strong" align = "center">{registered_email}</Text>
                
                <Text
                    variant = "caption"
                    color = "text_muted"
                    align = "center"
                >
                    {t("Odkaz je platný 24 hodín. Skontrolujte aj priečinok so spamom.")}
                </Text>
            </View>
        )
    }

    // Function For Render The Privacy Policy Notice
    function renderPrivacyPolicyNotice() {
        const notice:string = is_login ? t("Prihlásením súhlasíte so <link>zásadami ochrany osobných údajov</link>.") : t("Vytvorením účtu súhlasíte so <link>zásadami ochrany osobných údajov</link>.") // Gets The Notice
        const [before = "", link = "", after = ""] = notice.split(/<link>|<\/link>/) // Splits The Sentence Around The Link

        return (
            <Text
                variant = "caption"
                color = "text_muted"
                align = "center"
            >
                {before}

                <Text
                    variant = "caption"
                    color = "primary_text"
                    accessibilityRole = "link"
                    onPress = {() => openLegalPage("privacy")}
                    style = {styles.legal_link}
                >
                    {link}
                </Text>

                {after}
            </Text>
        )
    }

    // Function For Render The Footer
    function renderFooter() {
        if(!is_login && registered_email) {
            return (
                <Button
                    label = {t("Prejsť na prihlásenie")}
                    onPress = {goToLogin}
                    is_full_width
                />
            )
        }

        return (
            <>
                <Button
                    label = {is_login ? t("Prihlásiť sa") : t("Vytvoriť účet")}
                    onPress = {is_login ? handleLogin : handleRegistration}
                    is_loading = {is_submitting}
                    is_full_width
                />

                {is_login && (<SocialAuthButtons onLoginSuccess = {handleSocialLogin} />)}
                    
                {renderPrivacyPolicyNotice()}

                <View style = {styles.switch_row}>
                    <Text variant = "callout" color = "text_secondary">{is_login ? t("Ešte nemáte účet?") : t("Už máte účet?")}</Text>

                    <Pressable
                        onPress = {() => switchForm(is_login ? "registration_form" : "login_form")}
                        disabled = {is_submitting}
                        accessibilityRole = "button"
                        hitSlop = {8}
                    >
                        <Text variant = "body_strong" color = "primary_text">{is_login ? t("Vytvoriť účet") : t("Prihlásiť sa")}</Text>
                    </Pressable>
                </View>
            </>
        )
    }
}

const styles = StyleSheet.create({
    legal_link: {
        textDecorationLine: "underline",
    },

    flex: {
        flex: 1,
    },

    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },

    error_card: {
        borderColor: colors.danger,
        backgroundColor: colors.danger_soft,
    },

    password_block: {
        gap: spacing.sm,
    },

    link: {
        alignSelf: "flex-end",
        paddingVertical: spacing.xs,
    },

    name_row: {
        flexDirection: "row",
        gap: spacing.sm,
    },

    mono: {
        fontFamily: fonts.mono,
        letterSpacing: 0.5,
    },

    align_start: {
        alignSelf: "flex-start",
    },

    age_confirmation: {
        gap: spacing.xs,
        marginTop: spacing.xs,
    },

    registered: {
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.xxl,
    },

    registered_icon: {
        width: 72,
        height: 72,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: spacing.sm,
        backgroundColor: colors.success_soft,
        borderRadius: radii.pill,
    },

    switch_row: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap: spacing.xs + 2,
        paddingTop: spacing.xs,
    },
})