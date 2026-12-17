// Why do buses always come in pairs?
// 4 buses drive around one circle. Every person boarding takes a little time.
// A bus with more people waiting leaves late, and the bus behind it has nobody to pick up, so it catches up.

const TAU = Math.PI * 2;
const STOPS = 8;
const BUSES = 4;
const SPEED = 0.5;         // radians per second
const BOARD = 0.24;        // seconds per passenger
const STOP_BASE = 0.35;    // opening and closing the doors
const HOLD_TIME = 4;       // seconds a "hold" keeps a bus at a stop
const BOOST_TIME = 2.2;    // seconds of extra speed
const BOOST_MULT = 1.8;
const MAX_WAIT = 24;       // stop is full after this, extra people just walk away
const BUNCH = 0.5;         // closer than this (radians) counts as bunched
const IDEAL = TAU / BUSES; // perfect gap between buses, 90 degrees
const MINGAP = 0.2;        // buses can't get closer than this, so no driving through each other

const COLORS = ['#ffd166', '#6cb6ff', '#3ddc97', '#ff8a7a'];
// some stops are busier than others, like real streets
const RATES = [0.55, 0.4, 0.75, 0.45, 0.6, 0.35, 0.7, 0.5];

const $ = (id) => document.getElementById(id);

const canvas = $('map');
const ctx = canvas.getContext('2d');

let stops = [];
let buses = [];
let selected = 0;
let particles = [];
let size = 0;

// ---------- the world ----------
function makeWorld() {
  stops = [];
  for (let k = 0; k < STOPS; k++) {
    stops.push({
      angle: k * TAU / STOPS,
      rate: RATES[k],
      waiting: Math.floor(Math.random() * 7), // a few people are already out there
      next: -Math.log(1 - Math.random()) / RATES[k]
    });
  }
  buses = [];
  for (let i = 0; i < BUSES; i++) {
    const k = i * 2; // start on every second stop, so they're evenly spread
    buses.push({
      pos: stops[k].angle,
      nextStop: (k + 1) % STOPS,
      stop: -1,
      stopped: false,
      stopLeft: 0,
      boardT: 0,
      boost: 0,
      holdArmed: false,
      holding: false,
      picked: 0
    });
  }
  selected = 0;
  particles = [];
}

function addParticle(b) {
  particles.push({ stop: b.stop, bus: b, t: 0 });
}

// bus reaches stop k
function arrive(b, k) {
  b.pos = stops[k].angle;
  b.stop = k;
  b.nextStop = (k + 1) % STOPS;

  let wait = 0;
  if (stops[k].waiting > 0) wait = STOP_BASE + BOARD * stops[k].waiting;
  if (b.holdArmed) {
    b.holdArmed = false;
    b.holding = true;
    wait = Math.max(wait, 0.15) + HOLD_TIME;
  }
  if (wait > 0) {
    b.stopped = true;
    b.stopLeft = wait;
    b.boardT = 0.15;
  } else {
    b.stop = -1;
  }
}

function tick(dt) {
  // new people show up at each stop
  for (const s of stops) {
    s.next -= dt;
    while (s.next <= 0) {
      if (s.waiting < MAX_WAIT) s.waiting++;
      s.next += -Math.log(1 - Math.random()) / s.rate;
    }
  }

  for (const b of buses) {
    if (b.stopped) {
      const s = stops[b.stop];
      b.boardT -= dt;
      if (b.boardT <= 0 && s.waiting > 0 && b.stopLeft > 0.22) {
        s.waiting--;
        b.picked++;
        b.boardT = BOARD;
        addParticle(b);
      }
      b.stopLeft -= dt;
      if (b.stopLeft <= 0) {
        b.stopped = false;
        b.holding = false;
        b.stop = -1;
      }
      continue;
    }

    // drive forward along the circle
    const v = SPEED * (b.boost > 0 ? BOOST_MULT : 1);
    if (b.boost > 0) b.boost -= dt;
    const target = stops[b.nextStop].angle;
    const dist = (target - b.pos + TAU) % TAU;
    if (v * dt >= dist) {
      arrive(b, b.nextStop);
    } else {
      b.pos = (b.pos + v * dt) % TAU;
    }
  }

  // no overtaking: keep a little space between buses
  const arr = buses.map((b, i) => ({ b: b, i: i })).sort((x, y) => x.b.pos - y.b.pos);
  for (let k = 0; k < arr.length - 1; k++) {
    const behind = arr[k].b;
    const ahead = arr[k + 1].b;
    if (ahead.pos - behind.pos < MINGAP) behind.pos = (ahead.pos - MINGAP + TAU) % TAU;
  }
  const last = arr[arr.length - 1].b;
  const first = arr[0].b;
  if (first.pos + TAU - last.pos < MINGAP) last.pos = (first.pos - MINGAP + TAU) % TAU;

  // little dots flying from the stop to the bus
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].t += dt;
    if (particles[i].t > 0.3) particles.splice(i, 1);
  }
}

