const express = require("express")
const cors = require("cors")
const WebSocket = require("ws")
const { GoogleGenerativeAI } = require("@google/generative-ai")
const { SYSTEM_INSTRUCTIONS, RESPONSE_GUIDELINES } = require("./gemini-config")
const PerformanceMonitor = require("./performance-monitor")
require("dotenv").config()

const app = express()
const PORT = process.env.PORT || 3001

// Initialize performance monitoring
const performanceMonitor = new PerformanceMonitor()

// Middleware
app.use(cors())
app.use(express.json())

// Initialize Gemini AI with proper error handling
let genAI
try {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY environment variable is required")
  }
  genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  console.log("✅ Gemini AI initialized successfully")
} catch (error) {
  console.error("❌ Failed to initialize Gemini AI:", error.message)
  process.exit(1)
}

// WebSocket server for real-time audio streaming
const server = require("http").createServer(app)
const wss = new WebSocket.Server({
  server,
  // WebSocket optimization settings
  perMessageDeflate: {
    zlibDeflateOptions: {
      level: 1, // Fast compression for real-time audio
    },
  },
  maxPayload: 1024 * 1024, // 1MB max payload
})

// Store active connections and their Gemini sessions
const connections = new Map()

// Connection cleanup interval
setInterval(() => {
  connections.forEach((connection, ws) => {
    if (ws.readyState === WebSocket.CLOSED) {
      connections.delete(ws)
      performanceMonitor.recordDisconnection()
    }
  })
}, 30000) // Clean up every 30 seconds

wss.on("connection", (ws) => {
  console.log("New WebSocket connection established")
  performanceMonitor.recordConnection()

  // Initialize Gemini Live session for this connection
  const sessionId = Date.now().toString()
  connections.set(ws, {
    sessionId,
    geminiModel: null,
    isActive: false,
    audioBuffer: [], // Buffer for streaming audio chunks
    streamTimeout: null,
    isAISpeaking: false, // Track AI speaking state
    currentAudioResponse: null, // Track current audio response
    interruptionRequested: false, // Track interruption requests
    voiceActive: false, // Track voice activity status
    voiceLevel: 0, // Track voice activity level
    // Performance tracking per connection
    lastActivity: Date.now(),
    messageCount: 0,
    errorCount: 0,
  })

  // Connection heartbeat
  const heartbeat = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.ping()
    } else {
      clearInterval(heartbeat)
    }
  }, 30000)

  ws.on("pong", () => {
    const connection = connections.get(ws)
    if (connection) {
      connection.lastActivity = Date.now()
    }
  })

  ws.on("message", async (message) => {
    const startTime = Date.now()

    try {
      console.log("🔍 Raw message received:", message.toString())

      const data = JSON.parse(message)
      console.log("📥 Parsed message:", data)

      performanceMonitor.recordMessage()

      const connection = connections.get(ws)
      if (connection) {
        connection.messageCount++
        connection.lastActivity = Date.now()
      }

      switch (data.type) {
        case "start_session":
          await handleStartSession(ws, data)
          break
        case "text_message":
          console.log("✅ Processing text_message:", data.text)
          await handleTextMessage(ws, data)
          break
        case "audio_stream":
          performanceMonitor.recordAudioChunk()
          await handleAudioStream(ws, data)
          break
        case "audio_end":
          await handleAudioEnd(ws, data)
          break
        case "audio_chunk":
          performanceMonitor.recordAudioChunk()
          await handleAudioStream(ws, data)
          break
        case "interruption":
          performanceMonitor.recordInterruption()
          await handleInterruption(ws, data)
          break
        case "voice_activity":
          await handleVoiceActivity(ws, data)
          break
        case "end_session":
          await handleEndSession(ws)
          break
        default:
          console.log("Unknown message type:", data.type)
      }

      // Record response time
      performanceMonitor.recordResponseTime(startTime)
    } catch (error) {
      console.error("❌ Error processing message:", error.message)
      console.error("❌ Full error:", error)
      performanceMonitor.recordError()

      const connection = connections.get(ws)
      if (connection) {
        connection.errorCount++
      }

      ws.send(
        JSON.stringify({
          type: "error",
          message: error.message,
          timestamp: Date.now(),
        }),
      )
    }
  })

  ws.on("close", () => {
    console.log("WebSocket connection closed")
    const connection = connections.get(ws)
    if (connection) {
      if (connection.streamTimeout) {
        clearTimeout(connection.streamTimeout)
      }
      performanceMonitor.recordDisconnection()
    }
    connections.delete(ws)
    clearInterval(heartbeat)
  })

  ws.on("error", (error) => {
    console.error("WebSocket error:", error)
    performanceMonitor.recordError()
    connections.delete(ws)
    clearInterval(heartbeat)
  })
})

