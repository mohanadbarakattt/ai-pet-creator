// The dogs' bodies and instincts: movement, poses, needs, physics, ball, treats, particles.
/* global drawDog */
const cv = document.getElementById('stage');
const ctx = cv.getContext('2d');
let W = 0, H = 0;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize); resize();
const GROUND = () => H - 3;
// overall dog size (1 = original big dogs); set from settings.size
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const World = {
  pets: {}, particles: [], ball: null, treats: [], mouse: { x: -999, y: -999, vx: 0, down: false },
  userIdle: false, busy: false, hats: {}, accessories: { raad: {}, spiky: {} }, paused: false,
  onSay: null, // (dog, text) set by ui.js
  scale: 0.6,
};

const POSE_KEYS = ['sit', 'lie', 'beg', 'roll', 'mouth', 'ear', 'eyes', 'headLook', 'headTilt', 'tail', 'bodyTilt', 'tailDown', 'crouch'];

class Pet {
  constructor(id, x) {
    this.id = id; this.x = x; this.dir = id === 'raad' ? 1 : -1;
    this.baseSize = id === 'raad' ? 1.05 : 0.97;
    this.y = 0; this.vy = 0; this.vx = 0;
    this.phase = 0; this.stride = 0; this.t = 0; this.spin = 0; this.squash = 0;
    this.pose = { sit: 0, lie: 0, beg: 0, roll: 0, mouth: 0, ear: 0.4, eyes: 0, headLook: 0, headTilt: 0, tail: 0.3, bodyTilt: 0, tailDown: 0, crouch: 0 };
    this.speedNow = 0;
    this.want = { ...this.pose };
    this.mode = 'idle'; this.modeT = 0; this.modeDur = 2; this.targetX = null; this.speed = 0;
    this.flags = {}; this.box = { headX: x, headY: H - 80, width: 90, height: 70 };
    this.blinkT = rand(2, 5); this.lastPetSay = 0; this.rub = 0; this.lastRubX = null;
    this.stats = { happiness: 80, energy: 90, hunger: 20, treats: 0, pets: 0 };
    this.queue = [];
  }

  get other() { return World.pets[this.id === 'raad' ? 'spiky' : 'raad']; }
  get personality() { return this.id === 'raad' ? 'guard' : 'goofball'; }

  setMode(mode, dur = 2, opts = {}) {
    this.mode = mode; this.modeT = 0; this.modeDur = dur; Object.assign(this, { targetX: null }, opts);
    this.flags = opts.flags || {};
    this.atk = null; this.once = {};
  }

  /** Queue a named trick (from Claude's emote tool, chat commands, easter eggs). */
  trick(name) {
    const map = {
      sit: ['sit', 4], bark: ['bark', 1.6], wag: ['wag', 2.5], spin: ['spin', 1.2], jump: ['jump', 1],
      sleep: ['sleep', 12], dance: ['dance', 4], beg: ['beg', 3], play_dead: ['play_dead', 4], zoomies: ['zoomies', 5],
      sniff: ['sniff', 3], howl: ['howl', 2.5], highfive: ['highfive', 2], lie: ['lie', 5], walkies: ['zoomies', 6],
      attack: ['attack', 12], sprint: ['sprint', 8], stalk: ['stalk', 9], sneeze: ['sneeze', 1.6],
    };
    const m = map[name];
    if (!m || this.mode === 'held') return;
    if (m[0] === 'jump') return this.jump(rand(260, 360));
    if (m[0] === 'sprint') return this.setMode('sprint', 8, { targetX: this.x < W / 2 ? W - 70 : 70 });
    this.setMode(m[0], m[1]);
  }

  jump(v = 300) { if (this.y <= 0.5) { this.vy = v; this.squash = -0.08; } }

  walkTo(x, speed = 60, then = 'idle') {
    this.setMode('walk', 30, { targetX: clamp(x, 50, W - 50), speed, then });
  }