// ---------- how bunched are we? ----------
function gaps() {
  const arr = buses.map((b, i) => ({ i: i, pos: b.pos })).sort((a, b) => a.pos - b.pos);
  const out = [];
  for (let k = 0; k < arr.length; k++) {
    const a = arr[k];
    const c = arr[(k + 1) % arr.length];
    out.push({ from: a.i, to: c.i, a: a.pos, c: c.pos, gap: (c.pos - a.pos + TAU) % TAU });
  }
  return out;
}

function bunchInfo() {
  const g = gaps();
  let min = g[0];
  let maxGap = -1;
  let cut = 0;
  for (let i = 0; i < g.length; i++) {
    if (g[i].gap < min.gap) min = g[i];
    if (g[i].gap > maxGap) {
      maxGap = g[i].gap;
      cut = i;
    }
  }
  // start after the biggest gap and walk around the circle.
  // every small gap joins the next bus to the group
  let cl = 1;
  let biggest = 1;
  for (let k = 1; k < g.length; k++) {
    const i = (cut + k) % g.length;
    if (g[i].gap < BUNCH) {
      cl++;
      if (cl > biggest) biggest = cl;
    } else {
      cl = 1;
    }
  }
  return { min: min, biggest: biggest };
}

function statusWord(info) {
  if (info.biggest >= BUSES) return 'All bunched up!';
  if (info.biggest === 3) return 'Three in a row!';
  if (info.biggest === 2) return 'Pair forming!';
  if (info.min.gap < 0.95) return 'Gaps are shrinking';
  return 'Nicely spread out';
}