// Enhanced audio streaming with performance optimization
async function handleAudioStream(ws, data) {
  try {
    const connection = connections.get(ws)

    if (!connection || !connection.geminiModel || !connection.isActive) {
      throw new Error("No active Gemini session")
    }

    // Check if AI is currently speaking and handle interruption
    if (connection.isAISpeaking && !connection.interruptionRequested) {
      connection.interruptionRequested = true
      await handleInterruption(ws, { type: "auto_interruption", reason: "user_speaking" })
    }

    // Optimize buffer management
    connection.audioBuffer.push({
      audio: data.audio,
      mimeType: data.mimeType,
      timestamp: data.timestamp,
    })

    // Limit buffer size to prevent memory issues
    if (connection.audioBuffer.length > 20) {
      connection.audioBuffer.shift() // Remove oldest chunk
    }

    // Clear existing timeout
    if (connection.streamTimeout) {
      clearTimeout(connection.streamTimeout)
    }

    // Reduced timeout for better responsiveness
    connection.streamTimeout = setTimeout(async () => {
      await processBufferedAudio(ws)
    }, 300) // Reduced from 500ms to 300ms
  } catch (error) {
    console.error("Error handling audio stream:", error)
    ws.send(
      JSON.stringify({
        type: "error",
        message: "Failed to process audio stream",
      }),
    )
  }
}

// Optimized audio processing with better error handling
async function processBufferedAudio(ws) {
  const startTime = Date.now()

  try {
    const connection = connections.get(ws)

    if (!connection || !connection.geminiModel || connection.audioBuffer.length === 0) {
      return
    }

    // Skip processing if interruption was requested
    if (connection.interruptionRequested) {
      connection.audioBuffer = []
      connection.interruptionRequested = false
      return
    }

    // For now, we'll use a text-based approach since Gemini Live API requires special setup
    // Convert audio to text using Web Speech API on frontend, then process text

    // Simulate processing the audio (in real implementation, you'd transcribe the audio)
    const prompt = "User is speaking about Revolt Motors. Please respond helpfully about our electric motorcycles."

    const result = await connection.geminiModel.generateContent(prompt)
    const response = await result.response
    const text = response.text()

    // Clear buffer
    connection.audioBuffer = []

    if (text && !connection.interruptionRequested) {
      // Send text response (frontend will convert to speech)
      ws.send(
        JSON.stringify({
          type: "text_response",
          text: text,
          timestamp: Date.now(),
          processingTime: Date.now() - startTime,
        }),
      )
    }
  } catch (error) {
    console.error("❌ Error processing audio:", error)

    // Clear buffer on error
    const connection = connections.get(ws)
    if (connection) {
      connection.audioBuffer = []
    }

    ws.send(
      JSON.stringify({
        type: "error",
        message: "Failed to process audio",
        details: error.message,
        processingTime: Date.now() - startTime,
      }),
    )
  }
}

async function handleStartSession(ws, data) {
  try {
    const connection = connections.get(ws)
    if (!connection) return

    // Test API key first
    try {
      const testModel = genAI.getGenerativeModel({ model: "gemini-pro" })
      await testModel.generateContent("test")
    } catch (apiError) {
      throw new Error(`Gemini API authentication failed: ${apiError.message}`)
    }

    // Initialize Gemini model for text generation (fallback)
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-pro",
      systemInstruction: SYSTEM_INSTRUCTIONS,
    })

    connection.geminiModel = model
    connection.isActive = true

    ws.send(
      JSON.stringify({
        type: "session_started",
        sessionId: connection.sessionId,
        timestamp: Date.now(),
      }),
    )

    console.log(`✅ Session started: ${connection.sessionId}`)
  } catch (error) {
    console.error("❌ Error starting session:", error)
    ws.send(
      JSON.stringify({
        type: "error",
        message: "Failed to start session",
        details: error.message,
      }),
    )
  }
}

async function handleAudioEnd(ws, data) {
  try {
    const connection = connections.get(ws)
    if (!connection) return

    // Process any remaining buffered audio
    if (connection.audioBuffer.length > 0) {
      await processBufferedAudio(ws)
    }

    // Clear any pending timeouts
    if (connection.streamTimeout) {
      clearTimeout(connection.streamTimeout)
      connection.streamTimeout = null
    }
  } catch (error) {
    console.error("Error handling audio end:", error)
  }
}

async function handleAudioChunk(ws, data) {
  // This is handled by handleAudioStream for real-time streaming
  await handleAudioStream(ws, data)
}

