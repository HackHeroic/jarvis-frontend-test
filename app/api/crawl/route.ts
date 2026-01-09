import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"

export async function POST(request: NextRequest) {
  try {
    const { url } = await request.json()

    if (!url) {
      return NextResponse.json(
        { error: "No URL provided" },
        { status: 400 }
      )
    }

    // Get auth token
    const cookieStore = cookies()
    const authToken = request.headers.get("Authorization")?.replace("Bearer ", "") ||
                     cookieStore.get("authToken")?.value ||
                     request.headers.get("X-Auth-Token")

    if (!authToken) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      )
    }

    // Forward to backend
    const backendResponse = await fetch(
      `${process.env.BACKEND_URL || "http://localhost:5001"}/api/crawl`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`,
        },
        body: JSON.stringify({ url }),
      }
    )

    if (!backendResponse.ok) {
      throw new Error("Backend crawl failed")
    }

    const data = await backendResponse.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error("Crawl error:", error)
    return NextResponse.json(
      { error: "Crawl failed" },
      { status: 500 }
    )
  }
}

