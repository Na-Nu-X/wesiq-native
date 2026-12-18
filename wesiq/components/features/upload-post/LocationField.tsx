import { useEffect, useRef, useState } from "react"
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from "react-native"
import { useTranslation } from "react-i18next"
import { Icon, IconButton, Text, TextField } from "@/components/ui"
import { useRevealFocusedInput } from "@/components/ui/SheetScroll"
import { colors, layout, radii, spacing } from "@/theme"
import { haptics } from "@/lib/haptics"
import { isArrayOf, isRecord } from "@/lib/api/guards"

import type { HostInstance } from "react-native"
import type { RefObject } from "react"

export interface PostLocation {
    name:string,
    latitude:number|null,
    longitude:number|null
}

interface NominatimPlace {
    display_name:string,
    lat:string,
    lon:string
}

// Function For Check If It Is The Nominatim Place
const isNominatimPlace = (value:unknown):value is NominatimPlace => {
    return isRecord(value) && typeof value.display_name === "string" && typeof value.lat === "string" && typeof value.lon === "string"
}

const SEARCH_DELAY_MS:number = 1000 // Defines The Search Delay In MS (Nominatim Allows 1 Request Per Second)
const MIN_QUERY_LENGTH:number = 3 // Defines The Minimum Query Length

interface LocationFieldProps {
    value:PostLocation,
    onChange:(location:PostLocation) => void
}

