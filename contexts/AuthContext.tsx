"use client"

import {
  createContext,
  useState,
  useEffect,
  useContext,
  ReactNode,
} from "react"
import { useRouter } from "next/navigation"

interface User {
  id: string
  email: string
  name?: string
  picture?: string
}

interface AuthContextType {
  isAuthenticated: boolean
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<any>
  googleLogin: (idToken: string) => Promise<boolean>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem("authToken")
      const storedUser = localStorage.getItem("user")

      if (token && storedUser) {
        try {
          setIsAuthenticated(true)
          setUser(JSON.parse(storedUser))
        } catch (e) {
          // Invalid user data, clear it
          localStorage.removeItem("authToken")
          localStorage.removeItem("user")
          setIsAuthenticated(false)
          setUser(null)
        }
      } else {
        setIsAuthenticated(false)
        setUser(null)
      }
    }

    checkAuth()
    setLoading(false)
  }, [])

  const login = async (email: string, password: string): Promise<any> => {
    // For now, we'll only support Google login
    return { status: false }
  }

  const googleLogin = async (idToken: string): Promise<boolean> => {
    try {
      setLoading(true)
      const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5001"}/api/auth/google`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ idToken }),
      })

      if (!response.ok) {
        throw new Error("Google login failed")
      }

      const result = await response.json()

      if (result && result.token && result.user) {
        localStorage.setItem("authToken", result.token)
        localStorage.setItem("user", JSON.stringify(result.user))
        setIsAuthenticated(true)
        setUser(result.user)
        router.push("/")
        return true
      }
      return false
    } catch (error) {
      console.error("Google login error:", error)
      throw error
    } finally {
      setLoading(false)
    }
  }

  const logout = () => {
    setIsAuthenticated(false)
    setUser(null)
    localStorage.removeItem("authToken")
    localStorage.removeItem("user")
    router.push("/")
  }

  // Helper function to clear auth when token is invalid
  const clearAuth = () => {
    logout()
  }

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        user,
        loading,
        login,
        googleLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used within an AuthProvider")
  return context
}

