// The pet creator: opens on the first run, and later from Settings or the tray.
/* global PetConfig, World, drawPet, layer, esc, applyPack, greet, state, closeChat, closeMenu, findBone, pick, line */
const creator = { el: null, draft: [], tab: 0, raf: 0 };

const RANDOM_NAMES = ['Mochi', 'Biscuit', 'Pixel', 'Olive', 'Ziggy', 'Luna', 'Kiwi', 'Waffles', 'Nori', 'Comet', 'Basil', 'Pepper', 'Simsim', 'Koko'];

function randomPet(i) {
  const C = PetConfig, any = set => pick(Object.keys(set));
  const species = any(C.SPECIES), [coat, marks, collar] = pick(C.COATS);
  return C.cleanPet({
    species, name: pick(RANDOM_NAMES), coat, marks, collar, ears: Math.random() < 0.7 ? C.SPECIES[species].ears : any(C.EARS), tail: Math.random() < 0.7 ? C.SPECIES[species].tail : any(C.TAILS),
    build: any(C.BUILDS), size: any(C.SIZES), markings: any(C.MARKINGS), personality: any(C.PERSONALITIES), callsYou: creator.draft[i]?.callsYou, language: creator.draft[i]?.language, about: creator.draft[i]?.about,
  }, i);
}

function openCreator() {
  if (creator.el) return;
  closeChat(); closeMenu();
  document.querySelector('.panel')?.remove();
  const first = !state.pack?.length;
  creator.draft = first ? [PetConfig.cleanPet({ species: 'dog', name: '' }, 0)] : state.pack.map(p => ({ ...p }));
  if (first) creator.draft[0].name = '';
  creator.tab = 0;
  const el = document.createElement('div');
  el.className = 'creator ui';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Pet creator');
  layer.append(el);
  creator.el = el;
  renderCreator();
  el.addEventListener('input', onEdit);
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', e => { if (e.key === 'Escape' && !first) closeCreator(); });
  window.pets.focus();
  creator.raf = requestAnimationFrame(drawPreview);
}

function closeCreator() {
  cancelAnimationFrame(creator.raf);
  creator.el?.remove(); creator.el = null;
  window.pets.blur();
}

function renderCreator() {
  const C = PetConfig, d = creator.draft[creator.tab], first = !state.pack?.length;
  const seg = (key, label, set) => `<div class="c-row"><span>${label}</span><div class="seg">${Object.entries(set).map(([k, v]) => `<button type="button" data-k="${key}" data-v="${k}" aria-pressed="${d[key] === k}" class="${d[key] === k ? 'on' : ''}">${v.name || v}</button>`).join('')}</div></div>`;
  const color = (key, label) => `<label class="c-color"><input type="color" data-k="${key}" value="${d[key]}">${label}</label>`;
  const scroll = creator.el.querySelector('.c-form')?.scrollTop || 0;
  creator.el.innerHTML = `
    <div class="c-head"><b>${first ? 'Create your AI pet' : 'Change your pet'}</b>
      <div class="c-tabs">${creator.draft.map((p, i) => `<button type="button" data-a="tab" data-i="${i}" class="${i === creator.tab ? 'on' : ''}">${esc(p.name) || 'Your pet'}</button>`).join('')}
      ${creator.draft.length < 2 ? '<button type="button" data-a="add">+ Add a second pet</button>' : '<button type="button" data-a="remove">Remove this one</button>'}</div>
      ${first ? '' : '<button type="button" class="x" data-a="close" title="Close" aria-label="Close">×</button>'}</div>
    <div class="c-body">
      <div class="c-stage"><canvas width="560" height="520"></canvas><p class="c-say"></p>
        <button type="button" data-a="random">🎲 Surprise me</button></div>
      <div class="c-form">
        <label class="c-field">Name<input data-k="name" maxlength="16" dir="auto" placeholder="Name your pet" value="${esc(d.name)}"></label>
        ${seg('species', 'Animal', C.SPECIES)}
        <div class="c-row"><span>Colours</span><div class="c-coats">${C.COATS.map(([a, b, c], i) => `<button type="button" data-a="coat" data-i="${i}" aria-label="Colour set ${i + 1}" style="background:linear-gradient(135deg,${a} 55%,${b} 55% 80%,${c} 80%)"></button>`).join('')}</div></div>
        <div class="c-row"><span></span><div class="c-colors">${color('coat', 'Coat')}${color('marks', 'Markings')}${color('collar', 'Collar')}</div></div>
        ${seg('markings', 'Markings', C.MARKINGS)}${seg('ears', 'Ears', C.EARS)}${seg('tail', 'Tail', C.TAILS)}${seg('build', 'Body', C.BUILDS)}${seg('size', 'Size', C.SIZES)}
        <div class="c-row top"><span>Character</span><div class="c-cards">${Object.entries(C.PERSONALITIES).map(([k, p]) => `<button type="button" data-k="personality" data-v="${k}" aria-pressed="${d.personality === k}" class="${d.personality === k ? 'on' : ''}"><b>${p.name}</b><small>${p.hint}</small></button>`).join('')}</div></div>
        ${seg('language', 'Speaks', C.LANGUAGES)}
        <label class="c-field">It calls you<input data-k="callsYou" maxlength="24" dir="auto" placeholder="friend, boss, your name…" value="${esc(d.callsYou === 'friend' ? '' : d.callsYou)}"></label>
        <label class="c-field">Anything else? <small>(optional)</small><textarea data-k="about" rows="2" maxlength="300" dir="auto" placeholder="Loves space. Hates Mondays. Always asks how my day went.">${esc(d.about)}</textarea></label>
      </div>
    </div>
    <div class="c-foot"><small>Your pet thinks with your own Claude Code login. Screen watching stays off until you turn it on.</small>
      <button type="button" class="c-go" data-a="save">${first ? 'Bring it to life' : 'Save'}</button></div>`;
  creator.el.querySelector('.c-form').scrollTop = scroll;
  previewLine();
}

