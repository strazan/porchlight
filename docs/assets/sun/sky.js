const byId = id => document.getElementById(id);
const world = byId("world");
const sun = byId("sun");
const cue = byId("cue");
const water = byId("water");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const staticPoster = new URLSearchParams(location.search).has("static");
const still = () => reduced.matches || staticPoster;
document.documentElement.classList.toggle("still",staticPoster);
const portrait = matchMedia("(max-aspect-ratio: 9/10), (max-width: 680px) and (orientation: portrait)");
const touch = matchMedia("(pointer: coarse)");
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const prefersSplit = () => touch.matches || innerWidth < 740 || screen.availWidth < 960;
let seed = 241;
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;

for (const [x,y,w,tilt] of [[65,57,1.45,10],[67,55.5,1.05,9],[70,52.2,1.85,-17],[72.4,53.2,1.1,2],[74,51,.78,13]]) {
  byId("birds").insertAdjacentHTML("beforeend",`<svg viewBox="0 0 42 15" style="left:${x}%;top:${y}%;width:${w}%;transform:rotate(${tilt}deg)"><path d="M0 4Q14 4 22 9Q29 0 42 0Q29 4 23 14L20 14Q15 8 0 4"/></svg>`);
}

const ripples = Array.from({length: 400}, () => ({
  v: rand() ** 1.25, dx: (rand() + rand() - 1), phase: rand() * 6.28,
  speed: .6 + rand() * 2.3, width: .04 + rand() ** 2 * .2, opacity: .36 + rand() * .64
}));
const ctx = water.getContext("2d");
function reflect(x, size, time) {
  const w = water.width, h = water.height;
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.translate(x,0);
  ctx.scale(size*.69, h*1.6);
  const gradient = ctx.createRadialGradient(0,0,0,0,0,1);
  gradient.addColorStop(0,"#ffffa0");
  gradient.addColorStop(.34,"#ffe34d");
  gradient.addColorStop(.59,"#ff7f13");
  gradient.addColorStop(.75,"#ff591195");
  gradient.addColorStop(1,"#ff420000");
  ctx.fillStyle = gradient;
  ctx.fillRect(-1,0,2,1);
  ctx.restore();
  ctx.fillStyle = "#fff4a4";
  for (const {v,dx,phase,speed,width,opacity} of ripples) {
    const pulse = .5 + .5 * Math.sin(phase + time * speed);
    const a = opacity * pulse ** 2 * (1 - Math.abs(dx));
    const center = x + dx * size * (.42 + v * .1) + pulse * size * .019;
    const length = width * size * (.25 + v) * (.5 + pulse * .7);
    ctx.globalAlpha = a;
    ctx.fillRect(center - length/2,v*h + pulse * 2,length,2 + v*13);
  }
  ctx.globalAlpha = 1;
}

