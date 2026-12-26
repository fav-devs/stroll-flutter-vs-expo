// The two things Blood asks JavaScript for: fonts, and a physical keyboard.
import { services } from 'blood-native'
import 'blood-native/entry'

const browser = typeof document !== 'undefined'
const names = ['Inter_400Regular', 'Inter_500Medium', 'Inter_600SemiBold', 'Inter_700Bold', 'Inter_800ExtraBold', 'Nunito_900Black']

services.add('fonts', {
  async load() {
    if (browser) {
      const faces = names.map((name) => new FontFace(name, `url(fonts/${name}.ttf)`))
      for (const face of faces) document.fonts.add(face)
      await Promise.allSettled(faces.map((face) => face.load()))
      return
    }
    await require('expo-font').loadAsync({
      Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
      Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
      Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
      Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
      Inter_800ExtraBold: require('@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf'),
      Nunito_900Black: require('@expo-google-fonts/nunito/900Black/Nunito_900Black.ttf'),
    })
  },
})

services.add('keyboard', {
  addListener(_, run) {
    if (!browser) return { remove() {} }
    const press = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || !document.querySelector('[aria-label="Message"]')) return
      const key = { Backspace: 'delete', Enter: 'return' }[event.key] ?? (event.key.length === 1 ? event.key : '')
      if (!key) return
      event.preventDefault()
      event.stopPropagation()
      run(key)
    }
    // before the page, or a focused button takes Enter and Space for itself
    window.addEventListener('keydown', press, true)
    return { remove: () => window.removeEventListener('keydown', press, true) }
  },
})
