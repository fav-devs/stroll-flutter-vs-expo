import { Stack, useLocalSearchParams } from 'expo-router';
import { byId } from '../../core/model';
import { TestPage } from '../../core/TestPage';
import { Center, Txt } from '../../core/ui';

export default function Test() {
  const { id } = useLocalSearchParams<{ id: string }>(), entry = byId[id];
  if (!entry) return <Center><Txt>There is no test “{id}”.</Txt></Center>;
  return (
    <>
      <Stack.Screen options={{ title: entry.title }} />
      <TestPage id={id} auto={false} />
    </>
  );
}
