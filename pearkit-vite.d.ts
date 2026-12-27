/**
 * Types for `pearkit/vite`, which Pearkit ships as plain JavaScript (vite.js) with no
 * declaration. Remove once Pearkit includes one.
 */
declare module 'pearkit/vite' {
  import type { PluginOption } from 'vite'
  export interface PearkitViteOptions {
    /** `false` if you add @vitejs/plugin-react yourself, or options forwarded to it. */
    react?: boolean | Record<string, unknown>
    /** Alias react-native to react-native-web (default true). */
    reactNativeWeb?: boolean
  }
  export function pearkit(options?: PearkitViteOptions): PluginOption[]
  /** NativeWind's JSX-in-.js check and react-native-svg's native sound module, smoothed over. */
  export function cssInteropDoctorFix(): import('rolldown').Plugin
  export default pearkit
}
