// What a pet can be. Shared by the creator, the drawing code, the brain and the tests.
(function (root) {
  const SPECIES = {
    dog: { name: 'Dog', bodyL: 62, bodyR: 17, legL: 33, legW: 8.5, neck: 18, head: 15.5, muzzle: 14, ears: 'floppy', tail: 'plume', treat: '🦴', sound: ['WOOF!', 'Arf!'] },
    cat: { name: 'Cat', bodyL: 54, bodyR: 14, legL: 27, legW: 6.5, neck: 12, head: 15.5, muzzle: 5, short: true, ears: 'pointy', tail: 'long', treat: '🐟', sound: ['MEOW!', 'mrrp?'] },
    fox: { name: 'Fox', bodyL: 57, bodyR: 14, legL: 29, legW: 6.5, neck: 14, head: 14.5, muzzle: 13, ears: 'pointy', tail: 'plume', treat: '🍗', sound: ['YIP!', 'yap yap!'] },
    rabbit: { name: 'Rabbit', bodyL: 42, bodyR: 18, legL: 17, legW: 8, neck: 8, head: 15, muzzle: 5, short: true, ears: 'long', tail: 'puff', treat: '🥕', sound: ['*thump*', 'squeak!'] },
  };
  const EARS = { floppy: 'Floppy', drop: 'Folded', pointy: 'Pointy', long: 'Long' };
  const TAILS = { plume: 'Fluffy', long: 'Long', curl: 'Curled', stub: 'Short', puff: 'Puff' };
  const BUILDS = { slim: 'Slim', regular: 'Regular', round: 'Round' };
  const SIZES = { small: 'Small', medium: 'Medium', big: 'Big' };
  const MARKINGS = { belly: 'Light chest', socks: 'Socks and eyebrows', plain: 'One colour' };
  const LANGUAGES = { en: 'English', ar: 'Egyptian Arabic', both: 'Both' };
  // calm: sits, patrols, does things when nobody looks. Otherwise bouncy.
  const PERSONALITIES = {
    calm: { name: 'Calm guard', hint: 'Few words, dry humour, warns you about risky things', calm: true, brain: 'Calm, loyal, dry humour, very few words. Protective: warns about risky actions, late nights and deadlines. Secretly soft.' },
    playful: { name: 'Happy helper', hint: 'Full of energy, cheers you on, gets distracted', calm: false, brain: 'Endlessly happy, enthusiastic, a little chaotic and easily distracted. Cheers the user on and uses the odd emoji.' },
    sassy: { name: 'Sassy', hint: 'Opinions on everything, helps you anyway', calm: true, brain: 'Witty, a little dramatic, full of opinions. Teases the user kindly, never insults them, and always does the work well.' },
    gentle: { name: 'Gentle', hint: 'Soft, patient, explains things slowly', calm: false, brain: 'Warm, patient and reassuring. Explains things simply, notices when the user is tired, never pushes.' },
  };
  const COATS = [
    ['#dc9e45', '#f7deaa', '#2d7dd2'], ['#2b2830', '#c4703a', '#c62d2d'], ['#8b8f9a', '#eceef2', '#7b3fe4'], ['#e07b39', '#fff1e0', '#0b6b5e'],
    ['#f3ece0', '#d9b48f', '#e2557b'], ['#6b4a35', '#d8b38c', '#ffb71b'], ['#4d5b7c', '#c9d6f2', '#ffb71b'], ['#1f2a2a', '#f5f7f2', '#0b6b5e'],
  ];
  const IDS = ['one', 'two'];

  const has = (set, v, fallback) => (Object.prototype.hasOwnProperty.call(set, v) ? v : fallback);
  const hex = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(v) ? String(v).toLowerCase() : fallback);
  // One line, no control characters. Names also lose ":" so "Name: text" can be read back.
  const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

  /** Turns anything into a valid pet. */
  function cleanPet(raw, i = 0) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const species = has(SPECIES, r.species, 'dog');
    const [coat, marks, collar] = COATS[i % COATS.length];
    return {
      id: IDS[i], species,
      name: line(line(r.name, 60).replace(/[:：*_`<>"\\]/g, ''), 16) || SPECIES[species].name + (i ? ' 2' : ''),
      coat: hex(r.coat, coat), marks: hex(r.marks, marks), collar: hex(r.collar, collar),
      ears: has(EARS, r.ears, SPECIES[species].ears), tail: has(TAILS, r.tail, SPECIES[species].tail),
      build: has(BUILDS, r.build, 'regular'), size: has(SIZES, r.size, 'medium'), markings: has(MARKINGS, r.markings, 'belly'),
      personality: has(PERSONALITIES, r.personality, i ? 'calm' : 'playful'),
      language: has(LANGUAGES, r.language, 'en'),
      callsYou: line(r.callsYou, 24).replace(/[<>"\\`]/g, '') || 'friend',
      about: line(r.about, 300),
    };
  }

  /** One or two pets, never with the same name. */
  function cleanPack(raw) {
    const list = (Array.isArray(raw) ? raw : []).slice(0, IDS.length).map(cleanPet);
    if (list[1] && list[1].name.toLowerCase() === list[0].name.toLowerCase()) list[1].name = list[0].name.slice(0, 14) + ' 2';
    return list;
  }

  function shade(color, by) { // by > 0 lighter, < 0 darker
    const n = parseInt(color.slice(1), 16);
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(c => Math.round(by > 0 ? c + (255 - c) * by : c * (1 + by)).toString(16).padStart(2, '0')).join('');
  }
  const luma = color => { const n = parseInt(color.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 255000; };

  /** Numbers and colours the drawing code needs. */
  function lookOf(pet) {
    const s = SPECIES[pet.species];
    const b = { slim: 0.86, regular: 1, round: 1.16 }[pet.build];
    const plain = pet.markings === 'plain';
    const dark = luma(pet.coat) < 0.3;
    return {
      ...s, bodyR: s.bodyR * b, legL: s.legL * (pet.build === 'slim' ? 1.14 : pet.build === 'round' ? 0.88 : 1), lean: pet.build === 'slim', fluffy: pet.markings === 'belly', socks: pet.markings === 'socks',
      body: pet.coat, body2: shade(pet.coat, dark ? 0.1 : -0.14), ear: shade(pet.coat, dark ? 0.16 : -0.14), edge: shade(pet.coat, -0.55),
      line: dark ? '#f1ede6' : '#1b1714', tan: plain ? shade(pet.coat, dark ? 0.08 : -0.06) : pet.marks, tan2: plain ? shade(pet.coat, 0.12) : pet.marks,
      nose: s.short ? '#d9788a' : '#1c1412', eye: '#2a1608', earType: pet.ears, tailType: pet.tail, collar: pet.collar, tag: '#f4d35e',
      scale: { small: 0.82, medium: 1, big: 1.14 }[pet.size],
    };
  }

  const api = { SPECIES, EARS, TAILS, BUILDS, SIZES, MARKINGS, LANGUAGES, PERSONALITIES, COATS, IDS, cleanPet, cleanPack, lookOf, shade, luma };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PetConfig = api;
})(this);
