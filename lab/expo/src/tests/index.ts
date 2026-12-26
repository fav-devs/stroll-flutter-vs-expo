import type { Defs } from '../core/model';
import { camera } from './camera';
import { glass } from './glass';
import { gpu } from './gpu';
import { image } from './image';
import { motion } from './motion';
import { net } from './net';
import { share } from './share';
import { store } from './store';
import { system } from './system';
import { ui } from './ui';
import { work } from './work';

export const tests: Defs = { ...ui, ...glass, ...share, ...motion, ...gpu, ...image, ...camera, ...net, ...store, ...work, ...system };