  nextMode() {
    const s = this.stats;
    const h = new Date().getHours();
    const night = h >= 1 && h < 6;
    if (World.userIdle) return this.goNap();
    if (s.energy < 15 || (night && Math.random() < 0.5)) return this.goNap();
    const o = this.other;
    const r = Math.random();
    if (this.id === 'raad') {
      if (r < 0.20) return this.walkTo(rand(60, W - 60), rand(70, 95));                     // brisk patrol
      if (r < 0.36) return this.setMode('sit', rand(6, 14), { flags: { proud: true } });   // guard post, chest out
      if (r < 0.43) return this.setMode('lie', rand(6, 12));
      if (r < 0.49) return this.setMode('sniff', rand(2, 4));
      if (r < 0.55 && World.mouse.y > 0) return this.setMode('watch_cursor', rand(3, 6));
      if (r < 0.58 && s.hunger > 60) return this.setMode('beg', 3, { flags: { hungry: true } });
      if (r < 0.68 && s.energy > 30) return this.trick('sprint');                            // Dobermann agility: full gallop + hurdle
      if (r < 0.97) return this.beSilly();                                                   // he's really silly
      return this.setMode('idle', rand(2, 4));
    }
    if (r < 0.22) return this.walkTo(rand(60, W - 60), rand(60, 95));
    if (r < 0.32 && s.energy > 40) return this.setMode('zoomies', rand(3, 5));
    if (r < 0.42 && o && o.mode !== 'sleep') return this.walkTo(o.x + (o.x > this.x ? -70 : 70), 110, 'playbow');
    if (r < 0.50) return this.setMode('chase_cursor', rand(4, 7));
    if (r < 0.60) return this.setMode('sniff', rand(2, 4));
    if (r < 0.70) return this.setMode('sit', rand(4, 9));
    if (r < 0.78) return this.setMode('lie', rand(5, 10));
    if (r < 0.84 && s.hunger > 50) return this.setMode('beg', 3, { flags: { hungry: true } });
    if (r < 0.88) return this.setMode('spin', 1.2);
    return this.setMode('idle', rand(1.5, 4));
  }

  /** Raad's deadpan goofy moments: does something silly, then acts like nothing happened. */
  beSilly() {
    const o = this.other;
    const canStalk = o && !['sleep', 'held', 'hide'].includes(o.mode);
    const act = pick(['tailchase', 'play_dead', 'headtilt', 'flop', 'hop', 'blep', 'zoomies', 'sneeze', 'pounce', 'pounce', 'sprintfreeze', canStalk ? 'stalk' : 'headtilt', canStalk ? 'stalk' : 'blep']);
    if (act === 'blep') { this.tongueT = rand(4, 8); return this.setMode('sit', 5, { flags: { tilt: true } }); }
    if (act === 'zoomies') return this.setMode('zoomies', rand(2, 3));
    if (act === 'sneeze') return this.trick('sneeze');
    if (act === 'stalk') return this.trick('stalk');
    if (act === 'pounce') return this.setMode('attack', 12, { flags: { play: true } });        // pounces on an invisible bug
    if (act === 'sprintfreeze') return this.setMode('sprint', 8, { targetX: this.x < W / 2 ? W * 0.55 : W * 0.45, flags: { freeze: true } });
    if (act === 'tailchase') { this.setMode('spin', 0.9); this.queue.push('spin'); }
    else if (act === 'play_dead') this.setMode('play_dead', rand(2.5, 4));
    else if (act === 'headtilt') this.setMode('watch_cursor', 3, { flags: { tilt: true } });
    else if (act === 'flop') this.setMode('lie', rand(3, 6));
    else { this.jump(200); this.setMode('idle', 1.5); }
    if (Math.random() < 0.25 && !World.busy) setTimeout(() => World.onSay?.('raad', pick(LINES.raad.silly)), 1800);
  }

