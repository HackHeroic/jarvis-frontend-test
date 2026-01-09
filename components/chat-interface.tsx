"use client"

import { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Send, Bot, User } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { useAuth } from "@/contexts/AuthContext"
import { CitationDetailDialog } from "@/components/citation-detail-dialog"

interface Citation {
  chunk_id: string
  source_id: string
  text: string
  score?: number
  index?: number
  source_name?: string
  source_type?: string
}

interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp: Date
  citations?: Citation[]
}

interface ChatInterfaceProps {
  onScheduleRequest?: (query: string) => void
  activeSourceIds?: string[]
}

export function ChatInterface({ onScheduleRequest, activeSourceIds = [] }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      role: "assistant",
      content: "Hello! I'm Jarvis, your intelligent student planner. I can help you schedule tasks, answer questions about your sources, and adapt your plan when things change. What would you like to do?",
      timestamp: new Date(),
    },
  ])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null)
  const [citationDialogOpen, setCitationDialogOpen] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const { toast } = useToast()
  const { user, logout } = useAuth()

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSend = async () => {
    if (!input.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input,
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInput("")
    setIsLoading(true)

    // Check if this is a scheduling request
    const lowerInput = input.toLowerCase()
    const isScheduleRequest =
      lowerInput.includes("schedule") ||
      lowerInput.includes("plan") ||
      lowerInput.includes("create task") ||
      lowerInput.includes("add task")

    try {
      if (isScheduleRequest && onScheduleRequest) {
        onScheduleRequest(input)
      }

      // Get auth token
      const authToken = typeof window !== "undefined" ? localStorage.getItem("authToken") : null
      
      if (!authToken) {
        throw new Error("Authentication required. Please log in again.")
      }

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          message: input,
          history: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          source_ids: activeSourceIds.length > 0 ? activeSourceIds : [],
        }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        // Handle 401 - authentication required
        if (response.status === 401) {
          // Clear invalid token and update auth state
          logout()
          throw new Error("Session expired. Please log in again.")
        }
        throw new Error(errorData.error || `Chat request failed with status ${response.status}`)
      }

      const data = await response.json()
      
      // Handle citations if present
      let responseContent = data.response || "I'm processing your request. Please wait a moment."
      
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: responseContent,
        timestamp: new Date(),
        citations: data.citations || [],
      }

      setMessages((prev) => [...prev, assistantMessage])
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Failed to get response. Please try again."
      
      // If it's an auth error, show a more specific message
      if (errorMsg.includes("Session expired") || errorMsg.includes("Authentication required")) {
        toast({
          title: "Authentication Required",
          description: errorMsg,
          variant: "destructive",
        })
        // Optionally redirect to login after a delay
        setTimeout(() => {
          window.location.href = "/"
        }, 2000)
      } else {
        toast({
          title: "Error",
          description: errorMsg,
          variant: "destructive",
        })
      }
      
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: errorMsg.includes("Session expired") || errorMsg.includes("Authentication required")
          ? errorMsg
          : "I apologize, but I encountered an error. Please try again.",
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="flex flex-col h-full">
      <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex gap-3 ${
              message.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            {message.role === "assistant" && (
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <Bot className="w-4 h-4 text-primary-foreground" />
              </div>
            )}
            <div
              className={`max-w-[80%] rounded-lg p-3 ${
                message.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted"
              }`}
            >
              {message.role === "assistant" ? (
                <div className="space-y-2">
                  <div className="text-sm prose prose-sm dark:prose-invert max-w-none prose-headings:mt-0 prose-headings:mb-2 prose-p:my-1 prose-p:leading-relaxed">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
                        ul: ({ children }) => <ul className="list-disc list-inside mb-2 space-y-1 ml-2">{children}</ul>,
                        ol: ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-1 ml-2">{children}</ol>,
                        li: ({ children }) => <li className="ml-2">{children}</li>,
                        h1: ({ children }) => <h1 className="text-lg font-bold mb-2 mt-3 first:mt-0">{children}</h1>,
                        h2: ({ children }) => <h2 className="text-base font-semibold mb-2 mt-3 first:mt-0">{children}</h2>,
                        h3: ({ children }) => <h3 className="text-sm font-semibold mb-1 mt-2 first:mt-0">{children}</h3>,
                        strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                        em: ({ children }) => <em className="italic">{children}</em>,
                        code: ({ children, className }) => {
                          const isInline = !className
                          return isInline ? (
                            <code className="bg-muted-foreground/20 px-1 py-0.5 rounded text-xs font-mono">{children}</code>
                          ) : (
                            <code className="block bg-muted-foreground/20 p-2 rounded text-xs font-mono overflow-x-auto my-2">{children}</code>
                          )
                        },
                        blockquote: ({ children }) => <blockquote className="border-l-4 border-primary pl-3 italic my-2 opacity-80">{children}</blockquote>,
                        table: ({ children }) => <div className="overflow-x-auto my-2"><table className="min-w-full border-collapse">{children}</table></div>,
                        th: ({ children }) => <th className="border border-border px-2 py-1 text-left font-semibold bg-muted/50">{children}</th>,
                        td: ({ children }) => <td className="border border-border px-2 py-1">{children}</td>,
                        hr: () => <hr className="my-3 border-border" />,
                      }}
                    >
                      {message.content}
                    </ReactMarkdown>
                  </div>
                  {message.citations && message.citations.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3 pt-2 border-t border-border/50">
                      <span className="text-xs text-muted-foreground">Sources:</span>
                      {message.citations.map((citation) => (
                        <button
                          key={citation.chunk_id}
                          onClick={() => {
                            setSelectedCitation(citation)
                            setCitationDialogOpen(true)
                          }}
                          className="text-xs px-2 py-1 rounded-md bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 transition-colors cursor-pointer"
                          title={`Click to view excerpt from ${citation.source_name || "source"}`}
                        >
                          [{citation.index}]
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm whitespace-pre-wrap">{message.content}</p>
              )}
            </div>
            {message.role === "user" && (
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-secondary flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
            )}
          </div>
        ))}
        {isLoading && (
          <div className="flex gap-3 justify-start">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
              <Bot className="w-4 h-4 text-primary-foreground" />
            </div>
            <div className="bg-muted rounded-lg p-3">
              <p className="text-sm text-muted-foreground">Thinking...</p>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </CardContent>
      <div className="border-t p-4">
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
            placeholder="Ask Jarvis anything..."
            disabled={isLoading}
          />
          <Button onClick={handleSend} disabled={isLoading || !input.trim()}>
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
      
      {/* Citation Detail Dialog */}
      <CitationDetailDialog
        open={citationDialogOpen}
        onOpenChange={setCitationDialogOpen}
        citation={selectedCitation}
      />
    </Card>
  )
}


