import { lazySkia } from '../../core/lazySkia';
import { v } from '../../core/facts';

export const Wide = lazySkia('WideRed');
export const wideNotes = `The wide red is a P3 canvas of ${v('@shopify/react-native-skia')}: styles of React Native ${v('react-native').split(' ')[1]} don't read color(display-p3 …)`;
