// Procedural cartoon pets, side view, facing right. Origin = paws on the ground, centre of body.
// Everything is drawn from a few numbers (pose blend, leg phase, tail, head...) so any animation
// is just changing numbers over time. The look (sizes, colours, ears, tail) comes from PetConfig.lookOf().
/* global PetConfig */

const TAIL_CURL_ROT = 0.6;
const lerp = (a, b, t) => a + (b - a) * t;
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

function ellipse(ctx, x, y, rx, ry, a, fill) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), a || 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}

// Leg from joint J to paw P with a knee bend. `bend` > 0 bends backwards (hind legs), < 0 forwards.
function leg(ctx, J, P, w, color, lower, bend, fluffy) {
  const mx = (J[0] + P[0]) / 2, my = (J[1] + P[1]) / 2;
  const dx = P[0] - J[0], dy = P[1] - J[1];
  const len = Math.hypot(dx, dy) || 1;
  const k = [mx - (dy / len) * bend, my + (dx / len) * bend];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = color; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(J[0], J[1]); ctx.quadraticCurveTo(k[0], k[1], P[0], P[1]); ctx.stroke();
  if (lower) { // tan socks (Dobermann) — lower part of the leg
    ctx.strokeStyle = lower; ctx.lineWidth = w * 0.92;
    ctx.beginPath(); ctx.moveTo(lerp(k[0], P[0], 0.25), lerp(k[1], P[1], 0.25)); ctx.lineTo(P[0], P[1]); ctx.stroke();
  }
  if (fluffy) { // feathering on the back of golden legs
    ctx.strokeStyle = fluffy; ctx.lineWidth = 2;
    for (let i = 0.3; i < 0.8; i += 0.15) {
      const x = lerp(J[0], P[0], i), y = lerp(J[1], P[1], i);
      ctx.beginPath(); ctx.moveTo(x - w * 0.45, y); ctx.lineTo(x - w * 0.95, y + 3); ctx.stroke();
    }
  }
  ellipse(ctx, P[0] + 2.5, P[1] - 1.5, w * 0.72, w * 0.45, 0, lower || color); // paw
}

/**
 * s = { sit, lie, beg, roll(0..1 play dead), jump (px up), phase, stride, tail, tailSpeed, headTilt,
 *       headLook(-1..1 up/down), mouth(0..1), tongue, eyes(0 open..1 closed), ear(0..1 perk), squash,
 *       hat, cape, glasses, ball, crown, dizzy, blush, t }
 */