  /** Attack trick: crouch + butt wiggle → sprint at the target (your cursor) → leap → shake it → proud sit.
   *  Raad is a precision Dobermann about it. Spiky tries his best. flags.play = silly pounce on a "bug". */
  attackStep(dt, W2, m) {
    const raad = this.id === 'raad';
    const a = this.atk || (this.atk = { phase: 'crouch', t: 0, tx: m.y > 0 && !this.flags.play ? m.x : clamp(this.x + this.dir * rand(120, 260), 60, W - 60) });
    a.t += dt;
    let speed = 0;
    W2.ear = 0;
    if (a.phase === 'crouch') {
      this.dir = a.tx > this.x ? 1 : -1;
      W2.crouch = 1; W2.mouth = 0.15; W2.tail = 0.9; W2.headLook = 0.1;
      if (!a.grr && raad && !this.flags.play) { a.grr = true; spawn('text', this.box.headX + this.dir * 20, this.box.headY - 6, 'grrr…'); }
      if (a.t > (this.flags.play ? 1.1 : 0.6)) { a.phase = 'run'; a.t = 0; }
    } else if (a.phase === 'run') {
      if (m.y > 0 && !this.flags.play) a.tx = m.x;
      const dx = a.tx - this.x;
      this.dir = dx > 0 ? 1 : -1;
      speed = this.flags.play ? 220 : raad ? 560 : 300; W2.mouth = 0.7;
      if (Math.abs(dx) < (this.flags.play ? 70 : 110) || a.t > 3.5) { this.jump(raad ? 430 : 250); a.phase = 'leap'; a.t = 0; }
    } else if (a.phase === 'leap') {
      speed = raad ? 300 : 120; W2.mouth = 1; W2.crouch = 0;
      if (a.t > 0.15 && this.y <= 0) {
        a.phase = 'shake'; a.t = 0; this.squash = 0.12;
        if (!raad && !this.flags.play && Math.random() < 0.6) { a.phase = 'derp'; this.dizzyT = 1.6; spawn('star', this.box.headX, this.box.headY); }
        else spawn('emoji', this.x + this.dir * 30 * World.scale, GROUND() - 20, this.flags.play ? '🪲' : '💥');
      }
    } else if (a.phase === 'shake') {
      W2.mouth = 1; W2.crouch = 0.4;
      if (Math.floor(a.t * 3.3) !== a.n) { a.n = Math.floor(a.t * 3.3); spawn('text', this.box.headX + rand(-12, 12), this.box.headY - 8, raad ? pick(['GRRR', 'RRR!', 'GRR']) : pick(['rawr', 'grr?'])); }
      if (a.t > 1.2) {
        const play = this.flags.play;
        this.setMode('sit', 3.5, { flags: { proud: true } });
        if (!play || Math.random() < 0.3) World.onSay?.(this.id, play ? (raad ? pick(['The bug has been dealt with.', 'It was a leaf. I knew that.']) : 'GOT IT! (it was nothing)') : raad ? pick(['Threat neutralized. 🫡', 'Perimeter secure, boss.', 'Nobody touches the boss.']) : pick(['I GOT HIM!! …who was it?', 'Spiky, attack dog 😤 (please clap)']), 'react');
      }
    } else if (a.phase === 'derp') { // Spiky tripped over his own paws
      W2.lie = 1; W2.mouth = 0.5; this.happyEyes = true;
      if (a.t > 1.8) { this.setMode('wag', 2); World.onSay?.('spiky', pick(['I meant to do that 🫠', 'he got away… there was no he', 'attack mode: loading…']), 'react'); }
    }
    return speed;
  }

  goNap() {
    const o = this.other;
    if (o && Math.abs(o.x - this.x) > 120 && Math.random() < 0.6) return this.walkTo(o.x + (o.x > this.x ? -75 : 75), 40, 'sleep');
    this.setMode('sleep', rand(25, 60));
  }

