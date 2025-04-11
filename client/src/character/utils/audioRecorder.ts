import EventEmitter from 'eventemitter3';
import { createWorkletFromSrc } from './audioworklet-registry';
import { audioContext } from './utils';

interface AudioRecorderEvents {
    data: (base64Data: string) => void;
}

// Add AudioContext type declaration
declare global {
    interface Window {
        webkitAudioContext: typeof AudioContext;
    }
}

export class AudioRecorder extends EventEmitter {
    private readonly sampleRate: number = 16000;
    private stream?: MediaStream;
    private audioContext?: AudioContext;
    private source?: MediaStreamAudioSourceNode;
    private recording: boolean = false;
    private recordingWorklet?: AudioWorkletNode;
    private starting: Promise<void> | null = null;
    private isMuted: boolean = false;

    constructor() {
        super();
    }

    public async start(): Promise<void> {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error("Could not request user media");
        }

        this.starting = new Promise<void>(async (resolve, reject) => {
            try {
                this.stream = await navigator.mediaDevices.getUserMedia({ 
                    audio: {
                        channelCount: 1,
                        sampleRate: this.sampleRate,
                        echoCancellation: true,
                        noiseSuppression: true
                    } 
                });
                
                this.audioContext = await audioContext({ sampleRate: this.sampleRate });
                if (!this.audioContext) throw new Error("Failed to create AudioContext");
                
                this.source = this.audioContext.createMediaStreamSource(this.stream);
                if (!this.source) throw new Error("Failed to create MediaStreamSource");

                const workletSrc = await fetch('/static/audio-recording-worklet.js').then(r => r.text());
                const workletUrl = createWorkletFromSrc('audio-recorder-worklet', workletSrc);

                try {
                    await this.audioContext.audioWorklet.addModule(workletUrl);
                    this.recordingWorklet = new AudioWorkletNode(this.audioContext, 'audio-recorder-worklet');

                    this.recordingWorklet.port.onmessage = async (ev: MessageEvent) => {
                        const arrayBuffer = ev.data.data.int16arrayBuffer;
                        if (arrayBuffer) {
                            const arrayBufferString = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));
                            this.emit("data", arrayBufferString);
                        }
                    };

                    this.source.connect(this.recordingWorklet);
                    this.recording = true;
                    resolve();
                } catch (error) {
                    reject(error);
                } finally {
                    URL.revokeObjectURL(workletUrl);
                }
            } catch (error) {
                reject(error);
            }
        });

        await this.starting;
        this.starting = null;
    }

    public stop(): void {
        const handleStop = () => {
            this.source?.disconnect();
            this.stream?.getTracks().forEach(track => track.stop());
            this.stream = undefined;
            this.recordingWorklet = undefined;
            this.recording = false;
        };

        if (this.starting) {
            this.starting.then(handleStop);
            return;
        }
        handleStop();
    }

    public mute(): void {
        if (this.source && this.recordingWorklet && !this.isMuted) {
            this.source.disconnect(this.recordingWorklet);
            this.isMuted = true;
        }
    }

    public unmute(): void {
        if (this.source && this.recordingWorklet && this.isMuted) {
            this.source.connect(this.recordingWorklet);
            this.isMuted = false;
        }
    }

    public isRecording(): boolean {
        return this.recording;
    }
} 