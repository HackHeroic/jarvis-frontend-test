import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"

export async function POST(request: NextRequest) {
  const requestStartTime = Date.now()
  console.log(`[Next.js API] ===== Upload request received =====`)
  
  try {
    const formData = await request.formData()
    const file = formData.get("file") as File
    const type = formData.get("type") as string

    console.log(`[Next.js API] File received: ${file?.name}, type: ${type}, size: ${file?.size} bytes`)

    if (!file) {
      console.error(`[Next.js API] No file in formData`)
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      )
    }

    // Get auth token from cookies or headers
    const cookieStore = cookies()
    const authToken = request.headers.get("Authorization")?.replace("Bearer ", "") ||
                     cookieStore.get("authToken")?.value ||
                     request.headers.get("X-Auth-Token")

    if (!authToken) {
      console.error(`[Next.js API] No auth token found`)
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      )
    }

    console.log(`[Next.js API] Auth token found, forwarding to backend`)

    // Forward to backend
    const backendFormData = new FormData()
    backendFormData.append("file", file)
    backendFormData.append("type", type)

    const backendUrl = process.env.BACKEND_URL || "http://localhost:5001"
    console.log(`[Next.js API] Forwarding upload to backend: ${backendUrl}/api/upload`)

    // Create AbortController for timeout
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 120000) // 2 minute timeout

    try {
      const backendRequestStartTime = Date.now()
      console.log(`[Next.js API] Sending POST request to backend...`)
      
      const backendResponse = await fetch(
        `${backendUrl}/api/upload`,
        {
          method: "POST",
          body: backendFormData,
          signal: controller.signal,
          headers: {
            "Authorization": `Bearer ${authToken}`,
          }
        }
      )

      const backendRequestTime = Date.now() - backendRequestStartTime
      console.log(`[Next.js API] Backend response received: ${backendResponse.status} (took ${backendRequestTime}ms)`)

      clearTimeout(timeoutId)

      const responseData = await backendResponse.json()
      console.log(`[Next.js API] Backend response data:`, responseData)

      // Handle 202 Accepted (async processing started)
      if (backendResponse.status === 202) {
        const totalTime = Date.now() - requestStartTime
        console.log(`[Next.js API] Upload accepted, processing in background. Source ID: ${responseData.id} (total time: ${totalTime}ms)`)
        return NextResponse.json(responseData, { status: 202 })
      }

      if (!backendResponse.ok) {
        console.error(`[Next.js API] Backend upload failed:`, responseData)
        return NextResponse.json(
          { error: responseData.error || "Backend upload failed" },
          { status: backendResponse.status }
        )
      }

      // Check if backend returned an error in the response
      if (responseData.error) {
        console.error(`[Next.js API] Backend returned error:`, responseData.error)
        return NextResponse.json(
          { error: responseData.error },
          { status: 400 }
        )
      }

      const totalTime = Date.now() - requestStartTime
      console.log(`[Next.js API] Upload successful: ${responseData.id} (total time: ${totalTime}ms)`)
      return NextResponse.json(responseData)
    } catch (fetchError: any) {
      clearTimeout(timeoutId)
      if (fetchError.name === 'AbortError') {
        console.error(`[Next.js API] Backend upload timed out after ${Date.now() - requestStartTime}ms`)
        return NextResponse.json(
          { error: "Upload timed out. The file may be too large or the server is taking too long to process." },
          { status: 504 }
        )
      }
      console.error(`[Next.js API] Fetch error:`, fetchError)
      throw fetchError
    }
  } catch (error) {
    const totalTime = Date.now() - requestStartTime
    console.error(`[Next.js API] Upload error after ${totalTime}ms:`, error)
    const errorMessage = error instanceof Error ? error.message : "Upload failed"
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    )
  }
}

