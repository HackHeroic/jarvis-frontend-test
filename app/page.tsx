"use client"

import { useState } from "react"
import { useAuth } from "@/contexts/AuthContext"
import { Button } from "@/components/ui/button"
import { SourceUploadPanel } from "@/components/source-upload-panel"
import { ChatInterface } from "@/components/chat-interface"
import { CalendarView } from "@/components/calendar-view"
import { TaskDetailsDialog } from "@/components/task-details-dialog"
import { SchedulingPreview } from "@/components/scheduling-preview"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { LogOut, Settings } from "lucide-react"
import Login from "@/components/login"
import { useToast } from "@/hooks/use-toast"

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
    actual_duration_hours?: number
  }
}

export default function Home() {
  const { isAuthenticated, user, loading, logout } = useAuth()
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([])
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null)
  const [isTaskDetailsOpen, setIsTaskDetailsOpen] = useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [previewTasks, setPreviewTasks] = useState<any[]>([])
  const [previewReasoning, setPreviewReasoning] = useState("")
  const [previewQuery, setPreviewQuery] = useState("")
  const [activeSourceIds, setActiveSourceIds] = useState<string[]>([])
  const { toast } = useToast()

  const handleScheduleRequest = async (query: string) => {
    try {
      // First, get preview of tasks
      const previewResponse = await fetch("/api/schedule/preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query }),
      })

      if (!previewResponse.ok) throw new Error("Preview request failed")

      const previewData = await previewResponse.json()
      if (previewData.tasks && previewData.tasks.length > 0) {
        setPreviewTasks(previewData.tasks)
        setPreviewReasoning(previewData.reasoning || "")
        setPreviewQuery(query)
        setIsPreviewOpen(true)
      } else {
        toast({
          title: "No Tasks Found",
          description: "Could not extract tasks from your request.",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Failed to preview schedule:", error)
      toast({
        title: "Error",
        description: "Failed to preview schedule. Please try again.",
        variant: "destructive",
      })
    }
  }

  const handleConfirmSchedule = async (tasks: any[]) => {
    try {
      const response = await fetch("/api/schedule", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: previewQuery, tasks }),
      })

      if (!response.ok) throw new Error("Schedule request failed")

      const data = await response.json()
      if (data.events) {
        setCalendarEvents((prev) => [...prev, ...data.events])
        toast({
          title: "Schedule Created",
          description: `Successfully scheduled ${data.events.length} task(s).`,
        })
      }
    } catch (error) {
      console.error("Failed to schedule:", error)
      throw error
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-lg">Loading...</div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Login />
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-2xl font-bold">Jarvis</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              {user?.email}
            </span>
            <Button variant="ghost" size="icon">
              <Settings className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={logout}>
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[calc(100vh-120px)]">
          <div className="lg:col-span-1 space-y-6 overflow-y-auto">
            <SourceUploadPanel onActiveSourcesChange={setActiveSourceIds} />
          </div>
          <div className="lg:col-span-2 space-y-6 flex flex-col">
            <Tabs defaultValue="chat" className="flex-1 flex flex-col">
              <TabsList>
                <TabsTrigger value="chat">Chat</TabsTrigger>
                <TabsTrigger value="calendar">Calendar</TabsTrigger>
              </TabsList>
              <TabsContent value="chat" className="flex-1 mt-4">
                <ChatInterface 
                  onScheduleRequest={handleScheduleRequest}
                  activeSourceIds={activeSourceIds}
                />
              </TabsContent>
              <TabsContent value="calendar" className="flex-1 mt-4">
                <CalendarView
                  events={calendarEvents}
                  onEventClick={(event) => {
                    setSelectedEvent(event)
                    setIsTaskDetailsOpen(true)
                  }}
                  onDateClick={(date) => {
                    console.log("Date clicked:", date)
                  }}
                  onEventDrop={(event, newStart) => {
                    setCalendarEvents((prev) =>
                      prev.map((e) =>
                        e.id === event.id
                          ? { ...e, start: newStart.toISOString() }
                          : e
                      )
                    )
                  }}
                />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </main>

      {/* Task Details Dialog */}
      <TaskDetailsDialog
        open={isTaskDetailsOpen}
        onOpenChange={setIsTaskDetailsOpen}
        event={selectedEvent}
      />

      {/* Scheduling Preview Dialog */}
      <SchedulingPreview
        open={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
        tasks={previewTasks}
        reasoning={previewReasoning}
        query={previewQuery}
        onConfirm={handleConfirmSchedule}
        onCancel={() => setIsPreviewOpen(false)}
      />
    </div>
  )
}

