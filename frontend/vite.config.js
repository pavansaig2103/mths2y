import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const frontendRoot = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(frontendRoot, '..');

function serverlessApiDevPlugin() {
  return {
    name: 'aurelia-serverless-api-development',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = new URL(req.url, 'http://localhost').pathname;
        if (!pathname.startsWith('/api/')) return next();
        const handlerPath = path.resolve(projectRoot, `${pathname.slice(1)}.js`);
        if (!handlerPath.startsWith(path.resolve(projectRoot, 'api') + path.sep) || !existsSync(handlerPath)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: false, error: 'API endpoint not found.' }));
          return;
        }
        try {
          if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const raw = Buffer.concat(chunks).toString('utf8');
            req.body = raw ? JSON.parse(raw) : {};
          } else req.body = {};
          const module = await import(pathToFileURL(handlerPath).href);
          const handler = module.default || module;
          await handler(req, {
            status(code) { res.statusCode = code; return this; },
            json(body) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify(body));
              return this;
            },
          });
        } catch (error) {
          res.statusCode = error instanceof SyntaxError ? 400 : 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: false, error: error instanceof SyntaxError ? 'Request body must be valid JSON.' : 'Serverless API request failed.' }));
        }
      });
    },
  };
}

export default defineConfig({
  root: frontendRoot,
  plugins: [react(), serverlessApiDevPlugin()],
  envDir: projectRoot,
  test: {
    environment: 'jsdom',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'chart-vendor': ['recharts'],
          'flow-vendor': ['@xyflow/react'],
        },
      },
    },
  },
});
