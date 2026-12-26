import type { ComponentType } from 'react';
import data from './catalogue.json';

export type Status = 'pass' | 'fail' | 'unsupported' | 'skip' | 'look';
export type How = 'system' | 'library' | 'drawn' | 'none';
export type Kind = 'measure' | 'look' | 'hand';

export interface Entry {
  id: string; group: string; title: string; kind: Kind; does: string;
  metrics: Record<string, [string, string]>; shots: string[];
  frames?: boolean; steps?: number[]; by?: 'runner';
}

export interface TestResult {
  id: string; status: Status; how: How; ms: number; reason: string; notes: string;
  metrics: Record<string, number>; samples: Record<string, number[]>;
  frames: Record<string, number[]>; frame_source: '' | 'ui' | 'js' | 'raf'; frames_js?: Record<string, number[]>;
  /** Which thread works out the motion of every frame. */
  animated_by?: 'code' | 'system';
}

export interface Run {
  schema: 1; app: 'expo'; run: string; framework: string; mode: 'release' | 'debug';
  platform: string; os: string; device: string; simulator: boolean;
  screen: { width: number; height: number; dpr: number; hz: number };
  started: string; done: boolean; tests: TestResult[];
}

/** One page. `how` and `notes` can still be changed by the script while it runs. */
export interface Def {
  how: How;
  notes?: string;
  Page: ComponentType;
  /** The reason why this can't be done here. The page still opens by hand. */
  unsupported?: string;
  /** Skipped with this reason when it returns one. */
  skip?: () => string | undefined | Promise<string | undefined>;
  needs?: 'collector';
  /** The page runs on below a see-through navigation bar and keeps clear of it by itself. */
  under?: boolean;
}
export type Defs = Record<string, Def>;

export const groups = data.groups as Record<string, string>;
export const entries = data.tests as unknown as Entry[];
export const byId: Record<string, Entry> = Object.fromEntries(entries.map((e) => [e.id, e]));
