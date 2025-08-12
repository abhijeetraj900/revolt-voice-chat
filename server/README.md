# Revolt Voice Chat Server

Backend server for the Revolt Motors voice chat application using Google's Gemini Live API.

## Setup

1. Install dependencies:
\`\`\`bash
npm install
\`\`\`

2. Create a `.env` file based on `.env.example` and add your Gemini API key:
\`\`\`bash
cp .env.example .env
\`\`\`

3. Get your API key from [Google AI Studio](https://aistudio.google.com) and add it to the `.env` file.

4. Start the development server:
\`\`\`bash
npm run dev
\`\`\`

The server will run on port 3001 by default.

## Features

- **Real-time Voice Chat**: Powered by Google's Gemini Live API
- **Interruption Handling**: Seamless conversation flow with interruption support
- **Voice Activity Detection**: Automatic detection of user speech
- **Revolt Motors Knowledge**: Comprehensive information about latest 2024 models
- **Audio Streaming**: Low-latency audio processing and response

## API Endpoints

- `GET /health` - Health check endpoint
- WebSocket connection on the same port for real-time audio streaming

## WebSocket Events

### Client to Server:
- `start_session` - Initialize a new Gemini Live session
- `audio_stream` - Send real-time audio data
- `audio_end` - Signal end of audio input
- `interruption` - Request interruption of AI response
- `voice_activity` - Voice activity detection data
- `end_session` - End the current session

### Server to Client:
- `session_started` - Session initialization confirmation
- `audio_response` - AI audio response
- `text_response` - AI text response (fallback)
- `interruption_acknowledged` - Interruption handling confirmation
- `error` - Error messages

## Revolt Motors Information

The AI assistant is configured with comprehensive knowledge about:

### Latest Models (2024):
- **RV1**: ₹84,990 - 100km range, 70kmph top speed
- **RV1+**: ₹99,990 - 160km range, fast charging
- **RV400**: ₹1.50 lakh - 160km range, 85kmph top speed
- **RV300**: ₹98,000 - 180km range, 65kmph top speed

### Key Features:
- AI-enabled technology
- Swappable battery system
- Mobile app integration
- Multiple riding modes
- Fast charging capabilities

## Environment Variables

- `GEMINI_API_KEY` - Your Google AI Studio API key
- `GEMINI_MODEL` - Model to use (default: gemini-2.0-flash-live-001)
- `PORT` - Server port (default: 3001)
- `NODE_ENV` - Environment (development/production)
