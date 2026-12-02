// The cute shape characters that every block is made of: a soft vinyl shape with a face.
// Eyes can look around (--lx/--ly on any ancestor), and the face has moods set by classes
// on the cell: is-wow (a big "wooow"), is-happy (^ ^), is-blink, is-dead (X X).
export function makeCandy() {
  const c = document.createElement('i');
  c.className = 'pw-candy';
  c.innerHTML = '<b class="pw-face"><i class="pw-eye is-l"></i><i class="pw-eye is-r"></i><i class="pw-mouth"></i></b>';
  return c;
}