function previewLine() {
  const el = creator.el.querySelector('.c-say'), d = creator.draft[creator.tab];
  el.textContent = line(PetConfig.cleanPet(d, creator.tab), 'hello');
  el.dir = 'auto';
}

function onEdit(e) {
  const k = e.target.dataset.k;
  if (!k) return;
  creator.draft[creator.tab][k] = e.target.value;
  if (k === 'name') { const t = creator.el.querySelector(`.c-tabs [data-i="${creator.tab}"]`); if (t) t.textContent = e.target.value.trim() || 'Your pet'; }
}

function onClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const { a, k, v, i } = b.dataset, d = creator.draft[creator.tab], C = PetConfig;
  if (k) {
    d[k] = v;
    if (k === 'species') { d.ears = C.SPECIES[v].ears; d.tail = C.SPECIES[v].tail; }
  } else if (a === 'coat') [d.coat, d.marks, d.collar] = C.COATS[i];
  else if (a === 'random') creator.draft[creator.tab] = randomPet(creator.tab);
  else if (a === 'tab') creator.tab = +i;
  else if (a === 'add') { creator.draft.push({ ...randomPet(1), id: 'two', callsYou: d.callsYou, language: d.language }); creator.tab = 1; }
  else if (a === 'remove') { creator.draft.splice(creator.tab, 1); creator.draft = creator.draft.map((p, n) => ({ ...p, id: C.IDS[n] })); creator.tab = 0; }
  else if (a === 'close') return closeCreator();
  else if (a === 'save') return save();
  renderCreator();
  // redrawing replaced the button that had the keyboard focus: give it back
  const again = [...creator.el.querySelectorAll('button')].find(x => x.dataset.a === a && x.dataset.k === k && x.dataset.v === v && x.dataset.i === i);
  again?.focus({ preventScroll: true });
}

async function save() {
  const nameless = creator.draft.findIndex(p => !p.name.trim());
  if (nameless > -1) {
    creator.tab = nameless; renderCreator();
    const inp = creator.el.querySelector('[data-k="name"]');
    inp.classList.add('need'); inp.placeholder = 'Your pet needs a name'; inp.focus();
    return;
  }
  const first = !state.pack?.length;
  const pack = await window.pets.savePack(creator.draft);
  if (!pack) return;
  closeCreator();
  applyPack(pack);
  if (first) greet(true); else findBone('makeover');
}

let previewT = 0;
function drawPreview(now) {
  if (!creator.el) return;
  const cv = creator.el.querySelector('canvas'), g = cv.getContext('2d');
  previewT = now / 1000;
  const d = PetConfig.cleanPet(creator.draft[creator.tab], creator.tab), L = PetConfig.lookOf(d);
  g.clearRect(0, 0, cv.width, cv.height);
  const beat = Math.floor(previewT / 3) % 3; // stand and wag, walk, sit
  drawPet(g, L, 270, 420, 1, 3.4 * L.scale, {
    sit: beat === 2 ? 1 : 0, lie: 0, beg: 0, roll: 0, jump: 0, phase: beat === 1 ? previewT * 7 : 0, stride: beat === 1 ? 0.8 : 0, tail: 0.7, tailSpeed: 9,
    headTilt: beat === 2 ? 0.15 : 0, headLook: 0, mouth: beat === 1 ? 0.4 : 0, eyes: 0, ear: 0.5, blink: previewT % 4 < 0.12, t: previewT,
  });
  creator.raf = requestAnimationFrame(drawPreview);
}
