import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { deploymentAssets } from './tools/assets/deployment';

export default defineConfig({
  plugins: [react(), deploymentAssets()],
  build: { copyPublicDir: false },
  // Scan only the app entry. By default Vite crawls every HTML file in the folder, including
  // scratch pages under output/; one importing an uninstalled package made the scan fail, so
  // dependencies were bundled mid-load and the dev page reloaded with broken images.
  optimizeDeps: { entries: ['index.html'] },
  server: {
    watch: { ignored: ['**/assets-src/**', '**/output/**', '**/reports/**', '**/dist/**', '**/.playwright-cli/**'] },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Some tests load whole 3D maps, which takes a while on slower computers.
    testTimeout: 60000,
  },
});
