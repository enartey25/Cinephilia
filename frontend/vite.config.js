import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],

  server: {
    port: 5173,
    proxy: {
      // Forward /api/* to the backend during development (API_PROXY_TARGET overrides)
      '/api': {
        target: process.env.API_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },

  build: {
    // Skip source maps in production (reduces bundle size)
    sourcemap: false,
    // Raise the chunk size warning threshold (our vendor libs are fine)
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // Split vendor code into separate chunks for better CDN caching
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'vendor';
          if (id.includes('@supabase')) return 'auth';
          if (id.includes('axios')) return 'axios';
          return undefined;
        },
      },
    },
  },
});
