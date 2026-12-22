import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const manifest = readFileSync(new URL('../AndroidManifest.xml', import.meta.url), 'utf8')
const version = manifest.match(/\bandroid:versionName="([^"]+)"/)?.[1]
if (!version) throw new Error('Missing versionName in AndroidManifest.xml')

export default defineConfig({
  base: './',
  define: { __SKYLINEPHOTOFRAME_ANDROID_VERSION__: JSON.stringify(version) },
  publicDir: false,
  resolve: { alias: {
    '@common': fileURLToPath(new URL('../../common/', import.meta.url)),
    '@web': fileURLToPath(new URL('../../web/', import.meta.url)),
    '@': fileURLToPath(new URL('../../', import.meta.url)),
  } },
  build: { target: 'chrome90', assetsInlineLimit: (file) => /raw-decoder/.test(file) ? false : undefined },
})
