# Project Pastra - Client Application

This README provides details about the client-side component of Project Pastra. The client is a web application built with TypeScript, PixiJS, and HTML/CSS, designed to interact with the backend server and Google's Gemini API to provide a multimodal chat experience with Live2D character animation.

## Overview

The client application is responsible for:

- **User Interface (UI):** Providing a responsive and intuitive web interface for users to interact with the AI. This includes both a development UI (`index.html`) and a mobile-optimized UI (`mobile.html`).
- **Live2D Character Display:** Rendering and animating a Live2D (Cubism) character model with:
    - Real-time lip-sync based on audio output
    - Automatic blinking animation
    - Expression support (happy, sad, angry, etc.)
    - Idle animations
- **Input Handling:** Capturing user inputs including:
    - Voice input via microphone using WebAudio API.
    - Text input from text fields.
    - Webcam and screen sharing video streams via MediaStream API.
- **Output Rendering:** Displaying AI responses, including:
    - Text responses in a chat-like interface.
    - Audio responses played back using WebAudio API with lip-sync to the character.
    - Video streams from webcam and screen sharing.
- **WebSocket Communication:** Establishing and managing a WebSocket connection with the backend server (`server` component) to send user inputs and receive AI responses in real-time.
- **Media Processing:** Handling audio recording, audio streaming, and video capture for multimedia interactions.

## Key Components

The `client` directory is structured into several key components:

- **`index.html`**: The main HTML file for the **development user interface**. This UI includes more detailed logging and debugging features for development and testing.
- **`mobile.html`**: The HTML file for the **production, mobile-optimized user interface**. This UI is designed for a cleaner and more streamlined user experience, especially on mobile devices.
- **`styles/`**: Contains CSS stylesheets for both the development (`style.css`) and mobile (`mobile-style.css`) UIs.
- **`src/`**: Holds all the TypeScript/JavaScript source code, organized into subdirectories:
    - **`api/`**: Contains modules for API communication:
        - **`gemini-api.js`**: Handles WebSocket connection and communication with the backend server.
    - **`audio/`**: Contains modules for audio processing:
        - **`audio-recorder.js`**: Handles audio recording from the microphone.
        - **`audio-recording-worklet.js`**: AudioWorklet processor for real-time audio processing.
        - **`audio-streamer.js`**: Handles streaming and playback of audio received from the server.
        - **`audioworklet-registry.js`**: Manages AudioWorklet module registration.
    - **`character/`**: Contains the Live2D character rendering system:
        - **`live2d/`**: Live2D integration modules:
            - **`Live2DViewer.ts`**: Main viewer class managing the PixiJS application and Live2D model.
            - **`Live2DModel.ts`**: Model wrapper with lip-sync, expressions, and auto-blink.
            - **`index.ts`**: Module exports.
    - **`media/`**: Contains modules for media handling:
        - **`media-handler.js`**: Manages webcam and screen sharing functionalities.
    - **`utils/`**: Contains utility functions:
        - **`utils.js`**: Helper functions for audio and data conversion.
- **`assets/`**: Contains static assets:
    - **`live2d/`**: Live2D model files (see setup instructions below)
    - **`favicon.ico`**: Application favicon
- **`cloudbuild.yaml`**: Cloud Build configuration file for deployment.
- **`Dockerfile`**: Dockerfile for building the container image.
- **`nginx.conf`**: Nginx configuration for serving the application.

## Technologies Used

The client application leverages the following web technologies:

- **TypeScript/JavaScript (ES6+):** For all client-side logic, interaction handling, and API communication.
- **PixiJS:** A powerful 2D rendering engine for WebGL/Canvas rendering of the Live2D character.
- **pixi-live2d-display:** Library for rendering Live2D Cubism models in PixiJS.
- **HTML5:** For structuring the user interface.
- **CSS3:** For styling the user interface and ensuring responsiveness.
- **WebAudio API:** For capturing audio from the microphone, processing audio data, and playing back audio responses.
- **MediaStream API:** For accessing webcam and screen sharing video streams.
- **WebSocket API:** For real-time, bidirectional communication with the backend server.
- **EventEmitter3:** For event handling between components.
- **Vite:** Modern build tool for development and production builds.

## Live2D Character Setup

### Adding a Live2D Model

