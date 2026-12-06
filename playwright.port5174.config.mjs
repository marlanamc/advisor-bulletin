// Local-only: run the suite on its own dev server (with the emulator env)
// instead of reusing a dev server that may already be on 5173.
import base from './playwright.config.js'
export default {
  ...base,
  use: { ...base.use, baseURL: 'http://localhost:5174' },
  webServer: { ...base.webServer, command: 'npx vite --port 5174 --strictPort', url: 'http://localhost:5174', reuseExistingServer: false },
}
