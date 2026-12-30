import { defineConfig, type Connect, type PluginOption } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * Dev/preview-only persistence: serves the library JSON (mutube-library.json —
 * the same file the scripts edit and the build bundles) over a tiny endpoint so
 * the running app reads and writes one source of truth.
 *
 *   GET  /__data  -> file contents, or 204 when the file doesn't exist yet
 *   PUT  /__data  -> overwrite the file with the request body
 *
 * A static production build has no server, so FileStorageAdapter falls back to
 * the bundled mutube-library.json there. Format: schema/mutube.schema.json.
 */
function localDataFile(fileName = 'mutube-library.json'): PluginOption {
  const filePath = path.resolve(process.cwd(), fileName)

  const handler: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url || !req.url.startsWith('/__data')) return next()

    if (req.method === 'GET') {
      readFile(filePath, 'utf8')
        .then((text) => {
          res.setHeader('Content-Type', 'application/json')
          res.end(text)
        })
        .catch(() => {
          res.statusCode = 204 // no file yet — empty library
          res.end()
        })
      return
    }

    if (req.method === 'PUT') {
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => chunks.push(c))
      req.on('end', () => {
        writeFile(filePath, Buffer.concat(chunks).toString('utf8'), 'utf8')
          .then(() => {
            res.statusCode = 204
            res.end()
          })
          .catch((err) => {
            res.statusCode = 500
            res.end(String(err))
          })
      })
      return
    }

    next()
  }

  return {
    name: 'mutube-local-data-file',
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}

/**
 * Ship the committed library into the build output (next to the app page) so a static host (GitHub
 * Pages) has data: FileStorageAdapter loads `<base>/mutube-library.json` when
 * the dev endpoint isn't available. Update the library by committing a new
 * mutube-library.json — the deploy workflow rebuilds and republishes it.
 */
function copyLibrary(fileName = 'mutube-library.json'): PluginOption {
  return {
    name: 'mutube-copy-library',
    apply: 'build',
    async closeBundle() {
      try {
        // Next to the Mutube app page (dist/app/), since the app fetches it
        // relative to its own URL.
        await copyFile(
          path.resolve(process.cwd(), fileName),
          path.resolve(process.cwd(), 'dist', 'app', fileName),
        )
      } catch {
        // Library not present — skip (app falls back to an empty library).
      }
    },
  }
}

// Use a relative base so the built app also works on GitHub Pages / static hosts.
// Three pages: index.html is the kids' home page (app tiles), app/index.html is
// the Mutube video app itself, tunes/index.html the Tune Maker prototype.
export default defineConfig({
  base: './',
  plugins: [react(), localDataFile(), copyLibrary()],
  build: {
    rollupOptions: {
      input: {
        home: path.resolve(process.cwd(), 'index.html'),
        app: path.resolve(process.cwd(), 'app/index.html'),
        // Prototype: Tune Maker (src/tunes/), to move to its own app later.
        tunes: path.resolve(process.cwd(), 'tunes/index.html'),
      },
    },
  },
})