let lastLayout = "", lastDraw = 0, lastX, lastY, lastMode;
function paint({left, top, width, height, x, y, size, mode, dragging, towardsLeft, time, west}) {
  const layout = `${left},${top},${width},${height},${size},${west}`;
  const changed = layout !== lastLayout;
  const modeChanged = mode !== lastMode;
  if (changed) {
    lastLayout = layout;
    Object.assign(world.style,{ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    world.style.setProperty("--disk", `${size}px`);
    const w = Math.min(6144,Math.round(width*1.5));
    const h = Math.min(2048,Math.round(height*.31*1.5));
    if (water.width !== w) water.width = w;
    if (water.height !== h) water.height = h;
  }
  if (changed || modeChanged) {
    lastMode = mode;
    const paired = mode === "pair" || mode === "split";
    document.body.classList.toggle("playing",mode !== "home");
    document.body.classList.toggle("paired",paired);
    document.body.classList.toggle("split",mode === "split");
    document.body.classList.toggle("west",mode === "pair" && west);
    document.body.classList.toggle("east",mode === "pair" && !west);
    byId("back").querySelector("span").textContent = mode === "pair" ? "Rejoin windows" : mode === "split" ? "Rejoin sky" : "Porchlight";
    byId("open").querySelector("span").textContent = prefersSplit() ? "Split the sky" : "Open a second window";
    document.querySelector("main").inert = mode !== "home";
    if (mode === "home") {
      cue.style.left = `${left+x}px`;
      cue.style.top = `${top+y-size*.04}px`;
    }
  }
  document.body.classList.toggle("dragging",dragging);
  byId("send").querySelector("svg").style.transform = towardsLeft ? "scaleX(-1)" : "";
  if (changed || modeChanged || x !== lastX || y !== lastY) {
    const shift = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
    sun.style.transform = shift;
    const inView = x+left+size/2 > 0 && x+left-size/2 < innerWidth;
    sun.tabIndex = inView ? 0 : -1;
    byId("light").style.transform = shift;
    const altitude = y/height;
    const orange = clamp((.445-altitude)*10,0,1);
    world.style.setProperty("--day",clamp((.5-altitude)*10,0,1));
    world.style.setProperty("--orange",orange);
    water.style.filter = orange ? `hue-rotate(${-20*orange}deg)` : "";
    world.style.setProperty("--night",clamp((y/height-.54)*7,0,1));
    water.style.opacity = clamp(1-(y/height-.58)*4,0,1);
    if (mode === "split") {
      const balance = clamp(((x + left)/innerWidth - .25)*2,0,1);
      byId("seam").style.setProperty("--west",balance*.76);
      byId("seam").style.setProperty("--east",(1-balance)*.76);
    }
  }
  if (changed || x !== lastX || (!still() && time-lastDraw > 1000/30)) {
    reflect(x*water.width/width,size*water.width/width,still() ? 0 : time/1000);
    lastDraw = time;
  }
  lastX = x;
  lastY = y;
  if (modeChanged) document.documentElement.classList.add("ready");
}

let audio, volume, audible = false;
function note(pitch, level, duration) {
  if (!audible) return;
  const wave = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
  wave.frequency.value = pitch;
  gain.gain.value = 0;
  gain.gain.linearRampToValueAtTime(level,now+.09);
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  wave.connect(gain).connect(volume);
  wave.start();
  wave.stop(now+duration);
}
function sound() {
  if (!audio) {
    audio = new AudioContext();
    volume = audio.createGain();
    volume.gain.value = 0;
    volume.connect(audio.destination);
    const noise = audio.createBuffer(1,audio.sampleRate*6,audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i=0; i<samples.length; i++) samples[i] = Math.random() * .35 - .175;
    const surf = audio.createBufferSource();
    surf.loop = true;
    surf.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.frequency.value = 530;
    const tide = audio.createOscillator(), depth = audio.createGain();
    tide.frequency.value = .12;
    depth.gain.value = 270;
    tide.connect(depth).connect(filter.frequency);
    tide.start();
    surf.connect(filter).connect(volume);
    surf.start();
    for (const pitch of [110,164.81,220.24,277.18]) {
      const wave = audio.createOscillator(), gain = audio.createGain();
      wave.frequency.value = pitch;
      gain.gain.value = .013;
      wave.connect(gain).connect(volume);
      wave.start();
    }
  }
  audio.resume();
  audible = !audible;
  volume.gain.setTargetAtTime(audible ? .7 : 0,audio.currentTime,.16);
  note(440,.09,3);
  byId("sound").setAttribute("aria-pressed",audible);
  byId("sound").querySelector("span").textContent = audible ? "Sound on" : "Sound off";
}

function bounds(win) {
  const frame = Math.max(0,Math.round((win.outerWidth-win.innerWidth)/2));
  const left = win.screenX + frame;
  const shadow = frame > 12 ? frame*2 : frame;
  const top = win.screenY + Math.max(0,win.outerHeight-win.innerHeight-shadow);
  return { left, top, width: win.innerWidth, height: win.innerHeight,
    right: left + win.innerWidth, bottom: top + win.innerHeight };
}

function moved(before,after) {
  return before && after && (before.left !== after.left || before.top !== after.top ||
    before.width !== after.width || before.height !== after.height);
}

function conductor() {
  let mode = "home", guest, placement, drag, flight, box, size, x, y, a, b, joinTimer;
  let frame;
  const announce = text => byId("status").textContent = text;
  const now = () => performance.timeOrigin + performance.now();
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function measure() {
    a = bounds(window);
    b = mode === "pair" ? bounds(guest) : null;
    const left = b ? Math.min(a.left,b.left) : a.left;
    const top = b ? Math.min(a.top,b.top) : a.top;
    const width = (b ? Math.max(a.right,b.right) : a.right) - left;
    const height = (b ? Math.max(a.bottom,b.bottom) : a.bottom) - top;
    const mobile = !b && portrait.matches;
    box = {left,top,width,height};
    size = mobile ? Math.min(width*.86,height*.4) : Math.min(width*.52,height*.63);
    if (mode === "split") size = Math.min(size,width*.45);
    if (b) size = Math.min(size,a.width*.9,b.width*.9,a.height*.78,b.height*.78);
    if (mode === "home") {
      x = a.left + width*.5;
      y = top + height*(mobile ? .55 : .535);
    }
  }
  function destinations() {
    const second = b || a;
    const side = b ? (b.left+b.right > a.left+a.right ? 1 : -1) : 1;
    const firstX = b && (b.left >= a.right || b.right <= a.left) ? .56 : side === 1 ? .25 : .75;
    const lastX = b ? .5 : .75;
    return [
      {x:a.left+a.width*firstX,y:a.top+a.height*.487},
      {x:second.left+second.width*lastX,y:second.top+second.height*.495}
    ];
  }
  function destination() {
    const [first,second] = destinations();
    const metric = pt => Math.hypot(pt.x-x,pt.y-y);
    return metric(first) <= metric(second) ? second : first;
  }
  function to(target,duration=1250,delay=0) {
    note(330 + 165*(target.x>x),.08,3);
    flight = {x,y,target,start:now()+delay,duration};
    if (still()) {
      x = target.x;
      y = target.y;
      flight = null;
    }
  }
  function disconnect() {
    clearTimeout(joinTimer);
    if (guest && !guest.closed) guest.close();
    guest = null;
    placement = null;
    byId("open").disabled = false;
  }
  function home() {
    if (mode === "home" && !guest) return;
    const restore = guest || mode === "split" ? byId("open") : sun;
    mode = "home";
    drag = flight = null;
    disconnect();
    announce("The sun is home.");
    measure();
    schedule();
    requestAnimationFrame(() => restore.focus({preventScroll:true}));
  }
  function startPass() {
    const [first,second] = destinations();
    if (!b || (b.left < a.right && b.right > a.left)) {
      x = first.x;
      y = first.y;
    } else {
      x = a.left+a.width*.5;
      y = a.top+a.height*.535;
    }
    to(second,2100,480);
  }
  function pair(other) {
    if (other && other !== guest) return false;
    if (other && mode === "pair") {
      drag = null;
      return true;
    }
    clearTimeout(joinTimer);
    mode = other ? "pair" : "split";
    drag = flight = null;
    measure();
    if (other) {
      placement.deadline = now()+450;
      const chrome = clamp(other.outerHeight-other.innerHeight,0,150);
      if (Math.abs(placement.left-b.left)>12 || Math.abs(placement.width-b.width)>12 || Math.abs(a.top-b.top)>4) {
        try {
          other.resizeTo(placement.width,a.height+chrome);
          other.moveTo(placement.left,a.top-chrome);
        } catch {}
      }
      joinTimer = setTimeout(() => {
        if (guest !== other || other.closed) return;
        if (Math.abs(b.left-a.left)<10 && Math.abs(b.top-a.top)<10 &&
            Math.abs(b.width-a.width)<10 && Math.abs(b.height-a.height)<10) split();
      },450);
    } else startPass();
    schedule();
    announce(other ? "Two windows, one sun. Drag or press Space to send it." : "Sky split in two. Drag or press Space to send the sun.");
    return true;
  }
  function split() {
    disconnect();
    pair();
    requestAnimationFrame(() => byId("send").focus({preventScroll:true}));
  }
  function openSky() {
    if (guest) return;
    if (prefersSplit()) return split();
    measure();
    const leftEdge = screen.availLeft || 0;
    const rightEdge = leftEdge + screen.availWidth;
    const gap = 10;
    const east = rightEdge-a.right-gap;
    const west = a.left-leftEdge-gap;
    const beside = Math.max(east,west) > 440;
    const width = Math.round(Math.min(a.width*.88,beside ? Math.max(east,west) - gap : a.width*.43));
    const left = beside ? (east > west ? a.right+gap : a.left-width-gap) : a.right-width-23;
    placement = {left,width};
    const url = new URL("?sky",location.href);
    const features = `popup=yes,width=${width},height=${a.height},left=${left},top=${Math.max(screen.availTop || 0,a.top-48)}`;
    try {
      guest = window.open(url,"_blank",features);
    } catch {
      return split();
    }
    if (!guest || guest.closed) return split();
    byId("open").disabled = true;
    joinTimer = setTimeout(split,4000);
    schedule();
  }
  function send() {
    if (mode === "home") mode = "free";
    to(destination());
  }
  function move(px,py) {
    flight = null;
    const pt = {x:px,y:py};
    const distance = rect => Math.hypot(clamp(px,rect.left,rect.right)-px,clamp(py,rect.top,rect.bottom)-py);
    const pane = !b || distance(a) <= distance(b) ? a : b;
    pt.x = clamp(px,pane.left+size*.08,pane.right-size*.08);
    pt.y = clamp(py,pane.top+size*.33,pane.top+pane.height*.682);
    return pt;
  }
  function action(type,px,py) {
    schedule();
    if (type === "home") return home();
    if (type === "send") return send();
    if (type === "nudge") {
      if (mode === "home") mode = "free";
      flight = null;
      x = clamp(x+px,Math.min(a.left,b?.left ?? a.left)+size*.12,Math.max(a.right,b?.right ?? a.right)-size*.12);
      y = clamp(y+py,box.top+size*.26,box.top+box.height*.68);
    }
    if (type === "down") {
      flight = null;
      drag = {dx:px-x,dy:py-y,startX:x,startY:y,moved:false};
      note(660,.055,2);
    }
    if (type === "travel" && drag) {
      x = px-drag.dx;
      y = clamp(py-drag.dy,box.top+size*.26,box.top+box.height*.68);
      if (Math.hypot(x-drag.startX,y-drag.startY)>5) {
        drag.moved = true;
        if (mode === "home") mode = "free";
      }
    }
    if ((type === "up" || type === "cancel") && drag) {
      if (!drag.moved && type === "up") send();
      else {
        const point = move(x,y);
        if (x !== point.x || y !== point.y) to(point,400);
        else note(440,.08,3);
      }
      drag = null;
    }
    if (type === "place") to(move(px,py),700);
  }
  function draw() {
    frame = null;
    try {
      if (guest?.closed) home();
      if (mode === "pair" && !guest.skyView) {
        if (guest.location.pathname !== location.pathname || guest.location.search !== "?sky") {
          guest = null;
          home();
        } else {
          return schedule();
        }
      }
    } catch {
      guest = null;
      home();
    }
    const previous = a;
    const lastGuest = b;
    measure();
    if (b && placement) {
      if (Math.abs(placement.left-b.left)>12 && now()<placement.deadline) return schedule();
      placement = null;
      startPass();
    } else if (mode !== "home" && !drag && (moved(previous,a) || moved(lastGuest,b))) {
      if (b && flight?.start > now()) startPass();
      else {
        const contains = pane => pane && x >= pane.left && x <= pane.right && y >= pane.top && y <= pane.bottom;
        const inGuest = b && contains(lastGuest);
        const from = inGuest ? lastGuest : previous;
        const into = inGuest ? b : a;
        flight = null;
        x = into.left+(x-from.left)*into.width/Math.max(1,from.width);
        y = into.top+(y-from.top)*into.height/Math.max(1,from.height);
        if (!contains(a) && !contains(b)) ({x,y} = move(x,y));
      }
    }
    const time = now();
    if (flight) {
      const t = still() ? 1 : clamp((time-flight.start)/flight.duration,0,1);
      const ease = t*t*(3-2*t);
      x = flight.x + (flight.target.x-flight.x)*ease;
      const arc = Math.min(box.height*.18,Math.abs(flight.x-flight.target.x)*.24);
      y = flight.y + (flight.target.y-flight.y)*ease - Math.sin(Math.PI*t)*arc;
      if (t === 1) flight = null;
    }
    const view = { ...box, x:x-box.left, y:y-box.top, size, mode, time, dragging:!!drag, towardsLeft:destination().x<x };
    paint({...view,left:box.left-a.left,top:box.top-a.top,west:b && a.left <= b.left});
    if (b) guest.skyView({...view,left:box.left-b.left,top:box.top-b.top,west:b.left < a.left});
    if (guest || !still()) schedule();
  }
  byId("open").onclick = openSky;
  window.addEventListener("pagehide",home);
  window.addEventListener("pageshow",schedule);
  window.addEventListener("resize",schedule);
  reduced.addEventListener("change",schedule);
  draw();
  return {action,pair};
}

function join() {
  try {
    if (location.search === "?sky" && opener && opener.location.origin === location.origin) {
      window.skyView = paint;
      if (opener.porch?.pair(window)) {
        document.body.classList.add("playing","paired");
        return opener.porch;
      }
    }
  } catch {}
  document.documentElement.classList.remove("joining");
  return conductor();
}
window.porch = join();
const act = window.porch.action;
sun.disabled = false;
function point(type,event) {
  const rect = bounds(window);
  act(type,event.clientX+rect.left,event.clientY+rect.top);
}
let pointer;
sun.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0) return;
  pointer = event.pointerId;
  sun.setPointerCapture(pointer);
  point("down",event);
};
sun.onpointermove = event => { if (pointer === event.pointerId) point("travel",event); };
sun.onpointerup = event => {
  if (pointer !== event.pointerId) return;
  pointer = undefined;
  act("up");
};
sun.onpointercancel = sun.onlostpointercapture = event => {
  if (pointer !== event.pointerId) return;
  pointer = undefined;
  act("cancel");
};
sun.onclick = event => { if (event.detail === 0) act("send"); };
world.onclick = event => { if (event.target === world) point("place",event); };
byId("send").onclick = () => act("send");
byId("back").onclick = () => act("home");
byId("sound").onclick = sound;
window.addEventListener("keydown",event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.target.matches("input")) {
    if (event.key === "Escape") byId("brew").focus();
    return;
  }
  if (event.key === "Escape") act("home");
  if (event.key === " " && event.target === document.body) {
    event.preventDefault();
    act("send");
  }
  const step = event.shiftKey ? 50 : 14;
  const arrows = { ArrowUp:[0,-step], ArrowDown:[0,step], ArrowLeft:[-step,0], ArrowRight:[step,0] };
  if (Object.hasOwn(arrows,event.key)) {
    event.preventDefault();
    act("nudge",...arrows[event.key]);
  }
});
byId("brew").onclick = async () => {
  const label = byId("brew").querySelector("span");
  const command = byId("command");
  try {
    await navigator.clipboard.writeText(command.value);
    label.textContent = "Copied!";
    byId("status").textContent = "Homebrew command copied.";
    setTimeout(() => label.textContent = "Copy brew",1800);
  } catch {
    command.hidden = false;
    command.select();
    command.onblur = () => command.hidden = true;
  }
};
