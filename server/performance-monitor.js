// Performance monitoring utilities for Revolt Voice Chat

class PerformanceMonitor {
  constructor() {
    this.metrics = {
      connections: 0,
      activeConnections: 0,
      totalMessages: 0,
      audioChunksProcessed: 0,
      averageResponseTime: 0,
      errors: 0,
      interruptions: 0,
      memoryUsage: 0,
    }

    this.responseTimes = []
    this.maxResponseTimeHistory = 100 // Keep last 100 response times

    // Start monitoring
    this.startMonitoring()
  }

  startMonitoring() {
    // Monitor memory usage every 30 seconds
    setInterval(() => {
      const memUsage = process.memoryUsage()
      this.metrics.memoryUsage = Math.round(memUsage.heapUsed / 1024 / 1024) // MB

      // Log performance metrics
      console.log("Performance Metrics:", {
        activeConnections: this.metrics.activeConnections,
        avgResponseTime: `${this.metrics.averageResponseTime}ms`,
        memoryUsage: `${this.metrics.memoryUsage}MB`,
        totalMessages: this.metrics.totalMessages,
        errorRate: `${((this.metrics.errors / this.metrics.totalMessages) * 100).toFixed(2)}%`,
      })
    }, 30000)
  }

  recordConnection() {
    this.metrics.connections++
    this.metrics.activeConnections++
  }

  recordDisconnection() {
    this.metrics.activeConnections = Math.max(0, this.metrics.activeConnections - 1)
  }

  recordMessage() {
    this.metrics.totalMessages++
  }

  recordAudioChunk() {
    this.metrics.audioChunksProcessed++
  }

  recordResponseTime(startTime) {
    const responseTime = Date.now() - startTime
    this.responseTimes.push(responseTime)

    // Keep only recent response times
    if (this.responseTimes.length > this.maxResponseTimeHistory) {
      this.responseTimes.shift()
    }

    // Calculate average
    this.metrics.averageResponseTime = Math.round(
      this.responseTimes.reduce((sum, time) => sum + time, 0) / this.responseTimes.length,
    )

    return responseTime
  }

  recordError() {
    this.metrics.errors++
  }

  recordInterruption() {
    this.metrics.interruptions++
  }

  getMetrics() {
    return {
      ...this.metrics,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }
  }

  // Performance optimization recommendations
  getOptimizationRecommendations() {
    const recommendations = []

    if (this.metrics.averageResponseTime > 2000) {
      recommendations.push("High response time detected. Consider optimizing Gemini API calls.")
    }

    if (this.metrics.memoryUsage > 500) {
      recommendations.push("High memory usage. Check for memory leaks in audio processing.")
    }

    if (this.metrics.errors / this.metrics.totalMessages > 0.05) {
      recommendations.push("High error rate. Review error handling and API reliability.")
    }

    return recommendations
  }
}

module.exports = PerformanceMonitor
