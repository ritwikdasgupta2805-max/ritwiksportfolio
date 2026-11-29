// The 60 Journey levels. Pure data: the engine reads this, nothing here runs game logic.
//
// board  8 strings, top row first:
//          .  empty      x / 1-6  filled block      #  stone      *  frozen patch
//          r y b g p     colour target (coral, yellow, blue, mint, lavender) on an empty cell
// pieces scripted tokens dealt first, three at a time: NAME[/rotation][:colours]
// bag    seeded continuation { from: [...tokens], count }
// colors colour pool for pieces without explicit colours (target levels)
// moves  placement limit (defaults to the number of pieces)
// rotate false hides rotation (first tutorial levels)
// objectives (all required): lines, rows, cols, cross, multi, score, targets, thaw, ice,
//          stoneline, seq, colorseq, chain, art

const SMALL = ['1', 'I2', 'I3', 'L3', 'O'];
const MED = ['I2', 'I3', 'I4', 'L3', 'L4', 'J4', 'T', 'O', 'S', 'Z', '1'];
const MIX = ['I2', 'I3', 'I4', 'I5', 'L3', 'L4', 'J4', 'L5', 'T', 'O', 'S', 'Z', 'R23'];
const BIG = ['I4', 'I5', 'L5', 'O3', 'R23', 'T5', 'L4', 'P', 'U', 'W'];

const E = '........';

