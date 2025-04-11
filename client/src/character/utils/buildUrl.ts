/**
 * Simple utility to build URLs for assets
 * @param path The path to the asset
 * @returns The complete URL
 */
export function buildUrl(path: string): string {
    // Remove leading slash if present
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    return cleanPath;
}
