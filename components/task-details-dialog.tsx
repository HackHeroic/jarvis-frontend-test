"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Clock, AlertCircle, CheckCircle2, Circle } from "lucide-react"

interface TaskDetailsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  event: {
    id: string
    title: string
    start: string
    end?: string
    allDay?: boolean
    color?: string
    extendedProps?: {
      description?: string
      priority?: string
      estimated_duration_hours?: number
      subtasks?: Array<{ title: string; completed?: boolean }>
      reasoning?: string
      actual_duration_hours?: number
    }
  } | null
}

export function TaskDetailsDialog({
  open,
  onOpenChange,
  event,
}: TaskDetailsDialogProps) {
  if (!event) return null

  const priority = event.extendedProps?.priority || "medium"
  const duration = event.extendedProps?.estimated_duration_hours || 0
  const actualDuration = event.extendedProps?.actual_duration_hours
  const subtasks = event.extendedProps?.subtasks || []
  const reasoning = event.extendedProps?.reasoning || ""

  const getPriorityColor = (priority: string) => {
    switch (priority.toLowerCase()) {
      case "high":
        return "bg-red-100 text-red-800 border-red-300"
      case "medium":
        return "bg-yellow-100 text-yellow-800 border-yellow-300"
      case "low":
        return "bg-blue-100 text-blue-800 border-blue-300"
      default:
        return "bg-gray-100 text-gray-800 border-gray-300"
    }
  }

  const formatDuration = (hours: number) => {
    if (hours < 1) {
      return `${Math.round(hours * 60)} minutes`
    }
    if (hours === 1) {
      return "1 hour"
    }
    if (hours < 24) {
      return `${hours} hours`
    }
    const days = Math.floor(hours / 24)
    const remainingHours = hours % 24
    if (remainingHours === 0) {
      return `${days} day${days > 1 ? "s" : ""}`
    }
    return `${days} day${days > 1 ? "s" : ""} ${remainingHours} hour${remainingHours > 1 ? "s" : ""}`
  }

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleString("en-US", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {event.title}
            <Badge
              variant="outline"
              className={getPriorityColor(priority)}
            >
              {priority.toUpperCase()}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {formatDateTime(event.start)}
            {event.end && ` - ${formatDateTime(event.end)}`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          {/* Duration Information */}
          <div className="flex items-center gap-4 p-3 bg-muted rounded-lg">
            <Clock className="w-5 h-5 text-muted-foreground" />
            <div className="flex-1">
              <div className="text-sm font-medium">Estimated Duration</div>
              <div className="text-lg font-semibold">
                {formatDuration(duration)}
              </div>
            </div>
            {actualDuration !== undefined && (
              <div className="flex-1 border-l pl-4">
                <div className="text-sm font-medium">Actual Duration</div>
                <div className="text-lg font-semibold">
                  {formatDuration(actualDuration)}
                </div>
              </div>
            )}
          </div>

          {/* Description */}
          {event.extendedProps?.description && (
            <div>
              <h4 className="text-sm font-semibold mb-2">Description</h4>
              <p className="text-sm text-muted-foreground">
                {event.extendedProps.description}
              </p>
            </div>
          )}

          {/* AI Reasoning */}
          {reasoning && (
            <div>
              <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Scheduling Reasoning
              </h4>
              <p className="text-sm text-muted-foreground bg-blue-50 p-3 rounded-lg border border-blue-200">
                {reasoning}
              </p>
            </div>
          )}

          {/* Subtasks */}
          {subtasks.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold mb-2">Subtasks</h4>
              <div className="space-y-2">
                {subtasks.map((subtask, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-2 p-2 bg-muted rounded"
                  >
                    {subtask.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                    ) : (
                      <Circle className="w-4 h-4 text-muted-foreground" />
                    )}
                    <span
                      className={`text-sm ${
                        subtask.completed
                          ? "line-through text-muted-foreground"
                          : ""
                      }`}
                    >
                      {subtask.title}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}



