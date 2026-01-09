import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const { query } = await request.json()

    if (!query) {
      return NextResponse.json(
        { error: "No query provided" },
        { status: 400 }
      )
    }

    // Forward to backend
    const backendResponse = await fetch(
      `${process.env.BACKEND_URL || "http://localhost:5001"}/api/schedule`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query }),
      }
    )

    if (!backendResponse.ok) {
      throw new Error("Backend schedule failed")
    }

    const data = await backendResponse.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error("Schedule error:", error)
    return NextResponse.json(
      { error: "Schedule failed", events: [] },
      { status: 500 }
    )
  }
}

