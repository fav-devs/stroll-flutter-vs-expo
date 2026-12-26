// npm run build:web -- [folder]
// Exports the app, then fits blood-native's preview page to this app: no second
// phone frame, our fonts, and the two views the browser host doesn't draw.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(process.argv[2] ?? join(root, 'dist'))
rmSync(out, { recursive: true, force: true })
execFileSync('npx', ['blood-native', 'export', out], { cwd: root, stdio: 'inherit' })
rmSync(join(out, 'assets'), { recursive: true, force: true }) // app icons, not used on the page

mkdirSync(join(out, 'fonts'))
for (const [family, weight, name] of [
  ['inter', '400Regular', 'Inter_400Regular'], ['inter', '500Medium', 'Inter_500Medium'], ['inter', '600SemiBold', 'Inter_600SemiBold'],
  ['inter', '700Bold', 'Inter_700Bold'], ['inter', '800ExtraBold', 'Inter_800ExtraBold'], ['nunito', '900Black', 'Nunito_900Black'],
]) cpSync(join(root, 'node_modules/@expo-google-fonts', family, weight, `${name}.ttf`), join(out, 'fonts', `${name}.ttf`))

const css = `
body { background: #e9e9ec; }
#phone { width: 402px; height: 874px; border-radius: 58px; background: #f1f1f5; box-shadow: 0 0 0 8px #000, 0 0 0 10px #fff, 0 26px 50px rgba(0, 0, 32, .2); }
#phone::before, #phone::after, .bn-view[data-name]::before { display: none !important; }
[data-name="Ghost"], [data-name="Ghost"] * { pointer-events: none; }
[data-name^="Blur"] { pointer-events: none; }
${Array.from({ length: 12 }, (_, i) => `[data-name="Blur${i + 1}"] { backdrop-filter: blur(${(i + 1) / 2}px); -webkit-backdrop-filter: blur(${(i + 1) / 2}px); }`).join('\n')}
[aria-label="Message"]:focus-visible { outline: none; } /* it has a caret */
@media (width > 500px) and (max-height: 910px) { :root { --fit: tan(atan2(100vh, 912px)); } #phone { scale: var(--fit); } }
@media (max-width: 500px) { #phone { width: 100%; height: 100%; border-radius: 0; box-shadow: none; } }
`
const page = join(out, 'index.html')
const html = readFileSync(page, 'utf8')
if (!html.includes('</style>') || !html.includes('<title>')) throw new Error('blood-native changed its page')
writeFileSync(page, html.replace('</style>', `${css}</style>`).replace(/<html[^>]*/, (tag) => `${tag} data-theme="light"`).replace(/<title>.*?<\/title>/, '<title>Stroll · Blood</title>'))
