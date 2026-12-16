// What the home page shows. An item is either a recorded episode (its id in episodes.js) or one that is coming.
window.LIBRARY = [
  { id: 'science', name: 'Science, the simple ones', note: 'Questions people really asked Google in 2026', items: ['sky', 'eclipse', { art: 'ocean', title: 'How deep is the ocean?', by: 'Nell and Dr. Hollis' }, { art: 'star', title: 'How hot is the sun?', by: 'Nell and Dr. Hollis' }, { art: 'moon', title: 'What was Artemis II for?', by: 'Nell and Dr. Hollis' }] },
  { id: 'deep', name: 'Science, the deep ones', items: ['butterfly', 'dark', { art: 'quant', title: 'What is quantum computing?', by: 'Nell and Dr. Hollis' }, { art: 'hole', title: 'What happens inside a black hole?', by: 'Nell and Dr. Hollis' }, { art: 'dish', title: 'Who sent the Wow signal?', by: 'Nell and Dr. Hollis' }] },
  { id: 'horror', name: 'Horror', items: ['mothman', { art: 'light', title: 'The Vanished Lighthouse Keepers', by: 'June and Theo' }, { art: 'tent', title: 'The Last Camp at Dyatlov Pass', by: 'June and Theo' }] },
  { id: 'sports', name: 'Sports', wide: true, items: ['warriors', 'bills'] },
  { id: 'thrillers', name: 'Thrillers', items: [{ art: 'jump', title: 'D.B. Cooper Jumps' }, { art: 'frame', title: 'The Empty Frames' }, { art: 'tower', title: 'The Man Who Sold the Eiffel Tower' }] }
];
