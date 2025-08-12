"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

interface PerformanceMetrics {
  latency: number
  connectionQuality: "excellent" | "good" | "fair" | "poor"
  audioQuality: number
  interruptions: number
  errors: number
}

export function PerformanceMonitor({
  isVisible = false,
  wsRef,
}: {
  isVisible?: boolean
  wsRef: React.RefObject<WebSocket | null>
}) {
  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    latency: 0,
    connectionQuality: "good",
    audioQuality: 0,
    interruptions: 0,
    errors: 0,
  })

  const [isMonitoring, setIsMonitoring] = useState(false)

  useEffect(() => {
    if (!isVisible || !wsRef.current) return

    setIsMonitoring(true)
    const startTime = Date.now()

    // Monitor WebSocket connection quality
    const monitorConnection = () => {
      if (!wsRef.current) return

      const ws = wsRef.current

      // Ping test for latency
      const pingStart = Date.now()
      ws.send(JSON.stringify({ type: "ping", timestamp: pingStart }))

      const handlePong = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data)
          if (data.type === "pong") {
            const latency = Date.now() - data.timestamp

            setMetrics((prev) => ({
              ...prev,
              latency,
              connectionQuality: latency < 100 ? "excellent" : latency < 300 ? "good" : latency < 500 ? "fair" : "poor",
            }))
          }
        } catch (error) {
          // Ignore parsing errors for non-ping messages
        }
      }

      ws.addEventListener("message", handlePong)

      return () => {
        ws.removeEventListener("message", handlePong)
      }
    }

    const cleanup = monitorConnection()

    // Monitor performance every 5 seconds
    const interval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        monitorConnection()
      }
    }, 5000)

    return () => {
      setIsMonitoring(false)
      clearInterval(interval)
      cleanup?.()
    }
  }, [isVisible, wsRef])

  if (!isVisible) return null

  const getQualityColor = (quality: string) => {
    switch (quality) {
      case "excellent":
        return "bg-green-500"
      case "good":
        return "bg-blue-500"
      case "fair":
        return "bg-yellow-500"
      case "poor":
        return "bg-red-500"
      default:
        return "bg-gray-500"
    }
  }

  return (
    <Card className="fixed bottom-4 right-4 p-4 w-64 bg-white/95 backdrop-blur-sm shadow-lg">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm">Performance</h3>
          <Badge className={`text-xs ${getQualityColor(metrics.connectionQuality)} text-white`}>
            {metrics.connectionQuality}
          </Badge>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">Latency:</span>
            <span className="font-mono">{metrics.latency}ms</span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-600">Audio Quality:</span>
            <span className="font-mono">{(metrics.audioQuality * 100).toFixed(0)}%</span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-600">Interruptions:</span>
            <span className="font-mono">{metrics.interruptions}</span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-600">Errors:</span>
            <span className="font-mono">{metrics.errors}</span>
          </div>
        </div>

        {isMonitoring && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
            Monitoring active
          </div>
        )}
      </div>
    </Card>
  )
}
