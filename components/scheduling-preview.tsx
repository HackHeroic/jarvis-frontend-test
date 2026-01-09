"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Clock, AlertCircle, Edit2, Check, X } from "lucide-react"
import { useToast } from "@/hooks/use-toast"

interface Task {
  title: string
  description: string
  estimated_duration_hours: number
  priority: "high" | "medium" | "low"
  subtasks?: Array<{ title: string; completed?: boolean }>
}

interface SchedulingPreviewProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tasks: Task[]
  reasoning: string
  query: string
  onConfirm: (tasks: Task[]) => void
  onCancel: () => void
}

export function SchedulingPreview({
  open,
  onOpenChange,
  tasks: initialTasks,
  reasoning,
  query,
  onConfirm,
  onCancel,
}: SchedulingPreviewProps) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const { toast } = useToast()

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
      return `${Math.round(hours * 60)} min`
    }
    if (hours === 1) {
      return "1 hour"
    }
    return `${hours} hours`
  }

  const handleEdit = (index: number) => {
    setEditingIndex(index)
  }

  const handleSave = (index: number, updatedTask: Task) => {
    const newTasks = [...tasks]
    newTasks[index] = updatedTask
    setTasks(newTasks)
    setEditingIndex(null)
  }

  const handleCancel = () => {
    setEditingIndex(null)
    setTasks(initialTasks)
  }

  const handleConfirm = async () => {
    setIsLoading(true)
    try {
      await onConfirm(tasks)
      onOpenChange(false)
      toast({
        title: "Schedule Created",
        description: "Your tasks have been scheduled successfully.",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create schedule. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review Tasks Before Scheduling</DialogTitle>
          <DialogDescription>
            Review and edit the extracted tasks. Click confirm to schedule them.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* AI Reasoning */}
          {reasoning && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  AI Analysis
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{reasoning}</p>
              </CardContent>
            </Card>
          )}

          {/* Tasks List */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">
              Tasks ({tasks.length})
            </h3>
            {tasks.map((task, index) => (
              <Card key={index}>
                <CardContent className="p-4">
                  {editingIndex === index ? (
                    <TaskEditForm
                      task={task}
                      onSave={(updated) => handleSave(index, updated)}
                      onCancel={handleCancel}
                    />
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-semibold">{task.title}</h4>
                            <Badge
                              variant="outline"
                              className={getPriorityColor(task.priority)}
                            >
                              {task.priority.toUpperCase()}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {task.description}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(index)}
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {formatDuration(task.estimated_duration_hours)}
                        </div>
                        {task.subtasks && task.subtasks.length > 0 && (
                          <div>
                            {task.subtasks.length} subtask
                            {task.subtasks.length > 1 ? "s" : ""}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={isLoading}>
            <X className="w-4 h-4 mr-2" />
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={isLoading}>
            <Check className="w-4 h-4 mr-2" />
            {isLoading ? "Scheduling..." : "Confirm & Schedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function TaskEditForm({
  task,
  onSave,
  onCancel,
}: {
  task: Task
  onSave: (task: Task) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [duration, setDuration] = useState(
    task.estimated_duration_hours.toString()
  )
  const [priority, setPriority] = useState<Task["priority"]>(task.priority)

  const handleSave = () => {
    onSave({
      title,
      description,
      estimated_duration_hours: parseFloat(duration) || 1,
      priority,
      subtasks: task.subtasks,
    })
  }

  return (
    <div className="space-y-3">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Task title"
      />
      <Textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Task description"
        rows={3}
      />
      <div className="flex gap-2">
        <Input
          type="number"
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
          placeholder="Duration (hours)"
          className="w-32"
          min="0.1"
          step="0.1"
        />
        <select
          value={priority}
          onChange={(e) =>
            setPriority(e.target.value as Task["priority"])
          }
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
        >
          <option value="low">Low Priority</option>
          <option value="medium">Medium Priority</option>
          <option value="high">High Priority</option>
        </select>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={handleSave}>
          <Check className="w-4 h-4 mr-2" />
          Save
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          <X className="w-4 h-4 mr-2" />
          Cancel
        </Button>
      </div>
    </div>
  )
}



