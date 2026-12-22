import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Stops the dev server from serving serverless source files as browser modules.
const blockApiSource: Plugin = {
  name: 'block-api-source',
  configureServer(server) {
    server.middlewares.use('/api', (_req, res) => {
      res.statusCode = 404;
      res.end('api/ is not served by the Vite dev server');
    });
  },
};

// index.html stays at the repo root; app code and static assets live in frontend/.
// Root-level api/ is serverless code and is not run by the Vite dev server.
export default defineConfig({
  plugins: [react(), tailwindcss(), blockApiSource],
  publicDir: 'frontend/public',
});
