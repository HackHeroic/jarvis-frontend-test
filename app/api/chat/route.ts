import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"

export async function POST(request: NextRequest) {
  try {
    const { message, history, source_ids } = await request.json()

    if (!message) {
      return NextResponse.json(
        { error: "No message provided" },
        { status: 400 }
      )
    }

    // Get auth token from headers or cookies (matching pattern from other routes)
    let authToken: string | null = null
    
    // Try Authorization header first (case-insensitive check)
    const authHeader = request.headers.get("Authorization") || 
                      request.headers.get("authorization") ||
                      request.headers.get("AUTHORIZATION")
    if (authHeader) {
      authToken = authHeader.replace(/^Bearer\s+/i, "").trim()
      if (!authToken) {
        authToken = null // Empty token after removing Bearer prefix
      }
    }
    
    // Fallback to cookies
    if (!authToken) {
      try {
        const cookieStore = cookies()
        authToken = cookieStore.get("authToken")?.value || null
      } catch (e) {
        // cookies() might fail in some Next.js contexts
        console.warn("Could not access cookies:", e)
      }
    }
    
    // Fallback to X-Auth-Token header
    if (!authToken) {
      authToken = request.headers.get("X-Auth-Token")
    }

    if (!authToken) {
      // Debug logging
      const allHeaders = Object.fromEntries(request.headers.entries())
      console.error("No auth token found in request", {
        hasAuthHeader: !!request.headers.get("Authorization"),
        authHeaderValue: request.headers.get("Authorization")?.substring(0, 30) + "...",
        allHeaderKeys: Object.keys(allHeaders),
        hasXAuthToken: !!request.headers.get("X-Auth-Token")
      })
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      )
    }

    // Forward to backend
    const backendUrl = process.env.BACKEND_URL || "http://localhost:5001"
    const backendResponse = await fetch(
      `${backendUrl}/api/chat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`,
        },
        body: JSON.stringify({ message, history, source_ids }),
      }
    )

    // Forward the actual response from backend, including status and error details
    const responseData = await backendResponse.json().catch(() => ({
      error: "Failed to parse backend response"
    }))

    if (!backendResponse.ok) {
      console.error("Backend chat error:", {
        status: backendResponse.status,
        statusText: backendResponse.statusText,
        error: responseData.error || "Unknown error"
      })
      return NextResponse.json(
        responseData,
        { status: backendResponse.status }
      )
    }

    return NextResponse.json(responseData)
  } catch (error) {
    console.error("Chat route error:", error)
    return NextResponse.json(
      { 
        error: "Chat failed", 
        details: error instanceof Error ? error.message : "Unknown error",
        response: "I apologize, but I encountered an error. Please try again." 
      },
      { status: 500 }
    )
  }
}

