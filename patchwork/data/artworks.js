// Original 12×12 mosaic illustrations, one character per patch. Rendered as quilt patches.
// Each Journey artwork is stitched across two levels: the first reveals half, the second
// finishes it and adds it to the gallery.

export const PALETTE = {
  k: '#2b2d42', w: '#ffffff', c: '#fff4d6',
  r: '#ff7b7b', R: '#e8505b', m: '#ff8fc7', P: '#ffd1e8',
  o: '#ff9f43', O: '#e67e22', p: '#ffc4a3',
  y: '#ffd93d', Y: '#f4b400',
  g: '#7ee2b8', G: '#3bb273', d: '#2d6a4f',
  b: '#7cc8f7', B: '#3a86ff', n: '#1d3557',
  l: '#c3a6ff', L: '#8e6bd8',
  t: '#b9774a', T: '#7a4a2e',
  s: '#c7ced8', S: '#8a94a6',
};

const A = (id, world, title, bg, rows) => ({ id, world, title, bg, rows });

export const ARTWORKS = [
  // Sunny Garden
  A('garden-fox', 0, 'Hedgerow Fox', '#e3f7e9', [
    '.o........o.', '.oo......oo.', '.oPo....oPo.', '.oooooooooo.', 'oooooooooooo', 'ookooooookoo',
    'oooooooooooo', 'wwwoooooowww', '.wwwwkkwwww.', '..wwwwwwww..', '...wwwwww...', '....wwww....']),
  A('garden-sunflower', 0, 'Sunflower', '#e2f3ff', [
    '...yy..yy...', '..yyyyyyyy..', '.yyyTTTTyyy.', 'yyyTttttTyyy', 'yyyTttttTyyy', '.yyyTTTTyyy.',
    '..yyyyyyyy..', '...yyGGyy...', '.....GG.....', '..GG.GG.....', '...GGGG.GG..', '.....GGGG...']),
  A('garden-cottage', 0, 'Rose Cottage', '#e2f3ff', [
    '.....RR.....', '....RRRR.TT.', '...RRRRRRTT.', '..RRRRRRRR..', '.RRRRRRRRRR.', 'RRRRRRRRRRRR',
    '.cccccccccc.', '.cbbccccbbc.', '.cbbcTTcbbc.', '.ccccTTcccc.', '.ccccTTcccc.', 'GGGGGGGGGGGG']),
  A('garden-butterfly', 0, 'Butterfly', '#fff0e3', [
    '...k....k...', '....k..k....', '.lll.kk.lll.', 'llmllkkllmll', 'lmmmlkklmmml', 'llmllkkllmll',
    '.lllLkkLlll.', '..LLLkkLLL..', '.LyLLkkLLyL.', '.LLLLkkLLLL.', '..LL.kk.LL..', '............']),
  A('garden-rabbit', 0, 'Meadow Rabbit', '#dff5e6', [
    '..ww....ww..', '..wP....Pw..', '..wP....Pw..', '..ww....ww..', '.wwwwwwwwww.', 'wwwwwwwwwwww',
    'wwkwwwwwwkww', 'wwwwwmmwwwww', 'wPwwwwwwwwPw', '.wwwwwwwwww.', '..wwwwwwww..', 'GGGGGGGGGGGG']),
  A('garden-rainbow', 0, 'Garden Rainbow', '#e2f3ff', [
    '............', '...rrrrrr...', '..roooooor..', '.royyyyyyor.', 'roygbbbbgyor', 'roygb..bgyor',
    'roygb..bgyor', 'roygb..bgyor', '.www....www.', 'wwwww..wwwww', '.www....www.', '............']),
  // Ocean Days
  A('ocean-whale', 1, 'Big Blue Whale', '#d9f1ff', [
    '............', '......b.b...', '.......b....', '...BBBBB....', '.BBBBBBBBB.B', 'BBkBBBBBBBBB',
    'BBBBBBBBBBB.', 'wwwwwwwBBB..', '.wwwwwwBB...', '............', 'bb..bbb..bb.', 'bbbbbbbbbbbb']),
  A('ocean-turtle', 1, 'Sea Turtle', '#d9f1ff', [
    '............', '....dddd....', '...dGgGgd...', '..dGgGgGgd..', '.dGgGgGgGgd.', '.dgGgGgGgGgg',
    '.ddddddddgkg', '..g.g..g.g..', '............', '............', 'cccccccccccc', 'cccccccccccc']),
  A('ocean-lighthouse', 1, 'Lighthouse', '#d9f1ff', [
    '....RRRR....', 'yyy.kyyk.yyy', '....RRRR....', '....wwww....', '....RRRR....', '....wwww....',
    '...RRRRRR...', '...wwwwww...', '...RRRRRR...', '..wwwTTwww..', 'SSSSSSSSSSSS', 'bbbbbbbbbbbb']),
  A('ocean-sailboat', 1, 'Little Sailboat', '#d9f1ff', [
    '.....R......', '.....kw.....', '.....kww....', '....wkwww...', '...wwkwwww..', '..wwwkwwwww.',
    '.wwwwkwwwwww', '.....k......', 'RRRRRRRRRRRR', '.RRRRRRRRRR.', 'bbBbbBbbBbbB', 'BBBBBBBBBBBB']),
  A('ocean-octopus', 1, 'Friendly Octopus', '#d9f1ff', [
    '...mmmmmm...', '..mmmmmmmm..', '.mmmmmmmmmm.', '.mmwkmmwkmm.', '.mmmmmmmmmm.', '.mmmmPPmmmm.',
    '..mmmmmmmm..', '.m.m.mm.m.m.', 'm.m..mm..m.m', '.m..m..m..m.', 'm..m....m..m', '............']),
  A('ocean-reef', 1, 'Coral Reef', '#d9f1ff', [
    '............', '.m....o.....', '.mm..ooo..y.', '..m.o.o..yy.', 'm.m.o.o.yy..', 'mmm..oo..y..',
    '.m...o..yy.l', '.m.G.o.y..ll', '.mGG.o.y.ll.', '..G..o.y..l.', 'cccccccccccc', 'cccccccccccc']),
  // Candy Town
  A('candy-cupcake', 2, 'Cherry Cupcake', '#ffeef6', [
    '.....R......', '....wwww....', '...wwmwww...', '..wwwwwmww..', '.wmwwwwwwww.', '.wwwwmwwwmw.',
    '.tTtTtTtTtT.', '.tTtTtTtTtT.', '..tTtTtTtT..', '..tTtTtTtT..', '...tTtTtT...', '............']),
  A('candy-house', 2, 'Candy House', '#ffeef6', [
    '.....ww.....', '....wwww....', '...mPmPmP...', '..mPmPmPmP..', '.mPmPmPmPmP.', 'wwwwwwwwwwww',
    '.tttttttttt.', '.tRttttttRt.', '.tttTTTTttt.', '.tytTTTTtyt.', '.tttTTTTttt.', 'gggggggggggg']),
  A('candy-icecream', 2, 'Double Scoop', '#ffeef6', [
    '....mmmm....', '...mmmmmm...', '..mmymmbmm..', '..mmmmmmmm..', '..gggggggg..', '.gggggggggg.',
    '.ggyggggbgg.', '..oOoOoOoO..', '...OoOoOo...', '....oOoO....', '.....Oo.....', '............']),
  A('candy-donut', 2, 'Sprinkle Donut', '#ffeef6', [
    '............', '...mmmmmm...', '..mmymmbmm..', '.mmbmmmmymm.', '.mmmm..mmmm.', '.mym....mbm.',
    '.mmm....mmm.', '.mbmm..mmym.', '.tmmmmmmmmt.', '..tmmmmmmt..', '...tttttt...', '............']),
  A('candy-lollipop', 2, 'Swirl Lollipop', '#ffeef6', [
    '...mmmmmm...', '..mwwwwwwm..', '.mwmmmmmmwm.', '.mwmwwwwmwm.', '.mwmwmmwmwm.', '.mwmwmmwmwm.',
    '.mwmwwwwmwm.', '.mwmmmmmmwm.', '..mwwwwwwm..', '...mmmmmm...', '.....ww.....', '.....ww.....']),
  A('candy-gummy', 2, 'Gummy Bear', '#ffeef6', [
    '..gg....gg..', '.gggggggggg.', '.gkggggggkg.', '.gggggGgggg.', '..gggggggg..', '.gggggggggg.',
    'gggggggggggg', 'gggggGGggggg', '.gggggggggg.', '.gggg..gggg.', '.ggg....ggg.', '............']),
  // Autumn Forest
  A('autumn-fox', 3, 'Sleepy Fox', '#fff1dc', [
    '............', '............', '...oo.......', '..oooo..ooo.', '.okoooooooooo'.slice(0, 12), 'oooooooooooo',
    'wwoooooooooo', '.wwooooooow.', '..ooooooowww', '...ooooooww.', 'tttttttttttt', 'TTTTTTTTTTTT']),
  A('autumn-owl', 3, 'Wise Owl', '#fff1dc', [
    '.T........T.', '.TTTTTTTTTT.', 'TTwwwTTwwwTT', 'TwkkwTTwkkwT', 'TTwwwyywwwTT', 'TTttttttttTT',
    'TtctctctctcT', 'TTttttttttTT', '.TtctctctcT.', '..TTTTTTTT..', 'tttyyttyyttt', '............']),
  A('autumn-mushroom', 3, 'Mushroom House', '#fff1dc', [
    '....RRRR....', '..RRwRRRRR..', '.RRRRRRwRRR.', 'RRwRRRRRRRwR', 'RRRRRRRRRRRR', '..cccccccc..',
    '..cbbccTTc..', '..cbbccTTc..', '..cccccTTc..', '..cccccTTc..', 'GGGGGGGGGGGG', 'dddddddddddd']),
  A('autumn-deer', 3, 'Forest Deer', '#fff1dc', [
    '.T.T....T.T.', '..TT....TT..', '...T.tt.T...', '....tttt....', '...tttttt...', '...tktttkt..'.slice(0, 12),
    '....tttt....', '....tcct....', '.....kk.....', '...tttttt...', '..tctttctt..', '..tttttttt..']),
  A('autumn-squirrel', 3, 'Busy Squirrel', '#fff1dc', [
    '........oo..', '.......oooo.', '.o.....ooooo', 'ooo....oo.oo', 'okoo...oo...', 'ooooo.oo....',
    '..oooooo....', '..ooccooo...', '..occcoo....', '..ooooo.....', '.ooo.oo.....', 'tttttttttttt']),
  A('autumn-forest', 3, 'Golden Woods', '#fff1dc', [
    '..........yy', '....O.....yy', '...OOO...G..', '..OOOOO.GGG.', '.OOOOOOGGGGG', '...OOO..GGG.',
    '..OOOOOGGGGG', '....T....T..', 'GGGGGGGGGGGG', 'GgGGgGGgGGgG', 'bbbbbbbbbbbb', 'GGGGGGGGGGGG']),
  // Dreamscape
  A('dream-moon', 4, 'Crescent Moon', '#3d4185', [
    '...yyyy.....', '..yyyy......', '.yyyy.....w.', '.yyy........', 'yyyy........', 'yyyy....w...',
    'yyyyy.......', '.yyyyy......', '.yyyyyyy..w.', '..yyyyyyyy..', '...yyyyyy...', '............']),
  A('dream-saturn', 4, 'Ringed Planet', '#3d4185', [
    'w.........w.', '....oooo....', '...oyyyyo...', '..oyyyyyyo..', 'llloooooolll', '.llllllllll.',
    '..oyyyyyyo..', '...oyyyyo...', '....oooo....', 'w.........w.', '.....w......', '..w.......w.']),
  A('dream-star', 4, 'Shooting Star', '#3d4185', [
    '........y...', '.......yyy..', '.....yyyyyyy', '......yyyyy.', '......yy.yy.', '.....m......',
    '....ml......', '...ml.......', '..ml........', '.ml.........', 'ml........w.', 'l....w......']),
  A('dream-island', 4, 'Floating Island', '#cfd5ff', [
    '..ww........', '.wwww...ww..', '......wwww..', '.....GG.....', '....GGGG....', '....GGGG....',
    '.....TT.....', '..gggggggg..', '..tttttttt..', '...tttttt...', '....tTTt....', '.....TT.....']),
  A('dream-comet', 4, 'Comet', '#3d4185', [
    '............', '........bbb.', '.......bwwbb', '......lbwwwb', '.....llbbbb.', '....lLll....',
    '...lLll.....', '..lLll......', '.lLl........', 'lLl......w..', 'Ll..w.......', 'l.........w.']),
  A('dream-galaxy', 4, 'Spiral Galaxy', '#3d4185', [
    'w.........w.', '....llll....', '..llmmmmll..', '.lmm....mml.', '.lm..ww..ml.', 'lm..wyyw..ml',
    'lm..wyyw..ml', '.lm..ww..ml.', '.lmm....mml.', '..llmmmmll..', '....llll....', '.w........w.']),
];

// Bonus artwork stitched by lines cleared in Endless and Daily (one patch per line).
export const QUILT = (() => {
  const keys = ['r', 'y', 'b', 'g', 'l', 'p', 'm', 'o'];
  const rows = [];
  for (let r = 0; r < 12; r++) {
    let s = '';
    for (let c = 0; c < 12; c++) {
      const ring = Math.min(r, c, 11 - r, 11 - c);
      s += (r + c) % 4 === 0 ? 'w' : keys[(ring + ((r * 7 + c * 3) % 2)) % keys.length];
    }
    rows.push(s);
  }
  return { id: 'bonus-quilt', world: -1, title: 'The Endless Quilt', bg: '#fff7e8', rows };
})();

export const QUILT_PATCHES = 144;

export function artForLevel(levelId) {
  const i = levelId - 1;
  const world = Math.floor(i / 12);
  const k = i % 12;
  return { art: ARTWORKS[world * 6 + Math.floor(k / 2)], half: k % 2 === 0 ? 1 : 2 };
}

// Stable reveal order for an artwork's patches (scattered, like stitching a quilt).
export function revealOrder(art) {
  let seed = 0;
  for (const ch of art.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const order = Array.from({ length: 144 }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
