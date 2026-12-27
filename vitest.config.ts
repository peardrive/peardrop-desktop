import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import { cssInteropDoctorFix, pearkit } from 'pearkit/vite'

/** Same order as Pearkit's plugin: react-native-web's .web.* files win. */
const WEB_EXTENSIONS = ['.web.tsx', '.web.ts', '.web.mjs', '.web.js', '.tsx', '.ts', '.mjs', '.js', '.jsx', '.json']

export default defineConfig({
  // Pearkit is React Native: its plugin points react-native at react-native-web (no React
  // plugin needed, the tests render nothing).
  plugins: [pearkit({ react: false })],
  resolve: {
    alias: {
      '@engine': resolve(__dirname, 'src/engine'),
      '@shared': resolve(__dirname, 'src/shared'),
      '@renderer': resolve(__dirname, 'src/renderer')
    }
  },
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    environment: 'node',
    // Pre-bundle Pearkit (and the React Native packages under it), so the plugin's alias
    // also reaches their CommonJS requires. Pearkit's plugin sets this pre-bundler up only
    // for the browser, so it gets the same two things here: the fix for NativeWind's JSX
    // check, and .web.* files first (or react-native-svg loads its native build).
    deps: {
      optimizer: {
        ssr: {
          enabled: true,
          include: ['pearkit'],
          rolldownOptions: { plugins: [cssInteropDoctorFix()], resolve: { extensions: WEB_EXTENSIONS } }
        }
      }
    }
  }
})
