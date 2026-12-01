// The 60 Journey levels. Pure data: every level is a different board shape.
//
// shape   key from shapes.js (the board silhouette)
// marks   things dropped on the board: '#' stone, '*' frozen, 'x' block, 'r y b g p o' targets
// pieces  scripted tokens dealt first, three at a time: NAME[/rotation][:colours]
// bag     seeded continuation { from: [...tokens], count }
// colors  colour pool for pieces without explicit colours (target levels)
// moves   placement limit (defaults to the number of pieces)
// rotate  false hides rotation (first tutorial levels)
// objectives (all required): lines, rows, cols, cross, multi, score, targets, thaw, ice,
//          stoneline, seq, colorseq, chain
import { build, SHAPES } from './shapes.js?v=mx53cx71';

const SMALL = ['1', 'I2', 'I3', 'L3', 'O'];
const MED = ['I2', 'I3', 'I4', 'L3', 'L4', 'J4', 'T', 'O', 'S', 'Z', '1'];
const MIX = ['I2', 'I3', 'I4', 'I5', 'L3', 'L4', 'J4', 'L5', 'J5', 'T', 'O', 'S', 'Z', 'R23'];
const BIG = ['I4', 'I5', 'L5', 'J5', 'O3', 'R23', 'T5', 'L4', 'P', 'U', 'W'];

const L = (name, shape, marks, rest) => ({ name, shape, board: build(shape, marks), shapeName: SHAPES[shape].name, ...rest });

