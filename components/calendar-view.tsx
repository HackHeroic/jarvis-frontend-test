"use client"

import { useState, useEffect } from "react"
import FullCalendar from "@fullcalendar/react"
import dayGridPlugin from "@fullcalendar/daygrid"
import timeGridPlugin from "@fullcalendar/timegrid"
import interactionPlugin from "@fullcalendar/interaction"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

interface CalendarEvent {
  id: string
  title: string
  start: string
  end?: string
  allDay?: boolean
  color?: string
  extendedProps?: {
    description?: string
    source?: string
    priority?: string
    estimated_duration_hours?: number
    subtasks?: Array<{ title: string; completed?: boolean }>
    reasoning?: string
  }
}

interface CalendarViewProps {
  events?: CalendarEvent[]
  onEventClick?: (event: CalendarEvent) => void
  onDateClick?: (date: Date) => void
  onEventDrop?: (event: CalendarEvent, newStart: Date) => void
}

export function CalendarView({
  events = [],
  onEventClick,
  onDateClick,
  onEventDrop,
}: CalendarViewProps) {
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(events)

  useEffect(() => {
    setCalendarEvents(events)
  }, [events])

  const handleEventClick = (info: any) => {
    const event: CalendarEvent = {
      id: info.event.id,
      title: info.event.title,
      start: info.event.start.toISOString(),
      end: info.event.end?.toISOString(),
      allDay: info.event.allDay,
      color: info.event.backgroundColor,
      extendedProps: info.event.extendedProps,
    }
    onEventClick?.(event)
  }

  const handleDateClick = (info: any) => {
    onDateClick?.(info.date)
  }

  const handleEventDrop = (info: any) => {
    const event: CalendarEvent = {
      id: info.event.id,
      title: info.event.title,
      start: info.event.start.toISOString(),
      end: info.event.end?.toISOString(),
      allDay: info.event.allDay,
      color: info.event.backgroundColor,
      extendedProps: info.event.extendedProps,
    }
    onEventDrop?.(event, info.event.start)
  }

  const formatDuration = (hours: number | undefined) => {
    if (!hours) return ""
    if (hours < 1) {
      return `${Math.round(hours * 60)}m`
    }
    if (hours === 1) {
      return "1h"
    }
    return `${hours}h`
  }

  const getPriorityColor = (priority: string | undefined) => {
    switch (priority?.toLowerCase()) {
      case "high":
        return "#ef4444"
      case "medium":
        return "#f59e0b"
      case "low":
        return "#3b82f6"
      default:
        return "#3b82f6"
    }
  }

  // Enhance events with priority colors and duration in title
  const enhancedEvents = calendarEvents.map((event) => {
    const priority = event.extendedProps?.priority || "medium"
    const duration = event.extendedProps?.estimated_duration_hours
    const color = getPriorityColor(priority)
    const durationText = duration ? ` [${formatDuration(duration)}]` : ""
    
    return {
      ...event,
      color: event.color || color,
      title: `${event.title}${durationText}`,
      extendedProps: {
        ...event.extendedProps,
        priority,
        displayDuration: formatDuration(duration),
      },
    }
  })

  return (
    <Card className="w-full h-full">
      <CardHeader>
        <CardTitle>Schedule</CardTitle>
      </CardHeader>
      <CardContent>
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,timeGridDay",
          }}
          events={enhancedEvents}
          eventClick={handleEventClick}
          dateClick={handleDateClick}
          editable={true}
          droppable={true}
          eventDrop={handleEventDrop}
          eventResize={handleEventDrop}
          height="auto"
          eventDisplay="block"
          dayMaxEvents={3}
          moreLinkClick="popover"
        />
      </CardContent>
    </Card>
  )
}