function drawPet(ctx, B, x, groundY, dir, size, s) {
  const { bodyL, bodyR, legL, legW } = B;
  ctx.save();
  ctx.translate(x, groundY);

  // shadow
  const shadowW = (bodyL * 0.62 + s.lie * 12) * size * (1 - Math.min(0.5, s.jump / 160));
  ellipse(ctx, 0, 0, shadowW, 4.5 * size, 0, 'rgba(0,0,0,0.18)');

  ctx.translate(0, -s.jump);
  ctx.scale(dir * size, size * (1 - (s.squash || 0)));
  if (s.roll > 0) { // play dead: roll onto the back, belly + paws up, back resting ON the ground (not under it)
    const flip = 1 - 2 * Math.min(1, s.roll);
    ctx.translate(0, -bodyR * 1.9 * Math.min(1, s.roll));
    ctx.scale(1, flip < 0 ? Math.min(flip, -0.15) : Math.max(flip, 0.15));
  }
  if (s.spin) ctx.scale(Math.cos(s.spin), 1);

  // --- skeleton ---
  const standHip = -legL - bodyR * 0.45;
  const sitHip = -bodyR * 0.85;
  const lieHip = -bodyR * 0.82;
  const crouch = s.crouch || 0;   // stalking / ready-to-pounce: body low, front dipped
  const gallop = s.gallop || 0;   // fast run: long stride, flexing back
  const hipY = lerp(lerp(lerp(standHip, sitHip, s.sit), lieHip, s.lie), sitHip, s.beg) + crouch * legL * 0.55;
  const ang = lerp(lerp(-0.62 * s.sit, 0, s.lie), -0.95, s.beg) + (s.bodyTilt || 0) + crouch * 0.14; // body stays level while running/jumping
  const bob = -Math.abs(Math.sin(s.phase)) * (1.2 + gallop * 2) * s.stride;
  const hip = [-bodyL * 0.38, hipY + bob];
  const [sx, sy] = rot(bodyL * 0.78, -2, ang);
  const sh = [hip[0] + sx, hip[1] + sy]; // shoulder
  const [cx, cy] = rot(bodyL * 0.39, -1, ang);
  const centre = [hip[0] + cx, hip[1] + cy];

  // paw targets for each pose, blended
  const sw = Math.sin(s.phase), sw2 = Math.sin(s.phase + Math.PI);
  const amp = (12 + gallop * 6) * s.stride, lift = (6 + gallop * 4) * s.stride;
  const walkFrontA = [sh[0] + sw * amp, -Math.max(0, Math.cos(s.phase)) * lift];
  const walkFrontB = [sh[0] + sw2 * amp, -Math.max(0, Math.cos(s.phase + Math.PI)) * lift];
  const walkHindA = [hip[0] + sw2 * amp, -Math.max(0, Math.cos(s.phase + Math.PI)) * lift];
  const walkHindB = [hip[0] + sw * amp, -Math.max(0, Math.cos(s.phase)) * lift];
  const blend = (walk, sit, lie, beg) => {
    let p = walk;
    p = [lerp(p[0], sit[0], s.sit), lerp(p[1], sit[1], s.sit)];
    p = [lerp(p[0], lie[0], s.lie), lerp(p[1], lie[1], s.lie)];
    p = [lerp(p[0], beg[0], s.beg), lerp(p[1], beg[1], s.beg)];
    return p;
  };
  const tuck = s.jump > 4 ? Math.min(1, s.jump / 30) : 0;
  const frontA = blend(walkFrontA, [sh[0] + 3, 0], [sh[0] + 30, -2], [sh[0] + 11, sh[1] + 9]);
  const frontB = blend(walkFrontB, [sh[0] - 3, 0], [sh[0] + 24, -1], [sh[0] + 8, sh[1] + 12]);
  const hindA = blend(walkHindA, [hip[0] + 20, 0], [hip[0] + 14, -2], [hip[0] + 20, 0]);
  const hindB = blend(walkHindB, [hip[0] + 15, 0], [hip[0] + 8, -1], [hip[0] + 15, 0]);
  // in the air: front legs reach forward, hind legs push back, both lifted (a clean, level leap)
  [frontA, frontB].forEach((p, i) => { p[0] = lerp(p[0], sh[0] + legL * (0.42 - i * 0.1), tuck); p[1] = lerp(p[1], sh[1] + legL * 0.55, tuck); });
  [hindA, hindB].forEach((p, i) => { p[0] = lerp(p[0], hip[0] - legL * (0.4 - i * 0.1), tuck); p[1] = lerp(p[1], hip[1] + legL * 0.6, tuck); });
  if (s.roll > 0) { // on the back: paws up in the air, a little bent (classic "bang, I'm dead")
    const R = Math.min(1, s.roll);
    [[frontA, 4], [frontB, -6], [hindA, 6], [hindB, -4]].forEach(([p, dx]) => { p[0] += dx * R; p[1] += legL * 0.55 * R; });
  }
  if (crouch) { frontA[0] += crouch * 8; frontB[0] += crouch * 6; hindA[0] -= crouch * 4; hindB[0] -= crouch * 4; }

  const far = B.body2, near = B.body;
  const sock = B.socks ? B.tan : null;
  const farSock = sock && PetConfig.shade(sock, -0.18);
  const fluff = B.fluffy && !B.short ? B.tan : null;
  const sitBend = Math.max(s.sit, s.beg);

  // far legs (darker)
  leg(ctx, [hip[0] + 2, hip[1] + 4], hindB, legW, far, farSock, 5 + sitBend * 9, fluff);
  leg(ctx, [sh[0] - 2, sh[1] + 4], frontB, legW * 0.9, far, farSock, -3 - s.beg * 6, fluff);

  // tail
  const tailBase = [hip[0] - 4 + Math.cos(ang) * -2, hip[1] - bodyR * 0.35];
  const wag = Math.sin(s.t * (s.tailSpeed || 6)) * (s.tail || 0.3);
  ctx.save();
  ctx.translate(tailBase[0], tailBase[1]);
  ctx.rotate(ang - 0.9 + wag - s.sit * 0.9 - s.lie * 0.8 + (s.tailDown || 0) + (B.tailType === 'curl' ? TAIL_CURL_ROT : 0));
  if (B.tailType === 'curl') { // curled tail: rises from the rump and rolls over in a soft loop
    const c = [-8, -10], a0 = Math.atan2(10, 8), R0 = 12.8;
    const loose = 1 - (s.tailDown || 0) * 0.5; // tucked = less curl
    const pt = u => { const a = a0 + u * Math.PI * 1.55 * loose; const R = R0 * (1 - 0.42 * u); return [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R]; };
    ctx.strokeStyle = B.body; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const N = 16;
    for (let i = 0; i < N; i++) {
      const a = pt(i / N), b = pt((i + 1) / N);
      ctx.lineWidth = lerp(7, 3, i / N);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  } else if (B.tailType === 'puff') {
    ellipse(ctx, -5, 1, 9, 8.5, 0, B.tan); ellipse(ctx, -3, 3, 6, 5.5, 0, B.tan2);
  } else if (B.tailType === 'stub') {
    ctx.strokeStyle = B.body; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-13, 0); ctx.stroke();
  } else if (B.tailType === 'long') { // long, thin, tapering, gentle curve at the tip
    const curl = Math.sin(s.t * (s.tailSpeed || 6) + 1) * 3 * (s.tail || 0.3);
    const P = [[0, 0], [-15, -2], [-31, 6 + curl], [-44, -3 + curl * 1.6]];
    const at = u => { const v = 1 - u; return [0, 1].map(k => v * v * v * P[0][k] + 3 * v * v * u * P[1][k] + 3 * v * u * u * P[2][k] + u * u * u * P[3][k]); };
    ctx.strokeStyle = B.body; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const N = 14;
    for (let i = 0; i < N; i++) {
      const a = at(i / N), b = at((i + 1) / N);
      ctx.lineWidth = lerp(6.5, 1.8, i / N);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  } else {
    ctx.fillStyle = B.body2;
    ctx.beginPath(); ctx.moveTo(0, -4);
    ctx.bezierCurveTo(-14, -10, -30, -6, -38, 2);
    ctx.bezierCurveTo(-28, 4, -20, 12, -12, 10);
    ctx.bezierCurveTo(-6, 9, -2, 6, 0, 4); ctx.fill();
    ctx.fillStyle = B.tan;
    ctx.beginPath(); ctx.moveTo(-6, 6); ctx.bezierCurveTo(-16, 10, -26, 6, -34, 3); ctx.bezierCurveTo(-24, 9, -14, 13, -6, 6); ctx.fill();
  }
  ctx.restore();

  // body
  ellipse(ctx, centre[0], centre[1], bodyL * 0.53, B.lean ? bodyR * 0.9 : bodyR, ang, near);
  if (!B.socks) { // chest + belly
    const [fx, fy] = rot(bodyL * 0.2, bodyR * 0.55, ang);
    ellipse(ctx, centre[0] + fx, centre[1] + fy, bodyL * 0.3, bodyR * 0.45, ang, B.body2);
    ellipse(ctx, sh[0] + 2, sh[1] + 4, 11, 14, ang, B.tan);
  } else {
    // deep chest, slim waist, strong rump
    const [dx, dy] = rot(-2, bodyR * 0.55, ang);
    ellipse(ctx, sh[0] + dx, sh[1] + dy * 0.6, bodyR * 0.95, bodyR * 1.05, ang + 0.2, near); // deep chest
    ellipse(ctx, hip[0] + 4, hip[1] - 1, bodyR * 0.95, bodyR * 0.9, ang, near);           // rump
    // classic tan chest markings
    ellipse(ctx, sh[0] + 8, sh[1] + 4, 4.4, 6, ang + 0.4, B.tan);
    ellipse(ctx, centre[0] + 2, centre[1] - bodyR * 0.45, bodyL * 0.3, bodyR * 0.22, ang, B.body2); // shine
    ellipse(ctx, sh[0] - 5, sh[1] - 2, 8, 6, ang - 0.4, 'rgba(255,255,255,0.07)'); // shoulder muscle
    ellipse(ctx, hip[0] + 3, hip[1] - 3, 10, 7.5, ang + 0.3, 'rgba(255,255,255,0.07)'); // haunch muscle
  }
  if (s.cape) { // superhero cape
    ctx.save(); ctx.translate(sh[0] - 4, sh[1] - bodyR * 0.6);
    const flap = Math.sin(s.t * 9) * 4;
    ctx.fillStyle = '#d62839';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-bodyL * 0.8, 6 + flap); ctx.lineTo(-bodyL * 0.75, bodyR * 1.3 + flap); ctx.lineTo(-6, bodyR * 0.9); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (s.chubby) ellipse(ctx, centre[0], centre[1] + 4, bodyL * 0.45, bodyR * 1.05, ang, near);

  // near legs
  leg(ctx, [hip[0] + 4, hip[1] + 3], hindA, legW, near, sock, 5 + sitBend * 9, fluff);
  if (sitBend > 0.3) ellipse(ctx, hip[0] + 7, hip[1] + 2, 13 * sitBend, 10 * sitBend, 0.3, near); // thigh
  leg(ctx, [sh[0], sh[1] + 4], frontA, legW, near, sock, -3 - s.beg * 6, fluff);

  // --- neck + head ---
  const lieHead = s.lie * (s.sleepHead ? 1 : 0.4);
  const headAng = ang * 0.35 + (s.headLook || 0) * 0.5 + lieHead * 0.25 - s.beg * 0.2;
  const neckV = rot(8 + crouch * 6, -B.neck * (1.02 - crouch * 0.45), ang * 0.6);
  const hc = [sh[0] + neckV[0] + 3, sh[1] + neckV[1] + lieHead * (B.neck + 4)];
  ctx.strokeStyle = near; ctx.lineWidth = B.head * 1.15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sh[0] - 2, sh[1]); ctx.lineTo(hc[0] - 2, hc[1] + 3); ctx.stroke();
  if (B.fluffy) { ctx.strokeStyle = B.tan; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(sh[0] + 6, sh[1] + 2); ctx.lineTo(hc[0] + 6, hc[1] + 6); ctx.stroke(); }

  // collar band across the neck (drawn over the neck so it's visible) + hanging tag
  {
    const nx = hc[0] - sh[0], ny = hc[1] - sh[1], nl = Math.hypot(nx, ny) || 1;
    const ux = nx / nl, uy = ny / nl, px = -uy, py = ux; // along / across the neck
    const cx = sh[0] + nx * 0.55 + 1, cy = sh[1] + ny * 0.55 + 2;
    const half = B.head * 0.78;
    ctx.strokeStyle = B.collar; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - px * half, cy - py * half); ctx.lineTo(cx + px * half, cy + py * half); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(cx - px * half - ux * 1.2, cy - py * half - uy * 1.2); ctx.lineTo(cx + px * half - ux * 1.2, cy + py * half - uy * 1.2); ctx.stroke();
    const front = py > 0 ? 1 : -1; // tag hangs from the throat side
    const tx = cx + px * half * front, ty = cy + py * half * front;
    ellipse(ctx, tx + 1, ty + 4, 3.4, 3.4, 0, B.tag);
    ellipse(ctx, tx + 0.3, ty + 3.2, 1.1, 1.1, 0, 'rgba(255,255,255,0.6)');
  }

  ctx.save();
  ctx.translate(hc[0], hc[1]);
  ctx.rotate(headAng + (s.headTilt || 0));
  drawHead(ctx, B, s);
  ctx.restore();

  ctx.restore();

  // world-space head position (for bubbles, hats hit-test) — approximate
  return {
    headX: x + dir * size * hc[0], headY: groundY - s.jump + size * hc[1] - B.head * size,
    width: (bodyL + 30) * size, height: (-hipY + bodyR + B.neck + B.head * 2) * size,
  };
}

