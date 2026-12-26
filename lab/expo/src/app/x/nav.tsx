import { Stack } from 'expo-router';
import { Rows } from '../../core/Rows';

export default function Nav() {
  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button icon="square.and.arrow.up" accessibilityLabel="Share" />
        <Stack.Toolbar.Button icon="plus" accessibilityLabel="Add" />
      </Stack.Toolbar>
      <Rows />
    </>
  );
}
