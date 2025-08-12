# Revolt Voice Chat - Deployment Guide

## Performance Optimizations Implemented

### Backend Optimizations:
- **Connection Management**: Automatic cleanup of dead connections
- **Memory Management**: Limited audio buffer sizes and automatic cleanup
- **Response Time Optimization**: Reduced processing timeouts from 500ms to 300ms
- **API Timeout Handling**: 10-second timeout for Gemini API calls
- **Performance Monitoring**: Real-time metrics collection and analysis
- **WebSocket Optimization**: Compression settings optimized for real-time audio

### Frontend Optimizations:
- **Audio Processing**: Optimized Web Audio API usage
- **Memory Cleanup**: Proper cleanup of audio contexts and streams
- **Connection Quality Monitoring**: Real-time latency and quality metrics
- **Error Recovery**: Automatic reconnection and error handling

## Deployment Steps

### 1. Server Deployment

\`\`\`bash
# Install dependencies
cd server
npm install

# Set environment variables
export GEMINI_API_KEY="your_api_key_here"
export GEMINI_MODEL="gemini-2.0-flash-live-001"
export PORT=3001
export NODE_ENV=production

# Start server
npm start
\`\`\`

### 2. Frontend Deployment

\`\`\`bash
# Build the Next.js application
npm run build

# Start production server
npm start
\`\`\`

### 3. Performance Monitoring

Access performance metrics at:
- Health check: `GET /health`
- Detailed metrics: `GET /metrics`

### 4. Production Considerations

- **SSL/TLS**: Use HTTPS for production deployment
- **Load Balancing**: Consider multiple server instances for high traffic
- **CDN**: Use CDN for static assets
- **Monitoring**: Set up alerts for high latency or error rates
- **Scaling**: Monitor connection counts and scale accordingly

## Performance Benchmarks

Target performance metrics:
- **Latency**: < 300ms average response time
- **Memory Usage**: < 500MB per server instance
- **Error Rate**: < 5% of total requests
- **Connection Quality**: > 95% "good" or "excellent" ratings

## Troubleshooting

### High Latency Issues:
1. Check Gemini API response times
2. Verify network connectivity
3. Monitor server resource usage
4. Consider reducing audio chunk sizes

### Memory Issues:
1. Monitor audio buffer sizes
2. Check for connection leaks
3. Verify proper cleanup of audio contexts
4. Consider implementing connection limits

### Audio Quality Issues:
1. Check microphone permissions
2. Verify audio codec support
3. Monitor network bandwidth
4. Test with different browsers
