// Validates every bundled puzzle (and the word list's clues). Exit code 1 on any problem.
//   node crossword/tools/validate.mjs
import { validateLibrary } from '../engine/validate.js';
import { DAILY } from '../data/daily.js';
import { JOURNEY } from '../data/journey.js';

const errs = validateLibrary({ daily: DAILY, journey: JOURNEY });
if (DAILY.length < 365) errs.push(`daily pack has ${DAILY.length} puzzles; at least 365 are needed`);
if (DAILY.length % 7) errs.push(`daily pack size ${DAILY.length} is not a multiple of 7 (weekday alignment)`);
if (JOURNEY.length < 150) errs.push(`journey pack has ${JOURNEY.length} levels; 150 are expected`);

if (errs.length) {
  console.error(`✗ ${errs.length} problem(s):\n` + errs.map((e) => '  ' + e).join('\n'));
  process.exit(1);
}
const words = new Set([...DAILY, ...JOURNEY].flatMap((p) => p.entries.map((e) => e.a)));
console.log(`✓ ${DAILY.length} daily + ${JOURNEY.length} journey puzzles valid (${words.size} distinct answers)`);