// ---------- drawing ----------
function resize() {
  const w = canvas.clientWidth;
  if (!w) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  size = w;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(w * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function geo() {
  return { c: size / 2, R: size * 0.34, road: size * 0.055 };
}

// angle 0 is the top of the circle, and it grows clockwise
function point(a, r) {
  const g = geo();
  return { x: g.c + r * Math.sin(a), y: g.c - r * Math.cos(a) };
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function draw(t) {
  if (!size) return;
  const g = geo();
  const c = g.c;
  const R = g.R;
  ctx.clearRect(0, 0, size, size);

  // park in the middle
  ctx.beginPath();
  ctx.arc(c, c, R - g.road * 0.9, 0, TAU);
  ctx.fillStyle = '#12151b';
  ctx.fill();

  // road ring
  ctx.beginPath();
  ctx.arc(c, c, R, 0, TAU);
  ctx.strokeStyle = '#232c3a';
  ctx.lineWidth = g.road;
  ctx.stroke();

  // dashed line in the middle of the road
  ctx.beginPath();
  ctx.arc(c, c, R, 0, TAU);
  ctx.strokeStyle = '#303b4d';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 10]);
  ctx.stroke();
  ctx.setLineDash([]);

  const info = bunchInfo();

  // yellow arc between the closest two buses when they're bunched
  // it sits just inside the road so the buses don't hide it
  if (info.min.gap < BUNCH) {
    const s = info.min.a - Math.PI / 2;
    let e = info.min.c - Math.PI / 2;
    if (e <= s) e += TAU;
    ctx.beginPath();
    ctx.arc(c, c, R - g.road * 0.62, s, e);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // big status in the middle of the park
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = info.biggest >= 2 ? '#ffd166' : '#6c7686';
  ctx.font = '700 ' + Math.round(size * 0.046) + 'px system-ui, sans-serif';
  ctx.fillText(statusWord(info), c, c - size * 0.02);
  ctx.fillStyle = '#8b94a3';
  ctx.font = Math.round(size * 0.028) + 'px system-ui, sans-serif';
  ctx.fillText(Math.round(info.min.gap * 180 / Math.PI) + '° apart (ideal 90°)', c, c + size * 0.042);

  // stops and waiting people
  for (let k = 0; k < STOPS; k++) {
    const s = stops[k];
    const p = point(s.angle, R);
    const nx = Math.sin(s.angle);  // outward from the middle
    const ny = -Math.cos(s.angle);
    const tx = Math.cos(s.angle);  // along the road
    const ty = Math.sin(s.angle);

    ctx.beginPath();
    ctx.arc(p.x, p.y, size * 0.012, 0, TAU);
    ctx.fillStyle = '#0f1115';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#3d4a5e';
    ctx.stroke();

    const base = R + g.road * 0.5 + size * 0.03;
    const show = Math.min(s.waiting, 12);
    for (let i = 0; i < show; i++) {
      const row = Math.floor(i / 3);
      const col = i % 3;
      const rr = base + row * size * 0.0175;
      const off = (col - 1) * size * 0.016;
      ctx.beginPath();
      ctx.arc(c + nx * rr + tx * off, c + ny * rr + ty * off, size * 0.0075, 0, TAU);
      ctx.fillStyle = '#e9ecf1';
      ctx.fill();
    }
    if (s.waiting > 12) {
      const rr = base + 4 * size * 0.0175;
      ctx.fillStyle = '#9aa4b2';
      ctx.font = '600 ' + Math.round(size * 0.026) + 'px system-ui, sans-serif';
      ctx.fillText('+' + (s.waiting - 12), c + nx * rr, c + ny * rr);
    }
  }

  // little dots hopping from the stop onto the bus
  for (const q of particles) {
    const s = stops[q.stop];
    const a = point(s.angle, R + g.road * 0.5 + size * 0.03);
    const b = point(q.bus.pos, R);
    let k = Math.min(1, q.t / 0.3);
    k = 1 - (1 - k) * (1 - k);
    ctx.beginPath();
    ctx.arc(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, size * 0.0075 * (1 - k * 0.4), 0, TAU);
    ctx.fillStyle = '#f1f3f6';
    ctx.fill();
  }

  // buses
  const bl = size * 0.06;
  const bw = size * 0.038;
  for (let i = 0; i < BUSES; i++) {
    const b = buses[i];
    const p = point(b.pos, R);
    const col = COLORS[i];

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(b.pos);

    if (b.boost > 0) {
      // speed lines behind the bus
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.6;
      for (let k = 0; k < 3; k++) {
        const y = (k - 1) * bw * 0.28;
        const x0 = -bl / 2 - 4 - k * 2;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 - bl * 0.3, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    roundRect(-bl / 2, -bw / 2, bl, bw, bw * 0.32);
    ctx.fillStyle = col;
    ctx.fill();
    // front window
    ctx.fillStyle = 'rgba(15, 17, 21, 0.35)';
    roundRect(bl * 0.16, -bw * 0.3, bl * 0.22, bw * 0.6, bw * 0.14);
    ctx.fill();
    // bus number
    ctx.fillStyle = '#14171c';
    ctx.font = '700 ' + Math.round(bw * 0.62) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), -bl * 0.16, 0.5);
    ctx.restore();

    const ux = Math.sin(b.pos);
    const uy = -Math.cos(b.pos);

    // the selected bus gets a spinning dashed ring
    if (i === selected) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, bl * 0.95, 0, TAU);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -t * 16;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }

    if (b.holding) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '700 ' + Math.round(size * 0.026) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HOLD', p.x - ux * bl * 0.95, p.y - uy * bl * 0.95);
    }
  }
}

// ---------- buttons and stats ----------
const chipBtns = [];
for (let i = 0; i < BUSES; i++) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.innerHTML = '<i style="background:' + COLORS[i] + '"></i>Bus ' + (i + 1);
  b.onclick = () => {
    selected = i;
    say('Bus ' + (i + 1) + ' selected. Boost it or hold it.');
    updateUI();
  };
  $('chips').appendChild(b);
  chipBtns.push(b);
}

const rowEls = [];
for (let i = 0; i < BUSES; i++) {
  const row = document.createElement('div');
  row.className = 'bus-row';
  row.innerHTML = '<i style="background:' + COLORS[i] + '"></i><b>Bus ' + (i + 1) + '</b>' +
    '<span class="state">driving</span><span class="picked">picked up 0</span>';
  $('bus-list').appendChild(row);
  rowEls.push({ state: row.querySelector('.state'), picked: row.querySelector('.picked') });
}

function say(text) {
  $('msg').textContent = text;
}

