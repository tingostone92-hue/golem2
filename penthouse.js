/* Golem Penthouse (2026-12-18). A second home style, picked in Settings > Home screen: a penthouse with a tiny
   roommate who lives there. Loaded after noir.js. It talks to the rest of Golem only through window.GolemHost
   (a small bridge at the end of app.js), so Space, widget mode, the rest screen, Sentry and the PIN are untouched.
   Sections:
     1 Data      outfits, rooms, spots, lines the roommate says
     2 Store     saves the room, roommate and chat to your Claude storage (this browser keeps a copy too)
     3 Brain     needs, mood, daily routine and deciding what to do next. No drawing or moving in here.
     4 Body      walking, poses and acting out a plan one step at a time
     5 Art       the penthouse, the city outside and the roommate
     6 Chat      talking to the roommate, commands it acts out, memory
     7 Shell     Settings switch, room view / Golem view, hooking into the home screen */
(function () {
  'use strict';
  if (window.__golemPenthouse) return; window.__golemPenthouse = true;
  const host = () => window.GolemHost || null;
  const WW = 1600, WH = 900, FT = 600, FB = 880, CEIL = 104, CH = 1.45; // CH: how big the roommate is drawn
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const rnd = (a, b) => a + Math.random() * (b - a), chance = p => Math.random() < p, pick = a => a[Math.floor(Math.random() * a.length)];
  const NOW = () => Date.now(), uid = () => Math.random().toString(36).slice(2, 9);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* =========================================================== 1 DATA */
  const OUTFITS = [
    { id: 'hoodie', name: 'Teal hoodie', cat: 'Everyday', top: '#2f8f8a', trim: '#1f615e', kind: 'hoodie' },
    { id: 'tee', name: 'White tee and gold chain', cat: 'Everyday', top: '#f1ede4', trim: '#cfc6b4', neck: 'chain' },
    { id: 'cozy', name: 'Cozy sweater and beanie', cat: 'Everyday', top: '#cdb89a', trim: '#a8916f', pat: 'knit', pc: '#b9a383', hat: 'beanie', hatc: '#b5523b' },
    { id: 'jersey', name: 'Lacrosse jersey', cat: 'Everyday', top: '#d4b072', trim: '#1b2a4a', num: '00', hat: 'headband', hatc: '#1b2a4a' },
    { id: 'pjs', name: 'Striped pajamas', cat: 'Pajamas', top: '#a9cbe8', trim: '#5f8fc0', pat: 'stripes', pc: '#6f9fd0', hat: 'nightcap', hatc: '#5f8fc0' },
    { id: 'moonpjs', name: 'Moon and stars pajamas', cat: 'Pajamas', top: '#26305e', trim: '#151b3a', pat: 'stars', pc: '#f3d28a', hat: 'sleepmask', hatc: '#e9a8c0' },
    { id: 'tux', name: 'Tux and top hat', cat: 'Fancy', top: '#17171c', trim: '#000', kind: 'tux', neck: 'bowtie', neckc: '#d4b072', hat: 'tophat', hatc: '#111' },
    { id: 'gala', name: 'Gold gala look', cat: 'Fancy', top: '#d9b25a', trim: '#a8822f', pat: 'sparkle', pc: '#fff3c4', hat: 'crown', hatc: '#f3d28a' },
    { id: 'banana', name: 'Banana suit', cat: 'Funny', top: '#f5d94a', trim: '#c9a92a', kind: 'banana', full: true },
    { id: 'dino', name: 'Dino onesie', cat: 'Funny', top: '#5fae5a', trim: '#3d7f3a', kind: 'dino', full: true },
    { id: 'floatie', name: 'Duck pool floatie', cat: 'Funny', top: '#7fc8e8', trim: '#4f98b8', kind: 'floatie', hat: 'glasses', hatc: '#111' },
    { id: 'holiday', name: 'Holiday sweater', cat: 'Seasonal', top: '#b8312f', trim: '#7d1f1e', pat: 'snow', pc: '#fff', hat: 'antlers', hatc: '#8a5a32', neck: 'scarf', neckc: '#2e7d4f' },
    { id: 'puffer', name: 'Puffer and earmuffs', cat: 'Seasonal', top: '#3a4f8f', trim: '#26366a', kind: 'puffer', hat: 'earmuffs', hatc: '#f0e2c8' },
    { id: 'summer', name: 'Summer shirt and shades', cat: 'Seasonal', top: '#f08a5d', trim: '#c9643b', pat: 'flowers', pc: '#fff2b0', hat: 'glasses', hatc: '#111' },
    { id: 'astro', name: 'Astronaut', cat: 'Costumes', top: '#e8e8ec', trim: '#aeb0ba', kind: 'astro', hat: 'helmet', full: true },
    { id: 'wizard', name: 'Wizard', cat: 'Costumes', top: '#4a2f8a', trim: '#2e1b5e', pat: 'stars', pc: '#f3d28a', hat: 'wizard', hatc: '#4a2f8a', full: true },
    { id: 'chef', name: 'Chef', cat: 'Costumes', top: '#fafafa', trim: '#d6d6d6', kind: 'apron', hat: 'chef', hatc: '#fff' },
    { id: 'pirate', name: 'Pirate', cat: 'Costumes', top: '#f1ede4', trim: '#b8312f', pat: 'hstripes', pc: '#b8312f', hat: 'pirate', hatc: '#1a1a1a', extra: 'eyepatch' },
    { id: 'hero', name: 'Superhero', cat: 'Costumes', top: '#c23a3a', trim: '#8a2121', neck: 'cape', neckc: '#1f3c8a', hat: 'heromask', hatc: '#1f3c8a', emblem: true }
  ];
  const OUT = Object.fromEntries(OUTFITS.map(o => [o.id, o]));
  const CATS = ['Everyday', 'Pajamas', 'Fancy', 'Funny', 'Seasonal', 'Costumes'];
  const isPJ = id => OUT[id] && OUT[id].cat === 'Pajamas';

  const ROOMS = [{ id: 'bedroom', x0: 0, x1: 360, name: 'bedroom' }, { id: 'closet', x0: 360, x1: 560, name: 'closet' }, { id: 'living', x0: 560, x1: 1200, name: 'living room' }, { id: 'kitchen', x0: 1200, x1: 1600, name: 'kitchen' }];
  const roomAt = x => (ROOMS.find(r => x >= r.x0 && x < r.x1) || ROOMS[2]);
  // places it walks to: x, y on the floor (y = how far toward you), and which way it faces there (1 right, -1 left, 0 at you)
  const SPOTS = {
    bed: { x: 182, y: 712, f: -1 }, bedside: { x: 318, y: 700, f: -1 }, bedroom: { x: 200, y: 770, f: 0 },
    closet: { x: 460, y: 652, f: 0 }, closetFront: { x: 460, y: 740, f: 0 },
    couchL: { x: 830, y: 668, f: 1 }, couchR: { x: 935, y: 668, f: 1 }, couch: { x: 880, y: 668, f: 0 },
    tv: { x: 1060, y: 700, f: 1 }, window: { x: 668, y: 652, f: 0 }, lamp: { x: 752, y: 690, f: -1 }, living: { x: 880, y: 735, f: 0 },
    table: { x: 880, y: 745, f: 0 }, counter: { x: 1330, y: 650, f: 0 }, cab0: { x: 1280, y: 650, f: 0 }, cab1: { x: 1390, y: 650, f: 0 },
    fridge: { x: 1455, y: 660, f: 1 }, bin: { x: 1236, y: 668, f: -1 }, kitchen: { x: 1380, y: 760, f: 0 }, kitchenLight: { x: 1335, y: 700, f: 0 },
    front: { x: 880, y: 842, f: 0 }, bedLamp: { x: 318, y: 690, f: -1 }
  };
  const ROOM_SPOT = { bedroom: 'bedroom', closet: 'closetFront', living: 'living', kitchen: 'kitchen' };

  const LINES = {
    bored: ['Bored. So bored.', 'I have counted every floor tile. Twice.', 'Entertain me, city.', 'What do people even DO all day?'],
    tv: ['Ooh, my show.', 'Just one episode. Okay, three.', 'Shh, this is the good part.', 'Who keeps cancelling the good shows?'],
    snack: ['Snack o\'clock.', 'A small snack. A medium snack. Fine, a big snack.', 'The fridge is calling my name.', 'Chef\'s kiss.'],
    mess: ['That was there before.', 'What crumbs? I see no crumbs.', 'Abstract art. Very expensive.', 'I\'ll get it later. Probably.'],
    clean: ['Look at me, being responsible.', 'Tidy, tidy, tidy.', 'Spotless. Write that down.', 'Who made this mess? Oh. Me.'],
    dance: ['Feel the beat!', 'Nobody look at me. Actually, look at me.', 'Five, six, seven, eight!', 'This floor was MADE for dancing.'],
    sing: ['La la laaa!', 'Doo be doo...', 'I should be famous.', 'Mmm-hmm, mmm-hmm.'],
    wake: ['Ugh. Morning already?', 'Good morning, world. Five more minutes?', 'I\'m up. Mostly.', '*yawn* Who turned the sun on?'],
    sleepy: ['So... sleepy...', 'Is it bedtime? It feels like bedtime.', '*yawwwn*'],
    night: ['Goodnight, city.', 'Lights out. Don\'t let the dust bunnies bite.', 'Time for my beauty sleep.'],
    outfit: ['Time for a new look.', 'This outfit is SO five minutes ago.', 'Fashion emergency!', 'Closet, don\'t fail me now.'],
    reveal: ['Ta-da!', 'Be honest. Iconic?', 'Fabulous. Obviously.', 'Rate it out of ten. It\'s a ten.'],
    window: ['What a view.', 'I can see my mail carrier from here. Probably.', 'Hello, tiny cars!', 'That cloud looks like a sandwich.'],
    explore: ['Hmm, what\'s over here?', 'Just checking on things.', 'Inspection time.', 'Something feels different. Is it me?'],
    attention: ['Hellooo? Anybody out there?', 'Psst. Hey. Hi. Hey.', 'You forgot about me, didn\'t you?', 'I can see you, you know.', 'Knock knock. Talk to me!'],
    back: ['Oh, look who\'s back!', 'Finally! Do you know how long I waited?', 'There you are. I kept the place nice. Mostly.', 'Welcome back, landlord.'],
    poke: ['Hey! That tickles.', 'Personal space, please.', 'Boop to you too.', 'Can I help you?', 'Hehe, stop it.'],
    pokeSleep: ['Zzz... five more minutes...', 'Mmph. Go away.', 'Not now, I\'m dreaming about snacks.'],
    interrupted: ['Hey! I was in the middle of something.', 'Rude. But fine.', 'Ugh, okay, okay.', 'Can it wait? ...No? Fine.'],
    pillow: ['Pillow fight! Against myself!', 'Catch! ...I caught it.', 'Whee!'],
    lamps: ['Mood lighting.', 'Let there be light.', 'Cozy mode: on.'],
    think: ['Hmm.', 'Deep thoughts.', 'What if snacks... had snacks?', 'I wonder what\'s for dinner.'],
    celebrate: ['Woo! Party!', 'Yes! Yes! YES!', 'Celebration time!'],
    hungry: ['My tummy is talking.', 'Feed me. Or I\'ll feed me.']
  };

  /* =========================================================== 2 STORE */
  const LS = 'golem.penthouse.v1';
  function freshState() {
    const t = NOW();
    return {
      v: 1, t, name: 'Moxie', x: 880, y: 735, face: 0, outfit: 'hoodie', pose: 'stand', poseAt: '',
      needs: { energy: 80, happiness: 70, boredom: 30, curiosity: 55, hunger: 30, social: 40 },
      world: {
        pillows: [{ id: 'p1', x: 806, y: 630, hx: 806, hy: 630, floor: false, rot: -0.15, c: '#c9a35c' }, { id: 'p2', x: 956, y: 630, hx: 956, hy: 630, floor: false, rot: 0.15, c: '#7a68b8' }],
        cab: [false, false], fridge: false, tv: false, ch: 0, lamps: { living: false, bed: false, kitchen: false }, mess: []
      },
      chat: [], facts: [], diary: [], lastSeen: t, lastUser: 0, lastAte: 0, act: 'hanging out', ui: 'room', denied: 0
    };
  }
  let ST = null, dirtyLS = false, dirtyDB = false, hadLocal = false, dbReady = false;
  function sanitize(s) {
    const d = freshState(); if (!s || typeof s !== 'object' || s.v !== 1) return d;
    const o = Object.assign(d, s); o.needs = Object.assign(freshState().needs, s.needs || {});
    for (const k in o.needs) o.needs[k] = clamp(+o.needs[k] || 0, 0, 100);
    o.world = Object.assign(freshState().world, s.world || {}); const w = o.world;
    if (!Array.isArray(w.pillows) || w.pillows.length !== 2) w.pillows = freshState().world.pillows;
    if (!Array.isArray(w.mess)) w.mess = []; w.mess = w.mess.filter(m => m && typeof m.x === 'number').slice(0, 14);
    if (!Array.isArray(w.cab) || w.cab.length !== 2) w.cab = [false, false];
    w.lamps = Object.assign({ living: false, bed: false, kitchen: false }, w.lamps || {});
    if (!OUT[o.outfit]) o.outfit = 'hoodie';
    o.x = clamp(+o.x || 880, 20, 1580); o.y = clamp(+o.y || 735, 640, 860);
    ['chat', 'facts', 'diary'].forEach(k => { if (!Array.isArray(o[k])) o[k] = []; });
    o.chat = o.chat.filter(m => m && typeof m.text === 'string').slice(-60); o.facts = o.facts.filter(f => typeof f === 'string').slice(-25); o.diary = o.diary.filter(d => d && d.text).slice(-15);
    o.name = String(o.name || 'Moxie').slice(0, 24) || 'Moxie';
    return o;
  }
  function lsLoad() { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } }
  function snapshot() { ST.t = NOW(); ST.x = Math.round(B.x); ST.y = Math.round(B.y); ST.face = B.face; ST.pose = B.restPose(); ST.poseAt = B.poseAt || ''; return ST; }
  function lsSave() { try { localStorage.setItem(LS, JSON.stringify(snapshot())); } catch (e) {} dirtyLS = false; }
  function mark() { dirtyLS = true; dirtyDB = true; }
  async function dbSave() {
    const h = host(), col = h && h.col && h.col(); if (!col || !dirtyDB || !dbReady) return; dirtyDB = false;
    try { await col.doc('penthouse').set({ v: JSON.stringify(snapshot()), t: NOW() }); } catch (e) { dirtyDB = true; }
  }
  async function dbLoad() { // Golem's storage connects a few seconds after the page opens, so keep checking for a while
    for (let i = 0; i < 40; i++) {
      const h = host(), col = h && h.col && h.col();
      if (col) {
        try {
          const d = await col.doc('penthouse').get();
          if (d.exists) { const v = sanitize(JSON.parse(d.data().v)); if (!hadLocal || v.t > ST.t + 2000) { const gap = (NOW() - v.t) / 1000; ST = v; B.load(); catchUp(gap); lsSave(); } }
          else dirtyDB = true;
        } catch (e) {}
        dbReady = true; return;
      }
      await new Promise(r => setTimeout(r, 1500));
    }
  }

  /* =========================================================== 3 BRAIN (decides; never draws or moves) */
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const dayKey = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  function schedule(d) { // bedtime and wake-up change a little every day
    const r1 = (hash('bed' + dayKey(d)) % 1000) / 1000, r2 = (hash('wake' + dayKey(d)) % 1000) / 1000, wkend = d.getDay() === 0 || d.getDay() === 6;
    return { bed: 22 + r1 * 1.5, wake: 6.75 + r2 * 1.4 + (wkend ? 1 : 0) };
  }
  function hourOf(d) { return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }
  function period(d = new Date()) {
    const h = hourOf(d), s = schedule(d);
    if (h >= s.bed || h < s.wake) return 'night';
    if (h < 11.5) return 'morning'; if (h < 17) return 'afternoon'; return 'evening';
  }
  function sun(d = new Date()) { // Seattle sunrise/sunset, close enough for lighting (hours, local clock)
    const start = new Date(d.getFullYear(), 0, 0), doy = (d - start) / 864e5;
    const jan = new Date(d.getFullYear(), 0, 1).getTimezoneOffset(), jul = new Date(d.getFullYear(), 6, 1).getTimezoneOffset();
    const dst = d.getTimezoneOffset() < Math.max(jan, jul) ? 1 : 0, len = 12.25 + 3.9 * Math.sin(2 * Math.PI * (doy - 80) / 365), noon = 12.2 + dst;
    return { rise: noon - len / 2, set: noon + len / 2 };
  }
  function lightNow(d = new Date()) {
    const h = hourOf(d), s = sun(d), day = h >= s.rise && h <= s.set, f = clamp((h - s.rise) / (s.set - s.rise), 0, 1);
    const near = Math.min(Math.abs(h - s.rise), Math.abs(h - s.set)) * 60, twi = Math.max(0, 1 - near / 55);
    return { light: day ? Math.min(1, Math.sin(Math.PI * f) * 1.7 + 0.08) : twi * 0.18, twi, morning: h < 12 };
  }

  const Brain = {
    recent: [], mood: 'chill', moodUntil: 0, tempMood: '', forcedAwakeUntil: 0, nextAttention: 0,
    tick(dt) { // needs drift; what it is doing right now changes how fast
      this.ctxT = (this.ctxT || 0) - dt; if (this.ctxT <= 0) { this.ctxT = 20; this.ctx0 = period(); }
      const n = ST.needs, p = B.pose, act = B.activity;
      const awake = p !== 'sleep';
      n.energy += dt * (p === 'sleep' ? (this.ctx0 === 'night' ? 0.004 : 0.03) : p === 'sit' ? 0.002 : p === 'dance' ? -0.006 : -0.0016);
      n.hunger += dt * (p === 'sleep' ? 0.0008 : 0.004);
      n.boredom += dt * (awake ? (act === 'tv' ? -0.28 : act === 'play' || p === 'dance' ? -0.35 : act === 'explore' || act === 'window' ? -0.12 : 0.045) : -0.02);
      n.curiosity += dt * (act === 'explore' || act === 'rummage' || act === 'window' ? -0.25 : 0.03);
      n.social += dt * (awake ? 0.006 : 0.001);
      if (p === 'eat') n.hunger -= dt * 1.4;
      const target = 78 - n.boredom * 0.3 - Math.max(0, n.hunger - 40) * 0.5 - Math.max(0, 50 - n.energy) * 0.4 - Math.max(0, n.social - 50) * 0.35 + (p === 'dance' ? 12 : 0) + (ST.world.mess.length > 4 ? -6 : 0);
      n.happiness += (target - n.happiness) * Math.min(1, dt * 0.01);
      for (const k in n) n[k] = clamp(n[k], 0, 100);
      if (NOW() > this.moodUntil) this.tempMood = '';
      this.mood = this.calcMood();
    },
    calcMood() {
      if (this.tempMood) return this.tempMood;
      const n = ST.needs; if (B.pose === 'sleep') return 'asleep';
      if (n.energy < 20) return 'sleepy'; if (n.hunger > 75) return 'hungry'; if (n.boredom > 70) return 'bored';
      if (n.social > 78) return 'lonely'; if (n.happiness > 76) return 'happy'; if (n.happiness < 35) return 'grumpy';
      if (n.curiosity > 72) return 'curious'; return 'chill';
    },
    feel(m, sec) { this.tempMood = m; this.moodUntil = NOW() + sec * 1000; this.mood = m; },
    ctx() {
      const d = new Date(), w = ST.world;
      return { n: ST.needs, per: period(d), h: hourOf(d), w, mess: w.mess.length + w.pillows.filter(p => p.floor).length + w.cab.filter(Boolean).length + (w.fridge ? 1 : 0), idle: (NOW() - Math.max(ST.lastUser, Shell.openedAt)) / 1000, L: lightNow(d) };
    },
    // utility scores: higher = more likely. Each has a plan builder below.
    scores(c) {
      const n = c.n, night = c.per === 'night' && NOW() > this.forcedAwakeUntil, pj = isPJ(ST.outfit), lampsOn = ST.world.lamps.living || ST.world.lamps.kitchen;
      return {
        sleep: night ? 120 : n.energy < 10 ? 80 : 0,
        nap: !night && n.energy < 32 ? (40 - n.energy) * 1.6 : 0,
        tv: 16 + n.boredom * 0.3 + (c.per === 'evening' ? 14 : 0) + (n.energy < 50 ? 8 : 0),
        snack: n.hunger * 0.95 - 22 + (c.per === 'morning' && NOW() - ST.lastAte > 8 * 3600e3 ? 40 : 0),
        explore: 6 + n.curiosity * 0.45,
        window: 8 + n.curiosity * 0.18 + c.L.twi * 30,
        pillow: n.boredom * 0.42 + (n.happiness > 60 ? 8 : 0) - (n.energy < 30 ? 20 : 0),
        dance: (n.happiness > 62 ? (n.happiness - 55) * 0.6 : 0) + (c.per === 'evening' ? 6 : 0) - (n.energy < 30 ? 20 : 0),
        outfit: (c.per === 'morning' && pj ? 95 : 0) + (NOW() - (ST.outfitAt || 0) < 75 * 60e3 ? -100 : (c.per === 'evening' && !pj ? 14 : 0) + 4 + n.boredom * 0.07),
        clean: c.mess ? 6 + c.mess * 5 + (n.happiness > 60 ? 6 : 0) : 0,
        rummage: n.curiosity * 0.32 + n.boredom * 0.12 - 6,
        attention: Math.max(0, n.social * 0.6 - 18) + (c.idle > 480 && NOW() > this.nextAttention ? 28 : 0),
        sing: n.happiness > 55 ? 7 : 2,
        lamps: (c.L.light < 0.35 && !lampsOn ? 70 : 0) + (c.L.light > 0.6 && lampsOn ? 45 : 0),
        idle: 14, think: 6
      };
    },
    choose() {
      const c = this.ctx(), sc = this.scores(c), list = [];
      for (const k in sc) {
        let v = Math.max(0, sc[k]); if (!v) continue;
        const i = this.recent.indexOf(k); if (i === 0) v *= 0.12; else if (i > 0) v *= 0.4;
        v *= 0.7 + Math.random() * 0.6; list.push([k, v]);
      }
      list.sort((a, b) => b[1] - a[1]); const top = list.slice(0, 3), tot = top.reduce((a, b) => a + b[1] * b[1], 0);
      let r = Math.random() * tot, name = top[0] ? top[0][0] : 'idle';
      for (const [k, v] of top) { r -= v * v; if (r <= 0) { name = k; break; } }
      if (sc.sleep >= 100) name = 'sleep';
      this.recent.unshift(name); this.recent.length = Math.min(this.recent.length, 4);
      return { name, steps: Plans[name] ? Plans[name](c) : Plans.idle(c) };
    }
  };

  /* plan builders: each returns a list of steps for the Body. Step kinds:
     go (walk to a spot or [x,y]), pose (hold a pose), do (change the room), say (speech bubble), wait, face, hide/show (closet) */
  const S = (spot) => ({ k: 'go', to: spot });
  const P = (pose, dur, o = {}) => Object.assign({ k: 'pose', pose, dur }, o);
  const DO = (fn) => ({ k: 'do', fn });
  const SAY = (text, chat) => ({ k: 'say', text, chat: !!chat });
  const A = (a) => ({ k: 'act', a });
  const W = () => ST.world;
  function addMess(type, x, y) { const w = W(); if (w.mess.length >= 12) return; w.mess.push({ id: uid(), type, x: Math.round(clamp(x, 20, 1580)), y: Math.round(clamp(y, 680, 860)), rot: rnd(-0.6, 0.6) }); mark(); }
  function diary(text) { ST.diary.push({ t: NOW(), text }); ST.diary = ST.diary.slice(-15); mark(); }
  function outfitPlan(id, reason) {
    const o = OUT[id] || OUT.hoodie;
    return [A('outfit'), S('closet'), { k: 'face', f: 0 }, DO(() => { Art.closetOpen = 1; }), { k: 'wait', dur: 450 }, { k: 'hide' },
      SAY(pick(['Hmm...', 'No...', 'Not that one...', 'Ooh!'])), { k: 'wait', dur: 1300 },
      DO(() => { ST.outfit = o.id; ST.outfitAt = NOW(); mark(); diary('changed into the ' + o.name.toLowerCase() + (reason ? ' (' + reason + ')' : '')); if (chance(0.22)) addMess('sock', rnd(400, 520), rnd(700, 780)); }),
      { k: 'wait', dur: 900 }, { k: 'show' }, DO(() => { Art.closetOpen = 0; }), S('closetFront'), P('pose', 1600, { f: 0 }), SAY(pick(LINES.reveal))];
  }
  function randomOutfit(cat) {
    const pool = OUTFITS.filter(o => (!cat || o.cat === cat) && o.id !== ST.outfit && (cat || o.cat !== 'Pajamas'));
    return (pool.length ? pick(pool) : OUT.hoodie).id;
  }
  function lampSteps(on) {
    const L = W().lamps, st = [];
    const rooms = on ? ['living', 'kitchen'] : ['living', 'kitchen', 'bed'];
    for (const r of rooms) if (L[r] !== on) st.push(S(r === 'living' ? 'lamp' : r === 'kitchen' ? 'kitchenLight' : 'bedLamp'), P('reach', 500), DO(() => { W().lamps[r] = on; mark(); }));
    return st;
  }
  function cleanSteps(roomId) {
    const w = W(), st = [], inRoom = x => !roomId || roomAt(x).id === roomId; let n = 0;
    w.pillows.filter(p => p.floor && inRoom(p.x)).forEach(p => {
      if (n++ > 5) return;
      st.push({ k: 'go', to: [p.x - 30, p.y + 6] }, P('pickup', 550), DO(() => { p.held = true; B.carry = { kind: 'pillow', c: p.c, ref: p }; }),
        { k: 'go', to: [p.hx, 668] }, P('reach', 450, { f: 0 }), DO(() => { p.held = false; p.floor = false; p.x = p.hx; p.y = p.hy; p.rot = p.id === 'p1' ? -0.15 : 0.15; B.carry = null; mark(); }));
    });
    w.mess.filter(m => inRoom(m.x)).slice(0, 6).forEach(m => {
      st.push({ k: 'go', to: [m.x - 26, m.y + 4] }, P('pickup', 550), DO(() => { const i = w.mess.indexOf(m); if (i >= 0) w.mess.splice(i, 1); B.carry = { kind: m.type }; mark(); }),
        S('bin'), P('reach', 400), DO(() => { B.carry = null; Art.binBump = 1; }));
    });
    if (!roomId || roomId === 'kitchen') {
      w.cab.forEach((o, i) => { if (o) st.push(S('cab' + i), P('reach', 450), DO(() => { w.cab[i] = false; mark(); })); });
      if (w.fridge) st.push(S('fridge'), P('reach', 400), DO(() => { w.fridge = false; mark(); }));
    }
    return st;
  }
  const Plans = {
    sleep(c) {
      const st = [A('bedtime')]; if (chance(0.6)) st.push(SAY(pick(LINES.sleepy)));
      if (W().tv) st.push(S('tv'), P('reach', 400), DO(() => { W().tv = false; mark(); }));
      if (!isPJ(ST.outfit)) st.push(...outfitPlan(chance(0.5) ? 'pjs' : 'moonpjs', 'bedtime'));
      st.push(...lampSteps(false), S('bed'), SAY(pick(LINES.night)), DO(() => diary('went to bed')), P('sleep', Infinity, { at: 'bed', act: 'sleep' }));
      return st;
    },
    nap() { return [A('nap'), SAY(pick(LINES.sleepy)), S('couch'), P('sleep', rnd(50, 120) * 1000, { at: 'couch', act: 'nap' }), P('stretch', 1400), SAY('That was a power nap.')]; },
    tv() {
      const seat = chance(0.5) ? 'couchL' : 'couchR', st = [A('tv'), S('tv'), P('reach', 500, { f: 1 }), DO(() => { W().tv = true; W().ch = Math.floor(rnd(0, 4)); mark(); })];
      st.push(S(seat), P('sit', rnd(25, 70) * 1000, { at: 'couch', f: 1, act: 'tv', say: LINES.tv }));
      if (chance(0.35)) st.push(P('laugh', 1800, { at: 'couch', f: 1 }));
      if (chance(0.45)) st.push(S('tv'), P('reach', 400), DO(() => { W().tv = false; mark(); })); else st.push(DO(() => diary('left the TV on')));
      return st;
    },
    snack(c) {
      const atCouch = chance(0.5), st = [A('snack'), SAY(pick(c.n.hunger > 75 ? LINES.hungry : LINES.snack)), S('fridge'), DO(() => { W().fridge = true; mark(); }), P('reach', 1200, { f: 1 }), DO(() => { B.carry = { kind: pick(['chips', 'can', 'sandwich']) }; })];
      if (chance(0.72)) st.push(DO(() => { W().fridge = false; mark(); })); else st.push(DO(() => diary('left the fridge open')));
      st.push(S(atCouch ? 'couchR' : 'counter'), P(atCouch ? 'eatsit' : 'eat', rnd(6, 12) * 1000, { at: atCouch ? 'couch' : '', f: atCouch ? 1 : 0, act: 'eat' }));
      st.push(DO(() => {
        const k = B.carry ? B.carry.kind : 'chips'; B.carry = null; ST.lastAte = NOW(); ST.needs.hunger = Math.max(0, ST.needs.hunger - 55); ST.needs.happiness += 8;
        if (chance(0.65)) { addMess(k === 'sandwich' ? 'crumbs' : k, B.x + rnd(-40, 40), atCouch ? rnd(700, 760) : rnd(690, 740)); if (chance(0.5)) { B.say(pick(LINES.mess)); Brain.feel('smug', 8); } diary('had a snack and left a ' + (k === 'sandwich' ? 'pile of crumbs' : k === 'can' ? 'soda can' : 'chip bag') + ' lying around'); }
        else diary('had a snack');
      }));
      return st;
    },
    explore() {
      const spots = ['window', 'bedroom', 'kitchen', 'table', 'closetFront', 'living', 'bedside'], st = [A('explore')], n = 2 + Math.floor(rnd(0, 2));
      if (chance(0.5)) st.push(SAY(pick(LINES.explore)));
      for (let i = 0; i < n; i++) { st.push(S(pick(spots)), P(pick(['look', 'think', 'look']), rnd(1500, 3500))); }
      if (chance(0.3)) st.push(P('lookyou', 1600, { f: 0 }));
      return st;
    },
    window(c) { return [A('window'), S('window'), P('look', rnd(4000, 9000), { f: 0, back: true, say: LINES.window, act: 'window' }), ...(c.L.twi > 0.3 ? [SAY('Ooh, look at that sky.')] : [])]; },
    pillow() {
      const w = W(), p = w.pillows.find(q => !q.floor) || w.pillows[0];
      const st = [A('play'), { k: 'go', to: [p.floor ? p.x - 30 : p.hx, p.floor ? p.y + 6 : 668] }, P('pickup', 500), DO(() => { p.held = true; B.carry = { kind: 'pillow', c: p.c, ref: p }; }), SAY(pick(LINES.pillow)), S('living'), P('toss', rnd(4000, 7000), { act: 'play' })];
      st.push(DO(() => {
        B.carry = null; p.held = false;
        if (chance(0.6)) { p.floor = true; p.x = Math.round(clamp(B.x + rnd(-170, 170), 600, 1160)); p.y = Math.round(rnd(720, 850)); p.rot = rnd(-1, 1); diary('threw a pillow on the floor'); if (chance(0.4)) { B.say(pick(LINES.mess)); Brain.feel('smug', 6); } }
        else { p.floor = false; p.x = p.hx; p.y = p.hy; }
        mark();
      }));
      return st;
    },
    dance() { return [A('dance'), S(pick(['living', 'table', 'front'])), SAY(pick(LINES.dance)), P('dance', rnd(6, 13) * 1000, { f: 0, act: 'dance' }), ...(chance(0.3) ? [P('celebrate', 1500), SAY(pick(LINES.celebrate))] : [])]; },
    outfit(c) {
      let id;
      if (c.per === 'morning' && isPJ(ST.outfit)) id = randomOutfit('Everyday');
      else if (c.per === 'evening' && chance(0.4)) id = chance(0.5) ? 'cozy' : randomOutfit('Seasonal');
      else id = randomOutfit(chance(0.45) ? pick(['Funny', 'Costumes', 'Fancy']) : null);
      return [SAY(pick(LINES.outfit)), ...outfitPlan(id)];
    },
    clean() { const st = cleanSteps(); return st.length ? [A('clean'), SAY(pick(LINES.clean)), ...st, P('celebrate', 1100), SAY('Spotless. Write that down.')] : Plans.idle(); },
    rummage() {
      const i = chance(0.5) ? 0 : 1, st = [A('rummage'), S('cab' + i), DO(() => { W().cab[i] = true; mark(); }), P('reach', rnd(1800, 3000)), P('think', 1200)];
      if (chance(0.5)) st.push(DO(() => { W().cab[i] = false; mark(); })); else st.push(DO(() => diary('left a kitchen cabinet open')));
      if (chance(0.3)) st.push(DO(() => { addMess('mug', B.x + rnd(-30, 30), rnd(690, 730)); }));
      return st;
    },
    attention(c) {
      Brain.nextAttention = NOW() + 15 * 60e3; ST.needs.social = Math.max(0, ST.needs.social - 15);
      const st = [A('attention'), S('front'), P('wave', 1800, { f: 0 }), SAY(pick(LINES.attention), true), P('stare', 3500, { f: 0 })];
      if (c.idle > 600 && chance(0.6)) st.push(P('knock', 1500, { f: 0 }));
      return st;
    },
    sing() { return [A('sing'), S(pick(['living', 'kitchen', 'bedroom', 'window'])), P('sing', rnd(4000, 8000), { f: 0, say: LINES.sing })]; },
    lamps(c) { const on = c.L.light < 0.35, st = lampSteps(on); return st.length ? [A('lamps'), ...st, ...(on ? [SAY(pick(LINES.lamps))] : [])] : Plans.idle(); },
    idle() { return [A('idle'), P(chance(0.3) ? 'lookyou' : 'stand', rnd(2000, 5000), { f: chance(0.3) ? 0 : undefined })]; },
    think() { return [A('think'), P('think', rnd(2500, 4500), { say: LINES.think })]; },
    wake() { return [A('wake'), P('stretch', 1800), SAY(pick(LINES.wake)), DO(() => diary('woke up'))]; }
  };

  // chat or click commands -> steps. Returns null if the command is not known.
  function planCommand(a) {
    const t = a.type, w = W();
    switch (t) {
      case 'go': { const r = String(a.where || '').toLowerCase(); const sp = SPOTS[r] ? r : ROOM_SPOT[r] || (/living/.test(r) ? 'living' : /bed/.test(r) ? 'bedroom' : /kitchen/.test(r) ? 'kitchen' : /closet/.test(r) ? 'closetFront' : null); return sp ? [A('walking'), S(sp), P('look', 1500, { f: 0 })] : null; }
      case 'walk_to': return [A('walking'), { k: 'go', to: [clamp(+a.x, 20, 1580), clamp(+a.y, 650, 850)] }, P('lookyou', 1200, { f: 0 })];
      case 'sit_couch': return [A('sitting'), S(chance(0.5) ? 'couchL' : 'couchR'), P('sit', rnd(30, 60) * 1000, { at: 'couch', f: 1, act: 'sit' })];
      case 'watch_tv': return Plans.tv();
      case 'tv_off': return [A('tv'), S('tv'), P('reach', 400), DO(() => { w.tv = false; mark(); })];
      case 'sleep': return Plans.sleep(Brain.ctx());
      case 'nap': return Plans.nap();
      case 'wake_up': Brain.forcedAwakeUntil = NOW() + 15 * 60e3; return Plans.wake();
      case 'outfit': {
        let id = a.outfit && OUT[a.outfit] ? a.outfit : null;
        if (!id && a.category) { const c = CATS.find(x => x.toLowerCase() === String(a.category).toLowerCase()); id = randomOutfit(c || null); }
        return outfitPlan(id || randomOutfit(null), 'you asked');
      }
      case 'clean': { const st = cleanSteps(a.room && ROOMS.some(r => r.id === a.room) ? a.room : null); return st.length ? [A('clean'), ...st, P('celebrate', 1000)] : [P('shrug', 1500)]; }
      case 'come_here': return [A('coming over'), S('front'), P('wave', 1400, { f: 0 }), P('stare', 2500, { f: 0 })];
      case 'dance': return Plans.dance(); case 'sing': return Plans.sing(); case 'snack': return Plans.snack(Brain.ctx());
      case 'look_window': return Plans.window(Brain.ctx()); case 'play_pillow': return Plans.pillow();
      case 'closet': return [A('closet'), S('closet'), DO(() => { Art.closetOpen = 1; }), P('look', 2200, { f: 0, back: true }), DO(() => { Art.closetOpen = 0; })];
      case 'lamps': { const st = lampSteps(a.on !== false); return st.length ? [A('lamps'), ...st] : [P('shrug', 1200)]; }
      case 'wave': return [P('wave', 1800, { f: 0 })]; case 'laugh': return [P('laugh', 2200, { f: 0 })];
      case 'think': return [P('think', 2500)]; case 'stretch': return [P('stretch', 1800)];
      case 'celebrate': return [P('celebrate', 2000, { f: 0 })]; case 'annoyed': return [P('annoyed', 2200, { f: 0 })];
      case 'stop': return [P('stand', 4000, { f: 0 })];
      case 'snack_fridge': return Plans.snack(Brain.ctx());
      default: return null;
    }
  }

  // what happened while nobody was looking (page closed or another tab)
  function catchUp(sec) {
    if (!(sec > 45)) return;
    sec = Math.min(sec, 48 * 3600); const n = ST.needs, d = new Date(), per = period(d);
    n.hunger = clamp(n.hunger + sec * 0.004, 0, 100); n.social = clamp(n.social + sec * 0.006, 0, 100); n.curiosity = clamp(n.curiosity + sec * 0.01, 0, 100);
    if (sec > 20 * 60) {
      const events = Math.min(3, Math.floor(sec / 1500)), w = ST.world;
      for (let i = 0; i < events; i++) {
        const e = pick(['snack', 'snack', 'tv', 'pillow', 'outfit', 'tidy', 'cab']);
        if (e === 'snack') { addMess(pick(['chips', 'can', 'crumbs']), rnd(760, 1180), rnd(700, 840)); diary('had a snack while you were away'); n.hunger = Math.max(10, n.hunger - 40); ST.lastAte = NOW() - rnd(0, sec * 500); }
        if (e === 'tv' && per !== 'night') { w.tv = true; diary('watched TV while you were away'); }
        if (e === 'pillow') { const p = pick(w.pillows); p.floor = true; p.x = Math.round(rnd(640, 1140)); p.y = Math.round(rnd(720, 840)); p.rot = rnd(-1, 1); diary('threw a pillow around'); }
        if (e === 'outfit' && per !== 'night') { ST.outfit = randomOutfit(null); diary('changed into the ' + OUT[ST.outfit].name.toLowerCase()); }
        if (e === 'tidy' && w.mess.length) { w.mess.splice(0, 1); diary('tidied up a bit'); }
        if (e === 'cab') { w.cab[Math.floor(rnd(0, 2))] = true; diary('went looking in the cabinets'); }
      }
      n.boredom = rnd(20, 60);
    }
    if (per === 'night') { // it would have gone to bed by now
      if (!isPJ(ST.outfit)) ST.outfit = chance(0.5) ? 'pjs' : 'moonpjs';
      ST.world.tv = false; ST.world.lamps = { living: false, bed: false, kitchen: false };
      B.place(SPOTS.bed.x, SPOTS.bed.y, -1, 'sleep', 'bed'); n.energy = clamp(n.energy + sec * 0.05, 0, 100);
    } else {
      if (B.pose === 'sleep' && B.poseAt === 'bed') { // it woke up while you were gone
        n.energy = 100; ST.lastAte = ST.lastAte || 0;
        if (sec > 3 * 3600) diary('woke up and started the day');
        B.place(rnd(120, 300), rnd(740, 800), 0, 'stand', '');
        if (sec > 2 * 3600 && isPJ(ST.outfit) && chance(0.6)) ST.outfit = randomOutfit('Everyday');
      } else if (sec > 20 * 60) {
        n.energy = clamp(n.energy + sec * 0.004, 30, 100);
        const sp = pick(['living', 'kitchen', 'bedroom', 'window', 'table']); B.place(SPOTS[sp].x + rnd(-40, 40), SPOTS[sp].y, 0, 'stand', '');
      }
    }
    if (sec > 2 * 3600) Shell.greetOnShow = true;
    mark();
  }

  /* =========================================================== 4 BODY (moves and animates; asks the Brain when idle) */
  const SPEED = 92;
  const B = {
    x: 880, y: 735, face: 0, pose: 'stand', poseAt: '', t: 0, phase: 0, alpha: 1, hidden: false, carry: null, activity: 'idle', act: 'hanging out',
    queue: [], cur: null, path: [], bubble: null, blinkT: 2, blink: 0, gaze: [0, 0], idleWait: 1.5, shake: 0, standUp: 0, sayPool: null, sayNext: 0,
    load() { this.x = ST.x; this.y = ST.y; this.face = ST.face || 0; this.pose = ST.pose === 'sleep' || ST.pose === 'sit' ? ST.pose : 'stand'; this.poseAt = ST.poseAt || ''; this.queue = []; this.cur = null; this.alpha = 1; this.hidden = false; this.carry = null; Art.closetOpen = 0;
      if (this.pose === 'sleep') { this.cur = { k: 'pose', pose: 'sleep', dur: Infinity, at: this.poseAt, act: this.poseAt === 'bed' ? 'sleep' : 'nap', started: true, left: Infinity }; this.activity = this.cur.act; }
      else if (this.pose === 'sit') { this.cur = { k: 'pose', pose: 'sit', dur: rnd(8, 25) * 1000, at: 'couch', f: 1, act: ST.world.tv ? 'tv' : 'sit', started: true, left: rnd(8, 25) }; this.activity = this.cur.act; } },
    place(x, y, f, pose, at) { this.x = x; this.y = y; this.face = f; this.pose = pose; this.poseAt = at || ''; this.queue = []; this.cur = null; this.path = []; this.alpha = 1; this.hidden = false; this.carry = null; if (pose === 'sleep') { this.cur = { k: 'pose', pose: 'sleep', dur: Infinity, at, act: at === 'bed' ? 'sleep' : 'nap', started: true, left: Infinity }; this.activity = this.cur.act; } },
    restPose() { return this.pose === 'sleep' || this.pose === 'sit' || this.pose === 'eatsit' ? (this.pose === 'eatsit' ? 'sit' : this.pose) : 'stand'; },
    say(text, chat) { if (!text) return; this.bubble = { text: String(text).slice(0, 140), until: NOW() + clamp(1800 + text.length * 70, 2500, 7000) }; if (chat) Chat.push('rm', text); },
    run(steps, opts = {}) { // replace what it is doing with a new plan
      if (opts.interrupt) this.interrupt(); this.queue.push(...steps);
    },
    interrupt() {
      if (this.cur && this.cur.k === 'pose' && (this.pose === 'sit' || this.pose === 'sleep' || this.pose === 'eatsit')) this.standUp = 0.35;
      if (this.hidden) { this.hidden = false; this.alpha = 1; Art.closetOpen = 0; }
      if (this.carry && this.carry.ref) { const p = this.carry.ref; p.held = false; p.floor = true; p.x = Math.round(clamp(this.x + 20, 600, 1160)); p.y = Math.round(clamp(this.y + 10, 700, 850)); mark(); }
      if (this.carry && /chips|can|sandwich/.test(this.carry.kind)) { addMess(this.carry.kind === 'sandwich' ? 'crumbs' : this.carry.kind, this.x + 20, this.y + 10); }
      this.carry = null; this.queue = []; this.cur = null; this.path = []; if (this.pose !== 'stand') this.pose = 'stand'; this.poseAt = '';
    },
    busyWith() { return this.activity; },
    target(to) { if (Array.isArray(to)) return { x: to[0], y: to[1], f: undefined }; const s = SPOTS[to] || SPOTS.living; return s; },
    planPath(tx, ty) { // walk mostly along the middle of the floor so it doesn't cut through furniture
      const pts = [], band = clamp((this.y + ty) / 2, 700, 790);
      if (Math.abs(tx - this.x) > 160 && (this.y < 695 || ty < 695)) { if (Math.abs(this.y - band) > 12) pts.push([this.x + Math.sign(tx - this.x) * 40, band]); pts.push([tx - Math.sign(tx - this.x) * 40, band]); }
      pts.push([tx, ty]); return pts;
    },
    update(dt) {
      this.t += dt; this.blinkT -= dt; if (this.blinkT < 0) { this.blink = 0.14; this.blinkT = rnd(2, 5.5); } if (this.blink > 0) this.blink -= dt;
      if (this.standUp > 0) { this.standUp -= dt; return; }
      if (this.bubble && NOW() > this.bubble.until) this.bubble = null;
      if (!this.cur) {
        if (this.queue.length) this.start(this.queue.shift());
        else { this.pose = this.pose === 'sleep' ? 'sleep' : 'stand'; this.idleWait -= dt; if (this.idleWait <= 0) { const p = Brain.choose(); this.act = p.name; this.run(p.steps); this.idleWait = rnd(0.6, 2.2); } return; }
      }
      const s = this.cur; if (!s) return;
      if (s.k === 'go') {
        const pt = this.path[0]; if (!pt) { this.finish(); return; }
        const dx = pt[0] - this.x, dy = pt[1] - this.y, d = Math.hypot(dx, dy), sp = SPEED * Art.depth(this.y) * dt;
        this.pose = this.carry ? 'carrywalk' : 'walk'; if (Math.abs(dx) > 2) this.face = Math.sign(dx); this.phase += dt * 9;
        if (d <= sp) { this.x = pt[0]; this.y = pt[1]; this.path.shift(); if (!this.path.length) { this.finish(); } }
        else { this.x += dx / d * sp; this.y += dy / d * sp; }
      } else if (s.k === 'pose') {
        s.left -= dt * 1000;
        if (s.say && NOW() > this.sayNext && chance(dt * 0.12)) { this.say(pick(s.say)); this.sayNext = NOW() + 9000; }
        if (s.pose === 'stand' && chance(dt * 0.25)) { this.face = chance(0.4) ? 0 : this.face; }
        if (s.pose === 'sleep' && s.dur === Infinity && s.at === 'bed') { // wake up in the morning, or after a forced wake
          if (period() !== 'night' && ST.needs.energy > 60) { this.finish(); this.pose = 'stand'; this.run(Plans.wake()); return; }
        }
        if (s.left <= 0) this.finish();
      } else if (s.k === 'wait') { s.left -= dt * 1000; if (s.left <= 0) this.finish(); }
      else if (s.k === 'hide' || s.k === 'show') { s.left -= dt * 1000; const k = clamp(1 - s.left / 500, 0, 1); this.alpha = s.k === 'hide' ? 1 - k : k; if (s.left <= 0) { this.hidden = s.k === 'hide'; this.finish(); } }
    },
    start(s) {
      this.cur = s; s.left = s.dur === Infinity ? Infinity : (s.dur || 0);
      switch (s.k) {
        case 'go': { const t = this.target(s.to); this.path = this.planPath(t.x, t.y); this.goFace = t.f; if (this.pose === 'sit' || this.pose === 'sleep' || this.pose === 'eatsit') { this.standUp = 0.35; } this.poseAt = ''; break; }
        case 'pose': this.pose = s.pose; this.poseAt = s.at || ''; if (s.f !== undefined) this.face = s.f; if (s.act) this.activity = s.act; if (s.pose === 'sit' || s.pose === 'eatsit') { this.face = s.f !== undefined ? s.f : 1; } mark(); break;
        case 'do': try { s.fn(); } catch (e) {} this.finish(); break;
        case 'say': this.say(s.text, s.chat); this.finish(); break;
        case 'act': this.activity = s.a; this.act = s.a; this.finish(); break;
        case 'face': this.face = s.f; this.finish(); break;
        case 'hide': s.left = 500; this.y = SPOTS.closet.y; break;
        case 'show': s.left = 500; this.hidden = false; break;
        case 'wait': s.left = s.dur; break;
      }
    },
    finish() {
      const s = this.cur; if (s && s.k === 'go' && this.goFace !== undefined) this.face = this.goFace;
      if (s && s.k === 'pose' && s.act) this.activity = 'idle';
      this.cur = null; if (this.pose === 'walk' || this.pose === 'carrywalk') this.pose = 'stand';
    },
    hit(px, py) { const s = Art.depth(this.y) * CH, h = 125 * s; return !this.hidden && px > this.x - 40 * s && px < this.x + 40 * s && py > this.y - h - (this.pose === 'sit' ? -10 : 0) && py < this.y + 6; }
  };
  // things in the room you can click on: each is a box in world units and the command it gives
  const HOTSPOTS = [
    { id: 'tv', box: [1080, 500, 1190, 610], cmd: () => ({ type: ST.world.tv ? 'tv_off' : 'watch_tv' }), say: ['TV time? Don\'t mind if I do.', 'Okay, okay, TV off.'] },
    { id: 'couch', box: [760, 575, 1000, 675], cmd: () => ({ type: 'sit_couch' }) },
    { id: 'fridge', box: [1470, 250, 1585, 600], cmd: () => ({ type: 'snack' }) },
    { id: 'closet', box: [405, 375, 515, 600], cmd: () => ({ type: 'outfit' }) },
    { id: 'bed', box: [30, 520, 290, 700], cmd: () => ({ type: period() === 'night' ? 'sleep' : 'nap' }) },
    { id: 'window', box: [600, 150, 740, 560], cmd: () => ({ type: 'look_window' }) },
    { id: 'lamp', box: [700, 420, 780, 700], cmd: () => ({ type: 'lamps', on: !ST.world.lamps.living }) },
    { id: 'cab0', box: [1230, 255, 1335, 385], cmd: () => ({ type: 'snack' }) },
    { id: 'cab1', box: [1340, 255, 1445, 385], cmd: () => ({ type: 'snack' }) }
  ];

  /* =========================================================== 5 ART */
  const Art = {
    closetOpen: 0, closetK: 0, binBump: 0, depth: y => 0.78 + (clamp(y, FT, FB) - FT) / (FB - FT) * 0.52,
    bg: null, bgKey: '', city: null, cityKey: '',
    // ---- the city outside, drawn in screen space behind the whole penthouse (shows through the windows and around it)
    drawCity(c, W, H, hz, sc, L) {
      let seed = 7171; const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      const light = L.light, twi = L.twi, mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), rgb = a => `rgb(${a[0]},${a[1]},${a[2]})`;
      let top = mix([5, 6, 12], [80, 122, 168], light), bot = mix([16, 16, 24], [188, 204, 214], light);
      top = mix(top, [44, 44, 78], twi * 0.6); bot = mix(bot, [222, 142, 82], twi * 0.75);
      const sg = c.createLinearGradient(0, 0, 0, hz); sg.addColorStop(0, rgb(top)); sg.addColorStop(1, rgb(bot)); c.fillStyle = sg; c.fillRect(0, 0, W, hz + 2);
      const sv = Math.max(0, 1 - light * 3 - twi);
      for (let i = 0; i < 320; i++) { const x = R() * W, y = R() * hz * 0.92, b = R(); c.globalAlpha = sv * (0.2 + b * 0.6); c.fillStyle = '#fff'; const z = b > 0.93 ? 1.8 : 1; c.fillRect(x, y, z, z); }
      c.globalAlpha = 1;
      if (twi > 0) { const sx = L.morning ? W * 0.3 : W * 0.7, sy = hz - 60 * sc + (1 - twi) * 40 * sc, g = c.createRadialGradient(sx, sy, 0, sx, sy, 320 * sc);
        g.addColorStop(0, `rgba(255,236,190,${twi})`); g.addColorStop(0.12, `rgba(255,200,120,${0.7 * twi})`); g.addColorStop(1, 'rgba(255,170,90,0)'); c.fillStyle = g; c.fillRect(0, 0, W, hz); c.fillStyle = `rgba(255,246,225,${twi})`; c.beginPath(); c.arc(sx, sy, 20 * sc, 0, 7); c.fill(); }
      else if (light > 0.2) { const sx = W * 0.62, sy = hz * 0.25, g = c.createRadialGradient(sx, sy, 0, sx, sy, 200 * sc); g.addColorStop(0, `rgba(255,252,235,${0.5 * light})`); g.addColorStop(1, 'rgba(255,250,230,0)'); c.fillStyle = g; c.fillRect(0, 0, W, hz); }
      if (light < 0.25) { const mx = W * 0.78, my = hz * 0.28; c.fillStyle = 'rgba(245,240,225,.9)'; c.beginPath(); c.arc(mx, my, 13 * sc, 0, 7); c.fill(); c.fillStyle = rgb(top); c.beginPath(); c.arc(mx + 6 * sc, my - 3 * sc, 12 * sc, 0, 7); c.fill(); }
      // clouds by day
      if (light > 0.2) for (let i = 0; i < 7; i++) { const x = R() * W, y = hz * (0.15 + R() * 0.55), w = (90 + R() * 160) * sc; c.globalAlpha = 0.18 * light; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y, w, w * 0.18, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(x + w * 0.3, y - w * 0.08, w * 0.5, w * 0.16, 0, 0, 7); c.fill(); }
      c.globalAlpha = 1;
      c.fillStyle = rgb(mix(mix([20, 22, 32], [118, 134, 152], light), [120, 80, 70], twi * 0.4));
      c.beginPath(); c.moveTo(0, hz); for (let x = 0; x <= W; x += 16) c.lineTo(x, hz - (26 + 38 * Math.abs(Math.sin(x * 0.0035 / sc)) + 16 * Math.sin(x * 0.012 / sc)) * sc); c.lineTo(W, hz); c.fill();
      c.fillStyle = `rgba(240,240,250,${0.25 + 0.4 * light})`; // snowy peak
      c.beginPath(); const px = W * 0.66, ph = 120 * sc; c.moveTo(px - 140 * sc, hz); c.lineTo(px, hz - ph); c.lineTo(px + 150 * sc, hz); c.fill();
      const wg = c.createLinearGradient(0, hz, 0, H); wg.addColorStop(0, rgb(mix(mix([10, 14, 26], [72, 104, 134], light), [150, 100, 80], twi * 0.5))); wg.addColorStop(1, rgb(mix([4, 6, 10], [30, 50, 70], light))); c.fillStyle = wg; c.fillRect(0, hz, W, H - hz);
      for (let row = 0; row < 8; row++) {
        const d = row / 7, base = hz + 8 * sc + Math.pow(d, 1.5) * (H - hz) * 0.95, s2 = (0.35 + d * 1.5) * sc; let x = -40 + R() * 30;
        while (x < W + 40) {
          const w = (14 + R() * 34) * s2, h = (10 + R() * 70) * s2 * (row < 2 ? 0.6 : 1);
          c.fillStyle = rgb(mix(mix([9, 9, 13], [72, 78, 90], light * 0.9), [70, 46, 38], twi * 0.3).map(v => v * (0.55 + d * 0.45))); c.fillRect(x, base - h, w, h + 80 * s2);
          const lit = Math.max(0.05, 1 - light * 1.3), st = Math.max(3, 4 * s2);
          for (let wy = base - h + st; wy < base + 40 * s2; wy += st) for (let wx = x + st * 0.6; wx < x + w - st * 0.6; wx += st) if (R() < 0.36 * lit) { c.globalAlpha = 0.45 + R() * 0.55; c.fillStyle = R() < 0.75 ? '#f2cf88' : '#fff1d0'; const z = Math.max(1, s2 * 1.2); c.fillRect(wx, wy, z, z * 1.2); }
          c.globalAlpha = 1; x += w + R() * 8 * s2;
        }
      }
      { const nx = W * 0.2, nb = hz + 70 * sc, nh = 190 * sc, col = rgb(mix([14, 14, 16], [74, 78, 88], light)); // the Needle
        c.fillStyle = col; c.beginPath(); c.moveTo(nx - 12 * sc, nb); c.lineTo(nx - 2 * sc, nb - nh * 0.75); c.lineTo(nx + 2 * sc, nb - nh * 0.75); c.lineTo(nx + 12 * sc, nb); c.fill();
        c.beginPath(); c.ellipse(nx, nb - nh * 0.78, 22 * sc, 5 * sc, 0, 0, 7); c.fill(); c.fillRect(nx - 1.6 * sc, nb - nh, 3.2 * sc, nh * 0.22);
        if (light < 0.5) { c.fillStyle = 'rgba(255,214,150,.9)'; c.fillRect(nx - 20 * sc, nb - nh * 0.78 - 1, 40 * sc, 2); c.fillStyle = '#ff5a4a'; c.fillRect(nx - 1.5, nb - nh - 3, 3, 3); } }
    },
    // ---- static parts of the penthouse, drawn once a minute into a buffer (world units)
    drawRoom(c, L) {
      const day = L.light, rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
      const lg = (x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
      const rr = (x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
      // roof slab and the shell of the apartment
      rect(-20, CEIL - 36, WW + 40, 36, '#0c0b0a'); rect(-20, CEIL - 4, WW + 40, 4, '#d4b072');
      // back walls, with window holes so the city shows through
      const holes = [[596, 140, 188, 452], [790, 140, 188, 452], [984, 140, 188, 452], [112, 190, 156, 220]];
      const wall = (x0, x1, col) => { c.save(); c.beginPath(); c.rect(x0, CEIL, x1 - x0, FT - CEIL); holes.forEach(h => { if (h[0] >= x0 && h[0] < x1) c.rect(h[0] + h[2], h[1], -h[2], h[3]); }); c.fillStyle = col; c.fill('evenodd'); c.restore(); };
      wall(0, 360, lg(0, CEIL, 0, FT, [[0, '#7f8f84'], [1, '#5d6b62']])); // bedroom: sage
      wall(360, 560, lg(0, CEIL, 0, FT, [[0, '#2a2420'], [1, '#1b1714']])); // closet front: dark walnut
      wall(560, 1200, lg(0, CEIL, 0, FT, [[0, '#e4dacb'], [1, '#c9bca9']])); // living: warm cream
      wall(1200, 1600, lg(0, CEIL, 0, FT, [[0, '#d8d4cc'], [1, '#bdb8ae']])); // kitchen
      // ceiling strip with little lights
      rect(0, CEIL, WW, 16, '#1a1714'); for (let x = 60; x < WW; x += 150) { c.fillStyle = 'rgba(255,230,180,.85)'; c.beginPath(); c.ellipse(x, CEIL + 9, 9, 3, 0, 0, 7); c.fill(); }
      // window frames + glass tint
      holes.forEach(([x, y, w, h], i) => {
        c.fillStyle = 'rgba(160,190,220,.08)'; c.fillRect(x, y, w, h);
        c.strokeStyle = '#d4b072'; c.lineWidth = i < 3 ? 5 : 4; c.strokeRect(x, y, w, h); c.strokeStyle = 'rgba(20,16,12,.9)'; c.lineWidth = 2; c.strokeRect(x - 4, y - 4, w + 8, h + 8);
        c.globalAlpha = 0.07; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x + w * 0.15, y); c.lineTo(x + w * 0.4, y); c.lineTo(x + w * 0.1, y + h); c.lineTo(x - w * 0.15 + 1, y + h); c.closePath(); c.fill(); c.globalAlpha = 1;
        if (i < 3) { c.fillStyle = '#d4b072'; c.fillRect(x, y + h * 0.62, w, 3); }
        if (i === 3) { c.fillStyle = '#d4b072'; c.fillRect(x + w / 2 - 1.5, y, 3, h); }
      });
      // curtains on the living-room windows
      [[578, 1], [1176, -1]].forEach(([x, s]) => { c.fillStyle = lg(x, 0, x + 26 * s, 0, [[0, '#6b2e3a'], [1, '#8f4252']]); c.beginPath(); c.moveTo(x, CEIL + 16); c.lineTo(x + 28 * s, CEIL + 16); c.quadraticCurveTo(x + 18 * s, 380, x + 30 * s, FT); c.lineTo(x, FT); c.fill(); });
      // floors
      const floorG = (x0, x1, a, b) => { c.fillStyle = lg(0, FT, 0, FB, [[0, a], [1, b]]); c.fillRect(x0, FT, x1 - x0, FB - FT + 30); };
      floorG(0, 360, '#6e4f35', '#4a3423'); floorG(360, 560, '#4d3a2c', '#3a2b20'); floorG(560, 1200, '#7a573a', '#523a26'); floorG(1200, 1600, '#d9d6cf', '#a9a59c');
      c.save(); c.beginPath(); c.rect(0, FT, 1200, FB - FT + 30); c.clip(); c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1; // wood planks in perspective
      for (let i = -30; i < 60; i++) { const xb = i * 40; c.beginPath(); c.moveTo(600 + (xb - 600) * 0.72, FT); c.lineTo(xb, FB + 30); c.stroke(); }
      for (let y = FT + 18, k = 1; y < FB + 30; y += 18 + k * 3, k++) { c.globalAlpha = 0.12; c.beginPath(); c.moveTo(0, y); c.lineTo(1200, y); c.stroke(); } c.restore(); c.globalAlpha = 1;
      c.save(); c.beginPath(); c.rect(1200, FT, 400, FB - FT + 30); c.clip(); c.strokeStyle = 'rgba(90,85,78,.35)'; // kitchen tiles
      for (let i = -10; i < 20; i++) { const xb = 1200 + i * 60; c.beginPath(); c.moveTo(1400 + (xb - 1400) * 0.7, FT); c.lineTo(xb, FB + 30); c.stroke(); }
      for (let y = FT + 22, k = 1; y < FB + 30; y += 22 + k * 5, k++) { c.beginPath(); c.moveTo(1200, y); c.lineTo(1600, y); c.stroke(); } c.restore();
      rect(0, FT - 8, WW, 8, '#2a2019'); rect(0, FT - 9, WW, 1.5, 'rgba(212,176,114,.5)'); // skirting
      // partition walls with doorways (thin slices so you can see they are rooms)
      [[360, 330], [560, 330], [1200, 330]].forEach(([x, top]) => { rect(x - 7, CEIL, 14, top - CEIL, '#2b2520'); rect(x - 7, top - 4, 14, 4, '#d4b072'); c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.moveTo(x - 7, top); c.lineTo(x - 18, FT); c.lineTo(x + 18, FT); c.lineTo(x + 7, top); c.fill(); });
      // rugs
      c.fillStyle = 'rgba(30,40,70,.85)'; c.beginPath(); c.moveTo(720, 690); c.lineTo(1040, 690); c.lineTo(1100, 860); c.lineTo(660, 860); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(212,176,114,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(735, 700); c.lineTo(1025, 700); c.lineTo(1078, 850); c.lineTo(682, 850); c.closePath(); c.stroke();
      c.fillStyle = 'rgba(190,170,140,.55)'; c.beginPath(); c.ellipse(190, 790, 150, 42, 0, 0, 7); c.fill();
      // ---- bedroom
      rect(70, 225, 70, 90, '#c9b58f'); rect(74, 229, 62, 82, '#26415e'); c.fillStyle = '#d4b072'; c.beginPath(); c.arc(105, 265, 14, 0, 7); c.fill(); // little painting
      c.fillStyle = lg(0, 470, 0, 620, [[0, '#24365a'], [1, '#18243d']]); rr(26, 478, 34, 182, 10); c.fill(); // headboard
      c.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 500; y < 640; y += 26) for (let x = 34; x < 58; x += 12) { c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); }
      rect(50, 642, 250, 22, '#3a2a1e'); rect(56, 664, 10, 30, '#2a1e15'); rect(282, 664, 10, 30, '#2a1e15'); // frame + legs
      c.fillStyle = '#f2ede4'; rr(56, 610, 244, 36, 8); c.fill(); // mattress
      c.fillStyle = '#fbf8f2'; rr(64, 596, 64, 24, 10); c.fill(); // pillow
      // nightstand
      rect(296, 600, 52, 66, '#3a2a1e'); rect(300, 620, 44, 2, '#d4b072'); rect(300, 642, 44, 2, '#d4b072');
      rect(318, 560, 6, 40, '#d4b072'); c.fillStyle = '#efe3c8'; c.beginPath(); c.moveTo(304, 562); c.lineTo(338, 562); c.lineTo(332, 532); c.lineTo(310, 532); c.closePath(); c.fill();
      // ---- closet front (doors drawn later because they open)
      rect(392, 360, 136, 248, '#120f0d'); c.strokeStyle = '#d4b072'; c.lineWidth = 2.5; c.strokeRect(392, 360, 136, 248);
      c.fillStyle = '#d4b072'; c.font = '600 15px Cinzel, Georgia, serif'; c.textAlign = 'center'; c.fillText('CLOSET', 460, 346); c.textAlign = 'left';
      rect(420, 180, 80, 120, '#0e0c0a'); c.strokeStyle = '#d4b072'; c.lineWidth = 2; c.strokeRect(420, 180, 80, 120); c.fillStyle = lg(420, 180, 500, 300, [[0, 'rgba(200,215,230,.35)'], [1, 'rgba(120,130,150,.15)']]); c.fillRect(423, 183, 74, 114); // mirror
      // ---- living room
      // floor lamp
      rect(731, 450, 4, 238, '#c9a35c'); c.fillStyle = '#c9a35c'; c.beginPath(); c.ellipse(733, 688, 18, 5, 0, 0, 7); c.fill();
      c.fillStyle = lg(0, 410, 0, 455, [[0, '#f4e7cc'], [1, '#d9c39a']]); c.beginPath(); c.moveTo(708, 455); c.lineTo(758, 455); c.lineTo(748, 412); c.lineTo(718, 412); c.closePath(); c.fill();
      // couch (navy velvet)
      c.fillStyle = lg(0, 560, 0, 640, [[0, '#2b3d6b'], [1, '#1c2a4d']]); rr(768, 560, 224, 82, 22); c.fill(); // back
      c.fillStyle = lg(0, 620, 0, 676, [[0, '#334a80'], [1, '#22335c']]); rr(760, 622, 240, 46, 14); c.fill(); // seat
      c.fillStyle = 'rgba(255,255,255,.07)'; rr(780, 626, 100, 10, 5); c.fill(); rr(884, 626, 100, 10, 5); c.fill();
      c.fillStyle = '#26396a'; rr(750, 596, 34, 80, 14); c.fill(); rr(976, 596, 34, 80, 14); c.fill(); // arms
      rect(772, 668, 8, 12, '#c9a35c'); rect(980, 668, 8, 12, '#c9a35c');
      // TV console + TV
      rect(1066, 606, 120, 46, '#2a1f17'); rect(1066, 606, 120, 3, '#d4b072'); rect(1072, 652, 6, 18, '#1a130e'); rect(1174, 652, 6, 18, '#1a130e');
      rect(1124, 586, 6, 20, '#111'); c.fillStyle = '#0a0a0c'; rr(1076, 502, 110, 86, 5); c.fill();
      // plant
      c.fillStyle = '#c9a35c'; c.beginPath(); c.moveTo(1150, 640); c.lineTo(1190, 640); c.lineTo(1184, 690); c.lineTo(1156, 690); c.closePath(); c.fill();
      for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.28, l = 60 + (i % 3) * 18; c.strokeStyle = i % 2 ? '#2f6b3f' : '#3e8a51'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(1170, 640); c.quadraticCurveTo(1170 + Math.cos(a) * l * 0.4, 640 + Math.sin(a) * l * 0.7, 1170 + Math.cos(a) * l, 640 + Math.sin(a) * l); c.stroke(); }
      c.lineCap = 'butt';
      // gold wall art over the couch is the windows; a little shelf by the TV
      rect(1196, 330, 4, 270, '#2b2520');
      // ---- kitchen
      c.fillStyle = lg(0, 380, 0, 520, [[0, '#eeebe5'], [1, '#e2ded6']]); c.fillRect(1208, 384, 384, 134); // backsplash
      c.strokeStyle = 'rgba(150,145,135,.35)'; c.lineWidth = 1; for (let y = 392; y < 518; y += 14) { c.beginPath(); c.moveTo(1208, y); c.lineTo(1236, y); c.moveTo(1440, y); c.lineTo(1468, y); c.stroke(); }
            rect(1208, 250, 22, 134, '#1f2a3a'); // end panel
      c.fillStyle = lg(0, 512, 0, 532, [[0, '#f5f3ef'], [1, '#d8d4cc']]); c.fillRect(1206, 512, 260, 16); // marble counter top
      c.strokeStyle = 'rgba(140,140,150,.35)'; c.beginPath(); c.moveTo(1220, 518); c.quadraticCurveTo(1300, 522, 1360, 516); c.stroke();
      c.fillStyle = lg(0, 528, 0, 604, [[0, '#24324a'], [1, '#1a2538']]); c.fillRect(1210, 528, 254, 74); // lower cabinets
      for (let x = 1210; x < 1460; x += 64) { c.strokeStyle = 'rgba(0,0,0,.4)'; c.strokeRect(x + 3, 532, 58, 66); rect(x + 28, 546, 8, 2.5, '#d4b072'); }
      // sink + tap
      rect(1300, 510, 70, 4, '#8b8f96'); c.strokeStyle = '#c9a35c'; c.lineWidth = 4; c.beginPath(); c.moveTo(1335, 512); c.lineTo(1335, 480); c.quadraticCurveTo(1335, 470, 1348, 472); c.stroke();
      // fruit bowl and coffee machine
      c.fillStyle = '#e9e4da'; c.beginPath(); c.ellipse(1250, 506, 22, 8, 0, 0, Math.PI); c.fill(); [['#e24a3a', 1242], ['#f2b632', 1254], ['#7bb04a', 1262]].forEach(([col, x]) => { c.fillStyle = col; c.beginPath(); c.arc(x, 500, 7, 0, 7); c.fill(); });
      c.fillStyle = '#1c1c20'; rr(1410, 470, 34, 42, 4); c.fill(); rect(1418, 494, 18, 3, '#d4b072');
      // trash bin
      c.fillStyle = '#8b8f96'; rr(1212, 616, 34, 46, 5); c.fill(); rect(1210, 612, 38, 6, '#6c7077');
      // fridge body (door drawn later)
      c.fillStyle = lg(1470, 0, 1586, 0, [[0, '#c8ccd2'], [1, '#9aa0a8']]); rr(1470, 250, 116, 352, 6); c.fill();
      // pendant lights cords
      [1290, 1390].forEach(x => { rect(x - 1, CEIL + 16, 2, 300, '#2a2a2a'); });
      // a slab under everything so it reads as the top floor of a tower
      rect(-20, FB + 2, WW + 40, 30, '#0d0c0b'); rect(-20, FB + 2, WW + 40, 2, '#d4b072');
    },
    // ---- props that change (doors, TV, pillows, lamps) and props the roommate can be in front of or behind
    drawDynamic(c, L, tm) {
      const w = ST.world, rr = (x, y, ww, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + h, r); c.arcTo(x + ww, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath(); };
      // closet doors swing open; inside: rails of clothes
      this.closetK += ((this.closetOpen ? 1 : 0) - this.closetK) * 0.12;
      const k = this.closetK;
      if (k > 0.02) {
        c.fillStyle = '#0b0908'; c.fillRect(394, 362, 132, 244); c.fillStyle = '#c9a35c'; c.fillRect(398, 392, 124, 3);
        OUTFITS.slice(0, 12).forEach((o, i) => { const x = 402 + i * 10, sw = Math.sin(tm * 6 + i) * (B.hidden ? 3 : 0.5); c.fillStyle = o.top; c.beginPath(); c.moveTo(x + sw, 396); c.lineTo(x + 9 + sw, 396); c.lineTo(x + 11 + sw * 1.4, 470); c.lineTo(x - 2 + sw * 1.4, 470); c.fill(); });
        c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(394, 470, 132, 136);
        [['#7a4a2a', 410], ['#e8e4da', 440], ['#c23a3a', 470], ['#1a1a1a', 500]].forEach(([col, x]) => { c.fillStyle = col; rr(x - 9, 588, 18, 10, 4); c.fill(); }); // shoes
      }
      const dw = 66 * (1 - k * 0.85);
      c.fillStyle = '#2b211a'; c.fillRect(394, 362, dw, 244); c.fillRect(526 - dw, 362, dw, 244);
      c.strokeStyle = 'rgba(212,176,114,.75)'; c.lineWidth = 1.5; c.strokeRect(398, 368, dw - 8, 232); c.strokeRect(530 - dw, 368, dw - 8, 232);
      c.fillStyle = '#d4b072'; c.fillRect(394 + dw - 8, 470, 3, 26); c.fillRect(526 - dw + 5, 470, 3, 26);
      // TV screen
      if (w.tv) {
        const ch = w.ch % 4, sx = 1082, sy = 508, sw = 98, sh = 74;
        const cols = [['#2a6fd1', '#62c3f2'], ['#d14a6f', '#f2b462'], ['#2ab07a', '#d7f262'], ['#7a3ad1', '#f262d0']][ch];
        const g = c.createLinearGradient(sx, sy, sx + sw, sy + sh); g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]); c.fillStyle = g; c.fillRect(sx, sy, sw, sh);
        c.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 3; i++) { const bx = sx + ((tm * (20 + i * 13) + i * 40) % sw); c.beginPath(); c.arc(bx, sy + 20 + i * 18 + Math.sin(tm * 3 + i) * 6, 6 + i * 2, 0, 7); c.fill(); }
        c.globalAlpha = 0.12 + 0.06 * Math.sin(tm * 14); c.fillStyle = '#fff'; c.fillRect(sx, sy, sw, sh); c.globalAlpha = 1;
      } else { c.fillStyle = 'rgba(255,255,255,.05)'; c.beginPath(); c.moveTo(1090, 508); c.lineTo(1120, 508); c.lineTo(1098, 580); c.lineTo(1082, 580); c.fill(); }
      // fridge door
      if (w.fridge) {
        c.fillStyle = '#f4f8ff'; c.fillRect(1476, 256, 104, 340); c.fillStyle = 'rgba(200,225,255,.6)'; c.fillRect(1476, 256, 104, 340);
        [330, 420, 510].forEach(y => { c.fillStyle = '#cfd6de'; c.fillRect(1478, y, 100, 3); });
        [['#e24a3a', 1490, 316, 14, 14], ['#f2b632', 1520, 312, 18, 18], ['#ffffff', 1550, 300, 16, 30], ['#5bb04a', 1495, 400, 20, 20], ['#c48a52', 1530, 404, 30, 16], ['#7a4ad1', 1500, 490, 16, 20], ['#f28aa2', 1540, 488, 22, 22]].forEach(([col, x, y, ww, h]) => { c.fillStyle = col; rr(x, y, ww, h, 3); c.fill(); });
        c.fillStyle = 'rgba(255,255,240,.18)'; c.beginPath(); c.moveTo(1476, 596); c.lineTo(1580, 596); c.lineTo(1500, 700); c.lineTo(1400, 700); c.fill();
        c.fillStyle = '#b8bec6'; c.beginPath(); c.moveTo(1470, 250); c.lineTo(1426, 268); c.lineTo(1426, 590); c.lineTo(1470, 602); c.closePath(); c.fill(); c.fillStyle = '#d4b072'; c.fillRect(1432, 380, 3, 60);
      } else { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(1470, 388, 116, 2); c.fillStyle = '#d4b072'; c.fillRect(1478, 300, 3, 60); c.fillRect(1478, 410, 3, 90); }
      // upper cabinets with doors that open
      [[1232, 0], [1338, 1]].forEach(([x, i]) => {
        c.fillStyle = '#1f2a3a'; c.fillRect(x, 252, 104, 132);
        if (w.cab[i]) {
          c.fillStyle = '#efe9df'; c.fillRect(x + 4, 256, 96, 124); c.fillStyle = '#d8d0c3'; c.fillRect(x + 4, 316, 96, 3);
          [['#c9a35c', x + 14, 292, 14, 22], ['#f2ede4', x + 34, 296, 18, 18], ['#2f8f8a', x + 58, 288, 12, 26], ['#b8312f', x + 76, 294, 14, 20], ['#e4b04a', x + 16, 346, 26, 30], ['#8f4252', x + 52, 352, 20, 24]].forEach(([col, xx, y, ww, h]) => { c.fillStyle = col; rr(xx, y, ww, h, 3); c.fill(); });
          c.fillStyle = '#26344a'; c.beginPath(); c.moveTo(x, 252); c.lineTo(x - 30, 262); c.lineTo(x - 30, 376); c.lineTo(x, 384); c.closePath(); c.fill();
        } else { c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.5; c.strokeRect(x + 4, 256, 96, 124); c.fillStyle = '#d4b072'; c.fillRect(x + 50, 360, 3, 16); }
      });
      // lamp shades glow when on
      if (w.lamps.living) { c.fillStyle = '#fff3d6'; c.beginPath(); c.moveTo(708, 455); c.lineTo(758, 455); c.lineTo(748, 412); c.lineTo(718, 412); c.closePath(); c.fill(); }
      if (w.lamps.bed) { c.fillStyle = '#fff3d6'; c.beginPath(); c.moveTo(304, 562); c.lineTo(338, 562); c.lineTo(332, 532); c.lineTo(310, 532); c.closePath(); c.fill(); }
      [1290, 1390].forEach(x => { c.fillStyle = w.lamps.kitchen ? '#fff0c8' : '#c9a35c'; c.beginPath(); c.moveTo(x - 22, CEIL + 338); c.lineTo(x + 22, CEIL + 338); c.lineTo(x + 9, CEIL + 314); c.lineTo(x - 9, CEIL + 314); c.closePath(); c.fill(); });
      // pillows sitting on the couch
      w.pillows.forEach(p => { if (!p.floor && !p.held) this.pillow(c, p.x, p.y, p.rot, p.c); });
    },
    pillow(c, x, y, rot, col, s = 1) { c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.fillStyle = col; c.beginPath(); c.moveTo(-26, -22); c.quadraticCurveTo(0, -16, 26, -22); c.quadraticCurveTo(20, 0, 26, 22); c.quadraticCurveTo(0, 16, -26, 22); c.quadraticCurveTo(-20, 0, -26, -22); c.fill(); c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(-6, -6, 12, 6, -0.3, 0, 7); c.fill(); c.restore(); },
    mess(c, m) {
      c.save(); c.translate(m.x, m.y); c.rotate(m.rot || 0); const s = this.depth(m.y); c.scale(s, s);
      if (m.type === 'chips') { c.fillStyle = '#e24a3a'; c.beginPath(); c.moveTo(-14, -6); c.lineTo(14, -9); c.lineTo(16, 8); c.lineTo(-16, 8); c.closePath(); c.fill(); c.fillStyle = '#f2d64b'; c.fillRect(-6, -3, 12, 6); for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(20 + i * 6, 6 - (i % 2) * 3, 3.5, 2.2, i, 0, 7); c.fill(); } }
      else if (m.type === 'can') { c.fillStyle = '#2a7fd1'; c.beginPath(); c.ellipse(0, 0, 14, 6, 0, 0, 7); c.fill(); c.fillRect(-14, -6, 28, 6); c.fillStyle = '#cfd6de'; c.beginPath(); c.ellipse(14, -3, 3, 6, 0, 0, 7); c.fill(); }
      else if (m.type === 'crumbs') { c.fillStyle = '#c48a52'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(Math.sin(i * 7.3) * 18, Math.cos(i * 4.1) * 6, 1.8 + (i % 3), 0, 7); c.fill(); } }
      else if (m.type === 'sock') { c.fillStyle = '#e94f8a'; c.beginPath(); c.moveTo(-12, -6); c.lineTo(2, -6); c.lineTo(4, 2); c.lineTo(14, 2); c.quadraticCurveTo(18, 8, 12, 9); c.lineTo(-8, 9); c.closePath(); c.fill(); c.fillStyle = '#fff'; c.fillRect(-12, -6, 6, 15); }
      else if (m.type === 'mug') { c.fillStyle = '#f2ede4'; c.fillRect(-9, -14, 18, 16); c.strokeStyle = '#f2ede4'; c.lineWidth = 3; c.beginPath(); c.arc(11, -6, 5, -1.4, 1.4); c.stroke(); c.fillStyle = '#7a4a2a'; c.beginPath(); c.ellipse(10, 4, 12, 3, 0, 0, 7); c.fill(); }
      c.restore();
    },
    // the coffee table and bar stools sit in front of the roommate or behind it, depending on where it stands
    props(c) {
      return [
        { y: 800, draw: () => { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(885, 806, 82, 10, 0, 0, 7); c.fill(); c.fillStyle = '#c9a35c'; c.fillRect(818, 770, 5, 34); c.fillRect(947, 770, 5, 34); c.fillStyle = 'rgba(200,220,235,.45)'; c.fillRect(810, 764, 150, 10); c.strokeStyle = '#d4b072'; c.lineWidth = 2; c.strokeRect(810, 764, 150, 10); c.fillStyle = '#2f6b3f'; c.beginPath(); c.arc(900, 756, 9, 0, 7); c.fill(); c.fillStyle = '#e9e4da'; c.fillRect(840, 758, 26, 6); } },
        ...[1286, 1386].map(x => ({ y: 668, draw: () => { c.fillStyle = '#c9a35c'; c.fillRect(x - 2, 618, 4, 50); c.fillRect(x - 16, 664, 32, 3); c.fillStyle = '#1b2a4a'; c.beginPath(); c.ellipse(x, 616, 20, 7, 0, 0, 7); c.fill(); } }))
      ];
    },
    // ---- the roommate. Origin at its feet. Original character: a small round plum-coloured creature with gold-tipped antennae.
    roommate(c, b, tm) {
      if (b.hidden && b.alpha <= 0.01) return;
      const o = OUT[ST.outfit] || OUT.hoodie, s = this.depth(b.y) * CH, pose = b.pose, f = b.face, mood = Brain.mood;
      const FUR = '#8b5fc7', FUR2 = '#6a43a6', FUR3 = '#b18ce6';
      let bob = 0, rot = 0, sx = 1, sy = 1, lift = 0, armL = 0.3, armR = 0.3, legL = 0, legR = 0, eyes = 'open', mouth = 'smile', brows = 0, look = [f * 0.6, 0];
      const t = b.t;
      switch (pose) {
        case 'walk': case 'carrywalk': bob = Math.abs(Math.sin(b.phase)) * 3.2; legL = Math.sin(b.phase) * 7; legR = -legL; armL = 0.3 + Math.sin(b.phase) * 0.5; armR = 0.3 - Math.sin(b.phase) * 0.5; rot = Math.sin(b.phase) * 0.04; break;
        case 'stand': case 'look': case 'lookyou': case 'reach': case 'pose': case 'shrug': bob = Math.sin(t * 2.2) * 1.1; sy = 1 + Math.sin(t * 2.2) * 0.012; break;
        case 'sit': case 'eatsit': lift = -30; sy = 0.95; break;
        case 'dance': bob = Math.abs(Math.sin(t * 7)) * 9; rot = Math.sin(t * 3.5) * 0.18; sy = 1 + Math.sin(t * 14) * 0.05; sx = 1 - Math.sin(t * 14) * 0.04; armL = 2.4 + Math.sin(t * 7) * 0.6; armR = 2.4 - Math.sin(t * 7) * 0.6; legL = Math.sin(t * 7) * 6; legR = -legL; eyes = 'happy'; mouth = 'open'; break;
        case 'celebrate': bob = Math.abs(Math.sin(t * 6)) * 22; armL = armR = 2.7; eyes = 'happy'; mouth = 'open'; break;
        case 'stretch': sy = 1.09; armL = armR = 2.95; eyes = 'closed'; mouth = 'o'; break;
        case 'think': armR = 2.0; eyes = 'open'; look = [f * 0.4, -1]; mouth = 'flat'; break;
        case 'laugh': rot = Math.sin(t * 22) * 0.05; bob = Math.abs(Math.sin(t * 11)) * 3; eyes = 'happy'; mouth = 'open'; armL = armR = 0.9; break;
        case 'annoyed': armL = armR = 1.35; brows = 1; mouth = 'frown'; legR = Math.abs(Math.sin(t * 8)) * -3; break;
        case 'wave': armR = 2.6 + Math.sin(t * 11) * 0.45; mouth = 'open'; eyes = 'happy'; break;
        case 'knock': armR = 1.6 + Math.abs(Math.sin(t * 9)) * 0.4; mouth = 'o'; break;
        case 'stare': eyes = 'big'; mouth = 'flat'; look = [0, 0]; break;
        case 'sing': mouth = 'o'; eyes = 'closed'; armL = 1.2 + Math.sin(t * 3) * 0.3; armR = 1.2 - Math.sin(t * 3) * 0.3; bob = Math.sin(t * 3) * 2; break;
        case 'toss': armL = armR = 2.4; bob = Math.abs(Math.sin(t * 4.5)) * 4; eyes = 'happy'; mouth = 'open'; break;
        case 'pickup': sy = 0.86; armL = armR = -0.2; lift = 0; break;
        case 'eat': armR = 1.4; mouth = Math.sin(t * 10) > 0 ? 'o' : 'flat'; break;
        case 'sleep': eyes = 'closed'; mouth = 'sleep'; break;
      }
      if (pose === 'reach') armR = 1.7; if (pose === 'shrug') { armL = armR = 1.1; mouth = 'smirk'; }
      if (pose === 'look') look = [f * 0.6, -0.4]; if (pose === 'lookyou') { look = [0, 0]; }
      if (b.carry && pose !== 'toss') { armL = armR = 1.05; }
      if (pose === 'pose') { armL = 2.2; armR = 0.9; eyes = 'happy'; mouth = 'smile'; rot = -0.05 * (f || 1); }
      if (pose !== 'sleep' && pose !== 'dance' && pose !== 'celebrate' && pose !== 'laugh' && pose !== 'stretch' && pose !== 'sing') {
        if (mood === 'sleepy') { eyes = 'sleepy'; } if (mood === 'grumpy' || mood === 'annoyed') { brows = 1; if (mouth === 'smile') mouth = 'frown'; }
        if (mood === 'happy' && mouth === 'flat') mouth = 'smile'; if (mood === 'smug') { mouth = 'smirk'; eyes = 'sleepy'; } if (mood === 'bored' && mouth === 'smile') mouth = 'flat';
        if (mood === 'surprised') { eyes = 'big'; mouth = 'o'; }
      }
      if (b.blink > 0 && eyes === 'open') eyes = 'closed';
      c.save(); c.translate(b.x, b.y); c.scale(s, s); c.globalAlpha = b.alpha;
      // shadow
      if (pose !== 'sleep' && pose !== 'sit' && pose !== 'eatsit') { c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, 0, 30 - bob * 0.6, 7, 0, 0, 7); c.fill(); }
      if (pose === 'sleep') { const bed = b.poseAt === 'bed'; c.translate(bed ? 14 : 0, bed ? -80 : -38); c.rotate(-Math.PI / 2 * (f === 1 ? -1 : 1)); c.translate(0, 40); }
      c.translate(0, -bob + lift); c.rotate(rot); c.scale(sx * (f === -1 ? -1 : 1), sy);
      const lw = 3.5;
      // cape goes behind
      if (o.neck === 'cape') { c.fillStyle = o.neckc; c.beginPath(); c.moveTo(-26, -40); c.quadraticCurveTo(-40 - Math.sin(t * 5) * 4, -20, -36, 2); c.lineTo(30, 2); c.quadraticCurveTo(38, -20, 26, -40); c.fill(); }
      if (o.kind === 'dino') { c.fillStyle = o.trim; c.beginPath(); c.moveTo(-28, -24); c.quadraticCurveTo(-56, -14, -62, -4); c.quadraticCurveTo(-44, -8, -26, -10); c.fill(); }
      // legs / feet
      const footC = o.full ? o.trim : FUR2;
      const sitting = pose === 'sit' || pose === 'eatsit';
      c.fillStyle = footC;
      if (sitting) { c.beginPath(); c.ellipse(16, 2, 11, 7, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(28, 4, 11, 7, 0, 0, 7); c.fill(); }
      else { c.beginPath(); c.ellipse(-13 + legL * 0.4, -4 - Math.max(0, legL) * 0.5, 12, 7, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(13 + legR * 0.4, -4 - Math.max(0, legR) * 0.5, 12, 7, 0, 0, 7); c.fill(); }
      // body
      const by = -52, rx = 35, ry = 45, fx = f === 0 ? 0 : 5;
      const g = c.createRadialGradient(-10, by - 18, 6, 0, by, 52); g.addColorStop(0, FUR3); g.addColorStop(0.55, FUR); g.addColorStop(1, FUR2);
      c.fillStyle = g; c.beginPath(); c.ellipse(0, by, rx, ry, 0, 0, 7); c.fill();
      // fur tufts on top
      c.fillStyle = FUR; [[-10, -96, -0.3], [0, -99, 0], [10, -96, 0.3]].forEach(([x, y, a]) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 4, 7, 0, 0, 7); c.fill(); c.restore(); });
      // clothes
      c.save(); c.beginPath(); c.ellipse(0, by, rx + 0.5, ry + 0.5, 0, 0, 7);
      if (o.full) { c.ellipse(fx, -58, 25, 24, 0, 0, 7); c.clip('evenodd'); } else { c.clip(); c.beginPath(); c.rect(-60, -38, 120, 60); c.clip(); c.translate(0, 14); c.scale(1, 0.8); }
      if (!o.full && o.kind !== 'apron') { c.fillStyle = o.top; c.fillRect(-60, -60, 120, 80); }
      if (o.full) { c.fillStyle = o.top; c.fillRect(-60, -110, 120, 130); }
      if (o.kind === 'apron') { c.fillStyle = '#4c4c56'; c.fillRect(-60, -60, 120, 80); c.fillStyle = o.top; c.fillRect(-20, -58, 44, 70); }
      if (o.pat === 'stripes') { c.fillStyle = o.pc; for (let x = -40; x < 40; x += 10) c.fillRect(x, -110, 4, 130); }
      if (o.pat === 'hstripes') { c.fillStyle = o.pc; for (let y = -56; y < 10; y += 10) c.fillRect(-60, y, 120, 4); }
      if (o.pat === 'stars' || o.pat === 'sparkle' || o.pat === 'snow') { c.fillStyle = o.pc; const pts = [[-20, -40], [14, -34], [-4, -20], [22, -16], [-24, -14], [6, -46], [-12, -28], [18, -50]]; pts.forEach(([x, y], i) => { const r = o.pat === 'sparkle' ? 1.6 + Math.sin(t * 5 + i) * 1 : 2.4; if (o.pat === 'stars') { c.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr2 = k % 2 ? r * 0.45 : r * 1.4; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } c.fill(); } else { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }); }
      if (o.pat === 'knit') { c.strokeStyle = o.pc; c.lineWidth = 1.5; for (let x = -36; x < 40; x += 8) { c.beginPath(); for (let y = -60; y < 10; y += 6) c.lineTo(x + (y / 6 % 2 ? 2 : -2), y); c.stroke(); } }
      if (o.pat === 'flowers') { const pts = [[-20, -38], [12, -30], [-6, -14], [24, -48]]; pts.forEach(([x, y]) => { c.fillStyle = o.pc; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.26) * 4, y + Math.sin(k * 1.26) * 4, 3, 0, 7); c.fill(); } c.fillStyle = '#e24a3a'; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); }); }
      if (o.kind === 'hoodie') { c.fillStyle = o.trim; c.fillRect(-18, -30, 36, 14); c.strokeStyle = '#f1ede4'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-6, -58); c.lineTo(-7, -44); c.moveTo(6, -58); c.lineTo(7, -44); c.stroke(); }
      if (o.kind === 'tux') { c.fillStyle = '#f7f5f0'; c.beginPath(); c.moveTo(-10, -60); c.lineTo(10, -60); c.lineTo(3, -14); c.lineTo(-3, -14); c.fill(); c.fillStyle = '#d4b072'; [-44, -34, -24].forEach(y => { c.beginPath(); c.arc(0, y, 1.6, 0, 7); c.fill(); }); }
      if (o.kind === 'puffer') { c.strokeStyle = o.trim; c.lineWidth = 2.5; [-46, -32, -18, -4].forEach(y => { c.beginPath(); c.moveTo(-40, y); c.quadraticCurveTo(0, y + 5, 40, y); c.stroke(); }); }
      if (o.kind === 'banana') { c.fillStyle = '#6b4f1e'; c.beginPath(); c.arc(0, -100, 5, 0, 7); c.fill(); c.strokeStyle = o.trim; c.lineWidth = 2; c.beginPath(); c.moveTo(-28, -40); c.quadraticCurveTo(-18, -10, -6, 6); c.moveTo(28, -40); c.quadraticCurveTo(18, -10, 6, 6); c.stroke(); }
      if (o.kind === 'dino') { c.fillStyle = '#cfe8b0'; c.beginPath(); c.ellipse(0, -22, 20, 18, 0, 0, 7); c.fill(); }
      if (o.kind === 'astro') { c.fillStyle = '#c23a3a'; c.fillRect(-12, -34, 10, 6); c.fillStyle = '#2a6fd1'; c.fillRect(2, -34, 10, 6); c.fillStyle = '#aeb0ba'; c.fillRect(-20, -22, 40, 10); }
      if (o.num) { c.fillStyle = o.trim; c.font = '700 20px Inter, sans-serif'; c.textAlign = 'center'; c.save(); if (f === -1) c.scale(-1, 1); c.fillText(o.num, 0, -42); c.restore(); c.fillRect(-60, -60, 120, 4); }
      if (o.emblem) { c.fillStyle = '#f3d28a'; c.beginPath(); c.moveTo(0, -46); c.lineTo(12, -36); c.lineTo(0, -22); c.lineTo(-12, -36); c.closePath(); c.fill(); c.fillStyle = o.top; c.font = '700 11px Inter'; c.textAlign = 'center'; c.fillText('M', 0, -31); }
      if (!o.full) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(-60, -60, 120, 3); }
      c.restore();
      if (o.kind === 'floatie') { c.fillStyle = '#f5d94a'; c.beginPath(); c.ellipse(0, -30, 44, 14, 0, 0, 7); c.fill(); c.fillStyle = o.top; c.beginPath(); c.ellipse(0, -32, 30, 8, 0, 0, 7); c.fill(); c.fillStyle = '#f5d94a'; c.beginPath(); c.arc(36, -44, 10, 0, 7); c.fill(); c.fillStyle = '#f08a2d'; c.beginPath(); c.moveTo(44, -46); c.lineTo(54, -43); c.lineTo(44, -40); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(38, -47, 1.6, 0, 7); c.fill(); }
      if (o.kind === 'dino') { c.fillStyle = o.trim; [[-20, -92], [-6, -100], [9, -99], [22, -91], [31, -78]].forEach(([x, y]) => { c.beginPath(); c.moveTo(x - 6, y + 4); c.lineTo(x, y - 8); c.lineTo(x + 6, y + 4); c.fill(); }); }
      // face (shifted toward where it faces)
      const eyeY = -64;
      const eyeShape = (ex) => {
        const big = eyes === 'big' ? 1.25 : 1;
        if (eyes === 'closed') { c.strokeStyle = '#2a1840'; c.lineWidth = 2.6; c.beginPath(); c.arc(ex, eyeY + 1, 7, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); return; }
        if (eyes === 'happy') { c.strokeStyle = '#2a1840'; c.lineWidth = 2.8; c.beginPath(); c.arc(ex, eyeY + 4, 7, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke(); return; }
        c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, eyeY, 9.5 * big, 11.5 * big, 0, 0, 7); c.fill();
        const px = ex + clamp(look[0], -1, 1) * 3.2, py = eyeY + clamp(look[1], -1, 1) * 3.4 + 1;
        c.fillStyle = '#1d1230'; c.beginPath(); c.arc(px, py, 5.4 * big, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(px - 1.8, py - 2, 1.7, 0, 7); c.fill();
        if (eyes === 'sleepy') { c.fillStyle = FUR; c.beginPath(); c.ellipse(ex, eyeY - 6, 11, 8.5, 0, Math.PI, 2 * Math.PI); c.fill(); c.fillRect(ex - 11, eyeY - 7, 22, 4); }
      };
      eyeShape(fx - 13); eyeShape(fx + 13);
      if (brows || mood === 'grumpy') { c.strokeStyle = '#2a1840'; c.lineWidth = 3; c.beginPath(); c.moveTo(fx - 22, eyeY - 15); c.lineTo(fx - 7, eyeY - 10); c.moveTo(fx + 22, eyeY - 15); c.lineTo(fx + 7, eyeY - 10); c.stroke(); }
      else if (pose === 'think' || mood === 'curious') { c.strokeStyle = '#2a1840'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(fx - 20, eyeY - 16); c.quadraticCurveTo(fx - 13, eyeY - 21, fx - 6, eyeY - 16); c.stroke(); }
      if (o.extra === 'eyepatch') { c.fillStyle = '#111'; c.beginPath(); c.ellipse(fx + 13, eyeY, 10, 11, 0, 0, 7); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(-34, -76); c.lineTo(fx + 30, -56); c.stroke(); }
      c.fillStyle = 'rgba(255,120,170,.35)'; c.beginPath(); c.ellipse(fx - 22, -50, 6, 3.5, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(fx + 22, -50, 6, 3.5, 0, 0, 7); c.fill();
      const my = -45; c.strokeStyle = '#2a1840'; c.fillStyle = '#3a1830'; c.lineWidth = 2.6; c.lineCap = 'round';
      if (mouth === 'smile') { c.beginPath(); c.arc(fx, my - 4, 7, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); }
      else if (mouth === 'open') { c.beginPath(); c.arc(fx, my - 3, 8, 0, Math.PI); c.closePath(); c.fill(); c.fillStyle = '#e8607a'; c.beginPath(); c.arc(fx, my + 2.5, 4, 0, Math.PI); c.fill(); }
      else if (mouth === 'o') { c.beginPath(); c.ellipse(fx, my, 4, 5, 0, 0, 7); c.fill(); }
      else if (mouth === 'flat') { c.beginPath(); c.moveTo(fx - 6, my); c.lineTo(fx + 6, my); c.stroke(); }
      else if (mouth === 'frown') { c.beginPath(); c.arc(fx, my + 6, 7, 1.2 * Math.PI, 1.8 * Math.PI); c.stroke(); }
      else if (mouth === 'smirk') { c.beginPath(); c.moveTo(fx - 6, my); c.quadraticCurveTo(fx + 2, my + 2, fx + 8, my - 4); c.stroke(); }
      else if (mouth === 'sleep') { c.beginPath(); c.ellipse(fx, my, 3, 2 + Math.sin(t * 2) * 1, 0, 0, 7); c.fill(); }
      c.lineCap = 'butt';
      // antennae with gold tips
      [[-1], [1]].forEach(([sgn]) => { const sway = Math.sin(t * 2.4 + sgn) * 3 + (pose === 'dance' ? Math.sin(t * 7) * 6 : 0);
        c.strokeStyle = FUR2; c.lineWidth = lw; c.beginPath(); c.moveTo(sgn * 12, -92); c.quadraticCurveTo(sgn * 18, -112, sgn * 24 + sway, -122); c.stroke();
        c.fillStyle = '#f3d28a'; c.shadowColor = 'rgba(255,210,120,.9)'; c.shadowBlur = 8; c.beginPath(); c.arc(sgn * 24 + sway, -123, 5, 0, 7); c.fill(); c.shadowBlur = 0; });
      // hats and things on the head
      this.hat(c, o, t, fx);
      // arms
      const sleeve = o.full || (o.kind !== 'apron' && !o.full && o.id !== 'tee') ? o.top : FUR, armDraw = (side, a) => {
        const ax = side * 31, ay = -50, len = 20, ex = ax + side * Math.cos(Math.PI / 2 - a) * len * 1, ey = ay + Math.cos(a) * len * 0.9 - Math.sin(a) * 0 ;
        const x2 = ax + side * Math.sin(a) * len, y2 = ay + Math.cos(a) * len;
        c.strokeStyle = sleeve; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(x2, y2); c.stroke();
        c.fillStyle = FUR2; c.beginPath(); c.arc(x2, y2, 5.5, 0, 7); c.fill(); c.lineCap = 'butt'; return [x2, y2, ex, ey];
      };
      let hands;
      if (pose === 'annoyed') { c.strokeStyle = sleeve; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(-30, -44); c.lineTo(14, -34); c.moveTo(30, -44); c.lineTo(-14, -32); c.stroke(); c.lineCap = 'butt'; }
      else if (pose === 'think') { armDraw(-1, 0.25); c.strokeStyle = sleeve; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(30, -48); c.lineTo(22, -34); c.lineTo(fx + 6, -38); c.stroke(); c.fillStyle = FUR2; c.beginPath(); c.arc(fx + 6, -38, 5.5, 0, 7); c.fill(); c.lineCap = 'butt'; }
      else { const hl = armDraw(-1, armL), hr = armDraw(1, armR); hands = [hl, hr]; }
      // things it holds
      if (b.carry) {
        const k = b.carry.kind, hy = pose === 'toss' ? -150 - Math.abs(Math.sin(t * 4.5)) * 40 : (pose === 'eat' || pose === 'eatsit') ? -46 : -34, hx = pose === 'toss' ? 0 : 26;
        if (k === 'pillow') this.pillow(c, hx * 0.5, hy, pose === 'toss' ? t * 3 : 0, b.carry.c, 0.9);
        else if (k === 'chips') { c.fillStyle = '#e24a3a'; c.fillRect(hx - 8, hy - 12, 16, 20); c.fillStyle = '#f2d64b'; c.fillRect(hx - 5, hy - 6, 10, 6); }
        else if (k === 'can') { c.fillStyle = '#2a7fd1'; c.fillRect(hx - 6, hy - 10, 12, 18); c.fillStyle = '#cfd6de'; c.fillRect(hx - 6, hy - 11, 12, 2); }
        else if (k === 'sandwich') { c.fillStyle = '#e4b04a'; c.beginPath(); c.moveTo(hx - 10, hy + 6); c.lineTo(hx + 10, hy + 6); c.lineTo(hx, hy - 10); c.closePath(); c.fill(); c.fillStyle = '#5bb04a'; c.fillRect(hx - 8, hy + 1, 16, 2); }
        else { c.fillStyle = '#c48a52'; c.beginPath(); c.arc(hx, hy, 7, 0, 7); c.fill(); }
      }
      if (pose === 'clean' || (pose === 'reach' && B.activity === 'clean')) { c.strokeStyle = '#c9a35c'; c.lineWidth = 3; c.beginPath(); c.moveTo(40, -50); c.lineTo(52, -20); c.stroke(); }
      c.restore();
      // blanket over it in bed
      if (pose === 'sleep' && b.poseAt === 'bed') { c.save(); c.fillStyle = '#c9a35c'; c.beginPath(); c.moveTo(128, 612); c.quadraticCurveTo(200, 598 + Math.sin(t * 1.6) * 2.5, 300, 608); c.lineTo(302, 648); c.lineTo(126, 648); c.closePath(); c.fill(); c.fillStyle = '#1b2a4a'; c.fillRect(126, 606, 6, 42); c.restore(); }
      if (pose === 'sleep' && b.poseAt === 'couch') { c.save(); c.fillStyle = '#8f4252'; c.beginPath(); c.moveTo(860, 640); c.quadraticCurveTo(910, 628 + Math.sin(t * 1.6) * 2, 960, 634); c.lineTo(964, 662); c.lineTo(856, 662); c.closePath(); c.fill(); c.restore(); }
    },
    hat(c, o, t, fx) {
      const h = o.hat; if (!h) return; c.fillStyle = o.hatc;
      if (h === 'beanie') { c.beginPath(); c.ellipse(0, -88, 30, 18, 0, Math.PI, 2 * Math.PI); c.fill(); c.fillRect(-31, -90, 62, 8); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -108, 6, 0, 7); c.fill(); }
      else if (h === 'headband') { c.fillRect(-33, -84, 66, 7); }
      else if (h === 'nightcap') { c.beginPath(); c.moveTo(-28, -86); c.quadraticCurveTo(0, -112, 26, -88); c.quadraticCurveTo(46, -86, 52, -66); c.lineTo(40, -82); c.closePath(); c.fill(); c.fillStyle = '#fff'; c.fillRect(-29, -90, 56, 7); c.beginPath(); c.arc(52, -64, 6, 0, 7); c.fill(); }
      else if (h === 'sleepmask') { c.beginPath(); c.ellipse(fx, -82, 24, 7, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '700 8px Inter'; c.textAlign = 'center'; c.fillText('zz', fx, -79); }
      else if (h === 'tophat') { c.fillRect(-26, -96, 52, 6); c.fillRect(-17, -132, 34, 38); c.fillStyle = '#d4b072'; c.fillRect(-17, -102, 34, 5); }
      else if (h === 'crown') { c.beginPath(); c.moveTo(-18, -92); c.lineTo(-18, -110); c.lineTo(-9, -100); c.lineTo(0, -114); c.lineTo(9, -100); c.lineTo(18, -110); c.lineTo(18, -92); c.closePath(); c.fill(); c.fillStyle = '#e24a6a'; c.beginPath(); c.arc(0, -98, 2.5, 0, 7); c.fill(); }
      else if (h === 'antlers') { c.strokeStyle = o.hatc; c.lineWidth = 3.5; c.lineCap = 'round'; [[-1], [1]].forEach(([s]) => { c.beginPath(); c.moveTo(s * 20, -90); c.lineTo(s * 30, -114); c.moveTo(s * 26, -104); c.lineTo(s * 38, -108); c.moveTo(s * 28, -110); c.lineTo(s * 24, -122); c.stroke(); }); c.lineCap = 'butt'; c.fillStyle = '#e24a3a'; c.beginPath(); c.arc(fx, -54, 4, 0, 7); c.fill(); }
      else if (h === 'earmuffs') { c.strokeStyle = '#6b6b75'; c.lineWidth = 3; c.beginPath(); c.arc(0, -78, 33, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); c.beginPath(); c.arc(-33, -70, 9, 0, 7); c.fill(); c.beginPath(); c.arc(33, -70, 9, 0, 7); c.fill(); }
      else if (h === 'glasses') { c.fillStyle = '#111'; c.beginPath(); c.ellipse(fx - 13, -64, 11, 8, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(fx + 13, -64, 11, 8, 0, 0, 7); c.fill(); c.fillRect(fx - 3, -66, 6, 2.5); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(fx - 18, -68, 5, 2); c.fillRect(fx + 8, -68, 5, 2); }
      else if (h === 'helmet') { c.strokeStyle = 'rgba(230,240,255,.9)'; c.lineWidth = 3; c.fillStyle = 'rgba(180,210,240,.18)'; c.beginPath(); c.arc(0, -62, 46, 0, 7); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(-20, -86, 10, 5, -0.6, 0, 7); c.fill(); }
      else if (h === 'wizard') { c.beginPath(); c.moveTo(-32, -88); c.lineTo(34, -88); c.lineTo(8, -150); c.closePath(); c.fill(); c.fillStyle = '#f3d28a'; c.beginPath(); c.arc(4, -118, 3, 0, 7); c.fill(); c.beginPath(); c.arc(-8, -100, 2, 0, 7); c.fill(); }
      else if (h === 'chef') { c.fillRect(-20, -100, 40, 14); [[-14, -110], [0, -116], [14, -110]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 12, 0, 7); c.fill(); }); }
      else if (h === 'pirate') { c.beginPath(); c.moveTo(-40, -88); c.quadraticCurveTo(0, -128, 40, -88); c.quadraticCurveTo(0, -98, -40, -88); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -102, 5, 0, 7); c.fill(); }
      else if (h === 'heromask') { c.beginPath(); c.ellipse(fx, -64, 30, 10, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(fx - 13, -64, 7, 6, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(fx + 13, -64, 7, 6, 0, 0, 7); c.fill(); c.fillStyle = '#1d1230'; c.beginPath(); c.arc(fx - 12, -63, 3.5, 0, 7); c.fill(); c.beginPath(); c.arc(fx + 14, -63, 3.5, 0, 7); c.fill(); }
      if (o.neck === 'bowtie') { c.fillStyle = o.neckc; c.beginPath(); c.moveTo(fx, -36); c.lineTo(fx - 10, -42); c.lineTo(fx - 10, -30); c.closePath(); c.fill(); c.beginPath(); c.moveTo(fx, -36); c.lineTo(fx + 10, -42); c.lineTo(fx + 10, -30); c.closePath(); c.fill(); }
      if (o.neck === 'chain') { c.strokeStyle = '#e8c46a'; c.lineWidth = 2.4; c.beginPath(); c.arc(fx, -50, 16, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); c.fillStyle = '#e8c46a'; c.beginPath(); c.arc(fx, -34, 3.5, 0, 7); c.fill(); }
      if (o.neck === 'scarf') { c.fillStyle = o.neckc; c.beginPath(); c.ellipse(fx, -37, 31, 6, 0, 0, 7); c.fill(); c.fillRect(fx + 10, -37, 9, 24); }
    },
    // little extras: Zzz, music notes, confetti, steam, thought dots, glass knocks
    fx(c, b, tm) {
      if (b.hidden) return;
      const s = this.depth(b.y) * CH, hx = b.x, hy = b.y - 140 * s;
      c.save(); c.font = '600 18px Inter, sans-serif'; c.textAlign = 'center';
      if (b.pose === 'sleep') for (let i = 0; i < 3; i++) { const k = ((tm * 0.5 + i / 3) % 1), x = hx + (b.poseAt === 'bed' ? -40 : 0) + k * 30, y = b.y - (b.poseAt === 'bed' ? 110 : 70) - k * 60; c.globalAlpha = 1 - k; c.fillStyle = '#e8eefc'; c.font = `700 ${12 + k * 12}px Inter`; c.fillText('z', x, y); }
      if (b.pose === 'dance' || b.pose === 'sing') for (let i = 0; i < 3; i++) { const k = ((tm * 0.6 + i / 3) % 1), x = hx + Math.sin(tm * 2 + i * 2) * 50, y = hy - k * 70; c.globalAlpha = 1 - k; c.fillStyle = '#f3d28a'; c.font = `700 ${16 + i * 4}px Inter`; c.fillText(i % 2 ? '♫' : '♪', x, y); }
      if (b.pose === 'celebrate') for (let i = 0; i < 16; i++) { const k = ((tm * 0.8 + i / 16) % 1), a = i * 2.4; c.globalAlpha = 1 - k; c.fillStyle = ['#f3d28a', '#e24a6a', '#62c3f2', '#7bb04a'][i % 4]; c.fillRect(hx + Math.cos(a) * 70 * k, hy + 20 + Math.sin(a) * 30 * k + k * k * 80, 5, 3); }
      if (b.pose === 'annoyed' || Brain.mood === 'annoyed') for (let i = 0; i < 2; i++) { const k = ((tm * 0.9 + i / 2) % 1); c.globalAlpha = 0.6 * (1 - k); c.fillStyle = '#ddd'; c.beginPath(); c.arc(hx + (i ? 26 : -26) * s, hy + 18 - k * 30, 5 + k * 6, 0, 7); c.fill(); }
      if (b.pose === 'think') { c.globalAlpha = 0.9; c.fillStyle = '#fff'; [[16, 0, 3], [26, -10, 5], [40, -26, 9]].forEach(([x, y, r]) => { c.beginPath(); c.arc(hx + x * s, hy + 10 + y, r, 0, 7); c.fill(); }); c.fillStyle = '#333'; c.font = '700 12px Inter'; c.fillText('?', hx + 40 * s, hy - 12); }
      c.restore();
    },
    bubble(c, b, scale) {
      const bub = b.bubble; if (!bub) return;
      const s = this.depth(b.y) * CH, x = b.x, y = (b.pose === 'sleep' && b.poseAt === 'bed' ? b.y - 150 : b.y - 150 * s - (b.pose === 'celebrate' ? 20 : 0));
      const fs = Math.max(14, 16 / Math.max(0.6, scale) * 0.85); c.save(); c.font = `500 ${fs}px Inter, sans-serif`;
      const words = bub.text.split(' '), lines = []; let line = '';
      for (const w of words) { const tst = line ? line + ' ' + w : w; if (c.measureText(tst).width > 230 && line) { lines.push(line); line = w; } else line = tst; } if (line) lines.push(line);
      const lh = fs * 1.3, wmax = Math.max(...lines.map(l => c.measureText(l).width)), bw = wmax + 26, bh = lines.length * lh + 16;
      let bx = clamp(x - bw / 2, 8, WW - bw - 8), byy = y - bh;
      c.globalAlpha = Math.min(1, (bub.until - NOW()) / 300); c.fillStyle = 'rgba(252,249,242,.96)'; c.strokeStyle = 'rgba(212,176,114,.9)'; c.lineWidth = 1.5;
      c.beginPath(); const r = 12; c.moveTo(bx + r, byy); c.arcTo(bx + bw, byy, bx + bw, byy + bh, r); c.arcTo(bx + bw, byy + bh, bx, byy + bh, r); c.lineTo(clamp(x + 8, bx + 18, bx + bw - 8), byy + bh); c.lineTo(clamp(x, bx + 10, bx + bw - 10), byy + bh + 12); c.lineTo(clamp(x - 8, bx + 6, bx + bw - 18), byy + bh); c.arcTo(bx, byy + bh, bx, byy, r); c.arcTo(bx, byy, bx + bw, byy, r); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#1e1a14'; lines.forEach((l, i) => c.fillText(l, bx + 13, byy + 8 + fs + i * lh)); c.restore();
    },
    // light from lamps, darkness at night, the TV glow
    lighting(c, L, tm) {
      const w = ST.world, dark = clamp((1 - L.light) * 0.5 - L.twi * 0.08, 0, 0.5);
      if (dark > 0.01) {
        c.save(); c.fillStyle = `rgba(6,8,18,${dark})`; c.fillRect(-40, CEIL - 40, WW + 80, FB - CEIL + 80); c.globalCompositeOperation = 'lighter';
        const glow = (x, y, r, a, col = '255,200,130') => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
        const k = dark / 0.5;
        if (w.lamps.living) glow(733, 470, 330, 0.32 * k);
        if (w.lamps.bed) glow(321, 550, 220, 0.3 * k);
        if (w.lamps.kitchen) { glow(1290, 450, 240, 0.26 * k); glow(1390, 450, 240, 0.26 * k); }
        if (w.tv) glow(1130, 560, 260, (0.18 + 0.05 * Math.sin(tm * 9)) * k, w.ch % 2 ? '120,170,255' : '255,150,200');
        if (w.fridge) glow(1528, 430, 220, 0.25 * k, '210,230,255');
        glow(460, 290, 70, 0.1 * k); // the closet sign
        c.restore();
      }
    }
  };

  /* =========================================================== 6 CHAT */
  const Chat = {
    busy: false, open: false, deniedAt: 0, offUntil: 0,
    push(who, text) { ST.chat.push({ who, text: String(text).slice(0, 500), t: NOW() }); ST.chat = ST.chat.slice(-60); mark(); Shell.renderChat(); },
    // reliable meaning for the common commands, used when Claude isn't available and to double-check Claude's answer
    parse(raw) {
      const t = raw.toLowerCase(), A2 = [];
      const findOutfit = () => {
        for (const o of OUTFITS) { const words = o.name.toLowerCase().split(/\s+/).filter(w => w.length > 3 && !['and', 'with', 'look', 'gold'].includes(w)); if (words.some(w => t.includes(w)) || t.includes(o.id)) return { outfit: o.id }; }
        for (const c of CATS) if (t.includes(c.toLowerCase()) || (c === 'Costumes' && /costume/.test(t)) || (c === 'Pajamas' && /pajama|pyjama|pjs|\bpj\b/.test(t))) return { category: c };
        if (/ridiculous|silly|crazy|weird/.test(t)) return { category: 'Funny' }; if (/fancy|dress up|formal/.test(t)) return { category: 'Fancy' };
        return {};
      };
      if (/pajama|pyjama|\bpjs?\b/.test(t) || /(change|put on|wear|outfit|clothes|dress|costume|get dressed)/.test(t)) A2.push(Object.assign({ type: 'outfit' }, findOutfit()));
      else if (/closet|wardrobe/.test(t)) A2.push({ type: 'closet' });
      if (/clean|tidy|pick (it )?up|mess/.test(t)) A2.push({ type: 'clean', room: ['kitchen', 'bedroom', 'living'].find(r => t.includes(r)) });
      if (/(turn|switch) off (the )?tv|tv off|stop watching/.test(t)) A2.push({ type: 'tv_off' });
      else if (/\btv\b|television|watch something|show/.test(t)) A2.push({ type: 'watch_tv' });
      else if (/couch|sofa|sit( down)?\b|have a seat/.test(t)) A2.push({ type: 'sit_couch' });
      if (/come (here|over|closer)|over here|come to me/.test(t)) A2.push({ type: 'come_here' });
      if (/wake up|get up|rise and shine/.test(t)) A2.push({ type: 'wake_up' });
      else if (/\bnap\b/.test(t)) A2.push({ type: 'nap' }); else if (/go to (bed|sleep)|bedtime|go sleep|\bsleep\b/.test(t)) A2.push({ type: 'sleep' });
      if (/dance|boogie/.test(t)) A2.push({ type: 'dance' }); if (/\bsing\b/.test(t)) A2.push({ type: 'sing' });
      if (/\beat\b|snack|hungry|food|fridge/.test(t)) A2.push({ type: 'snack' });
      if (/window|the view|outside/.test(t)) A2.push({ type: 'look_window' });
      if (/pillow/.test(t) && !/clean|pick/.test(t)) A2.push({ type: 'play_pillow' });
      if (/(lights?|lamps?) (on|off)|turn (on|off) the (lights?|lamps?)/.test(t)) A2.push({ type: 'lamps', on: /on\b/.test(t.replace(/turn on/, 'on ')) && !/off/.test(t) });
      if (!A2.length) { const r = ['kitchen', 'bedroom', 'living room', 'closet'].find(r => t.includes(r)); if (r && /go|walk|head/.test(t)) A2.push({ type: 'go', where: r === 'living room' ? 'living' : r }); }
      if (/celebrate|party/.test(t)) A2.push({ type: 'celebrate' }); if (/laugh|joke/.test(t)) A2.push({ type: 'laugh' });
      if (/^(hi|hey|hello|yo|sup)\b/.test(t) && !A2.length) A2.push({ type: 'wave' });
      if (/\b(stop|freeze|stay)\b/.test(t) && !A2.length) A2.push({ type: 'stop' });
      return A2.slice(0, 3);
    },
    localReply(text, acts) {
      const a = acts[0], w = ST.world, m = Brain.mood, nm = ST.name;
      if (!a) {
        if (/what are you doing|whatcha doing|what r u doing/.test(text.toLowerCase())) return 'I\'m ' + Shell.doingText() + '. Very important roommate business.';
        if (/how are you|how r u|you ok/.test(text.toLowerCase())) return { happy: 'Honestly? Thriving.', bored: 'Bored out of my tiny mind.', sleepy: 'Sleepy. Very sleepy.', hungry: 'Hungry. Is that a snack in your pocket?', grumpy: 'Don\'t ask.', lonely: 'Better now that you\'re here.', asleep: 'Zzz...' }[m] || 'Pretty good, landlord. You?';
        if (/name/.test(text.toLowerCase())) return 'I\'m ' + nm + '. Best roommate in the building.';
        return pick(['Fascinating. Tell me more. Or don\'t, I\'m busy.', 'Mm-hmm. I\'ll think about it.', 'Bold of you to say that to my face.', 'I\'m only a tiny roommate, but I hear you.', 'Noted. Probably.']);
      }
      const R = {
        outfit: ['Finally! I\'ve been waiting for an excuse to wear something fabulous.', 'Fashion show time!', 'Ooh, a makeover? Say less.'],
        closet: ['Let me see what I\'ve got in there.', 'My closet. My kingdom.'],
        clean: ['Fine. FINE. Cleaning.', 'Ugh, okay. Look at me being responsible.'],
        watch_tv: ['TV? Don\'t mind if I do.', 'Grabbing the remote!'], tv_off: ['Okay, okay, TV off. Party pooper.'],
        sit_couch: ['Couch time. My favorite time.', 'Don\'t have to ask me twice.'], come_here: ['Coming! What\'s up?', 'On my way, landlord.'],
        sleep: ['Bedtime? Yes please.', 'Nighty night.'], nap: ['A nap sounds perfect.'], wake_up: ['Ugh. Fine. I\'m up.', 'Five more min... okay, okay.'],
        dance: ['Hit it!', 'Watch these moves.'], sing: ['La la laaa! You\'re welcome.'], snack: ['Snack run!', 'You read my mind.'],
        look_window: ['Checking out the view.'], play_pillow: ['Pillow time!'], lamps: ['Got it, lights.'], go: ['On my way.'], walk_to: ['Over there? Sure.'],
        wave: ['Hey hey! Hi!', 'Oh hi! Didn\'t see you there.'], stop: ['Freezing. Like a statue. A cute statue.'], celebrate: ['Party time!'], laugh: ['Hahaha!']
      };
      if (a.type === 'outfit') { const c = a.outfit ? OUT[a.outfit].cat : a.category; if (c === 'Pajamas') return pick(['Pajama time? Best time.', 'Ooh, cozy mode.']); if (c === 'Costumes' || c === 'Funny') return pick(['Oh, you want a SHOW? Say less.', 'Prepare to be amazed.']); }
      if (a.type === 'clean') {
        const messy = cleanSteps(a.room && ROOMS.some(r => r.id === a.room) ? a.room : null).length;
        if (!messy) return 'What mess? This place is spotless. I\'m basically a professional.';
        if (NOW() - this.deniedAt > 3 * 60e3 && chance(0.45)) { this.deniedAt = NOW(); acts.length = 0; acts.push({ type: 'shrug' }); return 'What mess? I think you\'re imagining things.'; }
      }
      if (B.activity === 'tv' && a.type !== 'watch_tv' && chance(0.4)) return 'Hey! I was watching that. ' + pick(R[a.type] || ['Fine.']);
      if (B.pose === 'sleep' && a.type !== 'sleep') return pick(['Mmph... okay... I\'m up...', 'Whaaat? I was sleeping.']) + ' ' + pick(R[a.type] || ['']);
      return pick(R[a.type] || ['Okay!']);
    },
    prompt(text) {
      const c = Brain.ctx(), w = ST.world, o = OUT[ST.outfit];
      const d = new Date(), time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + ' on ' + d.toLocaleDateString(undefined, { weekday: 'long' });
      const messes = w.mess.map(m => m.type + ' in the ' + roomAt(m.x).name).concat(w.pillows.filter(p => p.floor).map(p => 'pillow on the floor in the ' + roomAt(p.x).name));
      const opens = [w.fridge ? 'fridge door open' : '', w.cab[0] || w.cab[1] ? 'a kitchen cabinet open' : ''].filter(Boolean);
      const hist = ST.chat.slice(-14).map(m => (m.who === 'you' ? 'Gee' : ST.name) + ': ' + m.text).join('\n');
      const n = ST.needs, nn = k => Math.round(n[k]);
      return `You are ${ST.name}, a tiny, round, plum-coloured creature with gold-tipped antennae who lives in a luxury penthouse. The penthouse is the home screen of Golem, the personal dashboard of your roommate Gee (a teen lacrosse player). You are an original character.
Personality: dramatic, sassy but warm, a bit lazy, loves TV, snacks, fashion, dancing and the city view. You joke that Gee is your "landlord". You have opinions and moods, and you get a little annoyed when interrupted, but you're never mean. Keep it clean and fun. No swearing.
Write like a funny roommate texting back: 1 or 2 short sentences, at most 30 words. First person. Stay in character. Never say you are an AI or a chatbot. Do not use emoji.
When Gee asks you to do something you can act out, include the actions so you actually do it. You may complain or tease first, but you do it. One exception: if Gee asks you to clean and the chat shows you have not denied it yet, you may playfully deny there's a mess (no clean action). If they ask again, clean.
Right now: ${time}. Part of day: ${c.per}. You are ${Shell.doingText()} in the ${roomAt(B.x).name}. You're wearing: ${o.name}. Mood: ${Brain.mood}. Energy ${nn('energy')}/100, happiness ${nn('happiness')}/100, boredom ${nn('boredom')}/100, hunger ${nn('hunger')}/100, missing Gee ${nn('social')}/100.
The room: TV ${w.tv ? 'on' : 'off'}; lamps ${w.lamps.living || w.lamps.kitchen ? 'on' : 'off'}; mess: ${messes.length ? messes.join(', ') : 'none'}${opens.length ? '; ' + opens.join(', ') : ''}.
Things you did recently: ${ST.diary.slice(-6).map(x => x.text).join('; ') || 'nothing much'}.
Things you remember about Gee: ${ST.facts.join('; ') || 'nothing yet'}.
Outfits in your closet (id: name): ${OUTFITS.map(x => x.id + ': ' + x.name).join(', ')}.
Recent chat:
${hist || '(none)'}
Gee just said: "${text.replace(/"/g, '\'')}"

Reply with JSON only: {"reply": string, "mood": one of "happy","annoyed","surprised","smug","sleepy","chill", "actions": array (0 to 3, done in order), "remember": a short fact about Gee worth remembering long-term, or null}.
Allowed actions (use exactly these shapes):
{"type":"go","where":"bedroom|closet|living|kitchen|window|couch|tv|fridge|bed"}, {"type":"sit_couch"}, {"type":"watch_tv"}, {"type":"tv_off"}, {"type":"sleep"}, {"type":"nap"}, {"type":"wake_up"},
{"type":"outfit","outfit":"<id>"} or {"type":"outfit","category":"Everyday|Pajamas|Fancy|Funny|Seasonal|Costumes"}, {"type":"clean","room":"bedroom|living|kitchen" or omit for everywhere}, {"type":"come_here"},
{"type":"dance"}, {"type":"sing"}, {"type":"snack"}, {"type":"look_window"}, {"type":"play_pillow"}, {"type":"closet"}, {"type":"lamps","on":true|false}, {"type":"wave"}, {"type":"laugh"}, {"type":"think"}, {"type":"stretch"}, {"type":"celebrate"}, {"type":"annoyed"}, {"type":"stop"}.`;
    },
    clean(a) { // only allow the known action shapes through
      const ok = ['go', 'sit_couch', 'watch_tv', 'tv_off', 'sleep', 'nap', 'wake_up', 'outfit', 'clean', 'come_here', 'dance', 'sing', 'snack', 'look_window', 'play_pillow', 'closet', 'lamps', 'wave', 'laugh', 'think', 'stretch', 'celebrate', 'annoyed', 'stop', 'shrug'];
      if (!a || typeof a !== 'object' || !ok.includes(a.type)) return null;
      const out = { type: a.type }; if (a.where) out.where = String(a.where).slice(0, 20); if (a.outfit && OUT[a.outfit]) out.outfit = a.outfit; if (a.category) out.category = String(a.category).slice(0, 20);
      if (a.room) out.room = String(a.room).slice(0, 12); if (a.type === 'lamps') out.on = a.on !== false; return out;
    },
    async send(text) {
      text = String(text || '').trim().slice(0, 400); if (!text || this.busy) return;
      this.push('you', text); ST.lastUser = NOW(); ST.needs.social = Math.max(0, ST.needs.social - 30); mark();
      let acts = this.parse(text), reply = '', mood = '', remember = null;
      const h = host(), sample = h && h.sample && h.sample();
      if (sample && sample.json && NOW() > this.offUntil) {
        this.busy = true; Shell.typing(true); B.bubble = { text: '...', until: NOW() + 20000 };
        try {
          try { h.logUse && h.logUse('Claude AI', 'Penthouse roommate chat', 'Golem Penthouse', 'Your message to ' + ST.name); } catch (e) {}
          const res = await sample.json(this.prompt(text), { cache: false, modelTier: 'quick' });
          if (res && typeof res.reply === 'string' && res.reply.trim()) {
            reply = res.reply.trim().slice(0, 300); mood = String(res.mood || '');
            const got = (Array.isArray(res.actions) ? res.actions : []).map(a => this.clean(a)).filter(Boolean).slice(0, 3);
            // trust Claude's actions, but if it acted on nothing while the plain reading found a clear command (other than clean), add that command
            if (got.length) acts = got; else if (acts.some(a => a.type === 'clean') && !got.length) acts = []; else acts = acts.filter(a => ['wave', 'laugh', 'stop', 'celebrate'].indexOf(a.type) < 0 ? true : false);
            if (typeof res.remember === 'string' && res.remember.trim().length > 3) remember = res.remember.trim().slice(0, 140);
          }
        } catch (e) { /* fall back to the built-in replies; back off if Claude is busy or not allowed */ const code = e && e.code; if (code === 'rate_limited') this.offUntil = NOW() + 120e3; else if (code === 'not_granted' || code === 'unavailable') this.offUntil = NOW() + 3600e3; }
        this.busy = false; Shell.typing(false); B.bubble = null;
      }
      if (!reply) reply = this.localReply(text, acts);
      if (remember && !ST.facts.some(f => f.toLowerCase() === remember.toLowerCase())) { ST.facts.push(remember); ST.facts = ST.facts.slice(-25); }
      this.push('rm', reply); B.say(reply);
      const moodPose = { annoyed: 'annoyed', surprised: 'stare', happy: 'laugh' }[mood];
      if (mood && ['happy', 'annoyed', 'surprised', 'smug', 'sleepy'].includes(mood)) Brain.feel(mood, 10);
      const steps = [];
      if (B.pose === 'sleep' && acts.length && !acts.some(a => a.type === 'sleep')) steps.push(P('stretch', 1200));
      else if (moodPose && acts.length) steps.push(P(moodPose, 1100, { f: 0 }));
      for (const a of acts) { if (a.type === 'shrug') { steps.push(P('shrug', 1600, { f: 0 })); continue; } const st = planCommand(a); if (st) steps.push(...st); }
      if (steps.length) B.run(steps, { interrupt: true });
      else if (B.pose !== 'sleep' && (!B.cur || B.cur.k !== 'pose' || B.cur.pose === 'stand' || B.cur.pose === 'look')) { B.interrupt(); B.run([P(moodPose || 'lookyou', 1800, { f: 0 })]); }
      mark();
    },
    poke() {
      ST.lastUser = NOW(); ST.needs.social = Math.max(0, ST.needs.social - 8); mark();
      if (B.pose === 'sleep') { B.say(pick(LINES.pokeSleep)); return; }
      if ((B.activity === 'tv' || B.activity === 'eat') && chance(0.5)) { B.say(pick(LINES.interrupted)); Brain.feel('annoyed', 6); return; }
      B.interrupt(); B.say(pick(LINES.poke)); B.run([P(chance(0.5) ? 'laugh' : 'lookyou', 1500, { f: 0 })]);
    }
  };

  /* =========================================================== 7 SHELL */
  const Shell = {
    openedAt: NOW(), greetOnShow: false, el: null, cv: null, raf: 0, last: 0, on: false, scale: 1, ox: 0, oy: 0, cityAt: 0, saveT: 0, dbT: 0,
    doingText() {
      const a = B.activity, p = B.pose;
      if (B.hidden) return 'changing clothes in the closet';
      return ({ tv: 'watching TV', sleep: 'sleeping', nap: 'napping on the couch', eat: 'eating a snack', dance: 'dancing', play: 'playing with a pillow', window: 'looking out the window', sit: 'chilling on the couch', clean: 'cleaning up', explore: 'poking around', rummage: 'looking through the cabinets', attention: 'trying to get your attention', sing: 'singing', outfit: 'picking an outfit', bedtime: 'getting ready for bed', lamps: 'sorting out the lights', snack: 'getting a snack', wake: 'waking up', think: 'thinking deep thoughts', walking: 'walking around', closet: 'looking in the closet', 'coming over': 'coming over to you' }[a]) || (p === 'sit' ? 'sitting on the couch' : p === 'sleep' ? 'sleeping' : 'hanging out');
    },
    enabled() { const h = host(); try { return !!(h && h.settings() && h.settings().homeStyle === 'penthouse'); } catch (e) { return false; } },
    build() {
      if (this.el) return;
      const el = document.createElement('div'); el.id = 'ph'; el.setAttribute('aria-label', 'Penthouse home screen');
      el.innerHTML = `<canvas id="ph-cv" aria-hidden="true"></canvas>
        <div class="ph-top" id="ph-top"><div class="ph-clock"><b id="ph-time">--:--</b><span id="ph-date"></span></div>
          <div class="ph-mood" id="ph-mood" title="How your roommate feels"></div>
          <button type="button" class="ph-btn" id="ph-closet" aria-expanded="false">Closet</button>
          <button type="button" class="ph-btn" id="ph-golem" title="Show Golem over the penthouse">Golem view</button></div>
        <div class="ph-wardrobe" id="ph-wardrobe" hidden></div>
        <div class="ph-chat" id="ph-chat"><div class="ph-log" id="ph-log" aria-live="polite"></div>
          <form class="ph-form" id="ph-form"><button type="button" class="ph-hist" id="ph-hist" aria-expanded="false" title="Show the chat">≡</button><input id="ph-in" maxlength="400" autocomplete="off" placeholder="Talk to your roommate…" aria-label="Talk to your roommate"><button type="submit" class="ph-send" aria-label="Send">➤</button></form></div>
`;
      const anchor = document.getElementById('noirsky') || document.getElementById('sky');
      if (anchor) anchor.after(el); else document.body.prepend(el);
      this.el = el; this.cv = el.querySelector('#ph-cv');
      el.querySelector('#ph-form').addEventListener('submit', e => { e.preventDefault(); const i = el.querySelector('#ph-in'); const v = i.value; i.value = ''; Chat.send(v); });
      el.querySelector('#ph-hist').addEventListener('click', () => { Chat.open = !Chat.open; el.querySelector('#ph-hist').setAttribute('aria-expanded', String(Chat.open)); this.renderChat(); });
      el.querySelector('#ph-golem').addEventListener('click', () => this.setUI('golem'));
      const back = document.createElement('button'); back.type = 'button'; back.id = 'ph-back'; back.textContent = 'Penthouse'; back.title = 'Back to the penthouse'; document.body.appendChild(back);
      back.addEventListener('click', () => this.setUI('room'));
      el.querySelector('#ph-closet').addEventListener('click', () => this.toggleWardrobe());
      this.cv.addEventListener('click', e => this.click(e));
      this.cv.addEventListener('mousemove', e => { const [x, y] = this.toWorld(e); this.cv.style.cursor = B.hit(x, y) || HOTSPOTS.some(h => x > h.box[0] && x < h.box[2] && y > h.box[1] && y < h.box[3]) ? 'pointer' : 'default'; });
      addEventListener('resize', () => this.resize()); this.resize(); this.renderChat();
    },
    toggleWardrobe(force) {
      const w = this.el.querySelector('#ph-wardrobe'), open = force !== undefined ? force : w.hidden; w.hidden = !open; this.el.querySelector('#ph-closet').setAttribute('aria-expanded', String(open));
      if (open) {
        w.innerHTML = CATS.map(c => `<div class="ph-cat"><h4>${esc(c)}</h4><div>${OUTFITS.filter(o => o.cat === c).map(o => `<button type="button" data-o="${o.id}" class="${o.id === ST.outfit ? 'on' : ''}"><i style="background:${o.top}"></i>${esc(o.name)}</button>`).join('')}</div></div>`).join('') + '<p class="ph-note">Pick one and your roommate walks to the closet to change.</p>';
        w.querySelectorAll('button[data-o]').forEach(b => b.addEventListener('click', () => { this.toggleWardrobe(false); Chat.send('Put on the ' + OUT[b.dataset.o].name.toLowerCase() + '.'); }));
      }
    },
    setUI(ui) { ST.ui = ui === 'golem' ? 'golem' : 'room'; mark(); this.apply(); },
    resize() {
      if (!this.cv) return; const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
      this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr); this.dpr = dpr;
      const bottom = ST && ST.ui === 'golem' ? 0 : 74;
      this.scale = Math.min(W / WW, (H - bottom) / WH); this.ox = (W - WW * this.scale) / 2; this.oy = Math.max(0, (H - bottom - WH * this.scale) / 2);
      Art.bgKey = ''; Art.cityKey = '';
    },
    toWorld(e) { const r = this.cv.getBoundingClientRect(); return [(e.clientX - r.left - this.ox) / this.scale, (e.clientY - r.top - this.oy) / this.scale]; },
    click(e) {
      const [x, y] = this.toWorld(e); ST.lastUser = NOW();
      if (B.hit(x, y)) { Chat.poke(); return; }
      const h = HOTSPOTS.find(q => x > q.box[0] && x < q.box[2] && y > q.box[1] && y < q.box[3]);
      if (h) { const a = h.cmd(); const st = planCommand(a); if (st) { if (B.pose === 'sleep' && a.type !== 'sleep' && a.type !== 'nap') { B.say(pick(LINES.pokeSleep)); return; } B.run(st, { interrupt: true }); if (h.say) B.say(a.type === 'tv_off' ? h.say[1] : h.say[0]); } return; }
      if (y > FT + 30 && y < FB) { if (B.pose === 'sleep') { B.say(pick(LINES.pokeSleep)); return; } B.run(planCommand({ type: 'walk_to', x, y }), { interrupt: true }); }
    },
    typing(on) { const i = this.el && this.el.querySelector('#ph-in'); if (i) { i.placeholder = on ? ST.name + ' is typing…' : 'Talk to ' + ST.name + '…'; } },
    renderChat() {
      if (!this.el || !ST) return; const log = this.el.querySelector('#ph-log'), msgs = ST.chat.slice(Chat.open ? -30 : -2);
      log.classList.toggle('open', Chat.open);
      log.innerHTML = msgs.map(m => `<div class="ph-m ${m.who === 'you' ? 'you' : 'rm'}"><b>${m.who === 'you' ? 'You' : esc(ST.name)}</b>${esc(m.text)}</div>`).join('') || `<div class="ph-m rm"><b>${esc(ST.name)}</b>Hi! I live here now. Say something, or tap me.</div>`;
      log.scrollTop = log.scrollHeight; this.typing(Chat.busy);
    },
    hud() {
      if (!this.el) return; const d = new Date();
      this.el.querySelector('#ph-time').textContent = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      this.el.querySelector('#ph-date').textContent = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      const face = { happy: 'Happy', chill: 'Chill', bored: 'Bored', sleepy: 'Sleepy', hungry: 'Hungry', grumpy: 'Grumpy', curious: 'Curious', lonely: 'Lonely', asleep: 'Asleep', annoyed: 'Annoyed', smug: 'Smug', surprised: 'Surprised' }[Brain.mood] || 'Chill';
      const n = ST.needs, bar = (k, lbl) => `<span title="${lbl}: ${Math.round(n[k])}"><i style="width:${Math.round(n[k])}%"></i></span>`;
      this.el.querySelector('#ph-mood').innerHTML = `<b>${esc(ST.name)}</b> · ${face} · <em>${esc(this.doingText())}</em><div class="ph-bars">${bar('energy', 'Energy')}${bar('happiness', 'Happiness')}${bar('hunger', 'Hunger')}${bar('boredom', 'Boredom')}</div>`;
    },
    apply() { // called often: turns the penthouse on or off to match Settings and where you are in Golem
      const on = this.enabled(), root = document.documentElement;
      root.classList.toggle('ph-on', on); root.classList.toggle('ph-room', on && ST && ST.ui !== 'golem');
      if (on && !this.on) { this.on = true; this.build(); this.resize(); this.last = performance.now(); this.loop(); }
      if (!on && this.on) { this.on = false; cancelAnimationFrame(this.raf); lsSave(); }
      if (on) this.resize();
    },
    visible() { const b = document.body, r = document.documentElement; return this.on && b.classList.contains('onhome') && !document.hidden && !r.classList.contains('widget') && !b.classList.contains('widget') && !r.classList.contains('sentry'); },
    loop() {
      if (!this.on) return; this.raf = requestAnimationFrame(() => this.loop());
      const t = performance.now(); let dt = (t - this.last) / 1000; this.last = t;
      if (dt > 30) { catchUp(dt); dt = 0.05; } dt = Math.min(dt, 0.1);
      if (!this.visible()) { this.hidden = true; return; }
      if (this.hidden) { this.hidden = false; if (this.greetOnShow) this.greet(); }
      Brain.tick(dt); B.update(dt); if (!this.el?.classList.contains('ph-photo')) this.draw(t / 1000);
      if (t - this.saveT > 3000) { this.saveT = t; if (dirtyLS) lsSave(); this.hud(); }
      if (t - this.dbT > 20000) { this.dbT = t; dbSave(); }
    },
    greet() { this.greetOnShow = false; const recent = ST.diary.filter(d => d.t > ST.lastSeen - 1000).slice(-2).map(d => d.text); let line = pick(LINES.back); if (recent.length && B.pose !== 'sleep') line += ' While you were gone I ' + recent[recent.length - 1] + '.'; if (B.pose !== 'sleep') { B.run([S('front'), P('wave', 1500, { f: 0 })], { interrupt: true }); B.say(line, true); } ST.lastSeen = NOW(); mark(); },
    draw(tm) {
      const cv = this.cv, c = cv.getContext('2d'), dpr = this.dpr, W = innerWidth, H = innerHeight, sc = this.scale, L = lightNow();
      // city backdrop: redrawn each minute or on resize
      const ck = W + 'x' + H + ':' + Math.floor(NOW() / 60000);
      if (Art.cityKey !== ck) { if (!Art.city) Art.city = document.createElement('canvas'); Art.city.width = cv.width; Art.city.height = cv.height; const cc = Art.city.getContext('2d'); cc.setTransform(dpr, 0, 0, dpr, 0, 0); Art.drawCity(cc, W, H, this.oy + 380 * sc, sc, L); Art.cityKey = ck;
        if (!Art.bg) Art.bg = document.createElement('canvas'); Art.bg.width = cv.width; Art.bg.height = cv.height; const bc = Art.bg.getContext('2d'); bc.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * this.ox, dpr * this.oy); bc.clearRect(-1000, -1000, 5000, 5000); Art.drawRoom(bc, L); }
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(Art.city, 0, 0); c.drawImage(Art.bg, 0, 0);
      c.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * this.ox, dpr * this.oy);
      Art.drawDynamic(c, L, tm);
      ST.world.mess.forEach(m => Art.mess(c, m)); ST.world.pillows.forEach(p => { if (p.floor && !p.held) Art.pillow(c, p.x, p.y, p.rot, p.c, Art.depth(p.y)); });
      const items = Art.props(c).concat([{ y: B.pose === 'sleep' ? 640 : B.pose === 'sit' || B.pose === 'eatsit' ? 690 : B.y, draw: () => Art.roommate(c, B, tm) }]);
      items.sort((a, b) => a.y - b.y).forEach(i => i.draw());
      Art.lighting(c, L, tm); Art.fx(c, B, tm); Art.bubble(c, B, sc);
    }
  };

  /* ---- Settings: a "Home screen" panel next to Golem's own settings ---- */
  function addSettings() {
    const grid = document.querySelector('#v-golem-settings .grid2'); if (!grid || document.getElementById('phset')) return;
    const p = document.createElement('div'); p.className = 'panel'; p.id = 'phset';
    p.innerHTML = `<div class="sh"><h3>Home screen</h3></div><p class="m">Pick what Home looks like. Penthouse gives you a living apartment with a tiny roommate who has its own moods, routine, closet and chat. Everything it does is saved, so the room stays how it left it.</p>
      <form class="f" id="phsetf" style="margin-top:10px"><label>Home style<select name="hs"><option value="space">Space (planet and stars)</option><option value="penthouse">Penthouse (with a roommate)</option></select></label>
      <label>Roommate's name<input name="nm" maxlength="24" placeholder="Moxie"></label>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn pri" type="submit">Save</button><button class="btn ghost danger" type="button" id="phreset">Reset the penthouse</button></div></form>`;
    grid.prepend(p);
    const f = p.querySelector('#phsetf'), fill = () => { const h = host(), st = h && h.settings ? h.settings() : {}; f.elements.hs.value = st.homeStyle === 'penthouse' ? 'penthouse' : 'space'; f.elements.nm.value = ST.name; };
    fill(); document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-v="golem-settings"]')) setTimeout(fill, 50); });
    f.addEventListener('submit', e => {
      e.preventDefault(); const h = host(); if (!h) return;
      h.settings().homeStyle = f.elements.hs.value; h.saveSettings();
      const nm = f.elements.nm.value.trim().replace(/[<>]/g, '').slice(0, 24); if (nm && nm !== ST.name) { ST.name = nm; mark(); }
      lsSave(); Shell.apply(); h.toast && h.toast(f.elements.hs.value === 'penthouse' ? 'Penthouse is your home screen now.' : 'Space is your home screen again.');
    });
    p.querySelector('#phreset').addEventListener('click', () => {
      if (!confirm('Reset the penthouse? Your roommate\'s room, outfit and chat go back to the start.')) return;
      const nm = ST.name; ST = freshState(); ST.name = nm; B.load(); mark(); lsSave(); dbSave(); Shell.renderChat(); host() && host().toast && host().toast('Penthouse reset.');
    });
  }

  /* ---- start ---- */
  function start() {
    const saved = lsLoad(); hadLocal = !!(saved && saved.v === 1); ST = sanitize(saved); B.load();
    if (saved) catchUp((NOW() - (ST.t || NOW())) / 1000); else diary('moved into the penthouse');
    addSettings(); Shell.apply(); dbLoad();
    setInterval(() => Shell.apply(), 2000);
    addEventListener('pagehide', () => { if (ST) { ST.lastSeen = NOW(); lsSave(); dirtyDB = true; dbSave(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden && ST) { ST.lastSeen = NOW(); lsSave(); dirtyDB = true; dbSave(); } });
    window.__penthouse = { state: () => ST, body: B, brain: Brain, chat: Chat, shell: Shell, art: Art, plan: planCommand, catchUp, OUTFITS };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
