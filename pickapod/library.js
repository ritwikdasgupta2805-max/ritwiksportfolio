// What the home page shows. An item is either a recorded episode (its id in episodes.js) or one that is coming.
window.LIBRARY = [
  { id: 'science', name: 'Science', note: 'Questions people really asked Google in 2026', tone: 'blue', items: ['sky', 'eclipse', 'ocean', 'sun', 'artemis'] },
  { id: 'deep', name: 'Deep science', note: 'For when the simple answer is not enough', tone: 'violet', items: ['butterfly', 'dark', { title: 'What is quantum computing?', by: 'Nell and Dr. Hollis' }, { title: 'What happens inside a black hole?', by: 'Nell and Dr. Hollis' }, { title: 'Who sent the Wow signal?', by: 'Nell and Dr. Hollis' }] },
  { id: 'horror', name: 'Horror', note: 'Real legends, told in the dark', tone: 'red', items: ['mothman', { title: 'The Vanished Lighthouse Keepers', by: 'June and Theo' }, { title: 'The Last Camp at Dyatlov Pass', by: 'June and Theo' }] },
  { id: 'sports', name: 'Sports', note: 'Last night, argued over', tone: 'orange', wide: true, items: ['warriors', 'bills'] },
  { id: 'thrillers', name: 'Thrillers', note: 'True crimes, too strange to invent', tone: 'cream', items: [{ title: 'D.B. Cooper Jumps' }, { title: 'The Empty Frames' }, { title: 'The Man Who Sold the Eiffel Tower' }] }
];
