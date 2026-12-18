import { LogBox } from "react-native"
import DraggableFlatList from "react-native-draggable-flatlist"
import { haptics } from "@/lib/haptics"
import { useActivityScrollLock } from "./ActivityScroll"

import type { RenderItemParams } from "react-native-draggable-flatlist"
import type { StyleProp, ViewStyle } from "react-native"
import type { ReactElement } from "react"
import type { CustomTask } from "@/types/models"

LogBox.ignoreLogs(["VirtualizedLists should never be nested"])

export interface TaskListProps {
    tasks:CustomTask[],
    renderTask:(params:{ item:CustomTask, index:number, drag?:() => void, is_dragging:boolean }) => ReactElement,
    onReorder:(ordered:CustomTask[]) => void,
    style?:StyleProp<ViewStyle>
}

export default function TaskList({ 
    tasks, 
    renderTask, 
    onReorder, 
    style 
}:TaskListProps) {
    const setScrollLocked = useActivityScrollLock() // Sets The Scroll Locked (The Page Must Not Scroll Under The Finger While Dragging)

    const order_key:string = tasks.map((task:CustomTask) => task.id).join(",") // Gets The Order Key

    return (
        <DraggableFlatList
            key = {order_key}
            data = {tasks}
            containerStyle = {style}
            keyExtractor = {(task:CustomTask) => String(task.id)}
            renderItem = {({ item, drag, isActive, getIndex }:RenderItemParams<CustomTask>) => renderTask({ item, index: getIndex() ?? 0, drag, is_dragging: isActive })}
            scrollEnabled = {false}
            activationDistance = {8}
            initialNumToRender = {tasks.length}

            onDragBegin = {() => {
                setScrollLocked(true) // Sets The Scroll Locked
                haptics.selection()
            }}

            onDragEnd = {({ data, from, to }) => {
                setScrollLocked(false) // Sets The Scroll Locked
                if(from !== to) onReorder(data)
            }}
        />
    )
}