  update(dt) {
    this.t += dt; this.modeT += dt;
    const W2 = this.want;
    // defaults each frame; modes override
    Object.assign(W2, { sit: 0, lie: 0, beg: 0, roll: 0, mouth: 0, ear: 0.4, eyes: 0, headLook: 0, headTilt: 0, tail: 0.35, bodyTilt: 0, tailDown: 0, crouch: 0 });
    let moveSpeed = 0;
    let tailSpeed = 7;
    const s = this.stats;
    const m = World.mouse;
    const hovered = this.hit(m.x, m.y);
    this.happyEyes = false; this.sleepHead = 0; this.blush = false; this.dizzy = this.dizzyT > 0;
    if (this.dizzyT > 0) this.dizzyT -= dt;
    // Raad sometimes just... leaves his tongue out. Cute. He won't admit it.
    if (this.id === 'raad') {
      this.tongueT = (this.tongueT || 0) - dt;
      if (this.tongueT < -6 && this.mode !== 'sleep' && Math.random() < dt * 0.06) this.tongueT = rand(3, 8);
    }

    switch (this.mode) {
      case 'idle': break;
      case 'walk': case 'run': {
        const dx = this.targetX - this.x;
        this.dir = dx > 0 ? 1 : -1;
        moveSpeed = this.speed;
        if (Math.abs(dx) < 6) {
          const then = this.then || 'idle';
          if (then === 'sleep') this.setMode('sleep', rand(25, 60));
          else if (then === 'playbow') { this.dir = this.other.x > this.x ? 1 : -1; this.setMode('playbow', 2.5); }
          else if (then === 'fetch-drop') this.dropBall();
          else if (then === 'come') { this.dir = m.x > this.x ? 1 : -1; this.setMode('sit', 999, { flags: { tilt: this.id === 'spiky' } }); World.onCome?.(this); }
          else this.setMode(then, rand(2, 5));
          moveSpeed = 0;
        }
        break;
      }
      case 'sit': W2.sit = 1; if (this.id === 'raad') W2.ear = 0.8; if (this.flags.tilt) W2.headTilt = 0.4; if (this.flags.proud) { W2.headLook = -0.35; W2.ear = 1; } break;
      case 'attack': moveSpeed = this.attackStep(dt, W2, m); tailSpeed = this.atk?.phase === 'crouch' ? 24 : 9; break;
      case 'sprint': { // full gallop across the screen, clearing an invisible hurdle halfway
        const dx = this.targetX - this.x;
        this.dir = dx > 0 ? 1 : -1; moveSpeed = this.id === 'raad' ? 470 : 340; W2.ear = 0; W2.mouth = 0.45; W2.tail = 0.6;
        if (!this.once.hurdle && Math.abs(dx) < W * 0.25 && !this.flags.freeze) { this.once.hurdle = true; this.jump(380); spawn('text', this.x, GROUND() - 80 * World.scale, this.id === 'raad' ? 'HUP!' : 'wheee'); }
        if (Math.abs(dx) < 20) {
          moveSpeed = 0;
          if (this.flags.freeze) { this.squash = 0.12; this.setMode('sit', 4, { flags: { proud: true } }); if (Math.random() < 0.4) World.onSay?.(this.id, this.id === 'raad' ? pick(['I meant to do that.', 'Perimeter: checked.', '...you saw nothing.']) : 'why did we run??'); }
          else this.setMode('sit', 3, { flags: { proud: true } });
        }
        break;
      }
      case 'stalk': { // low crawl toward the other dog, butt wiggle, POUNCE
        const o = this.other;
        if (!o || ['sleep', 'held', 'hide'].includes(o.mode)) { this.setMode('idle', 1); break; }
        const dx = o.x - this.x;
        this.dir = dx > 0 ? 1 : -1; W2.crouch = 1; W2.ear = 1; W2.tail = 0.8; tailSpeed = 22; W2.headLook = 0.15;
        moveSpeed = Math.abs(dx) > 130 ? 30 : 0;
        if (Math.abs(dx) <= 130 && this.modeT > 1.4) {
          this.jump(340); this.vx = 0;
          this.setMode('walk', 30, { targetX: o.x + this.dir * 90, speed: 300, then: 'playbow' });
          o.jump(300); spawn('text', o.box.headX, o.box.headY - 10, '!!');
          setTimeout(() => { if (!['sleep', 'held'].includes(o.mode)) o.setMode('zoomies', 2.5); }, 300);
          if (Math.random() < 0.5) World.onSay?.(o.id, o.id === 'spiky' ? pick(['AAAH! 😱', 'RAAD NO— ok again again!', 'I wasn\'t scared. I was SURPRISED.']) : 'Bold move, puppy.');
        }
        break;
      }
      case 'moonwalk': // faces one way, glides the other
        moveSpeed = -55; W2.mouth = 0.4; this.happyEyes = true; W2.headTilt = Math.sin(this.modeT * 4) * 0.2;
        if (this.x < 80 || this.x > W - 80) this.dir *= -1;
        if (Math.random() < dt * 2) spawn('star', this.x, GROUND() - 4);
        break;
      case 'sneeze': {
        const t = this.modeT;
        W2.headLook = t < 0.6 ? -0.6 : 0.7; W2.eyes = t < 0.6 ? 1 : 0; W2.mouth = t < 0.6 ? 0.5 : 0;
        if (t > 0.6 && !this.once.sneeze) { this.once.sneeze = true; this.squash = 0.14; this.jump(110); spawn('text', this.box.headX + this.dir * 20, this.box.headY, 'ACHOO!'); }
        break;
      }
      case 'lie': W2.lie = 1; W2.tail = 0.1; break;
      case 'sleep':
        W2.lie = 1; W2.eyes = 1; W2.tail = 0; this.sleepHead = 1;
        s.energy = Math.min(100, s.energy + dt * 2);
        if (Math.random() < dt * 0.7) spawn('z', this.box.headX + this.dir * 10, this.box.headY + 8);
        break;
      case 'beg': W2.beg = 1; W2.mouth = 0.3; W2.tail = 0.7; tailSpeed = 14; this.dir = m.x > this.x ? 1 : -1; break;
      case 'bark':
        W2.mouth = Math.sin(this.modeT * 14) > 0 ? 1 : 0.1; W2.ear = 1; W2.headLook = -0.2;
        if (Math.floor(this.modeT * 2.3) !== this._barkN) { this._barkN = Math.floor(this.modeT * 2.3); spawn('text', this.box.headX + this.dir * 24, this.box.headY, this.id === 'raad' ? 'WOOF!' : 'Arf!'); }
        break;
      case 'howl': W2.sit = 1; W2.headLook = -1.1; W2.mouth = 0.6; W2.eyes = 1;
        if (Math.random() < dt * 3) spawn('note', this.box.headX, this.box.headY - 10); break;
      case 'wag': W2.tail = 0.9; tailSpeed = 18; this.happyEyes = true; W2.mouth = 0.3; break;
      case 'spin': this.spin = this.modeT / this.modeDur * Math.PI * 2; if (this.modeT >= this.modeDur) this.spin = 0; break;
      case 'dance':
        W2.beg = Math.sin(this.modeT * 6) > 0 ? 1 : 0; W2.headTilt = Math.sin(this.modeT * 8) * 0.3; W2.tail = 1; tailSpeed = 16; this.happyEyes = true;
        if (Math.random() < dt * 4) spawn('note', this.box.headX, this.box.headY - 10);
        if (Math.random() < dt * 1.2) this.jump(220);
        break;
      case 'zoomies': {
        if (this.targetX == null || Math.abs(this.targetX - this.x) < 20) this.targetX = this.x < W / 2 ? rand(W * 0.7, W - 60) : rand(60, W * 0.3);
        this.dir = this.targetX > this.x ? 1 : -1; moveSpeed = 330; W2.mouth = 0.6; W2.ear = 0; this.happyEyes = this.id === 'spiky';
        if (Math.random() < dt * 0.6) this.jump(240);
        s.energy = Math.max(0, s.energy - dt * 3);
        break;
      }
      case 'sniff': moveSpeed = 22; W2.headLook = 0.9; W2.tail = 0.5; tailSpeed = 10;
        if (this.x < 60 || this.x > W - 60) this.dir *= -1;
        if (Math.random() < dt * 2) spawn('sniff', this.box.headX + this.dir * 20, GROUND() - 10);
        break;
      case 'play_dead': W2.roll = 1; W2.lie = 1; W2.eyes = 1; W2.mouth = 0.4; W2.tail = 0; this.sleepHead = 1; break;
      case 'highfive': W2.beg = 0.75; W2.mouth = 0.4; this.happyEyes = true; this.dir = m.x > this.x ? 1 : -1; break;
      case 'playbow': W2.bodyTilt = 0.35; W2.tail = 1; tailSpeed = 16; W2.mouth = 0.5; this.happyEyes = true; break;
      case 'watch_cursor': W2.sit = 0.7; this.dir = m.x > this.x ? 1 : -1; W2.headLook = clamp((m.y - this.box.headY) / 300, -0.8, 0.6); W2.ear = 1; if (this.flags.tilt) W2.headTilt = 0.45; break;
      case 'chase_cursor': {
        if (m.y < 0) { this.setMode('idle', 1); break; }
        const dx = m.x - this.x;
        if (Math.abs(dx) > 50) { this.dir = dx > 0 ? 1 : -1; moveSpeed = 150; W2.mouth = 0.5; }
        else { W2.beg = 0.6; W2.mouth = 0.4; this.happyEyes = true; }
        break;
      }
      case 'eat': W2.headLook = 0.8; W2.mouth = Math.abs(Math.sin(this.modeT * 12)); W2.tail = 0.8; tailSpeed = 15;
        if (Math.random() < dt * 6) spawn('crumb', this.box.headX + this.dir * 18, this.box.headY + 18);
        break;
      case 'held': {
        W2.mouth = this.id === 'spiky' ? 0.6 : 0.1; W2.tail = this.id === 'spiky' ? 0.8 : 0.05; W2.tailDown = this.id === 'raad' ? 0.6 : 0;
        this.stride = 0.6; this.phase += dt * 16; this.happyEyes = this.id === 'spiky';
        break;
      }
      case 'fetch': {
        const b = World.ball;
        if (!b || b.owner && b.owner !== this) { this.setMode('idle', 1); break; }
        const dx = b.x - this.x;
        this.dir = dx > 0 ? 1 : -1; moveSpeed = this.id === 'raad' ? 330 : 270; W2.mouth = 0.5; W2.ear = 0;
        if (Math.abs(dx) < 26 && b.y > GROUND() - 40) {
          b.owner = this; this.hasBall = true;
          const o = this.other; // the loser of the race reacts
          if (o && o.mode === 'fetch') {
            o.setMode(o.id === 'spiky' ? 'playbow' : 'sit', 2.5, { flags: { proud: true } });
            if (Math.random() < 0.5) World.onSay?.(o.id, o.id === 'spiky' ? pick(['NO FAIR, you have longer legs!!', 'next one is MINE 😤']) : pick(['I let you have that one.', 'Good catch, puppy.']));
          }
          const back = m.x > 0 ? m.x : W / 2;
          this.walkTo(back + (Math.random() < 0.5 ? -40 : 40), 200, 'fetch-drop');
        }
        break;
      }
      case 'hide': moveSpeed = 0; break;
      case 'hero': // konami: fly across the screen
        this.y = 120 + Math.sin(this.modeT * 3) * 30; this.vy = 0; moveSpeed = 380; W2.beg = 0.2; W2.ear = 0; W2.mouth = 0.4;
        if (this.x > W - 40 || this.x < 40) this.dir *= -1;
        break;
    }

    // hover reactions
    if (hovered && ['idle', 'sit', 'watch_cursor', 'lie'].includes(this.mode)) {
      W2.tail = Math.max(W2.tail, 0.8); tailSpeed = 16; this.dir = m.x > this.x ? 1 : -1;
      if (this.id === 'spiky') { this.happyEyes = true; W2.mouth = 0.5; } else W2.ear = 1;
      W2.headTilt = this.id === 'spiky' ? 0.15 : 0;
    }

    // look at cursor with eyes
    this.lookX = clamp((m.x - this.box.headX) * this.dir / 400, -1, 1);
    this.lookY = clamp((m.y - this.box.headY) / 300, -1, 1);

    // blink
    this.blinkT -= dt;
    this.blink = this.blinkT < 0.12 && this.blinkT > 0;
    if (this.blinkT < 0) this.blinkT = rand(2.5, 6);

    // movement
    if (this.mode !== 'held') {
      this.x += this.dir * moveSpeed * dt;
      const offscreenWalk = this.mode === 'walk' && (this.targetX < 0 || this.targetX > W);
      if (this.mode !== 'hide' && !offscreenWalk) this.x = clamp(this.x, 30, W - 30);
      // gravity
      if (this.mode !== 'hero') {
        this.vy -= 1300 * dt; this.y += this.vy * dt;
        if (this.y <= 0) { if (this.vy < -500) { this.squash = 0.15; if (this.vy < -900) this.dizzyT = 2; } this.y = 0; this.vy = 0; if (this.mode === 'fall') this.landed(); }
      }
    }
    this.squash *= Math.pow(0.001, dt);
    const sp = Math.abs(moveSpeed);
    const wantStride = sp > 0 ? Math.min(1, sp / 60) : (this.mode === 'held' ? 0.6 : 0);
    this.stride += (wantStride - this.stride) * Math.min(1, dt * 8);
    if (sp > 0) this.phase += dt * (5 + sp / 22) * Math.sign(moveSpeed);

    // ease pose
    for (const k of POSE_KEYS) this.pose[k] += (W2[k] - this.pose[k]) * Math.min(1, dt * (k === 'mouth' ? 20 : 7));
    if (this.mode === 'attack' && this.atk?.phase === 'shake') this.pose.headTilt = Math.sin(this.modeT * 38) * 0.45; // shake it!
    this.speedNow = Math.abs(moveSpeed);
    this.tailSpeed = tailSpeed;

    // needs
    s.hunger = Math.min(100, s.hunger + dt * 0.012);
    if (this.mode !== 'sleep') s.energy = Math.max(0, s.energy - dt * 0.01);
    s.happiness = clamp(s.happiness - dt * 0.004 + (this.mode === 'sleep' ? dt * 0.01 : 0), 0, 100);

    if (this.modeT > this.modeDur && !['walk', 'held', 'fall', 'fetch', 'hide'].includes(this.mode)) {
      if (this.queue.length) this.trick(this.queue.shift());
      else this.nextMode();
    }
  }

