// The five Journey worlds. Colours drive the map, level backgrounds and HUD accents.
export const WORLDS = [
  {
    id: 'garden', name: 'Sunny Garden', blurb: 'Flowers, butterflies and a fox in the hedgerow.',
    sky: ['#fff6d8', '#dff5e3'], ground: '#9fe0b4', accent: '#ff8a7a', deco: ['flower', 'butterfly', 'sun'],
    mechanic: 'The basics',
  },
  {
    id: 'ocean', name: 'Ocean Days', blurb: 'Whales, lighthouses and stubborn stone patches.',
    sky: ['#e3f5ff', '#bfe6ff'], ground: '#7cc8f2', accent: '#3a86ff', deco: ['wave', 'boat', 'sun'],
    mechanic: 'Stone patches',
  },
  {
    id: 'candy', name: 'Candy Town', blurb: 'Cupcakes, donuts and colour targets to collect.',
    sky: ['#ffeef7', '#ffe0ef'], ground: '#ffb3d1', accent: '#ff6fae', deco: ['candy', 'heart', 'star'],
    mechanic: 'Colour targets',
  },
  {
    id: 'autumn', name: 'Autumn Forest', blurb: 'Owls, mushrooms and frozen patches to melt.',
    sky: ['#fff1dc', '#ffe1c2'], ground: '#f2b880', accent: '#e67e22', deco: ['leaf', 'mushroom', 'leaf'],
    mechanic: 'Frozen patches',
  },
  {
    id: 'dream', name: 'Dreamscape', blurb: 'Moons, comets and every trick together.',
    sky: ['#e9e4ff', '#d6dcff'], ground: '#b5a8f5', accent: '#8e6bd8', deco: ['star', 'moon', 'cloud'],
    mechanic: 'Everything at once',
  },
];

export const LEVELS_PER_WORLD = 12;
