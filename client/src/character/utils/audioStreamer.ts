export class AudioStreamer {
    private context: AudioContext;
    private sampleRate: number;
    private audioQueue: AudioBuffer[];
    private isPlaying: boolean;
    private currentSource: AudioBufferSourceNode | null;
    private playbackTimeout: number | null;
    private lastPlaybackTime: number;
    public onComplete: () => void;
    public onInterrupted: () => void;

    constructor(audioContext: AudioContext) {
        this.context = audioContext;
        this.sampleRate = 24000; // Output sample rate as per API spec
        console.log('AudioStreamer initialized with sample rate:', this.sampleRate);
        console.log('AudioContext sample rate:', this.context.sampleRate);
        this.audioQueue = [];
        this.isPlaying = false;
        this.currentSource = null;
        this.playbackTimeout = null;
        this.lastPlaybackTime = 0;
        this.onComplete = () => {};
        this.onInterrupted = () => {};
    }

    public addPCM16(chunk: Uint8Array, isInterrupt?: boolean): void {
        if (isInterrupt) {
            // Handle interruption
            this.stop();
            this.onInterrupted();
            return;
        }

        console.log('Received chunk size:', chunk.length, 'bytes');
        console.log('Expected samples:', chunk.length / 2);

        // Convert incoming PCM16 data to float32
        const float32Array = new Float32Array(chunk.length / 2);
        const dataView = new DataView(chunk.buffer);

        // Debug: Log first few samples before conversion
        console.log('First 5 PCM16 samples:');
        for (let i = 0; i < 5; i++) {
            const pcm16Value = dataView.getInt16(i * 2, true);
            console.log(`Sample ${i}: ${pcm16Value}`);
        }

        // Perform conversion
        let maxFloat = 0;
        let minFloat = 0;
        for (let i = 0; i < chunk.length / 2; i++) {
            try {
                const int16 = dataView.getInt16(i * 2, true);
                float32Array[i] = int16 / 32768;
                
                // Track min/max values to verify normalization
                maxFloat = Math.max(maxFloat, float32Array[i]);
                minFloat = Math.min(minFloat, float32Array[i]);
            } catch (e) {
                console.error('Conversion error at sample', i, ':', e);
            }
        }

        // Debug: Log first few samples after conversion and range info
        console.log('First 5 Float32 samples:');
        for (let i = 0; i < 5; i++) {
            console.log(`Sample ${i}: ${float32Array[i]}`);
        }
        console.log('Float32 range - Min:', minFloat, 'Max:', maxFloat);

        // Create and fill audio buffer
        const audioBuffer = this.context.createBuffer(1, float32Array.length, this.sampleRate);
        audioBuffer.getChannelData(0).set(float32Array);

        // Log buffer details
        console.log('Created AudioBuffer:', {
            duration: audioBuffer.duration,
            length: audioBuffer.length,
            numberOfChannels: audioBuffer.numberOfChannels,
            sampleRate: audioBuffer.sampleRate
        });

        // Add to queue and start playing if needed
        this.audioQueue.push(audioBuffer);
        console.log('Queue length after push:', this.audioQueue.length);
        
        if (!this.isPlaying) {
            this.isPlaying = true;
            this.lastPlaybackTime = this.context.currentTime;
            this.playNextBuffer();
        }

        // Ensure playback continues if it was interrupted
        this.checkPlaybackStatus();
    }

    private checkPlaybackStatus(): void {
        if (this.playbackTimeout) {
            window.clearTimeout(this.playbackTimeout);
        }

        this.playbackTimeout = window.setTimeout(() => {
            const now = this.context.currentTime;
            const timeSinceLastPlayback = now - this.lastPlaybackTime;

            if (timeSinceLastPlayback > 1 && this.audioQueue.length > 0 && this.isPlaying) {
                console.log('Playback appears to have stalled, restarting...');
                this.playNextBuffer();
            }

            if (this.isPlaying) {
                this.checkPlaybackStatus();
            }
        }, 1000);
    }

    private playNextBuffer(): void {
        if (this.audioQueue.length === 0) {
            this.isPlaying = false;
            return;
        }

        this.lastPlaybackTime = this.context.currentTime;

        try {
            const audioBuffer = this.audioQueue.shift()!;
            const source = this.context.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(this.context.destination);

            if (this.currentSource) {
                try {
                    this.currentSource.disconnect();
                } catch (e) {
                    // Ignore disconnection errors
                }
            }
            this.currentSource = source;

            source.onended = () => {
                this.lastPlaybackTime = this.context.currentTime;
                if (this.audioQueue.length > 0) {
                    setTimeout(() => this.playNextBuffer(), 0);
                } else {
                    this.isPlaying = false;
                    this.onComplete();
                }
            };

            source.start(0);
        } catch (error) {
            console.error('Error during playback:', error);
            if (this.audioQueue.length > 0) {
                setTimeout(() => this.playNextBuffer(), 100);
            } else {
                this.isPlaying = false;
            }
        }
    }

    public stop(): void {
        this.isPlaying = false;
        if (this.playbackTimeout) {
            window.clearTimeout(this.playbackTimeout);
            this.playbackTimeout = null;
        }
        if (this.currentSource) {
            try {
                this.currentSource.stop();
                this.currentSource.disconnect();
            } catch (e) {
                // Ignore if already stopped
            }
        }
        this.audioQueue = [];
    }

    public async resume(): Promise<void> {
        if (this.context.state === 'suspended') {
            await this.context.resume();
        }
        this.lastPlaybackTime = this.context.currentTime;
        if (this.audioQueue.length > 0 && !this.isPlaying) {
            this.isPlaying = true;
            this.playNextBuffer();
        }
    }

    public complete(): void {
        if (this.audioQueue.length > 0) {
            return;
        }
        if (this.playbackTimeout) {
            window.clearTimeout(this.playbackTimeout);
            this.playbackTimeout = null;
        }
        this.onComplete();
    }
} 