  landed() {
    const now = Date.now();
    if (now - (this.lastLandSay || 0) > 30000) { // one landing line per 30 s, not one per drop
      this.lastLandSay = now;
      if (this.id === 'raad') World.onSay?.('raad', pick(['Undignified.', 'I landed that. Obviously.', 'Never again, boss.', '...we will not speak of this.']), 'react');
      else World.onSay?.('spiky', pick(['AGAIN! AGAIN! 🤩', 'Wheee! Tani! تاني!', 'I can fly!! (I cannot fly)']), 'react');
    }
    this.setMode(this.dizzyT > 0 ? 'lie' : 'idle', 2);
  }

  dropBall() {
    const b = World.ball;
    this.hasBall = false;
    if (b && b.owner === this) { b.owner = null; b.x = this.x + this.dir * 30; b.y = GROUND() - 8; b.vx = 0; b.vy = 0; b.done = true; b.idle = 0; }
    this.setMode('wag', 2.5);
    this.stats.happiness = Math.min(100, this.stats.happiness + 6);
    World.onFetch?.(this);
  }

  hit(x, y) {
    const b = this.box;
    const top = GROUND() - this.y - b.height - 6;
    return x > this.x - b.width / 2 && x < this.x + b.width / 2 && y > top && y < GROUND() + 4;
  }

