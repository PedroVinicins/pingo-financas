import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const packageJson = JSON.parse(await readFile(resolve('package.json'), 'utf8'))
const serviceWorkerPath = resolve('dist/sw.js')
const expectedCache = `pingo-shell-v${packageJson.version}`
const marker = 'pingo-shell-v__PINGO_APP_VERSION__'
const source = await readFile(serviceWorkerPath, 'utf8')

if (source.includes(marker)) {
  await writeFile(serviceWorkerPath, source.replaceAll(marker, expectedCache))
} else if (!source.includes(`const CACHE_NAME = '${expectedCache}'`)) {
  throw new Error(`O service worker não corresponde à versão ${packageJson.version}.`)
}
