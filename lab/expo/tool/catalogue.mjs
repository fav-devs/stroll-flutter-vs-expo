// Copies ../catalogue.mjs into the app. Run it after the catalogue changes.
import { writeFileSync } from 'node:fs';
import { groups, tests } from '../../catalogue.mjs';
const file = new URL('../src/core/catalogue.json', import.meta.url);
writeFileSync(file, JSON.stringify({ groups, tests }, null, 1) + '\n');
console.log(`${tests.length} tests`);
