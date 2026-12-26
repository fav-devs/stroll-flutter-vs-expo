import { Link, useNavigation } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { screens } from '../../core/bus';
import { tiles } from '../../core/tiles';
import { Txt } from '../../core/ui';

export default function Zoom() {
  const { width } = useWindowDimensions(), navigation = useNavigation();
  useEffect(() => {
    screens.ready?.();
    return navigation.addListener('transitionEnd' as never, ((e: { data: { closing: boolean } }) => screens.ended?.(e.data.closing)) as never);
  }, [navigation]);
  return (
    <View style={{ flex: 1 }}>
      <Link.AppleZoomTarget><Image source={tiles[4]} style={{ width, height: width }} /></Link.AppleZoomTarget>
      <View style={{ padding: 20, gap: 8 }}><Txt size={28} bold>Picture 5</Txt><Txt dim>Pull down or swipe from the edge to send it back.</Txt></View>
    </View>
  );
}
