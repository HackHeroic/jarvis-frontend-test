"use client"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FileText, Image as ImageIcon, Link as LinkIcon, X, Loader2, Check } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { useAuth } from "@/contexts/AuthContext"
import { Checkbox } from "@/components/ui/checkbox"

interface Source {
  id: string
  type: "pdf" | "image" | "text" | "url"
  name: string
  content?: string
  url?: string
  status?: "uploading" | "processing" | "completed" | "failed"
  vectorDbStored?: boolean
}

interface UploadingFile {
  name: string
  type: string
  sourceId?: string
  status: "uploading" | "processing" | "completed" | "failed"
  error?: string
}

interface SourceUploadPanelProps {
  onSourceAdded?: (source: Source) => void
  onActiveSourcesChange?: (sourceIds: string[]) => void
}

export function SourceUploadPanel({ onSourceAdded, onActiveSourcesChange }: SourceUploadPanelProps) {
  const [sources, setSources] = useState<Source[]>([])
  const [checkedSources, setCheckedSources] = useState<Set<string>>(new Set()) // Track which sources are checked
  const [textContent, setTextContent] = useState("")
  const [urlInput, setUrlInput] = useState("")
  const [uploadingFiles, setUploadingFiles] = useState<Map<string, UploadingFile>>(new Map())
  const [crawlingUrl, setCrawlingUrl] = useState<string | null>(null)
  const [pollingIntervals, setPollingIntervals] = useState<Map<string, NodeJS.Timeout>>(new Map())
  const [pollingTimeouts, setPollingTimeouts] = useState<Map<string, NodeJS.Timeout>>(new Map())
  const [loadingSources, setLoadingSources] = useState(true)
  const [replaceDialogOpen, setReplaceDialogOpen] = useState(false)
  const [pendingReplaceFile, setPendingReplaceFile] = useState<{ file: File; type: "pdf" | "image"; existingSourceId?: string; existingUploadId?: string } | null>(null)
  const completedSourcesRef = useRef<Set<string>>(new Set()) // Track sources we've already processed
  const { toast } = useToast()
  const { user } = useAuth()

  // Fetch sources from backend on mount
  useEffect(() => {
    const fetchSources = async () => {
      try {
        const authToken = typeof window !== "undefined" ? localStorage.getItem("authToken") : null
        if (!authToken) {
          setLoadingSources(false)
          return
        }

        const response = await fetch("/api/sources", {
          method: "GET",
          headers: {
            "Authorization": `Bearer ${authToken}`,
          }
        })

        if (response.ok) {
          const data = await response.json()
          // Convert backend format to frontend format
          const formattedSources: Source[] = data.map((s: any) => ({
            id: s.id,
            type: s.type as "pdf" | "image" | "text" | "url",
            name: s.name,
            status: s.status || "completed",
            vectorDbStored: s.vectorDbStored,
          }))
          setSources(formattedSources)
          // By default, check all completed sources that are stored in vector DB
          const completedSourceIds = formattedSources
            .filter(s => s.status === "completed" && s.vectorDbStored)
            .map(s => s.id)
          setCheckedSources(new Set(completedSourceIds))
          // Notify parent of active sources
          if (onActiveSourcesChange) {
            onActiveSourcesChange(completedSourceIds)
          }
        } else {
          console.error("Failed to fetch sources:", response.status)
        }
      } catch (error) {
        console.error("Error fetching sources:", error)
      } finally {
        setLoadingSources(false)
      }
    }

    fetchSources()
  }, [])

  // Cleanup polling intervals and timeouts on unmount
  useEffect(() => {
    return () => {
      pollingIntervals.forEach((interval) => clearInterval(interval))
      pollingTimeouts.forEach((timeout) => clearTimeout(timeout))
    }
  }, [pollingIntervals, pollingTimeouts])

  // Poll status for a source
  const pollSourceStatus = async (sourceId: string, uploadId: string) => {
    try {
      const authToken = typeof window !== "undefined" ? localStorage.getItem("authToken") : null
      
      if (!authToken) {
        console.error(`[Poll] No auth token for source ${sourceId}`)
        throw new Error("Authentication required")
      }

      console.log(`[Poll] Checking status for source ${sourceId}`)
      const pollStartTime = Date.now()

      const response = await fetch(`/api/sources/${sourceId}/status`, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${authToken}`,
        }
      })

      const pollTime = Date.now() - pollStartTime
      console.log(`[Poll] Status response for ${sourceId}: ${response.status} (took ${pollTime}ms)`)

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`[Poll] Status check failed for ${sourceId}:`, response.status, errorText)
        throw new Error(`Status check failed: ${response.status} - ${errorText}`)
      }

      const statusData = await response.json()
      
      console.log(`[Poll] Source ${sourceId} status:`, statusData.status, "vectorDbStored:", statusData.vectorDbStored, "name:", statusData.name)
      
      // Validate status data
      if (!statusData || typeof statusData.status !== 'string') {
        console.error(`[Poll] Invalid status data for ${sourceId}:`, statusData)
        throw new Error("Invalid status data received")
      }
      
      // Update uploading file status - always update to reflect current state
      setUploadingFiles((prev) => {
        const updated = new Map(prev)
        const fileInfo = updated.get(uploadId)
        if (fileInfo) {
          const newStatus = statusData.status || fileInfo.status || "processing"
          console.log(`[Poll] Updating ${uploadId} from ${fileInfo.status} to ${newStatus}`)
          updated.set(uploadId, {
            ...fileInfo,
            status: newStatus,
            sourceId: sourceId,
          })
        }
        return updated
      })

      // If completed, add to sources and stop polling
      if (statusData.status === "completed") {
        // Check if we've already processed this completion using ref (synchronous check)
        if (completedSourcesRef.current.has(sourceId)) {
          console.log(`[Poll] Source ${sourceId} already processed, skipping duplicate completion`)
          return
        }

        // Mark as completed IMMEDIATELY to prevent duplicate processing
        completedSourcesRef.current.add(sourceId)

        // Clear polling interval FIRST to prevent multiple calls
        const interval = pollingIntervals.get(uploadId)
        if (interval) {
          clearInterval(interval)
          setPollingIntervals((prev) => {
            const updated = new Map(prev)
            updated.delete(uploadId)
            return updated
          })
          console.log(`[Poll] Cleared polling interval for ${sourceId}`)
        }

        // Clear polling timeout
        const timeout = pollingTimeouts.get(uploadId)
        if (timeout) {
          clearTimeout(timeout)
          setPollingTimeouts((prev) => {
            const updated = new Map(prev)
            updated.delete(uploadId)
            return updated
          })
        }

        // Remove from uploading state IMMEDIATELY to prevent duplicate processing
        setUploadingFiles((prev) => {
          if (!prev.has(uploadId)) {
            console.log(`[Poll] Upload ${uploadId} already removed, skipping`)
            return prev
          }
          const updated = new Map(prev)
          updated.delete(uploadId)
          return updated
        })

        const newSource: Source = {
          id: sourceId,
          type: statusData.type as "pdf" | "image" | "text" | "url",
          name: statusData.name,
          status: "completed",
          vectorDbStored: statusData.vectorDbStored,
        }

        // Prevent duplicates - check if source already exists
        setSources((prev) => {
          const exists = prev.some(s => s.id === sourceId)
          if (exists) {
            // Update existing source instead of adding duplicate
            return prev.map(s => s.id === sourceId ? newSource : s)
          }
          return [...prev, newSource]
        })
        onSourceAdded?.(newSource)

        // Automatically check the source when it's ready (if vectorDbStored is true)
        if (statusData.vectorDbStored) {
          setCheckedSources((prev) => {
            const updated = new Set(prev)
            updated.add(sourceId)
            // Notify parent of active sources
            if (onActiveSourcesChange) {
              onActiveSourcesChange(Array.from(updated))
            }
            return updated
          })
        }
      } else if (statusData.status === "failed") {
        // Handle failure
        console.error(`[Poll] Source ${sourceId} processing failed`)
        setUploadingFiles((prev) => {
          const updated = new Map(prev)
          const fileInfo = updated.get(uploadId)
          if (fileInfo) {
            updated.set(uploadId, {
              ...fileInfo,
              status: "failed",
              error: "Processing failed. Please try again.",
            })
          }
          return updated
        })

        // Clear polling interval and timeout
        const interval = pollingIntervals.get(uploadId)
        if (interval) {
          clearInterval(interval)
          setPollingIntervals((prev) => {
            const updated = new Map(prev)
            updated.delete(uploadId)
            return updated
          })
        }
        const timeout = pollingTimeouts.get(uploadId)
        if (timeout) {
          clearTimeout(timeout)
          setPollingTimeouts((prev) => {
            const updated = new Map(prev)
            updated.delete(uploadId)
            return updated
          })
        }

        toast({
          title: "Processing failed",
          description: `Failed to process ${statusData.name}. Please try uploading again.`,
          variant: "destructive",
        })
      } else {
        // Log other statuses for debugging
        console.log(`[Poll] Source ${sourceId} is still ${statusData.status}`)
      }
    } catch (error) {
      console.error(`[Poll] Status polling error for ${sourceId}:`, error)
      // After 10 failed attempts, mark as failed
      const fileInfo = uploadingFiles.get(uploadId)
      if (fileInfo) {
        const failureCount = (fileInfo as any).failureCount || 0
        if (failureCount >= 10) {
          console.error(`[Poll] Too many failures for ${sourceId}, marking as failed`)
        setUploadingFiles((prev) => {
          const updated = new Map(prev)
          const fileInfo = updated.get(uploadId)
          if (fileInfo) {
            updated.set(uploadId, {
              ...fileInfo,
              status: "failed",
                error: "Status check failed repeatedly. Please try uploading again.",
            })
          }
          return updated
        })

          // Clear polling interval and timeout
        const interval = pollingIntervals.get(uploadId)
        if (interval) {
          clearInterval(interval)
          setPollingIntervals((prev) => {
            const updated = new Map(prev)
            updated.delete(uploadId)
            return updated
          })
        }
          const timeout = pollingTimeouts.get(uploadId)
          if (timeout) {
            clearTimeout(timeout)
            setPollingTimeouts((prev) => {
              const updated = new Map(prev)
              updated.delete(uploadId)
              return updated
            })
          }
        } else {
          // Increment failure count
          setUploadingFiles((prev) => {
            const updated = new Map(prev)
            const fileInfo = updated.get(uploadId)
            if (fileInfo) {
              (fileInfo as any).failureCount = failureCount + 1
              updated.set(uploadId, fileInfo)
            }
            return updated
          })
        }
      }
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: "pdf" | "image") => {
    try {
    const files = e.target.files
      if (!files || files.length === 0) {
        console.log("[Upload] No files selected")
        return
      }

      console.log(`[Upload] ===== Starting upload for ${files.length} file(s) =====`)
    
    // IMPORTANT: Store files array BEFORE clearing the input
    // Clearing the input can invalidate the FileList reference
    const filesArray = Array.from(files)
    console.log(`[Upload] Stored ${filesArray.length} file(s) in array`)
    
    // Check for duplicate uploads - ask user if they want to replace
    // Read current state directly (will be current at time of function call)
    const currentUploadingFiles = Array.from(uploadingFiles.entries())
    const currentSources = sources
    
    const filesToUpload: File[] = []
    const filesNeedingConfirmation: { file: File; existingSourceId?: string; existingUploadId?: string }[] = []
    
    for (const file of filesArray) {
      const fileName = file.name
      
      // Check if file is already uploading
      const uploadingEntry = currentUploadingFiles.find(
        ([uploadId, uploadingFile]) => uploadingFile.name === fileName && 
        (uploadingFile.status === "uploading" || uploadingFile.status === "processing")
      )
      
      if (uploadingEntry) {
        console.log(`[Upload] File ${fileName} is already uploading, needs confirmation`)
        filesNeedingConfirmation.push({
          file,
          existingUploadId: uploadingEntry[0]
        })
        continue
      }
      
      // Check if file already exists in sources (by name)
      const existingSource = currentSources.find(
        (source) => source.name === fileName && source.status === "completed"
      )
      
      if (existingSource) {
        console.log(`[Upload] File ${fileName} already exists, needs confirmation`)
        filesNeedingConfirmation.push({
          file,
          existingSourceId: existingSource.id
        })
        continue
      }
      
      // No duplicate, can upload immediately
      filesToUpload.push(file)
    }
    
    // If there are files needing confirmation, show dialog for the first one
    if (filesNeedingConfirmation.length > 0) {
      const firstFile = filesNeedingConfirmation[0]
      setPendingReplaceFile({
        file: firstFile.file,
        type,
        existingSourceId: firstFile.existingSourceId,
        existingUploadId: firstFile.existingUploadId
      })
      setReplaceDialogOpen(true)
      // Store remaining files for later processing
      if (filesNeedingConfirmation.length > 1 || filesToUpload.length > 0) {
        // We'll handle this after user responds
        console.log(`[Upload] ${filesNeedingConfirmation.length} file(s) need confirmation, ${filesToUpload.length} can upload immediately`)
      }
      // Don't proceed yet - wait for user confirmation
      e.target.value = ""
      return
    }
    
    if (filesToUpload.length === 0) {
      console.log(`[Upload] No new files to upload`)
      return
    }
    
    console.log(`[Upload] After filtering duplicates: ${filesToUpload.length} file(s) to upload`)

    // Reset file input
    e.target.value = ""

    // Upload each file using the uploadFile function
    for (const file of filesToUpload) {
      await uploadFile(file, type)
    }
    } catch (outerError) {
      // Catch any errors that occur outside the file loop
      console.error(`[Upload] Outer error in handleFileUpload:`, outerError)
      toast({
        title: "Upload error",
        description: outerError instanceof Error ? outerError.message : "An unexpected error occurred during upload",
        variant: "destructive",
      })
    }
  }

  const handleTextSubmit = () => {
    if (!textContent.trim()) {
      toast({
        title: "Empty content",
        description: "Please enter some text before submitting.",
        variant: "destructive",
      })
      return
    }

    const newSource: Source = {
      id: Date.now().toString(),
      type: "text",
      name: `Text ${sources.filter(s => s.type === "text").length + 1}`,
      content: textContent,
    }

    setSources((prev) => [...prev, newSource])
    onSourceAdded?.(newSource)
    // Text sources are immediately ready, so check them
    setCheckedSources((prev) => {
      const updated = new Set(prev)
      updated.add(newSource.id)
      if (onActiveSourcesChange) {
        onActiveSourcesChange(Array.from(updated))
      }
      return updated
    })
    setTextContent("")
  }

  const handleUrlSubmit = async () => {
    if (!urlInput.trim()) {
      toast({
        title: "Empty URL",
        description: "Please enter a URL before submitting.",
        variant: "destructive",
      })
      return
    }

    const urlToCrawl = urlInput.trim()
    setCrawlingUrl(urlToCrawl)

    try {
      // Get auth token
      const authToken = typeof window !== "undefined" ? localStorage.getItem("authToken") : null
      
      if (!authToken) {
        throw new Error("Authentication required. Please log in again.")
      }

      const response = await fetch("/api/crawl", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`,
        },
        body: JSON.stringify({ url: urlToCrawl }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `Crawl failed with status ${response.status}`)
      }

      const data = await response.json()
      
      // Check if response has error
      if (data.error) {
        throw new Error(data.error)
      }

      const newSource: Source = {
        id: data.id || Date.now().toString(),
        type: "url",
        name: data.name || urlToCrawl,
        url: urlToCrawl,
        content: data.content,
      }

      setSources((prev) => [...prev, newSource])
      onSourceAdded?.(newSource)
      // URL sources may need processing, but if they have content, check them
      // Note: URL sources might need vector DB processing, so we'll check them when ready
      // For now, if the source has content, we'll check it
      if (data.content) {
        setCheckedSources((prev) => {
          const updated = new Set(prev)
          updated.add(newSource.id)
          if (onActiveSourcesChange) {
            onActiveSourcesChange(Array.from(updated))
          }
          return updated
        })
      }
      setUrlInput("")
    } catch (error) {
      console.error("URL add error:", error)
      toast({
        title: "Failed to add URL",
        description: error instanceof Error ? error.message : `Failed to add ${urlToCrawl}. Please check the URL and try again.`,
        variant: "destructive",
      })
    } finally {
      setCrawlingUrl(null)
    }
  }

  const removeSource = (id: string) => {
    setSources((prev) => prev.filter((s) => s.id !== id))
    setCheckedSources((prev) => {
      const updated = new Set(prev)
      updated.delete(id)
      // Notify parent of active sources
      if (onActiveSourcesChange) {
        onActiveSourcesChange(Array.from(updated))
      }
      return updated
    })
  }

  const handleSourceToggle = (sourceId: string, checked: boolean | string) => {
    const isChecked = checked === true
    setCheckedSources((prev) => {
      const updated = new Set(prev)
      if (isChecked) {
        updated.add(sourceId)
      } else {
        updated.delete(sourceId)
      }
      // Notify parent of active sources
      if (onActiveSourcesChange) {
        onActiveSourcesChange(Array.from(updated))
      }
      return updated
    })
  }

  const handleReplaceConfirm = async () => {
    if (!pendingReplaceFile) return

    const { file, type, existingSourceId, existingUploadId } = pendingReplaceFile

    // Remove existing source if it exists
    if (existingSourceId) {
      console.log(`[Upload] Removing existing source: ${existingSourceId}`)
      setSources((prev) => prev.filter((s) => s.id !== existingSourceId))
    }

    // Remove existing upload if it exists and clear its polling
    if (existingUploadId) {
      console.log(`[Upload] Removing existing upload: ${existingUploadId}`)
      setUploadingFiles((prev) => {
        const updated = new Map(prev)
        updated.delete(existingUploadId)
        return updated
      })

      // Clear polling for the old upload
      const interval = pollingIntervals.get(existingUploadId)
      if (interval) {
        clearInterval(interval)
        setPollingIntervals((prev) => {
          const updated = new Map(prev)
          updated.delete(existingUploadId)
          return updated
        })
      }

      const timeout = pollingTimeouts.get(existingUploadId)
      if (timeout) {
        clearTimeout(timeout)
        setPollingTimeouts((prev) => {
          const updated = new Map(prev)
          updated.delete(existingUploadId)
          return updated
        })
      }
    }

    // Close dialog
    setReplaceDialogOpen(false)
    setPendingReplaceFile(null)

    // Now proceed with the upload
    await uploadFile(file, type)
  }

  const handleReplaceCancel = () => {
    console.log(`[Upload] User cancelled replace for: ${pendingReplaceFile?.file.name}`)
    setReplaceDialogOpen(false)
    setPendingReplaceFile(null)
  }

  const uploadFile = async (file: File, type: "pdf" | "image") => {
    // Double-check for duplicates before uploading (defensive check)
    const currentUploading = Array.from(uploadingFiles.values())
    const currentSourcesList = sources
    
    const isAlreadyUploading = currentUploading.some(
      (uf) => uf.name === file.name && (uf.status === "uploading" || uf.status === "processing")
    )
    
    const alreadyExists = currentSourcesList.some(
      (s) => s.name === file.name && s.status === "completed"
    )
    
    if (isAlreadyUploading || alreadyExists) {
      console.log(`[Upload] Duplicate detected in uploadFile for ${file.name}, skipping`)
      toast({
        title: "Upload skipped",
        description: `${file.name} is already being uploaded or already exists.`,
        variant: "default",
      })
      return
    }

    const uploadId = `${file.name}-${Date.now()}-${Math.random()}`
    const formData = new FormData()
    formData.append("file", file)
    formData.append("type", type)

    // Add to uploading files with duplicate check inside setState
    setUploadingFiles((prev) => {
      // Check again inside setState to prevent race conditions
      const current = Array.from(prev.values())
      const duplicate = current.some(
        (uf) => uf.name === file.name && (uf.status === "uploading" || uf.status === "processing")
      )
      if (duplicate) {
        console.log(`[Upload] Race condition detected: ${file.name} already uploading`)
        return prev
      }
      
      const updated = new Map(prev)
      updated.set(uploadId, {
        name: file.name,
        type,
        status: "uploading" as const
      })
      return updated
    })

    console.log(`[Upload] Preparing to upload file: ${file.name} (${file.size} bytes, type: ${type})`)

      try {
        // Create AbortController for timeout
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), 120000) // 2 minute timeout

        // Get auth token
        const authToken = typeof window !== "undefined" ? localStorage.getItem("authToken") : null
        
        if (!authToken) {
        console.error("[Upload] No auth token found")
          throw new Error("Authentication required. Please log in again.")
        }

      console.log(`[Upload] Sending POST request to /api/upload for file: ${file.name}`)
      const uploadStartTime = Date.now()

        const response = await fetch("/api/upload", {
          method: "POST",
          body: formData,
          signal: controller.signal,
          headers: {
            "Authorization": `Bearer ${authToken}`,
          }
        })

      const uploadTime = Date.now() - uploadStartTime
      console.log(`[Upload] Received response from /api/upload: ${response.status} (took ${uploadTime}ms)`)

        clearTimeout(timeoutId)

        // Handle 202 Accepted (async processing started)
        if (response.status === 202) {
        console.log(`[Upload] Received 202 Accepted - processing started in background`)
          const data = await response.json()
        console.log(`[Upload] Response data:`, data)
          
          if (data.error) {
          console.error(`[Upload] Error in response:`, data.error)
            throw new Error(data.error)
          }

          const sourceId = data.id
          if (!sourceId) {
          console.error(`[Upload] No source ID in response:`, data)
            throw new Error("No source ID returned from server")
          }
        
        console.log(`[Upload] Source ID received: ${sourceId}, starting status polling`)

          // Update uploading file with source ID and change status to processing
          setUploadingFiles((prev) => {
            const updated = new Map(prev)
            const fileInfo = updated.get(uploadId)
            if (fileInfo) {
              updated.set(uploadId, {
                ...fileInfo,
                sourceId: sourceId,
                status: data.status || "processing",
              })
            }
            return updated
          })

          // Start polling for status updates
        console.log(`[Upload] Setting up status polling for source ${sourceId} (every 2 seconds)`)
          const pollInterval = setInterval(() => {
            pollSourceStatus(sourceId, uploadId)
          }, 2000) // Poll every 2 seconds

          setPollingIntervals((prev) => {
            const updated = new Map(prev)
            updated.set(uploadId, pollInterval)
            return updated
          })
        
        console.log(`[Upload] Status polling started for source ${sourceId}`)

        // Set a timeout to stop polling after 5 minutes (300 seconds)
        const maxPollingTime = 5 * 60 * 1000 // 5 minutes
        const pollingTimeout = setTimeout(() => {
          console.warn(`[Poll] Timeout reached for ${sourceId}, stopping polling`)
          const interval = pollingIntervals.get(uploadId)
          if (interval) {
            clearInterval(interval)
            setPollingIntervals((prev) => {
              const updated = new Map(prev)
              updated.delete(uploadId)
              return updated
            })
          }
          
          // Check final status one more time
          pollSourceStatus(sourceId, uploadId).then(() => {
            // If still not completed, mark as potentially stuck
            const fileInfo = uploadingFiles.get(uploadId)
            if (fileInfo && fileInfo.status !== "completed" && fileInfo.status !== "failed") {
              setUploadingFiles((prev) => {
                const updated = new Map(prev)
                const fileInfo = updated.get(uploadId)
                if (fileInfo) {
                  updated.set(uploadId, {
                    ...fileInfo,
                    status: "failed",
                    error: "Processing is taking longer than expected. The file may still be processing in the background.",
                  })
                }
                return updated
              })
              
              toast({
                title: "Processing timeout",
                description: `${fileInfo.name} is taking longer than expected. It may still be processing in the background.`,
                variant: "destructive",
              })
            }
          })
        }, maxPollingTime)

        setPollingTimeouts((prev) => {
          const updated = new Map(prev)
          updated.set(uploadId, pollingTimeout)
            return updated
          })

          // Initial status check after a short delay
          setTimeout(() => {
            pollSourceStatus(sourceId, uploadId)
          }, 500)

          toast({
            title: "Upload started",
            description: `${data.name || file.name} is being processed. This may take a moment...`,
          })

          return // Exit early, polling will handle completion
        }

        // Handle other status codes (errors)
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}))
          throw new Error(errorData.error || `Upload failed with status ${response.status}`)
        }

        // Fallback for 200 OK (shouldn't happen with new backend, but handle gracefully)
        const data = await response.json()
        
        if (data.error) {
          throw new Error(data.error)
        }

        // If we get here, it's a 200 response (old behavior)
        const newSource: Source = {
          id: data.id || Date.now().toString(),
          type,
          name: data.name || file.name,
          content: data.content,
          status: "completed",
        }

        setUploadingFiles((prev) => {
          const updated = new Map(prev)
          updated.delete(uploadId)
          return updated
        })

        setSources((prev) => [...prev, newSource])
        onSourceAdded?.(newSource)
        
        toast({
          title: "Source added",
          description: `${newSource.name} has been uploaded successfully.`,
        })
      } catch (error) {
      console.error(`[Upload] Upload error for file ${file.name}:`, error)
        const errorMessage = error instanceof Error 
          ? (error.name === 'AbortError' 
              ? 'Upload timed out. The file may be too large or taking too long to process. Please try again with a smaller file.' 
              : error.message)
          : `Failed to upload ${file.name}. Please try again.`
        
      console.error(`[Upload] Error message: ${errorMessage}`)
        
        // Update uploading file with error status
        setUploadingFiles((prev) => {
          const updated = new Map(prev)
          const fileInfo = updated.get(uploadId)
          if (fileInfo) {
            updated.set(uploadId, {
              ...fileInfo,
              status: "failed",
              error: errorMessage,
            })
          }
          return updated
        })

      // Clear any polling interval and timeout
        const interval = pollingIntervals.get(uploadId)
        if (interval) {
          clearInterval(interval)
          setPollingIntervals((prev) => {
            const updated = new Map(prev)
            updated.delete(uploadId)
            return updated
          })
        }
      const timeout = pollingTimeouts.get(uploadId)
      if (timeout) {
        clearTimeout(timeout)
        setPollingTimeouts((prev) => {
            const updated = new Map(prev)
            updated.delete(uploadId)
            return updated
          })
        }

        toast({
          title: "Upload failed",
          description: errorMessage,
          variant: "destructive",
        })

        // Remove from uploading state after a delay to show error
        setTimeout(() => {
          setUploadingFiles((prev) => {
            const updated = new Map(prev)
            updated.delete(uploadId)
            return updated
          })
        }, 5000) // Show error for 5 seconds
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Add Sources</CardTitle>
        <CardDescription>
          Upload PDFs, images, paste text, or add websites for Jarvis to learn from.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="pdf" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="pdf">PDF</TabsTrigger>
            <TabsTrigger value="image">Image</TabsTrigger>
            <TabsTrigger value="text">Text</TabsTrigger>
            <TabsTrigger value="url">URL</TabsTrigger>
          </TabsList>
          <TabsContent value="pdf" className="space-y-4">
            <div className="flex items-center justify-center w-full">
              <label
                htmlFor="pdf-upload"
                className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer hover:bg-accent"
              >
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <FileText className="w-10 h-10 mb-3 text-muted-foreground" />
                  <p className="mb-2 text-sm text-muted-foreground">
                    <span className="font-semibold">Click to upload</span> or drag and drop
                  </p>
                  <p className="text-xs text-muted-foreground">PDF files only</p>
                </div>
                <Input
                  id="pdf-upload"
                  type="file"
                  className="hidden"
                  accept=".pdf"
                  onChange={(e) => handleFileUpload(e, "pdf")}
                />
              </label>
            </div>
          </TabsContent>
          <TabsContent value="image" className="space-y-4">
            <div className="flex items-center justify-center w-full">
              <label
                htmlFor="image-upload"
                className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer hover:bg-accent"
              >
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <ImageIcon className="w-10 h-10 mb-3 text-muted-foreground" />
                  <p className="mb-2 text-sm text-muted-foreground">
                    <span className="font-semibold">Click to upload</span> or drag and drop
                  </p>
                  <p className="text-xs text-muted-foreground">Images (PNG, JPG, GIF)</p>
                </div>
                <Input
                  id="image-upload"
                  type="file"
                  className="hidden"
                  accept="image/*"
                  onChange={(e) => handleFileUpload(e, "image")}
                />
              </label>
            </div>
          </TabsContent>
          <TabsContent value="text" className="space-y-4">
            <Textarea
              placeholder="Paste your text content here..."
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              className="min-h-[200px]"
            />
            <Button onClick={handleTextSubmit} className="w-full">
              Add Text Source
            </Button>
          </TabsContent>
          <TabsContent value="url" className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="https://example.com"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !crawlingUrl && handleUrlSubmit()}
                disabled={!!crawlingUrl}
              />
              <Button onClick={handleUrlSubmit} disabled={!!crawlingUrl}>
                {crawlingUrl ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Crawling...
                  </>
                ) : (
                  <>
                    <LinkIcon className="w-4 h-4 mr-2" />
                    Add URL
                  </>
                )}
              </Button>
            </div>
            {crawlingUrl && (
              <div className="flex items-center gap-2 p-3 border rounded-lg bg-muted/50">
                <LinkIcon className="w-4 h-4 flex-shrink-0" />
                <span className="text-sm truncate flex-1" title={crawlingUrl}>
                  {crawlingUrl}
                </span>
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Crawling...</span>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div className="mt-6 space-y-2">
          <h3 className="text-sm font-semibold">
            Added Sources {sources.length > 0 && `(${sources.length})`}
          </h3>
          
          {/* Show uploading/processing files */}
          {uploadingFiles.size > 0 && (
            <div className="space-y-2 mb-4">
              {Array.from(uploadingFiles.entries()).map(([uploadId, fileInfo]) => {
                // Just show loading spinner for uploading/processing, no text needed

                return (
                  <div
                    key={uploadId}
                    className={`flex items-center justify-between p-3 border rounded-lg ${
                      fileInfo.status === "failed" 
                        ? "bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800" 
                        : fileInfo.status === "completed"
                        ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800"
                        : "bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      {fileInfo.type === "pdf" && (
                        <div className="w-5 h-5 flex-shrink-0 bg-red-500 rounded flex items-center justify-center">
                          <FileText className="w-3 h-3 text-white" />
                        </div>
                      )}
                      {fileInfo.type === "image" && (
                        <div className="w-5 h-5 flex-shrink-0 bg-blue-500 rounded flex items-center justify-center">
                          <ImageIcon className="w-3 h-3 text-white" />
                        </div>
                      )}
                      <span className="text-sm truncate" title={fileInfo.name}>
                        {fileInfo.name}
                      </span>
                      {fileInfo.status !== "completed" && fileInfo.status !== "failed" && (
                        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground ml-2" />
                      )}
                      {fileInfo.status === "failed" && (
                        <X className="w-4 h-4 text-red-600 ml-2" />
                      )}
                      {fileInfo.status === "completed" && (
                        <Check className="w-4 h-4 text-green-600 ml-2" />
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {fileInfo.status === "failed" && (
                        <>
                          <span className="text-xs text-red-600">Failed</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-xs"
                            onClick={() => {
                              // Remove failed upload to allow retry
                              setUploadingFiles((prev) => {
                                const updated = new Map(prev)
                                updated.delete(uploadId)
                                return updated
                              })
                              // Clear any polling interval and timeout
                              const interval = pollingIntervals.get(uploadId)
                              if (interval) {
                                clearInterval(interval)
                                setPollingIntervals((prev) => {
                                  const updated = new Map(prev)
                                  updated.delete(uploadId)
                                  return updated
                                })
                              }
                              const timeout = pollingTimeouts.get(uploadId)
                              if (timeout) {
                                clearTimeout(timeout)
                                setPollingTimeouts((prev) => {
                                  const updated = new Map(prev)
                                  updated.delete(uploadId)
                                  return updated
                                })
                              }
                            }}
                          >
                            <X className="w-3 h-3 mr-1" />
                            Dismiss
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {sources.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {sources.map((source) => {
                const isChecked = checkedSources.has(source.id)
                const isReady = source.status === "completed" && source.vectorDbStored
                return (
                  <div
                    key={source.id}
                    className="flex items-center justify-between p-3 border rounded-lg hover:bg-accent transition-colors"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      {/* Checkbox - only show for sources that are ready */}
                      {isReady ? (
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked: boolean | string) => handleSourceToggle(source.id, checked)}
                          className="flex-shrink-0"
                        />
                      ) : (
                        <div className="w-4 h-4 flex-shrink-0" /> // Spacer for alignment
                      )}
                      {source.type === "pdf" && (
                        <div className="w-5 h-5 flex-shrink-0 bg-red-500 rounded flex items-center justify-center">
                          <FileText className="w-3 h-3 text-white" />
                        </div>
                      )}
                      {source.type === "image" && (
                        <div className="w-5 h-5 flex-shrink-0 bg-blue-500 rounded flex items-center justify-center">
                          <ImageIcon className="w-3 h-3 text-white" />
                        </div>
                      )}
                      {source.type === "text" && (
                        <div className="w-5 h-5 flex-shrink-0 bg-green-500 rounded flex items-center justify-center">
                          <FileText className="w-3 h-3 text-white" />
                        </div>
                      )}
                      {source.type === "url" && (
                        <div className="w-5 h-5 flex-shrink-0 bg-purple-500 rounded flex items-center justify-center">
                          <LinkIcon className="w-3 h-3 text-white" />
                        </div>
                      )}
                      <span className={`text-sm truncate ${!isReady ? 'opacity-50' : ''}`} title={source.name}>
                        {source.name}
                      </span>
                      {!isReady && source.status === "processing" && (
                        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground ml-2" />
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeSource(source.id)}
                      className="flex-shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                )
              })}
            </div>
          ) : uploadingFiles.size === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No sources added yet. Upload a file, add text, or crawl a URL to get started.
            </p>
          ) : null}
        </div>
      </CardContent>

      {/* Replace confirmation dialog */}
      <Dialog open={replaceDialogOpen} onOpenChange={setReplaceDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace existing file?</DialogTitle>
            <DialogDescription>
              A file named "{pendingReplaceFile?.file.name}" already exists in your sources.
              Do you want to replace it with the new file?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={handleReplaceCancel}
            >
              Cancel
            </Button>
            <Button
              onClick={handleReplaceConfirm}
            >
              Replace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