function updateUI() {
  const info = bunchInfo();
  const status = $('status');
  status.textContent = statusWord(info);
  status.className = 'status' + (info.biggest >= 2 ? ' hot' : '');
  $('bunch-bar').style.width = Math.round(Math.max(0, 1 - info.min.gap / IDEAL) * 100) + '%';
  $('gap-val').textContent = Math.round(info.min.gap * 180 / Math.PI) + '°';

  for (let i = 0; i < BUSES; i++) {
    const b = buses[i];
    rowEls[i].state.textContent = b.holding ? 'holding' : b.stopped ? 'at stop' : b.boost > 0 ? 'boosted' : 'driving';
    rowEls[i].picked.textContent = 'picked up ' + b.picked;
    chipBtns[i].classList.toggle('active', i === selected);
  }
  $('sel-label').textContent = 'Bus ' + (selected + 1) + ' selected';

  const hb = $('hold-btn');
  if (buses[selected].holdArmed) {
    hb.textContent = 'Hold queued';
    hb.disabled = true;
  } else {
    hb.textContent = 'Hold at next stop';
    hb.disabled = false;
  }
}

// tap a bus to select it, tap a stop to add people
function hitTest(x, y) {
  const g = geo();
  let bus = -1;
  let stop = -1;
  for (let i = 0; i < BUSES; i++) {
    const p = point(buses[i].pos, g.R);
    if (Math.hypot(x - p.x, y - p.y) < size * 0.06) bus = i;
  }
  for (let k = 0; k < STOPS; k++) {
    const a = stops[k].angle;
    const p = point(a, g.R);
    // the tap area sits a little outside the road, so the waiting people count too
    const qx = p.x + Math.sin(a) * size * 0.07;
    const qy = p.y - Math.cos(a) * size * 0.07;
    if (Math.hypot(x - qx, y - qy) < size * 0.09) stop = k;
  }
  return { bus: bus, stop: bus >= 0 ? -1 : stop };
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const r = canvas.getBoundingClientRect();
  const hit = hitTest(e.clientX - r.left, e.clientY - r.top);
  if (hit.bus >= 0) {
    selected = hit.bus;
    say('Bus ' + (hit.bus + 1) + ' selected. Boost it or hold it.');
    updateUI();
    return;
  }
  if (hit.stop >= 0) {
    const s = stops[hit.stop];
    if (s.waiting >= MAX_WAIT) {
      say('This stop is packed already. Extra people walk away.');
    } else {
      s.waiting = Math.min(MAX_WAIT, s.waiting + 6);
      say('Added 6 people at this stop. The next bus will be stuck here for a bit.');
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const r = canvas.getBoundingClientRect();
  const hit = hitTest(e.clientX - r.left, e.clientY - r.top);
  canvas.style.cursor = (hit.bus >= 0 || hit.stop >= 0) ? 'pointer' : 'default';
});

$('boost-btn').onclick = () => {
  const b = buses[selected];
  b.boost = BOOST_TIME;
  say('Bus ' + (selected + 1) + ' is boosting! Watch the gap change.');
  updateUI();
};

$('hold-btn').onclick = () => {
  const b = buses[selected];
  if (b.stopped) {
    b.stopLeft += HOLD_TIME;
    b.holding = true;
    say('Holding bus ' + (selected + 1) + ' at the stop for ' + HOLD_TIME + ' more seconds.');
  } else {
    b.holdArmed = true;
    say('Bus ' + (selected + 1) + ' will hold for ' + HOLD_TIME + ' seconds at the next stop.');
  }
  updateUI();
};

$('crowd-btn').onclick = () => {
  const free = stops.filter((s) => s.waiting < MAX_WAIT);
  if (free.length === 0) {
    say('Every stop is packed already. Give it a second.');
    return;
  }
  const s = free[Math.floor(Math.random() * free.length)];
  s.waiting = Math.min(MAX_WAIT, s.waiting + 8);
  say('Dropped 8 people at one stop. Watch the next bus get stuck there.');
};

function resetAll() {
  makeWorld();
  say('Fresh start. Tap a stop to add people, or just watch.');
  resize();
  updateUI();
}
$('reset-all').onclick = resetAll;

// ---------- loop ----------
let last = 0;
let uiT = 0;

function frame(now) {
  if (!last) last = now;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05; // don't let the buses teleport after a tab switch
  tick(dt);
  draw(now / 1000);
  uiT += dt;
  if (uiT > 0.1) {
    uiT = 0;
    updateUI();
  }
  requestAnimationFrame(frame);
}

// ---------- start ----------
makeWorld();
resize();
window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
updateUI();
requestAnimationFrame(frame);
