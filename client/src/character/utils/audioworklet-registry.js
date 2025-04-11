// Keep track of registered worklets to prevent duplicates
export const registeredWorklets = new Map();

export function createWorkletFromSrc(name, workletSrc) {
    const blob = new Blob(
        [`${workletSrc}`],
        { type: 'application/javascript' }
    );
    return URL.createObjectURL(blob);
}

export async function registerWorklet(audioContext, workletPath) {
    if (!registeredWorklets.has(workletPath)) {
        try {
            await audioContext.audioWorklet.addModule(workletPath);
            registeredWorklets.add(workletPath);
            console.log(`Registered worklet: ${workletPath}`);
        } catch (error) {
            console.error(`Failed to register worklet ${workletPath}:`, error);
            throw error;
        }
    } else {
        console.log(`Worklet ${workletPath} already registered`);
    }
} 