  draw() {
    const acc = World.accessories[this.id] || {};
    const p = this.pose;
    const st = {
      ...p, t: this.t, phase: this.phase, stride: this.stride, jump: this.y, squash: this.squash, spin: this.spin,
      tailSpeed: this.tailSpeed, blink: this.blink, happyEyes: this.happyEyes, sleepHead: this.sleepHead, lookX: this.lookX,
      lookY: this.lookY, dizzy: this.dizzy, blush: this.blush || this.rubbing > 0, ball: this.hasBall, serious: this.id === 'raad' && this.mode === 'bark',
      tongue: this.id === 'spiky' ? (this.stride > 0.5 || this.happyEyes) : this.tongueT > 0 || this.mode === 'play_dead' || (this.happyEyes && this.mode !== 'held'),
      hat: this.mode === 'sleep' && acc.nightcap ? 'nightcap' : acc.hat, cape: acc.cape, glasses: acc.glasses, crown: acc.crown,
      chubby: acc.chubby, item: acc.item,
      gallop: this.mode === 'held' ? 0 : clamp((this.speedNow - 200) / 180, 0, 1),
    };
    this.box = drawDog(ctx, this.id, this.x, GROUND(), this.dir, this.baseSize * World.scale, st);
    if (this.mode === 'held') this.box.height = 80 * World.scale;
  }
}

