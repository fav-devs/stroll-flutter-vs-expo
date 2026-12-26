import { createWorkletRuntime, runOnRuntimeAsync, type WorkletRuntime } from 'react-native-worklets';
import { primes } from './sums';

let runtime: WorkletRuntime | undefined;
/** Counts primes on a thread of its own. */
export async function away(): Promise<number> {
  runtime ??= createWorkletRuntime({ name: 'lab' });
  return runOnRuntimeAsync(runtime, primes);
}
