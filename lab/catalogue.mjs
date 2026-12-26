// Every test in the lab. The apps implement these ids; the engine reads this list.
// kind: measure = numbers decide, look = a person or a picture decides, hand = needs a real phone and a person
// metrics: name -> [unit, 'less' | 'more' is better]. shots: phases photographed by the collector.
const T = (id, title, kind, does, extra = {}) => ({ id, group: id.split('.')[0], title, kind, does, metrics: {}, shots: [], ...extra })
const FRAMES = { frames: true } // the app saves raw frame times; the engine works out fps, p95, worst, dropped

export const groups = {
  ui: 'Native components', glass: 'Liquid glass', share: 'Shared transitions', motion: 'Animation', gpu: 'Drawing load',
  image: 'Images', camera: 'Camera', net: 'Network', store: 'Storage', work: 'Computing', system: 'System features', life: 'Start and memory',
}

export const tests = [
  // ── Native components. Show the REAL system control if the framework can reach it. `how` says what was used.
  T('ui.buttons', 'Buttons', 'look', 'Plain, bordered, bordered prominent, glass, glass prominent, destructive, disabled, with an SF Symbol.', { shots: ['show'] }),
  T('ui.toggles', 'Switch, slider, stepper', 'look', 'One on and one off switch, a slider at 60 %, a stepper at 3.', { shots: ['show'] }),
  T('ui.segmented', 'Segmented control', 'look', 'Three segments, the second one chosen.', { shots: ['show'] }),
  T('ui.progress', 'Progress and gauge', 'look', 'Bar at 40 %, spinner, circular gauge at 70 %.', { shots: ['show'] }),
  T('ui.fields', 'Text fields', 'look', 'Text, secure and multi-line fields with placeholder and filled text.', { shots: ['show'] }),
  T('ui.keyboard', 'Keyboard avoiding', 'look', 'A field at the bottom of the screen takes focus. It must stay visible above the keyboard.', { shots: ['before', 'open'], metrics: { focus_ms: ['ms', 'less'] } }),
  T('ui.search', 'Search field', 'look', 'System search bar in a navigation bar.', { shots: ['show'] }),
  T('ui.date', 'Date pickers', 'look', 'Compact, inline calendar and wheels, all on 2026-12-24.', { shots: ['show'] }),
  T('ui.picker', 'Wheel picker', 'look', 'Five words, the third chosen.', { shots: ['show'] }),
  T('ui.menu', 'Menu and context menu', 'look', 'A pull-down menu button with a submenu and a destructive item, and a long-press context menu with a preview.', { shots: ['show'] }),
  T('ui.alert', 'Alert', 'look', 'Two buttons, one destructive. Opened by code.', { shots: ['open'] }),
  T('ui.actions', 'Action sheet', 'look', 'Three actions and Cancel. Opened by code.', { shots: ['open'] }),
  T('ui.sheet', 'Sheet with stops', 'look', 'Medium stop, grabber, page visible behind. Then the large stop. Opened by code.', { shots: ['medium', 'large'] }),
  T('ui.popover', 'Popover', 'look', 'A small popover with an arrow. Opened by code.', { shots: ['open'] }),
  T('ui.tabs', 'Tab bar', 'look', 'The system tab bar with three SF Symbols and a badge, over a scrolled list.', { shots: ['top', 'scrolled'] }),
  T('ui.nav', 'Navigation bar', 'look', 'Large title, two toolbar buttons, over a list that is then scrolled by 300 points. Then one screen pushed.', { shots: ['top', 'scrolled', 'pushed'] }),
  T('ui.list', 'Grouped list', 'look', 'Inset grouped list with icons, a disclosure row, a switch row, swipe actions.', { shots: ['show'] }),
  T('ui.refresh', 'Pull to refresh', 'look', 'The system refresh control, started by code for 1.5 s.', { shots: ['open'] }),
  T('ui.color', 'Color picker', 'look', 'The system color well. Opens the system picker by hand.', { shots: ['show'] }),
  T('ui.pages', 'Page control', 'look', 'Three pages swiped sideways with the system dots, on page two.', { shots: ['show'] }),
  T('ui.map', 'Map', 'look', 'System map at 51.5072, -0.1276 with one pin.', { shots: ['show'], metrics: { ready_ms: ['ms', 'less'] } }),
  T('ui.web', 'Web view', 'look', 'System web view showing /page from the collector.', { shots: ['show'], metrics: { ready_ms: ['ms', 'less'] } }),
  T('ui.video', 'Video player', 'look', 'System player with controls on /img/clip.mp4 from the collector.', { shots: ['show'], metrics: { ready_ms: ['ms', 'less'] } }),
  T('ui.symbols', 'SF Symbols', 'look', 'Eight symbols in different weights, hierarchical and multicolor, one with a bounce or pulse effect.', { shots: ['show'] }),
  T('ui.dark', 'Dark mode', 'look', 'A page with system colors, forced dark, then light again.', { shots: ['dark', 'light'] }),
  T('ui.type', 'Large text', 'look', 'Body text that follows the system text size. Report the scale in use.', { shots: ['show'], metrics: { scale: ['×', 'more'] } }),
  T('ui.rtl', 'Right to left', 'look', 'The grouped list and a switch row mirrored, with Arabic text.', { shots: ['show'] }),
  T('ui.mount', 'Making 50 native switches', 'measure', 'Mount 50 system switches at once, wait for the frame that shows them, unmount. 10 rounds. If there is no native switch, use the framework’s and say so.', { metrics: { mount_ms: ['ms', 'less'] } }),
  T('ui.share', 'Share sheet', 'hand', 'Opens the system share sheet with a text.'),
  T('ui.photos', 'Photo picker', 'hand', 'Opens the system photo picker and shows the chosen photo.'),
  T('ui.files', 'File picker', 'hand', 'Opens the system file picker and shows the name.'),
  T('ui.haptics', 'Haptics', 'hand', 'Buttons for light, medium, heavy, success, warning, error and selection.'),

  // ── Liquid glass. Always drawn over the same backdrop (see SPEC) with the glass at the same place, so pictures can be compared.
  T('glass.still', 'Glass at rest', 'look', 'Regular, clear and tinted glass, and `none` where the glass would be, for reference.', { shots: ['none', 'regular', 'clear', 'tinted'] }),
  T('glass.move', 'Glass that moves', 'measure', 'The glass travels ±120 points sideways with a spring for 3 s while the backdrop stands still.', { ...FRAMES, shots: ['before', 'middle', 'after'] }),
  T('glass.under', 'Moving picture under glass', 'measure', 'The backdrop scrolls under still glass for 3 s.', { ...FRAMES, shots: ['middle'] }),
  T('glass.scale', 'Glass that grows', 'measure', 'Scale 1 → 1.6 → 1 → 0.6 → 1.', { ...FRAMES, shots: ['big', 'small', 'after'] }),
  T('glass.fade-half', 'Parent fades to half and back', 'look', 'Opacity of the PARENT goes 1 → 0.5 → 1 over 600 ms each.', { shots: ['before', 'half', 'after'] }),
  T('glass.fade-out', 'Parent fades out and back', 'look', 'Opacity of the PARENT goes 1 → 0 → 1. The known bug: after this the glass may never return.', { shots: ['before', 'gone', 'after'] }),
  T('glass.fade-floor', 'Workaround: never quite zero', 'look', 'As above, but the opacity stops at 0.02.', { shots: ['before', 'gone', 'after'] }),
  T('glass.fade-effect', 'Workaround: animate the effect', 'look', 'Opacity stays 1. The glass effect itself is animated off and on again.', { shots: ['before', 'gone', 'after'] }),
  T('glass.mount-faded', 'Glass born inside a fade', 'look', 'A parent at opacity 0 mounts with glass inside, then fades in. As a screen that appears.', { shots: ['after'] }),
  T('glass.remount', 'Glass after its neighbour leaves', 'look', 'Glass is shown, another view is unmounted, the glass is unmounted and mounted again. 5 rounds.', { shots: ['before', 'after'] }),
  T('glass.screen', 'Glass carried by a moving screen', 'look', 'A whole page with glass inside is dragged and thrown sideways off the screen and back, like a custom transition.', { ...FRAMES, shots: ['before', 'middle', 'after'] }),
  T('glass.sheet', 'Glass in a custom sheet', 'look', 'A sheet of your own (not the system’s) with glass inside slides up over the backdrop, is dragged half way, and settles.', { ...FRAMES, shots: ['middle', 'after'] }),
  T('glass.scroll', 'Glass in a scrolling list', 'measure', 'A list of 40 rows, every one with a glass capsule, scrolled by code 3000 points in 3 s.', { ...FRAMES, shots: ['middle', 'after'] }),
  T('glass.clip', 'Glass in a rounded clip', 'look', 'Glass inside a parent with rounded corners and clipping.', { shots: ['show'] }),
  T('glass.merge', 'Two glasses that merge', 'look', 'Two glass circles in one container move together until they flow into each other, then apart.', { ...FRAMES, shots: ['apart', 'touching', 'one'] }),
  T('glass.morph', 'Glass that changes shape', 'look', 'A glass circle becomes a wide capsule with three buttons.', { shots: ['small', 'middle', 'wide'] }),
  T('glass.touch', 'Interactive glass', 'hand', 'Glass that answers a touch: press, hold, drag.'),
  T('glass.many', 'Many glasses', 'measure', '4, 16, then 36 glass tiles over the scrolling backdrop, 2 s each. Save the frames per step.', { ...FRAMES, steps: [4, 16, 36], shots: ['36'] }),
  T('glass.dark', 'Glass in dark mode', 'look', 'Glass over a dark, then a light backdrop. The content on it should flip to stay readable.', { shots: ['dark', 'light'] }),

  // ── Shared transitions
  T('share.hero', 'Picture grows into a page', 'measure', 'A grid tile becomes the header picture of a detail page and back, 3 times. Same element, no jump.', { ...FRAMES, shots: ['start', 'middle', 'end'] }),
  T('share.zoom', 'System zoom transition', 'look', 'The iOS 18 zoom transition from a tile to a pushed screen, if it can be reached.', { ...FRAMES, shots: ['middle', 'end'] }),
  T('share.push', 'System push and pop', 'measure', 'Push and pop one screen 5 times by code.', { ...FRAMES, shots: ['middle'] }),
  T('share.many', 'Many shared elements', 'measure', '12 elements fly from a grid to a list and back, 3 times.', { ...FRAMES, shots: ['middle'] }),
  T('share.interrupt', 'Changed half way', 'measure', 'The hero transition is reversed at 40 %, five times. `jump_pt` is the biggest step between two frames minus the step its speed explains.', { ...FRAMES, metrics: { jump_pt: ['pt', 'less'] } }),

  // ── Animation
  T('motion.views', 'Moving squares', 'measure', '100, 400, 1000, then 2500 rounded 12-point squares, each on its own circle, 2 s each. Real views where the framework has views.', { ...FRAMES, steps: [100, 400, 1000, 2500], shots: ['1000'] }),
  T('motion.canvas', 'Moving squares, fastest way', 'measure', 'The same picture by the fastest way the framework has (canvas, one SVG path, worklets).', { ...FRAMES, steps: [100, 400, 1000, 2500], shots: ['1000'] }),
  T('motion.springs', '60 springs retargeted', 'measure', '60 circles chase a target that jumps every 400 ms for 4 s, keeping their speed.', { ...FRAMES, shots: ['middle'] }),
  T('motion.list', 'Long list', 'measure', '2000 rows with a picture, two texts and a button, scrolled by code 20,000 points in 4 s. `blank` is the share of sampled frames in which a visible row was not drawn.', { ...FRAMES, metrics: { blank: ['%', 'less'] }, shots: ['middle'] }),
  T('motion.layout', 'Layout animation', 'measure', '30 cards of different size shuffle places and one is removed, 4 times.', { ...FRAMES, shots: ['middle'] }),
  T('motion.merge', 'Merging blobs', 'measure', 'Five blobs circle and melt together (metaballs) for 4 s.', { ...FRAMES, shots: ['middle'] }),
  T('motion.combine', 'Five animations on one thing', 'measure', 'One card moves, turns, scales, changes color and corner radius on different springs, retargeted every 500 ms for 4 s.', { ...FRAMES, shots: ['middle'] }),
  T('motion.path', 'Shape that morphs', 'measure', 'A 200-point star turns into a circle and back for 3 s.', { ...FRAMES, shots: ['middle'] }),
  T('motion.busy', 'Animation while the app works', 'measure', 'A spinning square runs for 4 s while the main code does 30 ms of work every 100 ms. Shows whether animation is safe from your code.', { ...FRAMES }),
  T('motion.text', 'Text that changes every frame', 'measure', '200 numbers count up for 3 s.', { ...FRAMES, shots: ['middle'] }),
  T('motion.gesture', 'Follows the finger', 'hand', 'Drag and throw a card. The app saves the time from touch event to the frame that shows it.', { ...FRAMES, metrics: { lag_ms: ['ms', 'less'] } }),

  // ── Drawing load
  T('gpu.blur', 'Stacked blurs', 'measure', '1, 4, then 8 full-width blurs over a moving picture, 2 s each.', { ...FRAMES, steps: [1, 4, 8], shots: ['4'] }),
  T('gpu.shadow', 'Soft shadows', 'measure', '60 moving cards with a 24-point shadow, 3 s.', { ...FRAMES, shots: ['middle'] }),
  T('gpu.mask', 'Masks', 'measure', '20 pictures in rounded or star-shaped masks, turning, 3 s.', { ...FRAMES, shots: ['middle'] }),
  T('gpu.gradient', 'Gradients', 'measure', '30 cards with a three-color gradient that turns, 3 s.', { ...FRAMES, shots: ['middle'] }),
  T('gpu.overdraw', 'See-through layers', 'measure', '20, then 60 full-screen layers at 4 % opacity, all moving, 2 s each.', { ...FRAMES, steps: [20, 60] }),
  T('gpu.shader', 'Shader', 'measure', 'A full-screen plasma shader for 3 s, by whatever the framework offers.', { ...FRAMES, shots: ['middle'] }),
  T('gpu.flip', '3D turns', 'measure', '20 cards turn around their upright axis with perspective and show their back, 3 s.', { ...FRAMES, shots: ['middle'] }),
  T('gpu.particles', 'Particles', 'measure', '3000 particles fall and fade for 3 s, by the fastest way.', { ...FRAMES, shots: ['middle'] }),
  T('gpu.zoom', 'Huge picture', 'measure', 'The 12-megapixel picture zooms 1 → 6 → 1 and pans for 4 s.', { ...FRAMES, shots: ['middle'] }),

  // ── Images
  T('image.decode', 'Decode 12 megapixels', 'measure', 'Load /img/big.jpg until it is on screen, 5 times with a new address each time.', { metrics: { show_ms: ['ms', 'less'] }, shots: ['show'] }),
  T('image.grid', '100 thumbnails', 'measure', 'A grid of /img/thumb/<n>.jpg, time until all are on screen.', { metrics: { all_ms: ['ms', 'less'] }, shots: ['show'] }),
  T('image.cache', 'Same picture again', 'measure', 'Show the grid a second time.', { metrics: { all_ms: ['ms', 'less'] } }),
  T('image.formats', 'Formats', 'measure', 'JPEG, PNG with alpha, WebP, AVIF, HEIC, animated GIF, SVG. Each one: drawn or not. `ok` counts them.', { metrics: { ok: ['of 7', 'more'] }, shots: ['show'] }),
  T('image.shrink', 'Shrinking a fine pattern', 'look', '/img/rings.png (1600 px) shown at 180 points. Rings that are not in the picture are bad filtering.', { shots: ['show'] }),
  T('image.bands', 'Smooth gradients', 'look', '/img/ramp.png beside the framework’s own gradient with the same colors. Steps are bad.', { shots: ['show'] }),
  T('image.color', 'Wide color', 'look', '/img/p3.png hides a logo only visible in Display P3, beside a P3 red drawn by the framework.', { shots: ['show'] }),
  T('image.text', 'Text drawing', 'look', 'The same paragraph at 9, 12, 17 and 34 points with ligatures, emoji 👩🏽‍🚀, Arabic, Hindi and Thai.', { shots: ['show'] }),
  T('image.fade', 'Placeholder and fade in', 'look', 'A blurred placeholder, then the picture fades in.', { shots: ['middle'] }),

  // ── Camera. On a simulator without a camera: skip with a reason. In a browser the runner supplies a fake camera.
  T('camera.start', 'Camera starts', 'measure', 'From asking for the camera to its first picture on screen (permission already given).', { metrics: { ready_ms: ['ms', 'less'] }, shots: ['show'] }),
  T('camera.over', 'Your views over the camera', 'measure', 'Preview with a moving glass or blurred panel and a masked round preview over it for 3 s.', { ...FRAMES, shots: ['middle'] }),
  T('camera.effect', 'Live effect', 'measure', 'A color or pixel shader on the live picture for 3 s, if it can be reached.', { ...FRAMES, shots: ['middle'] }),
  T('camera.photo', 'Take a photo', 'measure', 'From the call to the saved file, 3 times. Save size and pixels too.', { metrics: { photo_ms: ['ms', 'less'], megapixels: ['MP', 'more'] } }),
  T('camera.scan', 'Scan a QR code', 'hand', 'Reads a QR code and shows its text.'),

  // ── Network, against the collector
  T('net.small', '50 small requests in a row', 'measure', 'GET /net/json?n=1, one after the other.', { metrics: { each_ms: ['ms', 'less'] } }),
  T('net.many', '40 requests at once', 'measure', 'GET /net/json?n=20 forty times in parallel.', { metrics: { all_ms: ['ms', 'less'] } }),
  T('net.big', 'Big answer', 'measure', 'GET /net/json?n=20000 (about 5 MB). Time to the text and time to parse it into typed values. 5 rounds.', { metrics: { text_ms: ['ms', 'less'], parse_ms: ['ms', 'less'] } }),
  T('net.smooth', 'Animation during a big answer', 'measure', 'A spinning square while net.big runs again and again, at least twice and for at least 1.5 s. Shows whether parsing stops the screen.', { ...FRAMES }),
  T('net.up', 'Upload 5 MB', 'measure', 'POST /net/upload, 3 rounds. The answer’s byte count must match.', { metrics: { up_ms: ['ms', 'less'] } }),
  T('net.stop', 'Cancel', 'measure', 'GET /net/delay?ms=5000, cancel after 100 ms. `stopped` is 1 if the app heard no answer AND /net/aborted counts it.', { metrics: { stopped: ['', 'more'] } }),
  T('net.errors', 'Errors', 'measure', 'Status 404 and 500, a dead port, a 1 s timeout, broken JSON. `handled` counts those that arrived as an ordinary error.', { metrics: { handled: ['of 5', 'more'] } }),
  T('net.socket', 'WebSocket', 'measure', '200 echoes through /net/ws, one after the other.', { metrics: { echo_ms: ['ms', 'less'] } }),
  T('net.stream', 'Streamed answer', 'measure', '/net/stream sends 20 parts, 50 ms apart. `parts` counts how many arrived separately.', { metrics: { parts: ['of 20', 'more'], first_ms: ['ms', 'less'] } }),

  // ── Storage. Use the framework’s usual choice and name it in `notes`.
  T('store.keys', '500 small values', 'measure', 'Write, then read back 500 keys, checking them. 5 rounds.', { metrics: { write_ms: ['ms', 'less'], read_ms: ['ms', 'less'] } }),
  T('store.file', '10 MB file', 'measure', 'Write, read back, compare, delete. 5 rounds.', { metrics: { write_ms: ['ms', 'less'], read_ms: ['ms', 'less'] } }),
  T('store.sql', 'Database', 'measure', 'SQLite: insert 5000 rows in one transaction, 200 look-ups by index, one sum over all.', { metrics: { insert_ms: ['ms', 'less'], find_ms: ['ms', 'less'], sum_ms: ['ms', 'less'] } }),
  T('store.secret', 'Secure storage', 'measure', 'Write, read and delete one secret in the keychain. 20 rounds.', { metrics: { round_ms: ['ms', 'less'] } }),
  T('store.keep', 'Still there after a restart', 'measure', 'Writes the run number and reads the last one. `kept` is 1 if the last run is found (the runner opens the app twice).', { metrics: { kept: ['', 'more'] } }),

  // ── Computing, in the framework’s own language, same algorithm, 10 rounds after one warm-up
  T('work.primes', 'Primes below 2 million', 'measure', 'Sieve in a byte array. Answer 148933.', { metrics: { ms: ['ms', 'less'] } }),
  T('work.sort', 'Sort 200,000 numbers', 'measure', 'The language’s own sort on the numbers of the shared generator (see SPEC).', { metrics: { ms: ['ms', 'less'] } }),
  T('work.matrix', 'Multiply 160 × 160 matrices', 'measure', 'Three plain loops, 64-bit floats.', { metrics: { ms: ['ms', 'less'] } }),
  T('work.text', 'Build and search text', 'measure', 'Join 50,000 words, split them again, count the distinct ones in a map.', { metrics: { ms: ['ms', 'less'] } }),
  T('work.bridge', '1000 calls to the system', 'measure', 'Call the cheapest native method there is and wait for each answer.', { metrics: { each_us: ['µs', 'less'] } }),
  T('work.away', 'Work off the main thread', 'measure', 'The primes test in the background, if possible, at least 10 times and for at least 1.5 s, while a square spins.', { ...FRAMES, metrics: { ms: ['ms', 'less'] } }),

  // ── System features
  T('system.clip', 'Clipboard', 'measure', 'Write a text and read it back.', { metrics: { ok: ['', 'more'] } }),
  T('system.info', 'Device facts', 'measure', 'Model, system version, screen size and scale, refresh rate, safe areas, low power mode, reduce motion. `known` counts them.', { metrics: { known: ['of 8', 'more'] } }),
  T('system.notify', 'Local notification', 'hand', 'Asks and sends one in 3 s.'),
  T('system.face', 'Face ID', 'hand', 'Asks for Face ID and shows the answer.'),
  T('system.place', 'Location', 'hand', 'Asks and shows where you are.'),
  T('system.away', 'Leaving and coming back', 'hand', 'Counts leaving, coming back and memory warnings.'),
  T('system.sensor', 'Motion sensor', 'hand', 'A ball rolls with the tilt of the phone.', { ...FRAMES }),
  T('system.voice', 'Screen reader', 'hand', 'A labelled button, a slider with a value, a heading and a live message for VoiceOver.'),

  // ── Start and memory. Measured by the runner from outside, or from the app’s own first message.
  T('life.start', 'Cold start', 'measure', 'From launch to the first drawn frame, seen as /hello by the collector. 5 launches.', { metrics: { ms: ['ms', 'less'] }, by: 'runner' }),
  T('life.memory', 'Memory', 'measure', 'Resident memory at the menu, and after all tests.', { metrics: { menu_mb: ['MB', 'less'], end_mb: ['MB', 'less'] }, by: 'runner' }),
  T('life.size', 'App size', 'measure', 'Size of the installed app or web download.', { metrics: { mb: ['MB', 'less'] }, by: 'runner' }),
  T('life.build', 'Build time', 'measure', 'From a clean checkout to an app.', { metrics: { s: ['s', 'less'] }, by: 'runner' }),
]
