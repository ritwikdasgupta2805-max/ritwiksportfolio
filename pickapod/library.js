// What the home page shows. An item is either a recorded episode (its id in episodes.js) or one that is coming.
window.LIBRARY = [
  { id: 'nobel', name: 'Nobel Prize', note: 'Who won in 2026, and why it matters', tone: 'cream', items: ['ghost', 'switch', 'glove', 'ladder', 'carson', 'bread'] },
  { id: 'science', name: 'Science', note: 'Questions people really asked Google in 2026', tone: 'rose', items: ['sky', 'eclipse', 'ocean', 'sun', 'artemis'] },
  { id: 'deep', name: 'Deep science', note: 'For when the simple answer is not enough', tone: 'berry', items: ['butterfly', 'dark', { title: 'What is quantum computing?', by: 'Nell and Dr. Hollis' }, { title: 'What happens inside a black hole?', by: 'Nell and Dr. Hollis' }, { title: 'Who sent the Wow signal?', by: 'Nell and Dr. Hollis' }] },
  { id: 'horror', name: 'Horror', note: 'Real legends, told in the dark', tone: 'red', items: ['mothman', { title: 'The Vanished Lighthouse Keepers', by: 'June and Theo' }, { title: 'The Last Camp at Dyatlov Pass', by: 'June and Theo' }] },
  { id: 'sports', name: 'Sports', note: 'Last night, argued over', tone: 'orange', wide: true, items: ['warriors', 'bills'] },
  { id: 'thrillers', name: 'Thrillers', note: 'True crimes, too strange to invent', tone: 'ink', items: [{ title: 'D.B. Cooper Jumps' }, { title: 'The Empty Frames' }, { title: 'The Man Who Sold the Eiffel Tower' }] }
];
// The real footage behind each episode. sync: the film runs alongside the story instead of looping. kind: 1 sinks into the dark, 2 has eyes. up: how far to lift the film so its subject sits above the words
window.FILMS = {
  bread: { sync: 1, at: 3, up: .08, tag: 'Economics', by: 'Pexels', what: 'Real bread, flour, wheat and an old radio, by T Leish, Jonathan Borba, Caleb Minear, cottonbro studio and others. The ring of people and the chalkboards were drawn for this episode', url: 'https://www.pexels.com/video/push-in-shot-of-a-loaf-of-bread-9020652/' },
  carson: { sync: 1, at: 128, up: .08, tag: 'Literature', by: 'Pexels', what: 'Real torn paper, pen and ink, red silk, sea and the moon, by Artem Podrez, emirkhan bal, Hanna Pad, Sarowar Hussain and others. The sticky note and the folded book were drawn for this episode', url: 'https://www.pexels.com/video/person-writing-using-a-fountain-pen-9388054/' },
  ladder: { sync: 1, at: 424, up: .08, tag: 'Peace', by: 'Pexels', what: 'Real candle flames, old books, dust, sea and cloth, by Sumon Error, Sahil Sharma, Kindel Media, Dan Cristian Pădureț, Roman Odintsov and others. Each flame stands for a person', url: 'https://www.pexels.com/video/blowing-out-a-candle-flame-3344052/' },
  glove: { sync: 1, at: 305, up: .08, tag: 'Chemistry', by: 'Pexels and Pixabay', what: 'Real ink, frost, lights and snow by cottonbro studio, Aaron Burden, ArtHouse Studio, James Cheney and others. The molecules were drawn for this episode', url: 'https://www.pexels.com/video/a-macro-footage-of-a-water-bubble-slowly-freezing-on-a-cold-winter-s-day-2478688/' },
  switch: { sync: 1, at: 70, up: .08, tag: 'Medicine', by: 'Pixabay and Pexels', what: 'Green ink in water, green water in sunlight, light on water, and sun through leaves (by James Cheney and Tetsuaki Baba, and others). It changes with the story', url: 'https://www.pexels.com/video/leaves-providing-shade-from-the-rays-of-the-sun-3132090/' },
  ghost: { up: .08, tag: 'Physics', by: 'NASA', what: 'The southern lights, from the International Space Station, August 17, 2022', url: 'https://svs.gsfc.nasa.gov/31281' },
  sky: { up: 0.16, by: 'Caden Van Cleave on Pexels', what: 'Clouds crossing a blue sky', url: 'https://www.pexels.com/video/time-lapse-of-white-clouds-on-a-blue-sky-12945953/' },
  eclipse: { up: 0.17, sync: 1, by: 'NASA / Vanessa Thomas', what: 'The total solar eclipse of April 8, 2024, from Dallas', url: 'https://svs.gsfc.nasa.gov/14572' },
  ocean: { kind: 1, by: 'James Cheney on Pexels', what: 'Sunlight underwater. The glowing specks are drawn', url: 'https://www.pexels.com/video/underwater-footage-of-rising-bubbles-2632737/' },
  sun: { up: 0.1, by: 'NASA / Solar Dynamics Observatory', what: 'An eruption on the sun, in ultraviolet light', url: 'https://svs.gsfc.nasa.gov/14126' },
  artemis: { up: 0.17, sync: 1, by: 'NASA', what: 'Earth setting behind the moon, filmed from Orion during Artemis II', url: 'https://images.nasa.gov/details/jsc2026m000073_ArtemisIIFlightDay6Highlights_NoLowerThirds' },
  butterfly: { up: 0.13, by: 'NASA', what: 'Hurricane Dorian from the International Space Station, September 2, 2019', url: 'https://images.nasa.gov/details/jsc2019m000806_Hurricane_Dorian_190902' },
  dark: { by: 'Luz Calor Som on Pexels', what: 'The Milky Way turning overhead', url: 'https://www.pexels.com/video/milky-way-on-night-sky-11929270/' },
  mothman: { kind: 2, by: 'Darina Evstafeva on Pexels', what: 'A forest road at night. The eyes are drawn', url: 'https://www.pexels.com/video/creepy-night-road-in-forest-18138981/' },
  warriors: { up: 0.13, by: 'cottonbro studio on Pexels', what: 'A basketball hoop. Not footage of this game', url: 'https://www.pexels.com/video/close-up-video-of-a-basketball-passing-through-the-hoop-6777262/' },
  bills: { by: 'Joseph Eulo on Pexels', what: 'A night game under the lights. Not footage of this game', url: 'https://www.pexels.com/video/people-playing-american-football-12210331/' }
};