1. **Obtain a Live2D Model**: You need a Live2D Cubism model (Cubism 4 `.model3.json` or Cubism 2 `.model.json` format).
   
   Free sample models are available from:
   - [Live2D Cubism SDK](https://www.live2d.com/en/sdk/download/native/) (includes Hiyori, Mark samples)
   - [Live2D Free Material](https://www.live2d.com/en/learn/sample/)

2. **Place the Model Files**: Copy your model folder to `client/assets/live2d/`:
   ```
   client/assets/live2d/
   └── your_model/
       ├── your_model.model3.json
       ├── your_model.moc3
       ├── textures/
       ├── motions/ (optional)
       └── expressions/ (optional)
   ```

3. **Update the Model Path**: Edit `client/src/main.ts` to point to your model:
   ```typescript
   const modelUrl = '/assets/live2d/your_model/your_model.model3.json';
   await viewer.loadLive2DModel(modelUrl, audioContext);
   ```

4. **Customize Parameters (if needed)**: If your model uses non-standard parameter names for mouth/eye controls, update `Live2DModel.ts`.

See `assets/live2d/README.md` for detailed model setup instructions.

### Live2D Licensing

**Important**: Live2D models and SDK have specific licensing requirements:
- **Free License**: For non-commercial/indie use (annual revenue < 10M JPY)
- **Publication License**: Required for commercial use with significant revenue

See: https://www.live2d.com/en/sdk/license/

## Project Structure

```
client/
├── assets/
│   ├── live2d/           # Live2D model files
│   │   └── README.md     # Model setup instructions
│   └── favicon.ico
├── src/
│   ├── api/
│   │   └── gemini-api.js
│   ├── audio/
│   │   ├── audio-recorder.js
│   │   ├── audio-recording-worklet.js
│   │   ├── audio-streamer.js
│   │   └── audioworklet-registry.js
│   ├── character/
│   │   └── live2d/
│   │       ├── Live2DViewer.ts
│   │       ├── Live2DModel.ts
│   │       └── index.ts
│   ├── media/
│   │   └── media-handler.js
│   ├── utils/
│   │   └── utils.js
│   └── main.ts
├── styles/
│   ├── mobile-style.css
│   └── style.css
├── index.html
├── mobile.html
├── package.json
├── tsconfig.json
├── vite.config.js
├── cloudbuild.yaml
├── Dockerfile
├── nginx.conf
└── README.md
```

## Development

### Prerequisites

- Node.js 18+ and npm
- A running backend server

### Local Development Setup

1. **Install dependencies:**
   ```bash
   cd client
   npm install
   ```

2. **Start the development server:**
   ```bash
   npm run dev
   ```
   This will start the Vite development server on `http://localhost:5173`.

3. **Ensure the backend server is running** at `ws://localhost:8081` (or update the WebSocket endpoint in `main.ts`).

4. **Add a Live2D model** following the setup instructions above.

### Building for Production

```bash
npm run build
```

The built files will be in the `dist/` directory.

### Running Production Build Locally

```bash
npm run preview
```

## Character Features

### Lip Sync

The Live2D character automatically syncs mouth movements with audio output from the AI. The system:
- Analyzes audio volume in real-time using Web Audio API
- Maps volume levels to mouth opening parameters
- Supports various parameter naming conventions used by different models

### Auto-Blink

The character automatically blinks at random intervals (2-6 seconds) for a natural appearance. Blinking can be disabled programmatically during certain expressions.

### Expressions

Supported expression presets:
- `neutral` - Default expression
- `happy` - Joy/happiness
- `angry` - Anger
- `sad` - Sadness
- `relaxed` - Calm/relaxed
- `surprised` - Surprise

### Motions

The viewer supports playing motion animations:
- `idle` - Default idle/breathing animation
- Custom motions defined in your model

## Troubleshooting

### Live2D Model Not Loading

1. Check browser console for error messages
2. Verify the model path is correct
3. Ensure all model files (moc3, textures) are accessible
4. Check if the model format is supported (Cubism 2 or 4)

### Lip Sync Not Working

1. Verify your model has mouth parameters (ParamMouthOpenY or similar)
2. Check if audio is being properly streamed
3. The analyser connection may take a few seconds after model load

### WebSocket Connection Issues

- Verify the backend server is running at the expected endpoint
- Check browser console for CORS or connection errors
- Ensure no firewall is blocking WebSocket connections

### Performance Issues

- Live2D rendering requires WebGL support
- Large or complex models may impact performance on mobile devices
- Consider using lower-resolution textures for mobile deployments

## Further Information

For more detailed information about the backend server, tool integrations, and deployment to Google Cloud, refer to:

- **Main Project README (`README.md` in the project root):** Project overview and architecture.
- **Server README (`server/README.md`):** Server component details and deployment.
- **Cloud Functions README (`cloud-functions/README.md`):** Cloud Function tools setup.