async function handleInterruption(ws, data) {
  try {
    const connection = connections.get(ws)
    if (!connection) return

    console.log(`Interruption requested: ${data.reason}`)

    // Stop current AI audio generation/playback
    connection.isAISpeaking = false
    connection.currentAudioResponse = null
    connection.interruptionRequested = true

    // Clear audio buffer
    connection.audioBuffer = []

    // Clear any pending timeouts
    if (connection.streamTimeout) {
      clearTimeout(connection.streamTimeout)
      connection.streamTimeout = null
    }

    // Send acknowledgment
    ws.send(
      JSON.stringify({
        type: "interruption_acknowledged",
        reason: data.reason,
        timestamp: Date.now(),
      }),
    )

    // Reset interruption flag after a short delay
    setTimeout(() => {
      if (connection) {
        connection.interruptionRequested = false
      }
    }, 500)
  } catch (error) {
    console.error("Error handling interruption:", error)
  }
}

async function handleVoiceActivity(ws, data) {
  try {
    const connection = connections.get(ws)
    if (!connection) return

    // If user starts speaking while AI is speaking, trigger auto-interruption
    if (data.isActive && connection.isAISpeaking && !connection.interruptionRequested) {
      await handleInterruption(ws, {
        type: "interruption",
        reason: "voice_activity_detected",
      })
    }

    // Update voice activity status
    connection.voiceActive = data.isActive
    connection.voiceLevel = data.level || 0
  } catch (error) {
    console.error("Error handling voice activity:", error)
  }
}

async function handleEndSession(ws) {
  try {
    const connection = connections.get(ws)
    if (!connection) return

    // Clean up session
    connection.isActive = false
    connection.geminiModel = null
    connection.audioBuffer = []
    connection.isAISpeaking = false

    if (connection.streamTimeout) {
      clearTimeout(connection.streamTimeout)
    }

    ws.send(
      JSON.stringify({
        type: "session_ended",
        sessionId: connection.sessionId,
        timestamp: Date.now(),
      }),
    )

    console.log(`✅ Session ended: ${connection.sessionId}`)
  } catch (error) {
    console.error("❌ Error ending session:", error)
  }
}

// Added text message handler
async function handleTextMessage(ws, data) {
  const startTime = Date.now()

  try {
    console.log("🤖 Starting Gemini API call for:", data.text)

    let connection = connections.get(ws)

    if (!connection || !connection.geminiModel || !connection.isActive) {
      console.log("🔄 Auto-initializing session for text message")

      // Create connection if it doesn't exist
      if (!connection) {
        connection = {
          sessionId: `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          audioBuffer: [],
          isRecording: false,
          interruptionRequested: false,
          errorCount: 0,
          lastActivity: Date.now(),
        }
        connections.set(ws, connection)
      }

      // Initialize Gemini model
      const model = genAI.getGenerativeModel({
        model: process.env.GEMINI_MODEL || "gemini-pro",
        systemInstruction: SYSTEM_INSTRUCTIONS,
      })

      connection.geminiModel = model
      connection.isActive = true

      console.log(`✅ Session auto-initialized: ${connection.sessionId}`)
    }

    // Skip processing if interruption was requested
    if (connection.interruptionRequested) {
      connection.interruptionRequested = false
      return
    }

    console.log("📡 Sending to Gemini API...")
    const result = await connection.geminiModel.generateContent(data.text)
    const response = await result.response
    const text = response.text()

    console.log("✅ Gemini API response received:", text.substring(0, 100) + "...")

    if (text && !connection.interruptionRequested) {
      console.log("📤 Sending response to client")

      // Send text response
      ws.send(
        JSON.stringify({
          type: "text_response",
          text: text,
          timestamp: Date.now(),
          processingTime: Date.now() - startTime,
        }),
      )
    }
  } catch (error) {
    console.error("❌ Error processing text message:", error.message)
    console.error("❌ Full error:", error)

    ws.send(
      JSON.stringify({
        type: "error",
        message: "Failed to process message",
        details: error.message,
        processingTime: Date.now() - startTime,
      }),
    )
  }
}

// Performance metrics endpoint
app.get("/metrics", (req, res) => {
  const metrics = performanceMonitor.getMetrics()
  const recommendations = performanceMonitor.getOptimizationRecommendations()

  res.json({
    metrics,
    recommendations,
    connections: {
      total: connections.size,
      details: Array.from(connections.values()).map((conn) => ({
        sessionId: conn.sessionId,
        isActive: conn.isActive,
        messageCount: conn.messageCount,
        errorCount: conn.errorCount,
        lastActivity: new Date(conn.lastActivity).toISOString(),
      })),
    },
  })
})

// Enhanced health check endpoint
app.get("/health", (req, res) => {
  const health = {
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    connections: connections.size,
    performance: performanceMonitor.getMetrics(),
  }

  res.json(health)
})

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`)
})
