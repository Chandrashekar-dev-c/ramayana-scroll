// The slice's cast: Rama in exile (matted hair, bark cloth, bow and quiver), and Sita as she is in his memory.
// Built on the library's own Rama and Sita: same cute v1 face, the same Indian eyes and bow brows.
import * as Bhava from 'bhava/index.js';
const { CHARACTERS, defineCharacter, defineProp, el } = Bhava;

const bark = { lower: '#a8784a', lowerTrim: '#5e3e22', drape: '#8a5a34', drapeTrim: '#c9a25a' };
defineCharacter('fs-rama', {
  ...CHARACTERS.rama, name: 'Rama', pose: 'stand',
  palette: { ...CHARACTERS.rama.palette, ...bark, metal: '#c9a25a' },
  parts: { ...CHARACTERS.rama.parts, headwear: 'jata', hairBack: 'long', faceMark: 'vaishnava' },
  jewellery: ['sacredThread', 'beads'],
  personality: { ...CHARACTERS.rama.personality, mood: 'karuna', moodIntensity: 0.3 },
});
defineCharacter('fs-sita', {
  ...CHARACTERS.sita, name: 'Sita',
  palette: { ...CHARACTERS.sita.palette, lower: '#e0a82e', lowerTrim: '#b8452a', upper: '#c8452e', upperTrim: '#e0a82e', drape: '#e0a82e', drapeTrim: '#b8452a' },
  parts: { ...CHARACTERS.sita.parts, headwear: 'none' },
  jewellery: ['necklace', 'bangles', 'earrings', 'anklets'],
  personality: { ...CHARACTERS.sita.personality, mood: 'hasya', moodIntensity: 0.35 },
});

// a strand of jasmine: the thing that starts the memory
defineProp('jasmine', (g) => {
  el('path', { d: 'M-14,-2 C-6,6 6,6 14,-2', fill: 'none', stroke: '#5a7a3a', 'stroke-width': 1.2 }, g);
  for (let i = 0; i <= 6; i++) {
    const t = i / 6, x = -14 + t * 28, y = -2 + Math.sin(t * Math.PI) * 6;
    el('circle', { cx: x, cy: y, r: 3.1, fill: '#fffdf2', stroke: '#2a1d1a', 'stroke-width': 0.6 }, g);
    el('circle', { cx: x, cy: y, r: 1, fill: '#f2d06a' }, g);
  }
});

// The painted cast: the same Bhava figures, drawn as the user's paintings (src/painted/). The hidden
// Bhava figure drives motion and the live face; the painting keeps its own forehead mark and nose.
defineCharacter('pt-rama', { ...CHARACTERS['fs-rama'], parts: { ...CHARACTERS['fs-rama'].parts, faceMark: 'none' } });
defineCharacter('pt-sita', { ...CHARACTERS['fs-sita'], parts: { ...CHARACTERS['fs-sita'].parts, faceMark: 'none' } });
