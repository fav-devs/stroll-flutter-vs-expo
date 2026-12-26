import { Stack } from 'expo-router';
import { Rows } from '../../core/Rows';

export default function Search() {
  return (
    <>
      <Stack.SearchBar placeholder="Search rows" hideWhenScrolling={false} placement="stacked" />
      <Rows />
    </>
  );
}
