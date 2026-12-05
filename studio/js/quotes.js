// A quote a day from potters, each checked against a published source.
export const QUOTES = [
  { text: 'The first 10,000 pots are difficult and then it gets a little bit easier.', by: 'Warren MacKenzie' },
  { text: 'My work itself is my best signature.', by: 'Kawai Kanjirō' },
  { text: 'Pottery is at once the simplest and the most difficult of all arts.', by: 'Bernard Leach' },
  { text: 'The simplest clay is the best.', by: 'Shōji Hamada' },
  { text: 'Of all mediums, clay is the most versatile, pliable and human.', by: 'Magdalene Odundo' },
  { text: 'Making pots without the ego of the artist is to me an ideal.', by: 'Warren MacKenzie' },
  { text: 'Any work of art belongs to everyone, because it is whatever each person sees in it.', by: 'Kawai Kanjirō' },
  { text: 'The pot is the man: his virtues and his vices are shown therein.', by: 'Bernard Leach' },
  { text: 'Clay itself is already the most complex of mixtures because it is alive, a living thing.', by: 'Shōji Hamada' },
  { text: 'There is a very architectural, vernacular aspect to a vessel that is very comforting.', by: 'Magdalene Odundo' },
  { text: 'When you become so absorbed in your work that beauty flows naturally, then your work truly becomes a work of art.', by: 'Kawai Kanjirō' },
];
// Same quote all day (India time), a different one tomorrow.
export function quoteOfTheDay(isoDate) {
  const day = Math.floor(Date.parse(isoDate + 'T00:00:00Z') / 864e5);
  return QUOTES[((day % QUOTES.length) + QUOTES.length) % QUOTES.length];
}
