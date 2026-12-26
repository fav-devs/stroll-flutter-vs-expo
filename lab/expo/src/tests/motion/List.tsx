import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { scrollTo, useAnimatedReaction, useAnimatedRef, useSharedValue } from 'react-native-reanimated';
import { sized } from '../../core/sized';
import { useScript, useT } from '../../core/T';
import { tiles } from '../../core/tiles';
import { accent, css, Txt } from '../../core/ui';

const ROW = 76, COUNT = 2000, data = Array.from({ length: COUNT }, (_, i) => i);

function Row({ index, rows }: { index: number; rows: Map<object, number> }) {
  const [key] = useState(() => ({})), [liked, setLiked] = useState(false), [was, setWas] = useState(index);
  if (was !== index) { setWas(index); setLiked(false); }
  useLayoutEffect(() => { rows.set(key, index); return () => { rows.delete(key); }; }, [rows, key, index]);
  return (
    <View style={[css.row, { height: ROW, paddingHorizontal: 16, gap: 12 }]}>
      <Image source={tiles[index % 12]} recyclingKey={String(index)} style={{ width: 52, height: 52, borderRadius: 12 }} />
      <View style={{ flex: 1 }}><Txt bold numberOfLines={1}>Row number {index + 1}</Txt><Txt size={14} dim numberOfLines={1}>The second line of row {index + 1}</Txt></View>
      <Pressable accessibilityRole="button" onPress={() => setLiked(!liked)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: liked ? accent : '#8884' }}><Txt size={14} bold color={liked ? '#FFFFFF' : accent}>{liked ? 'Liked' : 'Like'}</Txt></Pressable>
    </View>
  );
}

export const List = sized(function List({ h }) {
  const { clock } = useT(), list = useRef<FlashListRef<number>>(null), scroller = useAnimatedRef<ScrollView>();
  const [rows] = useState(() => new Map<object, number>()), first = useSharedValue(0), last = useSharedValue(-1), seen = useSharedValue(0), blank = useSharedValue(0);
  useEffect(() => { scroller((list.current?.getNativeScrollRef() ?? null) as never); }, [scroller]);
  useAnimatedReaction(() => clock.value, (s, before) => {
    if (s === before) return;
    const y = Math.min(20000, s * 5000);
    // What the frame before this one put on the screen, against the rows that were there for it.
    if (before && before < 4) {
      const at = Math.min(20000, before * 5000);
      seen.value += 1;
      if (Math.floor(at / ROW) < first.value || Math.floor((at + h - 1) / ROW) > last.value) blank.value += 1;
    }
    scrollTo(scroller, 0, y, false);
  });
  const committed = useCallback(() => {
    // Recycled cells wait far away, so only the unbroken stretch around the middle counts.
    const have = [...rows.values()].sort((a, b) => a - b), at = Math.min(20000, clock.value * 5000) / ROW + h / ROW / 2;
    let k = 0;
    while (k < have.length - 1 && have[k + 1] <= at) k++;
    let a = k, b = k;
    while (a > 0 && have[a - 1] >= have[a] - 1) a--;
    while (b < have.length - 1 && have[b + 1] <= have[b] + 1) b++;
    first.value = have[a]; last.value = have[b];
  }, [rows, clock, h, first, last]);
  useScript(async (t) => {
    await t.sleep(600);
    committed();
    seen.value = 0; blank.value = 0;
    await t.play(4000);
    const all = seen.value, bad = blank.value;
    t.metric('blank', all ? (bad / all) * 100 : 0);
    t.note(`${bad} of ${all} frames`);
    await t.hold(2);
    await t.sleep(600);
    await t.shot('middle');
  });
  return <FlashList ref={list} data={data} keyExtractor={String} renderItem={({ item }) => <Row index={item} rows={rows} />} onCommitLayoutEffect={committed} showsVerticalScrollIndicator={false} />;
});