function drawHead(ctx, B, s) {
  const r = B.head;
  // far ear
  if (B.earType === 'pointy') {
    const perk = 0.75 + (s.ear || 0) * 0.25;
    ctx.fillStyle = B.body2;
    ctx.beginPath(); ctx.moveTo(-6, -r * 0.5); ctx.lineTo(-11, -r - 15 * perk); ctx.lineTo(-1, -r * 0.7); ctx.fill();
  } else if (B.earType === 'drop') {
    dropEar(ctx, r, s, B, B.body2, -4, -1.5, 0.12);
  } else if (B.earType === 'long') {
    longEar(ctx, r, s, B.body2, null, -5, -0.2);
  } else {
    ctx.fillStyle = B.body2;
    ctx.beginPath(); ctx.ellipse(-7, -r * 0.2, 6, 11, 0.25, 0, Math.PI * 2); ctx.fill();
  }
  const mz = B.muzzle;
  const mouthOpen = s.mouth || 0;
  if (B.short) { // cat, rabbit: round face, small muzzle, whiskers
    ellipse(ctx, 0, 0, r, r * 0.94, 0, B.body);
    ellipse(ctx, r * 0.6, r * 0.36 + mouthOpen, r * 0.44, r * 0.36, 0.05, B.tan2);
    ctx.strokeStyle = B.line; ctx.globalAlpha = 0.55; ctx.lineWidth = 0.8;
    for (const a of [-0.18, 0.05, 0.28]) { ctx.beginPath(); ctx.moveTo(r * 0.5, r * 0.36); ctx.lineTo(r * 0.5 - 13, r * 0.36 + a * 13); ctx.stroke(); }
    ctx.globalAlpha = 1;
  } else if (B.socks) {
    // rounded skull + a long but blunt, rounded muzzle
    ellipse(ctx, 0, 0, r, r * 0.9, 0, B.body);
    ellipse(ctx, r * 0.5 + mz * 0.45, r * 0.36 + mouthOpen * 1.5, mz * 0.68, r * 0.42, 0.04, B.tan); // tan lower muzzle / jaw
    ellipse(ctx, r * 0.45 + mz * 0.45, r * 0.08, mz * 0.7, r * 0.4, 0.02, B.body);                   // black top of muzzle
    ellipse(ctx, r * 0.3 + mz * 0.2, -r * 0.05, mz * 0.5, r * 0.45, -0.1, B.body);                   // smooth stop between skull and muzzle
  } else {
    ellipse(ctx, 0, 0, r, r * 0.92, 0, B.body);
    ellipse(ctx, r * 0.55 + mz * 0.45, r * 0.3 + mouthOpen * 1.5, mz * 0.62, r * 0.48, 0.08, B.tan2);
  }
  // jaw / open mouth
  if (mouthOpen > 0.05) {
    ctx.fillStyle = '#5a1e22';
    ctx.beginPath(); ctx.ellipse(r * 0.6 + mz * 0.5, r * 0.62, mz * 0.45, 3 + mouthOpen * 5, 0.1, 0, Math.PI); ctx.fill();
    if (s.tongue || mouthOpen > 0.4) { ellipse(ctx, r * 0.7 + mz * 0.45, r * 0.75 + mouthOpen * 5, 4.5, 3 + mouthOpen * 4, 0.2, '#e8697a'); }
  } else if (s.tongue) {
    ellipse(ctx, r * 0.75 + mz * 0.45, r * 0.85, 3.5, 5, 0.25, '#e8697a');
  }
  // nose
  const nx = B.short ? r * 0.98 : r * 0.48 + mz * 1.02;
  ellipse(ctx, nx, B.short ? r * 0.2 : r * 0.02, B.short ? 2.6 : 4.4, B.short ? 2 : 3.6, 0, B.nose);
  if (!B.short) ellipse(ctx, nx - 0.6, r * -0.1, 1.5, 1, 0, 'rgba(255,255,255,0.5)');
  // eye
  const ex = r * 0.38, ey = -r * 0.22;
  if (s.dizzy) {
    ctx.strokeStyle = B.line; ctx.lineWidth = 1.5;
    ctx.beginPath(); for (let a = 0; a < 12; a += 0.4) ctx.lineTo(ex + Math.cos(a + s.t * 8) * a * 0.3, ey + Math.sin(a + s.t * 8) * a * 0.3); ctx.stroke();
  } else if ((s.eyes || 0) > 0.6 || s.blink) {
    ctx.strokeStyle = B.line; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  } else if (s.happyEyes) {
    ctx.strokeStyle = B.line; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(ex, ey + 2, 3.2, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
  } else {
    ellipse(ctx, ex, ey, 3.6, 4, 0, '#fff');
    ellipse(ctx, ex + 0.9 + (s.lookX || 0) * 1.2, ey + 0.3 + (s.lookY || 0) * 1.2, 2.6, 3, 0, B.eye);
    ellipse(ctx, ex + 1.6, ey - 0.9, 0.9, 0.9, 0, '#fff');
  }
  if (B.socks) { // eyebrow dot + serious brow
    ellipse(ctx, ex - 0.5, ey - 6, 2.8, 1.8, 0, B.tan);
    if (s.serious) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex - 4, ey - 5); ctx.lineTo(ex + 4, ey - 3); ctx.stroke(); }
    ellipse(ctx, r * 0.1, r * 0.55, 4, 3, 0, B.tan); // cheek
  }
  if (s.blush) { ellipse(ctx, ex + 1, ey + 7, 3.5, 2, 0, 'rgba(255,105,135,0.55)'); }
  if (s.glasses) {
    ctx.fillStyle = '#0b0b0b'; ctx.fillRect(ex - 6, ey - 4, 12, 7); ctx.fillRect(ex - 12, ey - 3, 8, 2);
    ctx.fillStyle = 'rgba(120,255,140,0.5)'; ctx.fillRect(ex - 5, ey - 3, 4, 2);
  }
  // near ear
  if (B.earType === 'pointy') {
    const perk = 0.75 + (s.ear || 0) * 0.25;
    ctx.fillStyle = B.body;
    ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.45); ctx.lineTo(-r * 0.35, -r - 16 * perk); ctx.lineTo(r * 0.15, -r * 0.6); ctx.fill();
    ctx.fillStyle = '#d9949a';
    ctx.beginPath(); ctx.moveTo(-r * 0.35, -r * 0.55); ctx.lineTo(-r * 0.3, -r - 9 * perk); ctx.lineTo(-r * 0.05, -r * 0.6); ctx.fill();
  } else if (B.earType === 'drop') {
    dropEar(ctx, r, s, B, B.ear, 0, 0, 0);
  } else if (B.earType === 'long') {
    longEar(ctx, r, s, B.ear, '#e9a9b0', 1, 0);
  } else {
    const flop = Math.sin((s.t || 0) * 7) * 0.15 * (s.stride || 0) - (s.ear || 0) * 0.35;
    ctx.save(); ctx.translate(-r * 0.35, -r * 0.45); ctx.rotate(0.35 + flop);
    ctx.fillStyle = B.body2;
    ctx.beginPath(); ctx.ellipse(-1, 9, 6.5, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // accessories
  if (s.hat === 'santa') {
    ctx.save(); ctx.translate(-2, -r * 0.8); ctx.rotate(-0.25);
    ctx.fillStyle = '#d62839'; ctx.beginPath(); ctx.moveTo(-11, 0); ctx.quadraticCurveTo(2, -26, 16, -14); ctx.lineTo(12, 0); ctx.fill();
    ellipse(ctx, 0, 1, 13, 4, 0, '#fff'); ellipse(ctx, 17, -14, 4, 4, 0, '#fff');
    ctx.restore();
  } else if (s.hat === 'party') {
    ctx.save(); ctx.translate(0, -r * 0.85); ctx.rotate(-0.2);
    ctx.fillStyle = '#7b2ff7'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(0, -24); ctx.lineTo(8, 0); ctx.fill();
    ctx.fillStyle = '#ffd23f'; for (let i = 0; i < 3; i++) ellipse(ctx, -3 + i * 3, -5 - i * 6, 1.6, 1.6, 0, '#ffd23f');
    ellipse(ctx, 0, -25, 3, 3, 0, '#f15bb5');
    ctx.restore();
  } else if (s.hat === 'crown' || s.crown) {
    ctx.save(); ctx.translate(-1, -r * 0.9); ctx.rotate(-0.15);
    ctx.fillStyle = '#f4c430'; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-9, -10); ctx.lineTo(-4, -5); ctx.lineTo(0, -13); ctx.lineTo(4, -5); ctx.lineTo(9, -10); ctx.lineTo(9, 0); ctx.fill();
    ellipse(ctx, 0, -4, 1.8, 1.8, 0, '#e63946');
    ctx.restore();
  } else if (s.hat === 'nightcap') {
    ctx.save(); ctx.translate(-3, -r * 0.8); ctx.rotate(-0.5);
    ctx.fillStyle = '#3a6ea5'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.quadraticCurveTo(-4, -22, -20, -26); ctx.lineTo(10, 0); ctx.fill();
    ellipse(ctx, -20, -26, 3.5, 3.5, 0, '#fff');
    ctx.restore();
  }
  if (s.ball) ellipse(ctx, r * 0.6 + B.muzzle * 0.8, r * 0.55, 6.5, 6.5, 0, '#c6f432');
  if (s.item) { ctx.font = '16px "Segoe UI Emoji"'; ctx.fillText(s.item, r * 0.4 + B.muzzle * 0.6, r * 1.2); }
}

