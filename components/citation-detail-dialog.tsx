"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FileText } from "lucide-react"
import { Badge } from "@/components/ui/badge"

interface Citation {
  chunk_id: string
  source_id: string
  text: string
  score?: number
  index?: number
  source_name?: string
  source_type?: string
}

interface CitationDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  citation: Citation | null
}

export function CitationDetailDialog({ open, onOpenChange, citation }: CitationDetailDialogProps) {
  if (!citation) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Citation Details
          </DialogTitle>
          <DialogDescription>
            {citation.source_name || "Source"} • Citation #{citation.index || "?"}
            {citation.score && (
              <Badge variant="outline" className="ml-2">
                Score: {citation.score.toFixed(3)}
              </Badge>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto pr-4">
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-semibold mb-2 text-muted-foreground">Excerpt from source:</h4>
              <div className="bg-muted/50 rounded-lg p-4 border">
                <p className="text-sm whitespace-pre-wrap leading-relaxed">
                  {citation.text}
                </p>
              </div>
            </div>
            {citation.source_type && (
              <div className="text-xs text-muted-foreground">
                Source type: <span className="font-medium">{citation.source_type}</span>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
