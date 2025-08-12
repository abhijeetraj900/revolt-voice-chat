"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Mic, MicOff, Volume2, VolumeX, Send } from "lucide-react"

declare global {
  interface Window {
    SpeechRecognition: any
    webkitSpeechRecognition: any
  }
}

interface Message {
  id: string
  type: "user" | "ai"
  content: string
  timestamp: number
}

type ConnectionState = "disconnected" | "connecting" | "connected" | "error"
type RecordingState = "idle" | "recording" | "processing"

export function VoiceChatInterface() {
  const [messages, setMessages] = useState<Message[]>([])
  const [connectionState, setConnectionState] = useState<ConnectionState>("disconnected")
  const [recordingState, setRecordingState] = useState<RecordingState>("idle")
  const [isAISpeaking, setIsAISpeaking] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [textInput, setTextInput] = useState("")
  const [speechError, setSpeechError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  const wsRef = useRef<WebSocket | null>(null)
  const recognitionRef = useRef<any>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition

      if (SpeechRecognition) {
        const recognition = new SpeechRecognition()
        recognition.continuous = false
        recognition.interimResults = false
        recognition.lang = "en-US"

        recognition.onstart = () => {
          setRecordingState("recording")
          setSpeechError(null)
        }

        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript
          if (transcript.trim()) {
            handleUserMessage(transcript)
            setRetryCount(0) // Reset retry count on success
          }
        }

        recognition.onerror = (event: any) => {
          console.log("Speech recognition error:", event.error)
          setRecordingState("idle")

          if (event.error === "network" && retryCount < 2) {
            setSpeechError(`Network error. Retrying... (${retryCount + 1}/3)`)
            setRetryCount((prev) => prev + 1)
            // Auto-retry after 2 seconds
            setTimeout(() => {
              if (recognitionRef.current) {
                try {
                  recognitionRef.current.start()
                } catch (error) {
                  console.log("Retry failed:", error)
                }
              }
            }, 2000)
          } else if (event.error === "network") {
            setSpeechError("Network connection issue. Please try again or use text input.")
            setRetryCount(0)
          } else if (event.error === "not-allowed") {
            setSpeechError("Microphone access denied. Please allow microphone permissions.")
          } else if (event.error === "no-speech") {
            setSpeechError("No speech detected. Please try again.")
          } else {
            setSpeechError("Speech recognition error. Please try again.")
          }
        }

        recognition.onend = () => {
          setRecordingState("idle")
          // Clear error after 3 seconds if no new error occurs
          setTimeout(() => setSpeechError(null), 3000)
        }

        recognitionRef.current = recognition
      } else {
        setSpeechError("Speech recognition not supported in this browser.")
      }
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop()
      }
    }
  }, [retryCount])

  useEffect(() => {
    connectWebSocket()
    return () => {
      if (wsRef.current) {
        wsRef.current.close()
      }
    }
  }, [])

  const connectWebSocket = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    setConnectionState("connecting")

    try {
      const ws = new WebSocket("ws://localhost:3001")

      ws.onopen = () => {
        setConnectionState("connected")
        console.log("Connected to server")
      }

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          handleServerMessage(data)
        } catch (error) {
          console.error("Error parsing server message:", error)
        }
      }

      ws.onclose = () => {
        setConnectionState("disconnected")
        console.log("Disconnected from server")
        setTimeout(connectWebSocket, 3000)
      }

      ws.onerror = (error) => {
        setConnectionState("error")
        console.error("WebSocket error:", error)
      }

      wsRef.current = ws
    } catch (error) {
      setConnectionState("error")
      console.error("Failed to connect:", error)
    }
  }, [])

  const cleanTextForSpeech = (text: string): string => {
    return (
      text
        // Remove bold markdown (**text**)
        .replace(/\*\*(.*?)\*\*/g, "$1")
        // Remove italic markdown (*text*)
        .replace(/\*(.*?)\*/g, "$1")
        // Remove headers (# ## ###)
        .replace(/^#{1,6}\s+/gm, "")
        // Remove bullet points and list markers
        .replace(/^\s*[*\-+]\s+/gm, "")
        // Remove numbered lists
        .replace(/^\s*\d+\.\s+/gm, "")
        // Clean up extra whitespace
        .replace(/\s+/g, " ")
        .trim()
    )
  }

  const cleanDisplayText = (text: string): string => {
    return (
      text
        // Remove bold markdown (**text**) but keep the text
        .replace(/\*\*(.*?)\*\*/g, "$1")
        // Remove italic markdown (*text*) but keep the text
        .replace(/\*(.*?)\*/g, "$1")
        // Remove headers (# ## ###) but keep the text
        .replace(/^#{1,6}\s+/gm, "")
        // Convert bullet points to proper bullets
        .replace(/^\s*[*\-+]\s+/gm, "• ")
        // Convert numbered lists to proper format
        .replace(/^\s*(\d+)\.\s+/gm, "$1. ")
        // Preserve line breaks and paragraphs
        .replace(/\n\s*\n/g, "\n\n")
        // Clean up excessive whitespace but preserve single line breaks
        .replace(/[ \t]+/g, " ")
        .trim()
    )
  }

  const handleServerMessage = (data: any) => {
    console.log("📥 Received from server:", data)

    if (data.type === "text_response") {
      const aiMessage: Message = {
        id: Date.now().toString(),
        type: "ai",
        content: data.text,
        timestamp: Date.now(),
      }

      setMessages((prev) => [...prev, aiMessage])

      if (!isMuted && data.text) {
        if (window.speechSynthesis) {
          window.speechSynthesis.cancel()
        }

        setTimeout(() => {
          const cleanText = cleanTextForSpeech(data.text)
          const utterance = new SpeechSynthesisUtterance(cleanText)
          utterance.onstart = () => setIsAISpeaking(true)
          utterance.onend = () => setIsAISpeaking(false)
          utterance.onerror = () => setIsAISpeaking(false)

          window.speechSynthesis.speak(utterance)
          console.log("🔊 Speaking cleaned text:", cleanText)
        }, 100)
      }
    } else if (data.type === "error") {
      console.error("Server error:", data.message)
      setRecordingState("idle")
    }
  }

  const handleUserMessage = (transcript: string) => {
    console.log("📤 Sending message:", transcript)

    if (window.speechSynthesis) {
      window.speechSynthesis.cancel()
      setIsAISpeaking(false)
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      type: "user",
      content: transcript,
      timestamp: Date.now(),
    }

    setMessages((prev) => [...prev, userMessage])
    setRecordingState("processing")

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      console.log("📡 WebSocket is open, sending message")
      wsRef.current.send(
        JSON.stringify({
          type: "text_message",
          text: transcript,
        }),
      )
    } else {
      console.error("❌ WebSocket not connected:", wsRef.current?.readyState)
    }
  }

  const handleTextSubmit = () => {
    if (textInput.trim()) {
      handleUserMessage(textInput.trim())
      setTextInput("")
    }
  }

  const startRecording = () => {
    if (!recognitionRef.current) {
      setSpeechError("Speech recognition not available.")
      return
    }

    if (recordingState === "recording") {
      recognitionRef.current.stop()
      return
    }

    if (window.speechSynthesis) {
      window.speechSynthesis.cancel()
      setIsAISpeaking(false)
    }

    try {
      setSpeechError(null)
      recognitionRef.current.start()
    } catch (error) {
      console.error("Error starting recognition:", error)
      setSpeechError("Failed to start recording. Please try again.")
    }
  }

  const toggleMute = () => {
    setIsMuted(!isMuted)
    if (!isMuted && window.speechSynthesis) {
      window.speechSynthesis.cancel()
      setIsAISpeaking(false)
    }
  }

  const getConnectionStatusColor = () => {
    switch (connectionState) {
      case "connected":
        return "bg-green-500"
      case "connecting":
        return "bg-yellow-500"
      case "error":
        return "bg-red-500"
      default:
        return "bg-gray-500"
    }
  }

  const getRecordingButtonColor = () => {
    switch (recordingState) {
      case "recording":
        return "bg-red-500 hover:bg-red-600 animate-pulse"
      case "processing":
        return "bg-amber-500 hover:bg-amber-600"
      default:
        return "bg-gradient-to-br from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700"
    }
  }

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 animate-in fade-in duration-700">
      <div className="flex items-center justify-between p-6 border-b border-slate-700/50 bg-slate-900/50 backdrop-blur-sm animate-in slide-in-from-top duration-500">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg flex items-center justify-center transition-transform duration-300 hover:scale-110 hover:rotate-3">
              <div className="text-white font-bold text-lg">R</div>
            </div>
            <div>
              <div className="text-xl font-bold text-white font-serif">Revolt Motors</div>
              <div className="text-xs text-slate-400">AI Voice Assistant</div>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-slate-800/50 px-3 py-1.5 rounded-full transition-all duration-300 hover:bg-slate-700/50">
            <div
              className={`w-2 h-2 rounded-full ${getConnectionStatusColor()} ${connectionState === "connected" ? "animate-pulse" : ""}`}
            />
            <span className="text-xs text-slate-300 capitalize font-medium">{connectionState}</span>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={toggleMute}
            className="text-slate-400 hover:text-white hover:bg-slate-800/50 rounded-full w-9 h-9 p-0 transition-all duration-300 hover:scale-110"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      <div
        className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth
        scrollbar-thin scrollbar-track-slate-800/30 scrollbar-thumb-emerald-600/50 
        hover:scrollbar-thumb-emerald-500/70 scrollbar-thumb-rounded-full scrollbar-track-rounded-full"
      >
        {messages.length === 0 ? (
          <div className="text-center text-slate-400 mt-32 animate-in fade-in duration-1000 delay-300">
            <div className="w-16 h-16 bg-gradient-to-br from-emerald-500/20 to-teal-600/20 rounded-full flex items-center justify-center mx-auto mb-4 animate-in zoom-in duration-700 delay-500">
              <Mic className="w-8 h-8 text-emerald-400 animate-pulse" />
            </div>
            <div className="text-xl mb-3 text-slate-300 font-medium animate-in slide-in-from-bottom duration-500 delay-700">
              Welcome to Revolt Motors
            </div>
            <div className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed animate-in slide-in-from-bottom duration-500 delay-900">
              Ask me anything about our electric motorcycles, specifications, pricing, or features. You can type or use
              voice commands.
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <div
              key={message.id}
              className={`flex ${message.type === "user" ? "justify-end" : "justify-start"} animate-in slide-in-from-bottom duration-500`}
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <div className={`max-w-xs lg:max-w-md ${message.type === "user" ? "ml-12" : "mr-12"}`}>
                <Card
                  className={`p-4 shadow-lg border-0 transition-all duration-300 hover:shadow-xl hover:scale-[1.02] ${
                    message.type === "user"
                      ? "bg-gradient-to-br from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500"
                      : "bg-slate-800/80 text-slate-100 backdrop-blur-sm hover:bg-slate-700/80"
                  }`}
                >
                  <div className="text-sm leading-relaxed whitespace-pre-line">
                    {cleanDisplayText(message.content)
                      .split("\n\n")
                      .map((paragraph, index) => (
                        <div key={index} className={index > 0 ? "mt-3" : ""}>
                          {paragraph.split("\n").map((line, lineIndex) => (
                            <div key={lineIndex} className={lineIndex > 0 ? "mt-1" : ""}>
                              {line}
                            </div>
                          ))}
                        </div>
                      ))}
                  </div>
                  <div className="text-xs opacity-60 mt-3 font-medium">
                    {new Date(message.timestamp).toLocaleTimeString()}
                  </div>
                </Card>
              </div>
            </div>
          ))
        )}

        {isAISpeaking && (
          <div className="flex justify-start animate-in slide-in-from-left duration-300">
            <div className="mr-12 max-w-xs">
              <Card className="bg-slate-800/80 text-slate-100 p-4 backdrop-blur-sm border-0 shadow-lg hover:shadow-xl transition-all duration-300">
                <div className="flex items-center space-x-3">
                  <div className="flex space-x-1">
                    <div className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" />
                    <div
                      className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce"
                      style={{ animationDelay: "0.1s" }}
                    />
                    <div
                      className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce"
                      style={{ animationDelay: "0.2s" }}
                    />
                  </div>
                  <div className="text-sm font-medium">Speaking...</div>
                </div>
              </Card>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="p-6 border-t border-slate-700/50 bg-slate-900/30 backdrop-blur-sm animate-in slide-in-from-bottom duration-500 delay-200">
        <div className="flex flex-col items-center space-y-6">
          <div className="w-full max-w-lg">
            <div className="flex space-x-3">
              <Input
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Ask about our electric motorcycles..."
                className="bg-slate-800/50 border-slate-600/50 text-white placeholder-slate-400 h-12 px-4 rounded-xl backdrop-blur-sm focus:border-emerald-500/50 focus:ring-emerald-500/20 transition-all duration-300 focus:scale-[1.02] focus:shadow-lg"
                onKeyPress={(e) => e.key === "Enter" && handleTextSubmit()}
              />
              <Button
                onClick={handleTextSubmit}
                disabled={!textInput.trim() || connectionState !== "connected"}
                className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 h-12 px-6 rounded-xl shadow-lg transition-all duration-300 disabled:opacity-50 hover:scale-105 hover:shadow-xl active:scale-95"
              >
                <Send className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1" />
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center space-y-3">
            <div className="text-xs text-slate-500 font-medium animate-pulse">or tap to speak</div>
            <Button
              onClick={startRecording}
              disabled={connectionState !== "connected"}
              className={`w-20 h-20 rounded-full ${getRecordingButtonColor()} text-white shadow-xl transition-all duration-300 transform hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed border-4 border-white/10 hover:shadow-2xl`}
            >
              {recordingState === "recording" ? (
                <MicOff className="w-8 h-8 animate-pulse" />
              ) : (
                <Mic className="w-8 h-8 transition-transform duration-200 hover:scale-110" />
              )}
            </Button>

            {speechError && (
              <div className="text-xs text-red-400 text-center max-w-xs bg-red-500/10 px-3 py-2 rounded-lg border border-red-500/20 animate-in slide-in-from-bottom duration-300 animate-pulse">
                {speechError}
              </div>
            )}
          </div>

          <div className="text-center">
            <div className="text-sm text-slate-400 font-medium transition-all duration-300">
              {connectionState === "connected" ? (
                <span className="text-emerald-400 animate-pulse">🟢 Ready to chat</span>
              ) : (
                <span className="text-yellow-400 animate-bounce">🟡 Connecting...</span>
              )}
            </div>
            {connectionState !== "connected" && (
              <div className="text-xs text-red-400 mt-2 bg-red-500/10 px-3 py-1 rounded-full border border-red-500/20 animate-in slide-in-from-bottom duration-300">
                {connectionState === "connecting" ? "Connecting to server..." : "Connection failed - please refresh"}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