// Folded ear: a large soft triangle folded at the top and hanging down by the cheek.
// It swings while walking and lifts a little when alert (s.ear).
function dropEar(ctx, r, s, B, color, dx, dy, extraRot) {
  const swing = Math.sin((s.t || 0) * 7) * 0.12 * (s.stride || 0);
  const lift = (s.ear || 0) * 0.45;
  ctx.save();
  ctx.translate(-r * 0.38 + dx, -r * 0.78 + dy);
  ctx.rotate(0.22 + swing + lift + extraRot); // alert = ear swings back/up, away from the eye
  ctx.scale(0.78, 0.78); // smaller, neater ears
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, 0);                                               // back of the fold
  ctx.quadraticCurveTo(-r * 0.92, r * 0.85, -r * 0.5, r * 1.45);          // back edge down
  ctx.bezierCurveTo(-r * 0.25, r * 1.85, r * 0.3, r * 1.8, r * 0.42, r * 1.3); // soft rounded bottom (floppy, not pointy)
  ctx.quadraticCurveTo(r * 0.62, r * 0.7, r * 0.6, r * 0.05);             // front edge back up
  ctx.quadraticCurveTo(0, -r * 0.38, -r * 0.62, 0);                       // rounded fold on top of the head
  ctx.fill();
  if (!extraRot) { // near ear: dark outline + soft fold highlight
    ctx.strokeStyle = B.edge; ctx.lineWidth = 1.1; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-r * 0.45, r * 0.06); ctx.quadraticCurveTo(-r * 0.05, -r * 0.16, r * 0.45, r * 0.1); ctx.stroke();
  }
  ctx.restore();
}

// Tall ear that leans back when running and perks up when alert.
function longEar(ctx, r, s, color, inner, dx, extraRot) {
  const flop = Math.sin((s.t || 0) * 7) * 0.12 * (s.stride || 0) - (s.stride || 0) * 0.5 + (s.ear || 0) * 0.12;
  ctx.save(); ctx.translate(-r * 0.2 + dx, -r * 0.7); ctx.rotate(-0.22 + flop + extraRot);
  ellipse(ctx, 0, -15, 5.4, 18, 0, color);
  if (inner) ellipse(ctx, 0.6, -14, 2.6, 13, 0, inner);
  ctx.restore();
}

window.drawPet = drawPet;