export const LEVELS = [
  // ───────────── WORLD 1 · SUNNY GARDEN — a new twist every level ─────────────
  // Every level here teaches or remixes something new so the first minutes never repeat.
  L('First Stitch', 'small', { x: [[5, 0], [5, 1], [5, 2]] },
    { intro: 'Drag the piece into the gap to finish the row.', pieces: ['I3', 'I2', '1'], rotate: false, objectives: [{ type: 'rows', n: 1 }] }),
  L('Spin It', 'cross', {},
    { intro: 'Tap a piece to rotate it. The arms of the cross have short lines.', introduces: 'rotate', bag: { from: MED, count: 12 }, objectives: [{ type: 'lines', n: 3 }] }),
  L('Pebble Path', 'square', { '#': [[3, 3], [4, 5]] },
    { intro: 'Stones can’t be covered, but they count as filled. Clear a line through one.', introduces: 'stone', bag: { from: MED, count: 12 }, objectives: [{ type: 'stoneline', n: 1 }] }),
  L('Cherry Pick', 'small', { r: [[2, 1], [4, 4]] },
    { intro: 'Cover each coral dot with a coral block.', introduces: 'dots', colors: 'r', bag: { from: SMALL, count: 8 }, objectives: [{ type: 'targets', counts: { r: 2 } }] }),
  L('Fuse Box', 'octagon', { '@': [[3, 3]] },
    { intro: 'Don’t touch the bomb! You can still clear its row: fill every other cell.', introduces: 'bomb', bag: { from: MED, count: 14 }, objectives: [{ type: 'lines', n: 3 }] }),
  L('Double Up', 'wide', {},
    { intro: 'Clear two lines with a single move.', introduces: 'multi', bag: { from: MED, count: 14 }, objectives: [{ type: 'multi', n: 2 }] }),
  L('Blue Lagoon', 'small', {},
    { intro: 'Clear a line made only of blue candies.', introduces: 'colorline', colors: 'bbbr', bag: { from: SMALL, count: 12 }, objectives: [{ type: 'colorline', color: 'b', n: 1 }] }),
  L('First Frost', 'square', { '*': [[7, 3]], x: [[7, 0], [7, 1], [7, 2], [7, 4], [7, 5]] },
    { intro: 'Ice can’t be covered. Clear a line through it to melt it.', introduces: 'ice', bag: { from: MED, count: 10 }, objectives: [{ type: 'thaw', n: 1 }] }),
  L('Minefield', 'hourglass', { '@': [[0, 0], [7, 7], [3, 3]] },
    { intro: 'Three bombs. Pick your spots carefully.', bag: { from: MED, count: 16 }, objectives: [{ type: 'lines', n: 4 }] }),
  L('Number Lines', 'plus', {},
    { intro: 'Clear the numbered lines in order.', introduces: 'seq', bag: { from: MED, count: 16 }, objectives: [{ type: 'seq', lines: ['r2', 'c3', 'r5'] }] }),
  L('Sweet Rows', 'heart', { r: [[1, 1]], b: [[1, 7]], '@': [[3, 4]] },
    { colors: 'rb', bag: { from: MED, count: 16 }, objectives: [{ type: 'targets', n: 2 }, { type: 'lines', n: 2 }] }),
  L('Garden Party', 'blob', { '#': [[2, 1]], '*': [[4, 6]], '@': [[6, 3]] },
    { intro: 'A bit of everything. Finish the garden!', bag: { from: MED, count: 20 }, objectives: [{ type: 'lines', n: 4 }, { type: 'thaw', n: 1 }] }),

  // ───────────── WORLD 2 · OCEAN DAYS — stone patches ─────────────
  L('Rock Pool', 'square', { '#': [[3, 3]] },
    { intro: 'Stone patches can’t be covered, but they count as filled.', bag: { from: MED, count: 12 }, objectives: [{ type: 'lines', n: 3 }] }),
  L('Reef Stones', 'octagon', { '#': [[2, 2], [4, 5], [6, 3]] },
    { bag: { from: MED, count: 14 }, objectives: [{ type: 'lines', n: 3 }] }),
  L('Garden Steps', 'stairs', { '#': [[2, 2], [5, 5]], '@': [[4, 3]] },
    { intro: 'A bomb on the stairs. Go around it.', bag: { from: MED, count: 14 }, objectives: [{ type: 'lines', n: 3 }] }),
  L('Island', 'square', { '#': [[3, 3], [3, 4], [4, 3], [4, 4]] },
    { bag: { from: MED, count: 16 }, objectives: [{ type: 'lines', n: 4 }] }),
  L('Diamond Shoal', 'diamond', { '#': [[2, 2], [2, 6], [4, 4]] },
    { bag: { from: MED, count: 16 }, objectives: [{ type: 'lines', n: 4 }] }),
  L('Harbour Lanes', 'corridors', { '#': [[0, 0], [7, 7]] },
    { intro: 'Narrow corridors: only thin pieces fit some lanes.', bag: { from: [...SMALL, 'I4', 'L4'], count: 16 }, objectives: [{ type: 'lines', n: 3 }] }),
  L('Double Wave', 'wide', { '#': [[0, 4], [4, 4]] },
    { intro: 'Clear two lines with a single move.', bag: { from: MED, count: 14 }, objectives: [{ type: 'multi', n: 2 }] }),
  L('Tide Pool', 'small', { '#': [[1, 1], [4, 4]] },
    { bag: { from: MED, count: 8 }, moves: 8, objectives: [{ type: 'lines', n: 3 }] }),
  L('Driftwood', 'blob', { '#': [[2, 1], [4, 6], [6, 3]], '@': [[3, 4]] },
    { bag: { from: MED, count: 16 }, objectives: [{ type: 'lines', n: 4 }] }),
  L('Twin Coves', 'bridge', { '#': [[0, 0], [5, 9], [2, 4]] },
    { intro: 'Two rooms joined by a bridge. Long rows cross both.', bag: { from: MED, count: 18 }, objectives: [{ type: 'lines', n: 6 }] }),
  L('Lighthouse Ring', 'ring', { '#': [[0, 3], [7, 4], [3, 0], [4, 7]] },
    { bag: { from: MED, count: 18 }, objectives: [{ type: 'lines', n: 4 }, { type: 'stoneline', n: 1 }] }),
  L('Whale Song', 'star', { '#': [[2, 0], [2, 8], [5, 4]] },
    { bag: { from: MED, count: 24 }, objectives: [{ type: 'lines', n: 6 }] }),

  // ───────────── WORLD 3 · CANDY TOWN — colour targets ─────────────
  L('Sweetheart', 'heart', { r: [[2, 2]], b: [[2, 6]] },
    { intro: 'Match the dots, and clear one line of only coral.', colors: 'rrb', bag: { from: MED, count: 16 }, objectives: [{ type: 'targets', n: 2 }, { type: 'colorline', color: 'r', n: 1 }] }),
  L('Blueberry Swirl', 'octagon', { r: [[1, 2], [6, 5]], b: [[1, 5], [6, 2]] },
    { intro: 'Match each target with a block of the same colour.', colors: 'rb', bag: { from: SMALL, count: 12 }, objectives: [{ type: 'targets', counts: { r: 2, b: 2 } }] }),
  L('Heart Sprinkles', 'heart', { r: [[0, 2]], y: [[0, 6]], b: [[4, 4]] },
    { colors: 'ryb', bag: { from: MED, count: 14 }, objectives: [{ type: 'targets', n: 3 }] }),
  L('Layer Cake', 'plus', { r: [[0, 3]], b: [[4, 6], [7, 2]] },
    { colors: 'rb', bag: { from: MED, count: 14 }, objectives: [{ type: 'targets', n: 3 }, { type: 'lines', n: 2 }] }),
  L('Rainbow Sticks', 'diamond', { r: [[2, 3]], b: [[2, 4]], y: [[4, 5]], g: [[4, 6]] },
    { intro: 'Some pieces have several colours. Line each cell up with its target.', bag: { from: ['I2:rb', 'I2:yg', 'I3:ryb', 'L3:rby', 'O:rbyg', '1:r', '1:g', 'I2:br', 'I2:gy'], count: 16 }, objectives: [{ type: 'targets', n: 4 }] }),
  L('Two Bakeries', 'bridge', { r: [[0, 1], [5, 2]], g: [[0, 8], [5, 7]] },
    { colors: 'rg', bag: { from: MED, count: 16 }, objectives: [{ type: 'targets', n: 4 }] }),
  L('Candy Cane', 'tall', { r: [[0, 0], [4, 4]], y: [[8, 2], [2, 3]] },
    { colors: 'ry', bag: { from: MED, count: 14 }, objectives: [{ type: 'targets', n: 4 }] }),
  L('Gumdrop Alley', 'corridors', { r: [[1, 0], [6, 7]], b: [[0, 5], [7, 2]], y: [[3, 3]] },
    { colors: 'rby', bag: { from: [...SMALL, 'I4'], count: 14 }, moves: 14, objectives: [{ type: 'targets', n: 5 }] }),
  L('Ribbon Lines', 'cross', { r: [[4, 1], [4, 7]], b: [[1, 4]] },
    { intro: 'Targets sit on the lines you need to clear.', colors: 'rb', bag: { from: MED, count: 16 }, objectives: [{ type: 'targets', n: 3 }, { type: 'lines', n: 3 }] }),
  L('Rock Candy', 'ring', { '#': [[0, 0], [7, 7]], r: [[1, 3], [6, 4]], b: [[3, 1], [4, 6]] },
    { colors: 'rb', bag: { from: MED, count: 18 }, objectives: [{ type: 'targets', n: 4 }] }),
  L('Flavour Order', 'star', { r: [[0, 4], [7, 4]], y: [[2, 1], [5, 7]], b: [[3, 3], [4, 5]] },
    { intro: 'Collect coral first, then yellow, then blue.', colors: 'ryb', seed: 2, bag: { from: MED, count: 22 }, objectives: [{ type: 'colorseq', order: 'ryb' }] }),
  L('Sweet Shop', 'frame', { '#': [[3, 0], [3, 8]], r: [[0, 1], [6, 7]], y: [[0, 7]], b: [[6, 1]] },
    { colors: 'ryb', bag: { from: MED, count: 24 }, objectives: [{ type: 'targets', n: 4 }, { type: 'lines', n: 3 }] }),

  // ───────────── WORLD 4 · AUTUMN FOREST — frozen patches ─────────────
  L('Frozen Fuse', 'hourglass', { '*': [[0, 3], [7, 4]], '@': [[3, 4]] },
    { intro: 'Melt the ice. Mind the bomb in the waist.', bag: { from: MED, count: 18 }, objectives: [{ type: 'thaw', n: 2 }] }),
  L('Chilly Morning', 'octagon', { '*': [[2, 1], [4, 6], [6, 3]] },
    { bag: { from: MED, count: 16 }, objectives: [{ type: 'thaw', n: 3 }] }),
  L('Double Trouble', 'plus', { '*': [[3, 3], [4, 4]] },
    { intro: 'Melted ice leaves a patch behind. Clear its line again to sweep it away.', bag: { from: MED, count: 16 }, objectives: [{ type: 'ice' }] }),
  L('Icicle Row', 'wide', { '*': [[2, 1], [2, 4], [2, 7]] },
    { bag: { from: MED, count: 16 }, objectives: [{ type: 'ice' }] }),
  L('Stone and Frost', 'diamond', { '#': [[3, 0], [3, 8]], '*': [[2, 4], [4, 4]] },
    { bag: { from: MED, count: 18 }, objectives: [{ type: 'ice' }] }),
  L('Leaf Pile', 'hourglass', { '*': [[0, 1], [7, 6], [3, 3]], '@': [[1, 4]] },
    { bag: { from: MED, count: 18 }, objectives: [{ type: 'lines', n: 5 }] }),
  L('Frozen Trunk', 'tall', { '*': [[2, 2], [6, 2]] },
    { bag: { from: MED, count: 16 }, objectives: [{ type: 'ice' }] }),
  L('Berry Thaw', 'heart', { r: [[1, 1], [2, 6]], b: [[4, 3]], '*': [[1, 4], [3, 5]] },
    { colors: 'rb', bag: { from: MED, count: 18 }, objectives: [{ type: 'targets', n: 3 }, { type: 'thaw', n: 2 }] }),
  L('Woodpecker', 'cross', { '*': [[1, 4]] },
    { intro: 'Clear the numbered lines in order.', bag: { from: MED, count: 20 }, objectives: [{ type: 'seq', lines: ['r4', 'c4', 'r1'] }] }),
  L('Frosty Glades', 'ring', { '*': [[0, 0], [1, 1], [6, 6], [7, 7]] },
    { bag: { from: MED, count: 22 }, objectives: [{ type: 'ice' }] }),
  L('Owl Watch', 'blob', { '#': [[2, 6]], '*': [[3, 2], [5, 5]] },
    { bag: { from: MED, count: 14 }, moves: 14, objectives: [{ type: 'lines', n: 3 }, { type: 'thaw', n: 2 }] }),
  L('Winter’s Edge', 'star', { '*': [[2, 1], [2, 7], [5, 1], [5, 7], [0, 4], [7, 4]] },
    { bag: { from: MED, count: 30 }, objectives: [{ type: 'ice' }] }),

  // ───────────── WORLD 5 · DREAMSCAPE — everything together ─────────────
  L('Moonstones', 'pinwheel', { '#': [[0, 0], [7, 7]], r: [[2, 5], [5, 2]], b: [[1, 3], [6, 4]] },
    { colors: 'rb', bag: { from: MED, count: 18 }, objectives: [{ type: 'targets', n: 4 }] }),
  L('Frozen Comets', 'moon', { y: [[0, 6], [7, 6]], b: [[3, 1]], '*': [[1, 4], [6, 4]] },
    { colors: 'yb', bag: { from: MED, count: 20 }, objectives: [{ type: 'targets', n: 3 }, { type: 'thaw', n: 2 }] }),
  L('Giant Steps', 'frame', { '#': [[0, 0], [6, 8]], '@': [[3, 0]] },
    { intro: 'Big pieces, narrow frame.', bag: { from: BIG, count: 18 }, objectives: [{ type: 'lines', n: 4 }] }),
  L('Triple Star', 'comb', {},
    { intro: 'Clear three lines with a single move.', bag: { from: MED, count: 18 }, objectives: [{ type: 'multi', n: 3 }] }),
  L('Nebula Rooms', 'checker', { '#': [[1, 1]], '*': [[4, 4], [7, 7]], r: [[0, 7]], b: [[8, 0]] },
    { colors: 'rb', bag: { from: [...SMALL, 'I3', 'L3'], count: 24 }, objectives: [{ type: 'targets', n: 2 }, { type: 'thaw', n: 2 }] }),
  L('Starfield', 'steps', { r: [[0, 0], [4, 8]], y: [[1, 4], [5, 3]], b: [[2, 1]] },
    { colors: 'ryb', bag: { from: MED, count: 24 }, objectives: [{ type: 'targets', n: 5 }, { type: 'lines', n: 4 }] }),
  L('Zero Gravity', 'zigzag', {},
    { intro: 'Six lines in just ten moves.', bag: { from: MED, count: 10 }, moves: 10, objectives: [{ type: 'lines', n: 6 }] }),
  L('Constellation', 'blob', { '#': [[1, 4], [5, 2]], x: [[2, 0], [3, 7]], '@': [[6, 4]] },
    { colors: 'bbyr', bag: { from: MIX, count: 24 }, objectives: [{ type: 'lines', n: 5 }, { type: 'colorline', color: 'b', n: 1 }] }),
  L('Chain Reaction', 'octagon', { x: [[2, 0], [2, 1], [2, 2], [2, 4], [2, 5], [2, 6], [2, 7], [3, 0], [3, 1], [3, 3], [3, 4], [3, 5], [3, 6], [3, 7], [4, 0], [4, 2], [4, 3], [4, 4], [4, 5], [4, 6], [4, 7]] },
    { intro: 'Clear lines three moves in a row.', bag: { from: MED, count: 18 }, objectives: [{ type: 'chain', n: 3 }] }),
  L('Floating Isles', 'islands', { '*': [[1, 1], [5, 5]], '#': [[1, 5]] },
    { bag: { from: [...SMALL, 'I3', 'L4'], count: 22 }, objectives: [{ type: 'lines', n: 4 }, { type: 'ice' }] }),
  L('Cosmic Knot', 'cross', { '#': [[3, 0], [5, 8]], '*': [[4, 4], [0, 4]], r: [[3, 6]], b: [[7, 3]] },
    { colors: 'rb', bag: { from: MED, count: 26 }, objectives: [{ type: 'targets', n: 2 }, { type: 'ice' }, { type: 'lines', n: 4 }] }),
  L('Grand Finale', 'heart', { '#': [[2, 0], [2, 8]], '*': [[1, 4], [3, 2], [3, 6]], r: [[0, 1]], y: [[0, 7]], b: [[5, 4]] },
    { intro: 'Every shape, every trick. Finish the Dreamscape.', colors: 'ryb', bag: { from: MED, count: 30 }, objectives: [{ type: 'targets', n: 3 }, { type: 'thaw', n: 3 }, { type: 'lines', n: 5 }] }),
].map((lv, i) => ({ id: i + 1, world: Math.floor(i / 12), ...lv }));

export function getLevel(id) { return LEVELS[id - 1]; }
