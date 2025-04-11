import { defineConfig } from 'vite';

export default defineConfig({
  // The root directory of your project (where index.html is)
  root: './',
  // Specify the base URL if deploying to a subdirectory (e.g., '/my-app/')
  // base: '/',
  build: {
    // The directory where the production build files will be placed
    outDir: 'dist',
    // Generate source maps for the production build
    sourcemap: true,
  },
  server: {
    // Port for the development server
    port: 5173, // Default is 5173, change if needed
    // Open the browser automatically when the server starts
    // open: true,
  },
  // If you have specific needs for resolving modules or assets,
  // you might need to add more configurations here.
}); 