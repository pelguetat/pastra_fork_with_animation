// Import necessary modules - Vite will handle resolution
import { AudioRecorder } from './audio/audio-recorder.js';
import { AudioStreamer } from './audio/audio-streamer.js';
import { MediaHandler } from './media/media-handler.js';
import { GeminiAPI } from './api/gemini-api.js';
import { base64ToArrayBuffer } from './utils/utils.js';
import { Live2DViewer } from './character/live2d/index.js';

// Ensure DOM is ready
document.addEventListener('DOMContentLoaded', () => {

  // Get DOM elements
  const output = document.getElementById('output');
  const micButton = document.getElementById('micButton') as HTMLButtonElement;
  const webcamButton = document.getElementById('webcamButton') as HTMLButtonElement;
  const screenButton = document.getElementById('screenButton') as HTMLButtonElement;
  const textInput = document.getElementById('textInput') as HTMLInputElement;
  const sendButton = document.getElementById('sendButton') as HTMLButtonElement;
  const interruptButton = document.getElementById('interruptButton') as HTMLButtonElement;
  const videoPreview = document.getElementById('videoPreview') as HTMLVideoElement;
  const characterCanvas = document.getElementById('characterCanvas') as HTMLCanvasElement;

  if (!output || !micButton || !webcamButton || !screenButton || !textInput || !sendButton || !interruptButton || !videoPreview || !characterCanvas) {
    console.error('One or more essential DOM elements not found!');
    return;
  }

  // --- Initialize components --- 
  const audioRecorder = new AudioRecorder();
  const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
  const audioContext = new AudioContext({ sampleRate: 24000 });
  const audioStreamer = new AudioStreamer(audioContext);
  const mediaHandler = new MediaHandler();
  const wsEndpoint = `ws://${window.location.hostname}:8081`; // Use dynamic hostname
  const api = new GeminiAPI(wsEndpoint as any); // Cast endpoint to any as workaround
  const viewer = new Live2DViewer();

  let isRecording = false;
  let hasShownSpeakingMessage = false;
  let currentTurn = 0;
  let lastAudioTurn = -1;

  // --- Setup --- 

  // Initialize media handler
  mediaHandler.initialize(videoPreview);

  // Initialize Live2D Viewer
  viewer.setup(characterCanvas).then(async () => {
    // Load the Live2D model after setup is complete
    // Live2D model path - using mao_pro model from assets
    // You can change this to any other Live2D model in the assets folder
    // Available models: /assets/live2d-models/mao_pro/, /assets/live2d-models/shizuku/
    const modelUrl = '/assets/live2d-models/mao_pro/runtime/mao_pro.model3.json';
    
    try {
      await viewer.loadLive2DModel(modelUrl, audioContext);
      console.log('Live2D model loaded');
    } catch (error) {
      console.error('Failed to load Live2D model:', error);
      logMessage('System: Failed to load character model. Check console for details.');
    }
  });

  // --- Connect AudioStreamer to Model's LipSync analyser --- 
  // We need to wait until the model and its lip sync are loaded.
  let connectAttempts = 0;
  const maxConnectAttempts = 20; // ~5 seconds
  function connectAudioToModelAnalyser() {
    if (viewer.lipSyncAnalyser) {
      audioStreamer.connectAnalyser(viewer.lipSyncAnalyser);
      console.log("AudioStreamer connected to Live2D Model's Analyser.");
    } else if (connectAttempts < maxConnectAttempts) {
      connectAttempts++;
      console.log(`Model analyser not ready, retrying (${connectAttempts}/${maxConnectAttempts})...`);
      setTimeout(connectAudioToModelAnalyser, 250);
    } else {
       console.error("Failed to connect AudioStreamer: Model analyser node not found after timeout.");
    }
  }
  // Start the connection attempt after a short delay to allow model loading to begin
  setTimeout(connectAudioToModelAnalyser, 1000);

  const apiAny = api as any;

  // Helper to log messages
  function logMessage(message: string) {
    const messageElement = document.createElement('p');
    
    // Add specific styling based on message content
    if (message.startsWith('Function:')) {
      messageElement.className = 'function-name';
    } else if (message.startsWith('Parameters:')) {
      messageElement.className = 'function-params';
    } else if (message.startsWith('API Response:')) {
      messageElement.className = 'api-response';
    } else if (message.startsWith('Gemini:')) {
      messageElement.className = 'gemini-message';
    } else if (message.startsWith('You:')) {
      messageElement.className = 'user-message';
    }
    
    messageElement.textContent = message;
    if (output) {
      output.appendChild(messageElement);
      output.scrollTop = output.scrollHeight;
    }
  }

  // --- API Event Handlers --- 
  apiAny.onReady = () => {
    micButton.disabled = false;
    logMessage('System: Ready');
  };

  apiAny.onAudioData = async (audioData: any) => {
    try {
      if (!api.isSpeaking || lastAudioTurn !== currentTurn) {
        logMessage('Gemini: Speaking...');
        api.isSpeaking = true;
        lastAudioTurn = currentTurn;
        interruptButton.style.display = 'inline-block';
      }
      const arrayBuffer = base64ToArrayBuffer(audioData);
      audioStreamer.addPCM16(new Uint8Array(arrayBuffer));
      audioStreamer.resume();
    } catch (error) {
      console.error('Error playing audio:', error);
      logMessage('Error: Could not play audio');
    }
  };

  apiAny.onTextContent = (text: string) => {
    if (text.trim()) {
      logMessage('Gemini: ' + text);
    }
  };

  apiAny.onTurnComplete = () => {
    logMessage('Gemini: Finished speaking');
    api.isSpeaking = false;  // Reset speaking state
    audioStreamer.complete();
    interruptButton.style.display = 'none';
  };

  apiAny.onInterrupted = (data: any) => {
    logMessage('Gemini: Response interrupted');
    api.isSpeaking = false;
    audioStreamer.stop();  // Stop current playback and clear queue
    interruptButton.style.display = 'none';
    
    // Show visual feedback for interruption
    const messageElement = document.createElement('p');
    messageElement.className = 'interrupted-message';
    messageElement.textContent = 'Response interrupted by user input';
    output.appendChild(messageElement);
    output.scrollTop = output.scrollHeight;
  };

  apiAny.onFunctionCall = (data: { name: string; args: any }) => {
    logMessage('Function: ' + data.name);
    logMessage('Parameters: ' + JSON.stringify(data.args, null, 2));
  };

  apiAny.onFunctionResponse = (data: any) => {
    logMessage('API Response: ' + JSON.stringify(data, null, 2));
  };

  // --- UI Event Handlers --- 
  async function startRecording() {
    try {
      if (api.isSpeaking) {
        audioStreamer.stop();
        api.isSpeaking = false;
      }

      await audioContext.resume();
      await audioRecorder.start();
      hasShownSpeakingMessage = false;
      currentTurn++;
      
      audioRecorder.on('data', (base64Data) => {
        if (!hasShownSpeakingMessage) {
          logMessage('You: Speaking...');
          hasShownSpeakingMessage = true;
        }
        api.sendAudioChunk(base64Data);
      });

      isRecording = true;
      micButton.innerHTML = '<span class="material-symbols-outlined">stop</span>';
    } catch (error) {
      console.error('Error starting recording:', error);
      if (error instanceof Error) {
        logMessage('Error: ' + error.message);
      } else {
        logMessage('Error: An unknown error occurred during recording setup.');
      }
    }
  }

  function stopRecording() {
    if (!isRecording) return;
    audioRecorder.stop();
    isRecording = false;
    hasShownSpeakingMessage = false;
    micButton.innerHTML = '<span class="material-symbols-outlined">mic</span>';
    logMessage('You: Recording stopped.');
    
    // Stop video streams if active
    if (mediaHandler.isWebcamActive || mediaHandler.isScreenActive) {
        mediaHandler.stopAll();
        webcamButton.innerHTML = '<span class="material-symbols-outlined">videocam</span>';
        screenButton.innerHTML = '<span class="material-symbols-outlined">present_to_all</span>';
    }
    
    api.sendEndMessage();
  }

  function sendTextMessage() {
    const text = textInput.value.trim();
    if (!text) return;

    // Clear input
    textInput.value = '';

    // Log user message
    logMessage('You: ' + text);

    // If model is speaking, interrupt it
    if (api.isSpeaking) {
        audioStreamer.stop();
        api.isSpeaking = false;
        interruptButton.style.display = 'none';
        logMessage('System: Interrupted model speech by text input');
        api.sendInterrupt();
    }

    // Send text message
    currentTurn++;
    api.sendTextMessage(text);
  }

  // --- Button Click Handlers --- 
  micButton.onclick = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  sendButton.onclick = sendTextMessage;

  textInput.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
      sendTextMessage();
    }
  });

  webcamButton.onclick = async () => {
    if (mediaHandler.isWebcamActive) {
      mediaHandler.stopAll();
      webcamButton.innerHTML = '<span class="material-symbols-outlined">videocam</span>';
    } else {
      const success = await mediaHandler.startWebcam();
      if (success) {
        webcamButton.innerHTML = '<span class="material-symbols-outlined">videocam_off</span>';
        mediaHandler.startFrameCapture((base64Image: string) => {
          // Only send image if recording is active
          if (isRecording) {
             api.sendImage(base64Image);
          }
        });
      }
    }
  };

  screenButton.onclick = async () => {
    if (mediaHandler.isScreenActive) {
      mediaHandler.stopAll();
      screenButton.innerHTML = '<span class="material-symbols-outlined">present_to_all</span>';
    } else {
      const success = await mediaHandler.startScreenShare();
      if (success) {
        screenButton.innerHTML = '<span class="material-symbols-outlined">cancel_presentation</span>';
        mediaHandler.startFrameCapture((base64Image: string) => {
          // Only send image if recording is active
          if (isRecording) {
             api.sendImage(base64Image);
          }
        });
      }
    }
  };

  interruptButton.onclick = () => {
      if (api.isSpeaking) {
          audioStreamer.stop();
          api.isSpeaking = false;
          interruptButton.style.display = 'none';
          logMessage('System: Interrupted model speech manually');
      }
  };

  // Initial log message
  logMessage("System: Initializing...");

}); // End DOMContentLoaded
