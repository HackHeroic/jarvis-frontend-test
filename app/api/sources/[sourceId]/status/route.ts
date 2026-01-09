import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"

export async function GET(
  request: NextRequest,
  { params }: { params: { sourceId: string } }
) {
  try {
    const sourceId = params.sourceId

    if (!sourceId) {
      return NextResponse.json(
        { error: "Source ID is required" },
        { status: 400 }
      )
    }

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

    const backendUrl = process.env.BACKEND_URL || "http://localhost:5001"
    const backendResponse = await fetch(
      `${backendUrl}/api/sources/${sourceId}/status`,
      {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${authToken}`,
        }
      }
    )

    const responseData = await backendResponse.json()

    if (!backendResponse.ok) {
      return NextResponse.json(
        { error: responseData.error || "Failed to get source status" },
        { status: backendResponse.status }
      )
    }

    return NextResponse.json(responseData)
  } catch (error) {
    console.error("Status check error:", error)
    const errorMessage = error instanceof Error ? error.message : "Failed to check status"
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    )
  }
}