// ---------- particles ----------
function spawn(kind, x, y, text) {
  const p = { kind, x, y, vx: rand(-15, 15), vy: rand(-50, -25), life: 1.6, t: 0, text };
  if (kind === 'heart') { p.vy = rand(-70, -45); p.life = 1.4; }
  if (kind === 'crumb') { p.vx = rand(-60, 60); p.vy = rand(-90, -30); p.life = 0.8; }
  if (kind === 'confetti') { p.vx = rand(-220, 220); p.vy = rand(-420, -180); p.life = 2.4; p.color = pick(['#f15bb5', '#fee440', '#00bbf9', '#00f5d4', '#9b5de5']); }
  if (kind === 'star') { p.vx = rand(-40, 40); p.life = 1; }
  if (kind === 'text') { p.vx = 0; p.vy = -40; p.life = 0.9; }
  World.particles.push(p);
}

function drawParticles(dt) {
  World.particles = World.particles.filter(p => (p.t += dt) < p.life);
  for (const p of World.particles) {
    if (p.kind === 'crumb' || p.kind === 'confetti') p.vy += 600 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const a = 1 - p.t / p.life;
    ctx.globalAlpha = Math.max(0, a);
    ctx.textAlign = 'center';
    switch (p.kind) {
      case 'z': ctx.font = `bold ${12 + p.t * 8}px Segoe UI`; ctx.fillStyle = '#5b6b9a'; ctx.fillText('z', p.x + Math.sin(p.t * 3) * 6, p.y); break;
      case 'heart': ctx.font = '18px "Segoe UI Emoji"'; ctx.fillText('❤️', p.x, p.y); break;
      case 'note': ctx.font = '16px "Segoe UI Emoji"'; ctx.fillText(pick(['🎵', '🎶']), p.x, p.y); break;
      case 'star': ctx.font = '14px "Segoe UI Emoji"'; ctx.fillText('⭐', p.x, p.y); break;
      case 'sniff': ctx.font = '11px Segoe UI'; ctx.fillStyle = '#888'; ctx.fillText('~', p.x, p.y); break;
      case 'crumb': ctx.fillStyle = '#b07a3a'; ctx.fillRect(p.x, p.y, 3, 3); break;
      case 'confetti': ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 6, 4); break;
      case 'text': ctx.font = 'bold 15px "Segoe UI Black", Segoe UI'; ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = '#222'; ctx.fillText(p.text, p.x, p.y); break;
      case 'emoji': ctx.font = '26px "Segoe UI Emoji"'; ctx.fillText(p.text, p.x, p.y); break;
    }
    ctx.globalAlpha = 1;
  }
}

function confetti(x, y, n = 60) { for (let i = 0; i < n; i++) spawn('confetti', x, y); }

