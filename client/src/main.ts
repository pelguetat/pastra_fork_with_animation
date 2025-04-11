// Import necessary modules - Vite will handle resolution
import EventEmitter3 from 'eventemitter3'; // Assuming eventemitter3 is installed or loaded globally
import { AudioRecorder } from './audio/audio-recorder.js';
import { AudioStreamer } from './audio/audio-streamer.js';
import { MediaHandler } from './media/media-handler.js';
import { GeminiAPI } from './api/gemini-api.js';
import { base64ToArrayBuffer } from './utils/utils.js';
import { Viewer } from './character/features/vrmViewer/viewer.js';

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
  const viewer = new Viewer();

  let isRecording = false;
  let hasShownSpeakingMessage = false;
  let currentTurn = 0;
  let lastAudioTurn = -1;

  // --- Setup --- 

  // Initialize media handler
  mediaHandler.initialize(videoPreview);

  // Initialize Character Viewer
  viewer.setup(characterCanvas);
  
  // Pass the main audioContext when loading the VRM
  viewer.loadVrm('/assets/default.vrm', audioContext); 

  // --- Remove analyser setup related to viewer itself --- 
  // viewer.setupAudioAnalyser(audioContext); 

  // --- Connect AudioStreamer to Model's LipSync analyser --- 
  // We need to wait until the model and its lip sync are loaded.
  // Let's poll or use a promise if the model loading provides one.
  // For simplicity, using a timeout loop here - consider a better mechanism.
  let connectAttempts = 0;
  const maxConnectAttempts = 20; // ~5 seconds
  function connectAudioToModelAnalyser() {
    if (viewer.model?.lipSyncAnalyser) {
      audioStreamer.connectAnalyser(viewer.model.lipSyncAnalyser);
      console.log("AudioStreamer connected to Model's LipSync Analyser.");
    } else if (connectAttempts < maxConnectAttempts) {
      connectAttempts++;
      console.log(`Model analyser not ready, retrying (${connectAttempts}/${maxConnectAttempts})...`);
      setTimeout(connectAudioToModelAnalyser, 250);
    } else {
       console.error("Failed to connect AudioStreamer: Model analyser node not found after timeout.");
    }
  }
  // Start the connection attempt after a short delay to allow model loading to begin
  setTimeout(connectAudioToModelAnalyser, 500);

  // --- Remove old connection logic --- 
  /*
  if (viewer.analyser) {
    audioStreamer.connectAnalyser(viewer.analyser);
  } else {
    console.error('Viewer analyser node not ready after setup');
  }
  */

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
        // viewer.setResponseActive(true); // Remove this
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
    // viewer.setResponseActive(false); // Remove this
  };

  apiAny.onInterrupted = (data: any) => { // Add type
    logMessage('Gemini: Response interrupted');
    api.isSpeaking = false;
    audioStreamer.stop();  // Stop current playback and clear queue
    interruptButton.style.display = 'none';
    // viewer.setResponseActive(false); // Remove this
    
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
        interruptButton.style.display = 'none';
        // viewer.setResponseActive(false); // Remove this
        logMessage('System: Interrupted model speech');
        // api.sendInterrupt(); // Commented out - Method seems missing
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
      // Check error type before accessing message
      if (error instanceof Error) {
        logMessage('Error: ' + error.message);
      } else {
        logMessage('Error: An unknown error occurred during recording setup.');
      }
    }
  }

  function stopRecording() {
    if (!isRecording) return; // Avoid stopping if not recording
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
    // Don't set api.isSpeaking = false here, let onTurnComplete handle it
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
        // viewer.setResponseActive(false); // Remove this
        logMessage('System: Interrupted model speech by text input');
        // api.sendInterrupt(); // Commented out - Method seems missing
    }

    // Send text message
    currentTurn++; // Increment turn for text messages too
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
          // viewer.setResponseActive(false); // Remove this
          logMessage('System: Interrupted model speech manually');
          // api.sendInterrupt(); // Commented out - Method seems missing
      }
  };

  // Initial log message
  logMessage("System: Initializing...");

}); // End DOMContentLoaded 