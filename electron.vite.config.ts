import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'

// index.html ships the strict policy; only the dev server relaxes it for hot reload.
function relaxCspForDev(): Plugin {
  return {
    name: 'relax-csp-for-dev',
    apply: 'serve',
    transformIndexHtml: (html) =>
      html.replace(
        "script-src 'self';",
        "script-src 'self' 'unsafe-inline'; connect-src 'self' ws:;"
      )
  }
}

export default defineConfig({
  main: {},
  preload: {
    build: {
      rollupOptions: {
        // A sandboxed preload must be CommonJS.
        output: { format: 'cjs', entryFileNames: '[name].cjs' }
      }
    }
  },
  renderer: {
    plugins: [react(), tailwindcss(), relaxCspForDev()]
  }
})