export const LEVELS = [
  // ───────────── WORLD 1 · SUNNY GARDEN ─────────────
  {
    name: 'First Stitch', intro: 'Drag the long piece into the gap to finish the row.',
    board: [E, E, E, E, E, E, E, 'xxxxx...'],
    pieces: ['I3', 'I2', '1'], rotate: false, objectives: [{ type: 'rows', n: 1 }],
  },
  {
    name: 'Two Patches', intro: 'Some gaps need two pieces. Fill the whole row.',
    board: [E, E, E, E, E, E, 'x......x', 'xx.....x'],
    pieces: ['I3', 'O', 'I2'], rotate: false, objectives: [{ type: 'rows', n: 1 }],
  },
  {
    name: 'Standing Tall', intro: 'Columns clear too. Fill the column from top to bottom.',
    board: ['x.......', 'x.......', 'x.......', 'x.......', 'x.......', E, E, E],
    pieces: ['I3/1', 'I2', '1'], rotate: false, objectives: [{ type: 'cols', n: 1 }],
  },
  {
    name: 'Double Up', intro: 'One piece can finish two rows at once.',
    board: [E, E, E, E, E, E, 'xxx..xxx', 'xxx..xxx'],
    pieces: ['L3', 'O', 'I2'], rotate: false, objectives: [{ type: 'lines', n: 2 }],
  },
  {
    name: 'Turn Around', intro: 'Tap a piece to rotate it, then drag it into place.',
    board: ['.......x', '.......x', '.......x', '.......x', '.......x', E, E, E],
    pieces: ['I3', 'I2', '1'], objectives: [{ type: 'cols', n: 1 }],
  },
  {
    name: 'Hedge Rows', intro: 'Find the rows that are nearly done.',
    board: [E, E, E, 'x.xx.xx.', 'xxx..xxx', 'xx.xxx.x', 'x.xxxx.x', 'xxx.xxxx'],
    bag: { from: MED, count: 14 }, objectives: [{ type: 'lines', n: 3 }],
  },
  {
    name: 'Crossroads', intro: 'Finish a row and a column with the same piece.',
    board: ['....x...', '....x...', '....x...', '....x...', '....x...', E, E, 'xxxx..xx'],
    pieces: ['L4', 'I2', '1'], objectives: [{ type: 'cross' }],
  },
  {
    name: 'Garden Paths', intro: 'Space is tight. Work along the open paths.',
    board: ['xx..xxxx', 'xx..xxxx', 'x.......', 'xxxx.xxx', 'xxxx.xxx', '.......x', 'xxxx.xxx', 'xxxx.xxx'],
    bag: { from: SMALL, count: 15 }, objectives: [{ type: 'lines', n: 3 }],
  },
  {
    name: 'Big Blooms', intro: 'Bigger pieces arrive. Keep space for them.',
    board: [E, E, E, E, E, 'x......x', 'xx....xx', 'xxx..xxx'],
    bag: { from: BIG, count: 15 }, objectives: [{ type: 'lines', n: 4 }],
  },
  {
    name: 'Butterfly Wings', intro: 'Clear four lines.',
    board: [E, E, E, '..x..x..', '.xx..xx.', 'xxx..xxx', 'xxxx.xxx', 'xxx.xxxx'],
    bag: { from: MED, count: 16 }, objectives: [{ type: 'lines', n: 4 }],
  },
  {
    name: 'Painted Patch', intro: 'Every line stitches artwork. Double clears stitch even more.',
    board: [E, E, E, E, 'xxxx.xxx', 'xxxx.xxx', 'xxx..xxx', 'xxx.xxxx'],
    bag: { from: MED, count: 18 }, objectives: [{ type: 'art', n: 8 }],
  },
  {
    name: 'Rainbow Finale', intro: 'Six lines in twelve moves. Plan ahead!',
    board: [E, E, 'x......x', 'xx....xx', 'xxx..xxx', 'xxx..xxx', 'xx....xx', 'x......x'],
    bag: { from: ['I2', 'I3', 'I4', 'L3', 'O', 'T', 'L4', 'J4'], count: 12 }, moves: 12, objectives: [{ type: 'lines', n: 6 }],
  },

  // ───────────── WORLD 2 · OCEAN DAYS ─────────────
  {
    name: 'Rock Pool', intro: 'Stone patches can’t be covered, but they count as filled.',
    board: [E, E, E, E, E, E, 'xxx#xx..', 'xxxx.xxx'],
    bag: { from: MED, count: 12 }, objectives: [{ type: 'lines', n: 2 }],
  },
  {
    name: 'Twin Rocks', intro: 'Two stones. Build around them.',
    board: [E, E, E, '..#..#..', E, E, 'x.xxxx.x', 'xx.xx.xx'],
    bag: { from: MED, count: 14 }, objectives: [{ type: 'lines', n: 3 }],
  },
  {
    name: 'Through the Stone', intro: 'Clear a line that runs through a stone patch.',
    board: [E, E, E, '...#....', '...#....', E, 'xx#xx...', 'xxx#xx..'],
    bag: { from: MED, count: 10 }, objectives: [{ type: 'stoneline', n: 1 }],
  },
  {
    name: 'Island', intro: 'A big rock sits in the middle of the sea.',
    board: [E, E, E, '...##...', '...##...', E, E, E],
    bag: { from: MED, count: 16 }, objectives: [{ type: 'lines', n: 4 }],
  },
  {
    name: 'Harbour', intro: 'Rocky corners and only ten moves.',
    board: ['##....##', '#......#', E, E, E, E, '#......#', '##....##'],
    bag: { from: MED, count: 10 }, moves: 10, objectives: [{ type: 'lines', n: 3 }],
  },
  {
    name: 'Reef Scatter', intro: 'Stones everywhere. Find the clean lines.',
    board: ['#......#', '...#....', '......#.', '.#......', '....#...', E, '..#...#.', '#.......'],
    bag: { from: MIX, count: 18 }, objectives: [{ type: 'lines', n: 5 }],
  },
  {
    name: 'Signal Flags', intro: 'Clear the numbered lines in order: 1, then 2, then 3.',
    board: ['x.xx.xxx', 'x.......', 'x.......', E, 'x.......', 'x.......', E, 'xxxx..xx'],
    bag: { from: MED, count: 18 }, objectives: [{ type: 'seq', lines: ['r7', 'c0', 'r0'] }],
  },
  {
    name: 'High Tide', intro: 'Reach the target score. Combos multiply your points.',
    board: ['#......#', E, E, E, E, E, E, '#......#'],
    bag: { from: MIX, count: 20 }, objectives: [{ type: 'score', n: 260 }],
  },
  {
    name: 'Narrow Channel', intro: 'Four lines, ten moves.',
    board: [E, '.#....#.', E, E, 'xxx..xxx', 'xx.xx.xx', 'x#xx.x#x', 'xxx.xxxx'],
    bag: { from: MED, count: 10 }, moves: 10, objectives: [{ type: 'lines', n: 4 }],
  },
  {
    name: 'Shipwreck', intro: 'A dense field of stone. Small pieces are your friends.',
    board: ['#..#..#.', E, '.#..#..#', E, '#..#..#.', E, '.#..#..#', E],
    bag: { from: [...SMALL, 'I4', 'L4'], count: 16 }, objectives: [{ type: 'lines', n: 4 }],
  },
  {
    name: 'Lighthouse Point', intro: 'Rocks of every shape. Clear five lines.',
    board: ['##......', '#.......', '....##..', '....##..', E, '..#.....', '.......#', '......##'],
    bag: { from: MIX, count: 18 }, objectives: [{ type: 'lines', n: 5 }],
  },
  {
    name: 'Whale Song', intro: 'Ocean finale: eight lines!',
    board: ['#......#', E, '..#..#..', E, E, '..#..#..', E, '#......#'],
    bag: { from: MED, count: 24 }, objectives: [{ type: 'lines', n: 8 }],
  },

  // ───────────── WORLD 3 · CANDY TOWN ─────────────
  {
    name: 'Cherry on Top', intro: 'Cover the coral targets with coral blocks to collect them.',
    board: [E, E, E, E, E, '..r.....', '.....r..', 'xxx..xxx'],
    colors: 'r', bag: { from: SMALL, count: 8 }, objectives: [{ type: 'targets', counts: { r: 2 } }],
  },
  {
    name: 'Blueberry Swirl', intro: 'Match each target with a block of the same colour.',
    board: [E, '.r....b.', E, E, E, E, '.b....r.', E],
    colors: 'rb', bag: { from: SMALL, count: 12 }, objectives: [{ type: 'targets', counts: { r: 2, b: 2 } }],
  },
  {
    name: 'Sprinkles', intro: 'Three colours, three targets.',
    board: [E, '..r.....', E, '.....y..', E, '..b.....', E, E],
    colors: 'ryb', bag: { from: MED, count: 12 }, objectives: [{ type: 'targets', n: 3 }],
  },
  {
    name: 'Layer Cake', intro: 'Collect the targets and clear two lines.',
    board: [E, '..r.....', E, E, '....b...', E, 'xx.xxbxx', 'xxxx..xx'],
    colors: 'rb', bag: { from: MED, count: 14 }, objectives: [{ type: 'targets', n: 3 }, { type: 'lines', n: 2 }],
  },
  {
    name: 'Lemon Drops', intro: 'Five targets in ten moves.',
    board: [E, '.r..y...', E, '...r....', E, '.y....r.', E, E],
    colors: 'ry', bag: { from: [...SMALL, 'L4', 'T'], count: 10 }, moves: 10, objectives: [{ type: 'targets', n: 5 }],
  },
  {
    name: 'Rainbow Sticks', intro: 'Some pieces have several colours. Line each cell up with its target.',
    board: [E, E, '..rb....', E, E, '....yb..', E, E],
    bag: { from: ['I2:rb', 'I2:yb', 'I3:ryb', 'L3:rby', 'O:rbyb', '1:r', '1:b', 'I2:br'], count: 15 },
    objectives: [{ type: 'targets', n: 4 }],
  },
  {
    name: 'Four Corners', intro: 'Targets in every corner of the tray.',
    board: ['r......b', E, E, E, E, E, E, 'y......g'],
    colors: 'rybg', bag: { from: MED, count: 16 }, objectives: [{ type: 'targets', n: 4 }],
  },
  {
    name: 'Candy Jar', intro: 'Collect every target in the jar.',
    board: [E, '.r....g.', E, '...bb...', E, '.g....r.', E, E],
    colors: 'rbg', bag: { from: MED, count: 18 }, objectives: [{ type: 'targets', n: 6 }],
  },
  {
    name: 'Ribbon Lines', intro: 'Targets sit on the lines you need to clear.',
    board: [E, E, E, 'xxrx.xbx', '....x...', E, '....r...', E],
    colors: 'rb', bag: { from: MED, count: 16 }, objectives: [{ type: 'targets', n: 3 }, { type: 'lines', n: 3 }],
  },
  {
    name: 'Rock Candy', intro: 'Stones and targets together.',
    board: [E, '.#..r...', E, '...#..b.', '.b......', '....#...', '..r...#.', E],
    colors: 'rb', bag: { from: MED, count: 18 }, objectives: [{ type: 'targets', n: 4 }],
  },
  {
    name: 'Flavour Order', intro: 'Collect coral first, then yellow, then blue.',
    board: [E, '.r....b.', E, '...y....', '....r...', E, '.b....y.', E],
    colors: 'ryb', bag: { from: MED, count: 20 }, objectives: [{ type: 'colorseq', order: 'ryb' }],
  },
  {
    name: 'Sweet Shop', intro: 'Candy finale: collect eight targets.',
    board: ['r......b', '...g....', '.y......', '......r.', '.g......', '......y.', '....b...', 'g.......'],
    colors: 'rybg', bag: { from: MED, count: 26 }, objectives: [{ type: 'targets', n: 8 }],
  },

  // ───────────── WORLD 4 · AUTUMN FOREST ─────────────
  {
    name: 'First Frost', intro: 'Frozen patches can’t be covered. Clear a line through one to melt the ice.',
    board: [E, E, E, E, E, E, 'xxx*xx..', 'xxxx.xxx'],
    bag: { from: MED, count: 10 }, objectives: [{ type: 'thaw', n: 1 }],
  },
  {
    name: 'Chilly Morning', intro: 'Melt both frozen patches.',
    board: [E, E, E, '......*.', E, E, '..*.....', 'xx.xxx.x'],
    bag: { from: MED, count: 12 }, objectives: [{ type: 'thaw', n: 2 }],
  },
  {
    name: 'Double Trouble', intro: 'Melted ice leaves a patch behind. Clear its line again to sweep it away.',
    board: [E, E, E, E, E, E, '...*....', 'xxx.xxxx'],
    bag: { from: MED, count: 14 }, objectives: [{ type: 'ice' }],
  },
  {
    name: 'Icicle Row', intro: 'One row, three frozen patches.',
    board: [E, E, E, E, E, E, E, '*x*xx*x.'],
    bag: { from: MED, count: 16 }, objectives: [{ type: 'ice' }],
  },
  {
    name: 'Stone and Frost', intro: 'Stones stay forever. Ice does not.',
    board: [E, '..#.....', E, '...**...', E, '.....#..', E, E],
    bag: { from: MED, count: 16 }, objectives: [{ type: 'ice' }],
  },
  {
    name: 'Leaf Pile', intro: 'Clear five lines through the frosty forest.',
    board: [E, '.*......', E, '....*...', E, '..*.....', E, '......*.'],
    bag: { from: MIX, count: 18 }, objectives: [{ type: 'lines', n: 5 }],
  },
  {
    name: 'Frozen Burrow', intro: 'The ice is boxed in. Clear it anyway.',
    board: ['xx....xx', 'x......x', '..x**x..', E, E, '..#..#..', 'x......x', 'xx....xx'],
    bag: { from: MED, count: 16 }, objectives: [{ type: 'ice' }],
  },
  {
    name: 'Berry Thaw', intro: 'Collect targets and melt the ice.',
    board: [E, '..r.....', E, '.*....*.', E, '.....b..', E, '...r....'],
    colors: 'rb', bag: { from: MED, count: 18 }, objectives: [{ type: 'targets', n: 3 }, { type: 'thaw', n: 2 }],
  },
  {
    name: 'Woodpecker', intro: 'Clear the numbered lines in order.',
    board: [E, '...*....', E, E, E, E, 'xx.xxx.x', E],
    bag: { from: MED, count: 20 }, objectives: [{ type: 'seq', lines: ['r6', 'c3', 'r1'] }],
  },
  {
    name: 'Frosty Glades', intro: 'Two frozen clearings. Remove every patch.',
    board: ['**......', '**......', E, E, E, E, '......**', '......**'],
    bag: { from: MED, count: 22 }, objectives: [{ type: 'ice' }],
  },
  {
    name: 'Owl Watch', intro: 'Mixed obstacles and only fourteen moves.',
    board: [E, '.#....*.', E, '...*....', E, '.*....#.', E, E],
    bag: { from: MED, count: 14 }, moves: 14, objectives: [{ type: 'lines', n: 3 }, { type: 'thaw', n: 1 }],
  },
  {
    name: 'Winter’s Edge', intro: 'Autumn finale: remove every frozen patch.',
    board: ['*......*', E, '..*..*..', E, E, '..*..*..', E, '*......*'],
    bag: { from: MED, count: 30 }, objectives: [{ type: 'ice' }],
  },

  // ───────────── WORLD 5 · DREAMSCAPE ─────────────
  {
    name: 'Moonstones', intro: 'Stones and targets under the stars.',
    board: [E, '.#....r.', E, '...b#...', E, '.r....#.', E, '....b...'],
    colors: 'rb', bag: { from: MED, count: 18 }, objectives: [{ type: 'targets', n: 4 }],
  },
  {
    name: 'Frozen Comets', intro: 'Melt the ice and gather the targets.',
    board: [E, '..y...*.', E, '.*......', '......y.', E, '..b..*..', E],
    colors: 'yb', bag: { from: MED, count: 20 }, objectives: [{ type: 'targets', n: 3 }, { type: 'thaw', n: 3 }],
  },
  {
    name: 'Giant Steps', intro: 'Big pieces on a walled board.',
    board: ['#......#', E, E, E, E, E, E, '#......#'],
    bag: { from: BIG, count: 16 }, objectives: [{ type: 'lines', n: 4 }],
  },
  {
    name: 'Triple Star', intro: 'Clear three lines with a single move.',
    board: [E, E, E, E, E, 'xxx..xxx', 'xxx..xxx', 'xxx.xxxx'],
    bag: { from: MED, count: 18 }, objectives: [{ type: 'multi', n: 3 }],
  },
  {
    name: 'Nebula', intro: 'Stone, ice and targets all at once.',
    board: [E, '.#....*.', '...r....', E, '....b...', '.*....#.', E, '..r.....'],
    colors: 'rb', bag: { from: MED, count: 22 }, objectives: [{ type: 'targets', n: 3 }, { type: 'thaw', n: 2 }],
  },
  {
    name: 'Starfield', intro: 'Six targets and five lines.',
    board: ['r.......', '....y...', '.......b', '..r.....', '.....y..', 'b.......', '...r....', E],
    colors: 'ryb', bag: { from: MED, count: 26 }, objectives: [{ type: 'targets', n: 6 }, { type: 'lines', n: 5 }],
  },
  {
    name: 'Zero Gravity', intro: 'Four lines in just eight moves.',
    board: [E, E, E, 'xxx..xxx', 'xxxx.xxx', 'xx.xxxxx', 'xxx.x.xx', 'x.xxxx.x'],
    bag: { from: MED, count: 8 }, moves: 8, objectives: [{ type: 'lines', n: 4 }],
  },
  {
    name: 'Constellation', intro: 'Many paths lead to the stars. Clear six lines.',
    board: ['#.......', '..x..x..', '.x....x.', '...##...', '...##...', '.x....x.', '..x..x..', '.......#'],
    bag: { from: MIX, count: 24 }, objectives: [{ type: 'lines', n: 6 }],
  },
  {
    name: 'Chain Reaction', intro: 'Clear lines three moves in a row.',
    board: [E, E, 'xxxx.xxx', 'xxx.xxxx', 'xx.xxxxx', 'x.xxxxxx', E, E],
    bag: { from: MED, count: 18 }, objectives: [{ type: 'chain', n: 3 }],
  },
  {
    name: 'Comet Tail', intro: 'Stitch ten artwork patches in fourteen moves.',
    board: [E, E, E, E, 'xxx..xxx', 'xxx..xxx', 'xxxx.xxx', 'xxx.xxxx'],
    bag: { from: MED, count: 14 }, moves: 14, objectives: [{ type: 'art', n: 10 }],
  },
  {
    name: 'Cosmic Knot', intro: 'The ultimate puzzle: every mechanic you know.',
    board: ['#......#', '..r..*..', E, '.*..b...', '...#....', '......r.', '..*.....', '#......#'],
    colors: 'rb', bag: { from: MED, count: 26 }, objectives: [{ type: 'targets', n: 3 }, { type: 'ice' }, { type: 'lines', n: 4 }],
  },
  {
    name: 'Masterpiece', intro: 'Grand finale: finish the Dreamscape masterpiece.',
    board: [E, '.*....*.', '...rb...', E, E, '...by...', '.*....*.', E],
    colors: 'rby', bag: { from: MIX, count: 30 }, objectives: [{ type: 'art', n: 14 }, { type: 'targets', n: 4 }, { type: 'thaw', n: 4 }],
  },
].map((lv, i) => ({ id: i + 1, world: Math.floor(i / 12), ...lv }));

export function getLevel(id) { return LEVELS[id - 1]; }