// ---------- ball ----------
function throwBall(x, y, vx, vy) {
  World.ball = { x, y, vx, vy, owner: null, held: false, idle: 0 };
  // both dogs race for it (Raad is faster; Spiky wants it more)
  for (const p of Object.values(World.pets)) if (!['held', 'sleep', 'hide'].includes(p.mode)) p.setMode('fetch', 30);
}

function updateBall(dt) {
  const b = World.ball;
  if (!b) return;
  if (b.owner) { const o = b.owner; b.x = o.box.headX + o.dir * 22 * World.scale; b.y = o.box.headY + 26 * World.scale; return; }
  if (b.held) return;
  b.vy += 1400 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.y > GROUND() - 8) { b.y = GROUND() - 8; b.vy *= -0.55; b.vx *= 0.8; if (Math.abs(b.vy) < 40) b.vy = 0; }
  if (b.x < 8 || b.x > W - 8) { b.vx *= -0.7; b.x = clamp(b.x, 8, W - 8); }
  if (b.vy === 0 && Math.abs(b.vx) < 5) b.idle += dt; else b.idle = 0;
  const anyFetch = Object.values(World.pets).some(p => p.mode === 'fetch' || p.hasBall);
  // One throw = one fetch. Once brought back, the ball rests a moment then disappears
  // (no endless self-fetching loop). Throw it again to play again.
  if (b.done) { if (b.idle > 3) World.ball = null; return; }
  if (b.idle > 25 && !anyFetch) { World.ball = null; return; }
  // ball landed but nobody is on it (e.g. Spiky got interrupted): one retry, not a loop
  if (b.idle > 1.5 && !anyFetch && !b.retried) { b.retried = true; for (const p of Object.values(World.pets)) if (!['sleep', 'held', 'hide'].includes(p.mode)) p.setMode('fetch', 30); }
}

function drawBall() {
  const b = World.ball;
  if (!b || b.owner) return;
  ctx.beginPath(); ctx.arc(b.x, b.y, 8, 0, Math.PI * 2); ctx.fillStyle = '#c6f432'; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.x - 3, b.y, 6, -1, 1); ctx.stroke();
}

// ---------- treats ----------
function dropTreat(dog) {
  const p = World.pets[dog];
  World.treats.push({ x: p.x + p.dir * 30, y: -20, vy: 0, dog });
  p.setMode('sit', 5); p.want.headLook = -1;
}

function updateTreats(dt) {
  for (const tr of World.treats) {
    tr.vy += 900 * dt; tr.y += tr.vy * dt;
    const p = World.pets[tr.dog];
    if (tr.y > GROUND() - 60 && !tr.done) {
      tr.done = true;
      if (p.stats.hunger < 5 && p.stats.treats > 0) { p.setMode('sniff', 1.5); World.onFull?.(p); continue; } // full: sniffs, passes
      p.x = tr.x - p.dir * 30; p.jump(200);
      p.setMode('eat', 2.2);
      p.stats.hunger = Math.max(0, p.stats.hunger - 35);
      p.stats.happiness = Math.min(100, p.stats.happiness + 10);
      p.stats.treats++;
      World.onTreat?.(p);
    }
  }
  World.treats = World.treats.filter(t => !t.done);
  ctx.font = '22px "Segoe UI Emoji"'; ctx.textAlign = 'center';
  for (const tr of World.treats) ctx.fillText('🦴', tr.x, tr.y);
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  ctx.clearRect(0, 0, W, H);
  if (!World.paused) {
    const pets = Object.values(World.pets);
    for (const p of pets) p.update(dt);
    // back dog first: whoever is sleeping/lying is behind
    pets.sort((a, b) => (b.mode === 'sleep') - (a.mode === 'sleep')).forEach(p => p.draw());
    updateBall(dt); drawBall();
    updateTreats(dt);
    drawParticles(dt);
    World.afterFrame?.(dt);
  }
  requestAnimationFrame(frame);
}

window.World = World; window.Pet = Pet; window.spawn = spawn; window.confetti = confetti;
window.throwBall = throwBall; window.dropTreat = dropTreat; window.GROUND = GROUND; window.pick = pick; window.rand = rand;
window.startPets = (state) => {
  World.pets.raad = new Pet('raad', W * 0.38);
  World.pets.spiky = new Pet('spiky', W * 0.58);
  for (const d of ['raad', 'spiky']) if (state?.pets?.[d]) Object.assign(World.pets[d].stats, state.pets[d]);
  requestAnimationFrame(frame);
};
