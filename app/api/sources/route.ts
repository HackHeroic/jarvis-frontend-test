import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"

export async function GET(request: NextRequest) {
  try {
    // Get auth token from cookies or headers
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
    const backendUrl = process.env.BACKEND_URL || "http://localhost:5001"
    const backendResponse = await fetch(
      `${backendUrl}/api/sources`,
      {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${authToken}`,
        }
      }
    )

    if (!backendResponse.ok) {
      const errorData = await backendResponse.json().catch(() => ({}))
      return NextResponse.json(
        { error: errorData.error || "Failed to fetch sources" },
        { status: backendResponse.status }
      )
    }

    const data = await backendResponse.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error("Sources fetch error:", error)
    return NextResponse.json(
      { error: "Failed to fetch sources" },
      { status: 500 }
    )
  }
}
