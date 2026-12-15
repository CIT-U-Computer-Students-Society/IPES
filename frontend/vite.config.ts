import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import { createRequire } from "node:module";
import path from "path";
import { securityPolicy } from "./config/security.ts";

const require = createRequire(import.meta.url);
const dotlottieReactRequire = createRequire(
  require.resolve("@lottiefiles/dotlottie-react"),
);
const dotlottieWasmPath = dotlottieReactRequire.resolve(
  "@lottiefiles/dotlottie-web/dotlottie-player.wasm",
);

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  build: mode === 'e2e' ? { outDir: 'dist-e2e', sourcemap: 'hidden', manifest: true } : undefined,
  preview: mode === 'e2e' ? {
    proxy: { '/api': { target: 'http://127.0.0.1:8001', changeOrigin: false } },
  } : undefined,
  server: {
    host: "::",
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  plugins: [react(), securityPolicy(mode === 'e2e' ? '/api' : loadEnv(mode, process.cwd(), '').VITE_API_BASE_URL)],
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(import.meta.dirname, "./src") },
      {
        // Always bundle the WASM binary from the exact @lottiefiles/dotlottie-web
        // instance depended on by @lottiefiles/dotlottie-react to prevent runtime/WASM skew.
        find: /^@lottiefiles\/dotlottie-web\/dotlottie-player\.wasm(\?.*)?$/,
        replacement: `${dotlottieWasmPath.replace(/\\/g, "/")}$1`,
      },
    ],
  },
}));
