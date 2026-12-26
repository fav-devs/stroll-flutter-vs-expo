import { useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { screens } from '../../core/bus';
import { Center, Txt } from '../../core/ui';

export default function Next() {
  const navigation = useNavigation();
  useEffect(() => {
    screens.ready?.();
    return navigation.addListener('transitionEnd' as never, ((e: { data: { closing: boolean } }) => screens.ended?.(e.data.closing)) as never);
  }, [navigation]);
  return <Center><Txt size={22} bold>One screen further</Txt><Txt dim>Pushed by the system’s navigation controller.</Txt></Center>;
}