export default function LocationField({ value, onChange }:LocationFieldProps) {
    const { t, i18n } = useTranslation() // Initializes The Translations

    const [results, setResults] = useState<NominatimPlace[]>([]) // Stores The Search Results
    const [is_searching, setIsSearching] = useState<boolean>(false) // Stores The Information If It Is Searching
    const [has_error, setHasError] = useState<boolean>(false) // Stores The Information If It Has Error
    const debounce_timeout:RefObject<number|null> = useRef<ReturnType<typeof setTimeout>|null>(null) // Stores The Debounce Timeout
    const search_controller:RefObject<AbortController|null> = useRef<AbortController|null>(null) // Stores The Search Controller
    const container_reference = useRef<HostInstance>(null) // Stores The Container Reference
    const revealFocusedInput = useRevealFocusedInput() // Function For Reveal The Focused Input

    const results_count:number = results.length // Gets The Results Count

    // Initializes The Reveal Of The Suggestions (They Appear Below The Input, Often Behind The Keyboard)
    useEffect(() => {
        if(results_count > 0) revealFocusedInput?.(container_reference.current) // Reveals The Focused Input
    }, [results_count, revealFocusedInput])

    // Initializes The Cleanup On Unmount
    useEffect(() => {
        return () => {
            if(debounce_timeout.current) clearTimeout(debounce_timeout.current) // Clears The Debounce Timeout
            search_controller.current?.abort()
        }
    }, [])

    // Function For Search Places
    const searchPlaces = async (query:string):Promise<void> => {
        search_controller.current?.abort()
        const controller:AbortController = new AbortController() // Creates The Controller
        search_controller.current = controller

        setIsSearching(true) // Sets The Information That It Is Searching
        setHasError(false) // Sets The Information That It Hasn't Any Error

        try {
            const url:string = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&addressdetails=0&limit=8&featuretype=settlement` // Gets The URL

            // Gets The Response
            const response:Response = await fetch(url, {
                signal: controller.signal,

                headers: {
                    "Accept-Language": Platform.OS === "web" ? navigator.language : i18n.language,
                    "User-Agent": "Wesiq - Native App (behulpatrik@gmail.com)", // Required By The Nominatim Usage Policy
                }
            })

            const data:unknown = await response.json() // Gets The Data

            if(controller.signal.aborted) return

            if(!response.ok || !isArrayOf(data, isNominatimPlace)) {
                setHasError(true) // Sets The Information That It Has Error
                setResults([]) // Sets The Search Results
                return
            }

            setResults(data.filter((one_place:NominatimPlace, index:number) => data.findIndex((other:NominatimPlace) => other.display_name === one_place.display_name) === index)) // Sets The Search Results
        }

        catch {
            if(!controller.signal.aborted) {
                setHasError(true) // Sets The Information That It Has Error
                setResults([]) // Sets The Search Results
            }
        }

        finally {
            if(!controller.signal.aborted) setIsSearching(false) // Sets The Information That It Isn't Searching
        }
    }

    // Function For Handle Typing
    const handleTyping = (text:string):void => {
        onChange({ 
            name: text, 
            latitude: null, 
            longitude: null 
        })

        if(debounce_timeout.current) clearTimeout(debounce_timeout.current) // Clears The Debounce Timeout

        if(text.trim().length < MIN_QUERY_LENGTH) {
            search_controller.current?.abort()
            setResults([]) // Sets The Search Results
            setIsSearching(false) // Sets The Information That It Isn't Searching
            return
        }

        debounce_timeout.current = setTimeout(() => searchPlaces(text.trim()), SEARCH_DELAY_MS) // Sets The Debounce Timeout
    }

    // Function For Select A Place
    const selectPlace = (place:NominatimPlace):void => {
        const latitude:number = Number(place.lat) // Gets The Latitude
        const longitude:number = Number(place.lon) // Gets The Longitude

        haptics.selection()

        onChange({ 
            name: place.display_name, 
            latitude: Number.isFinite(latitude) ? latitude : null, 
            longitude: Number.isFinite(longitude) ? longitude : null 
        })

        setResults([]) // Sets The Search Results
    }

    // Function For Clear The Location
    const clear = ():void => {
        if(debounce_timeout.current) clearTimeout(debounce_timeout.current) // Clears The Debounce Timeout
        search_controller.current?.abort()
        setResults([]) // Sets The Search Results
        setIsSearching(false) // Sets The Information That It Isn't Searching

        onChange({ 
            name: "", 
            latitude: null, 
            longitude: null 
        })
    }

    const has_coordinates:boolean = value.latitude !== null && value.longitude !== null // Checks If The Place Has Coordinates

    return (
        <View ref = {container_reference} style = {styles.container}>
            <TextField
                label = {t("Miesto")}
                icon = "location-dot"
                placeholder = {t("Pridať miesto")}
                value = {value.name}
                onChangeText = {handleTyping}
                maxLength = {255}
                autoCorrect = {false}
                returnKeyType = "search"
                helper = {has_coordinates ? t("Miesto je zobrazené na mape") : undefined}
                error = {has_error ? t("Pri načítaní polohy došlo k chybe.") : null}

                trailing = {
                    is_searching ? (
                        <ActivityIndicator size = "small" color = {colors.spinner} />
                    ) : value.name.length > 0 ? (
                        <IconButton
                            icon = "xmark"
                            accessibility_label = {t("Odstrániť miesto")}
                            onPress = {clear}
                            size = {28}
                            icon_color = "text_muted"
                        />
                    ) : undefined
                }
            />

            {results.length > 0 && (
                <View style = {styles.results} accessibilityRole = "list">
                    {results.map((one_place:NominatimPlace, index:number) => (
                        <Pressable
                            key = {`${one_place.lat}_${one_place.lon}_${one_place.display_name}`}
                            onPress = {() => selectPlace(one_place)}
                            accessibilityRole = "button"
                            accessibilityLabel = {one_place.display_name}
                            style = {({ pressed }) => [styles.result, index > 0 ? styles.result_border : null, pressed ? styles.result_pressed : null]}
                        >
                            <Icon
                                name = "location-dot"
                                size = {13}
                                color = "text_muted"
                            />

                            <Text
                                variant = "callout"
                                numberOfLines = {2}
                                style = {styles.result_text}
                            >
                                {one_place.display_name}
                            </Text>
                        </Pressable>
                    ))}

                    <Text
                        variant = "caption"
                        color = "text_muted"
                        style = {styles.attribution}
                    >
                        © OpenStreetMap
                    </Text>
                </View>
            )}
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        gap: spacing.sm,
    },

    results: {
        overflow: "hidden",
        backgroundColor: colors.surface_raised,
        borderWidth: layout.hairline,
        borderColor: colors.border,
        borderRadius: radii.md,
    },

    result: {
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
    },

    result_border: {
        borderTopWidth: layout.hairline,
        borderTopColor: colors.divider,
    },

    result_pressed: {
        backgroundColor: colors.surface_pressed,
    },

    result_text: {
        flex: 1,
    },

    attribution: {
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs + 2,
        textAlign: "right",
    },
})