// npm run build:web -- [folder]
// Exports the app and fits blood-native's preview page to it: the whole window instead of
// a drawn phone, and the few views by name the browser can do (blur).
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(process.argv[2] ?? join(root, 'dist-web'))
rmSync(out, { recursive: true, force: true })
execFileSync('npx', ['blood-native', 'export', out], { cwd: root, stdio: 'inherit' })

const css = `
:root { --inset-top: 0; --inset-bottom: 0; }
#phone { width: 100%; height: 100%; border-radius: 0; box-shadow: none; }
#phone::before, #phone::after, .bn-view[data-name]::before { display: none !important; }
[data-name^="Blur"] { backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); }
`
const page = join(out, 'index.html')
const html = readFileSync(page, 'utf8')
if (!html.includes('</style>') || !html.includes('<title>')) throw new Error('blood-native changed its page')
writeFileSync(page, html.replace('</style>', `${css}</style>`).replace(/<title>.*?<\/title>/, '<title>Lab Blood</title>'))
