const byId = id => document.getElementById(id);
const stack = byId('stack');
const flyer = byId('flyer');
const guide = byId('guide');
const feedback = byId('feedback');
const dialog = document.querySelector('dialog');
const main = document.querySelector('main');
const island = stack.firstElementChild;
const palette = [
  ['#ffedb6','#209dac'], ['#ffecbd','#ef6546'],
  ['#ffd0bd','#df5680'], ['#c3f5d9','#21a78d'],
  ['#ffe3ae','#f49a37'], ['#c0eaff','#497cc6']
];
let level, topFloor, maxCombo, phase, previous, position, direction, elapsed, target;
let record = Number(readSetting('record')) || 0;
let muted = readSetting('mute') === 'yes';
let audio;

function readSetting(key) {
  try { return localStorage.getItem('cloud-house.' + key); } catch { return null; }
}
function save(key, value) {
  try { localStorage.setItem('cloud-house.' + key, value); } catch {}
}
function chime(notes) {
  if (muted || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    notes.forEach((frequency,index) => {
      const start = audio.currentTime + index * 0.075;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.085,start);
      volume.gain.exponentialRampToValueAtTime(0.001,start + 0.22);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 0.23);
    });
  } catch {}
}
function setSoundIcon() {
  const button = byId('sound');
  button.title = muted ? '开启声音' : '静音';
  button.setAttribute('aria-label',button.title);
  button.querySelector('use').setAttribute('href', muted ? '#volume-x' : '#volume-2');
}
function resize() {
  const scale = Math.min(innerWidth / 480,innerHeight / 800,1.6);
  byId('world').style.setProperty('--scale',scale);
}
function makeFloor(width, number) {
  const block = document.createElement('div');
  const [wall, trim] = palette[number % palette.length];
  block.className = 'floor';
  block.style.width = width + 'px';
  block.style.setProperty('--wall',wall);
  block.style.setProperty('--trim',trim);
  const parts = width < 137 ? ['face'] : ['window', number ? 'face' : 'door', 'window'];
  for (const name of parts) {
    const part = document.createElement('i');
    part.className = name;
    block.append(part);
  }
  return block;
}
function placeFlyer(height) {
  const left = position - topFloor.width / 2;
  flyer.style.transform = 'translate(' + left + 'px,' + height + 'px)';
  guide.style.left = left + 'px';
}
function spawn() {
  phase = 'flying';
  direction = level % 2 ? -1 : 1;
  position = -direction * (216 - topFloor.width / 2);
  flyer.style.width = guide.style.width = topFloor.width + 'px';
  flyer.replaceChildren(makeFloor(topFloor.width,level + 1));
  placeFlyer(-184);
  flyer.hidden = guide.hidden = false;
}
function restart() {
  if (dialog.open) dialog.close();
  elapsed = level = maxCombo = 0;
  topFloor = { width: initialWidth, center: 0, combo: 0 };
  byId('score').textContent = level;
  byId('best').textContent = record;
  stack.style.transform = '';
  const base = makeFloor(initialWidth,0);
  base.style.left = -initialWidth / 2 + 'px';
  stack.replaceChildren(island, base);
  island.style.top = '0px';
  feedback.textContent = '';
  spawn();
}
function drop() {
  if (dialog.open || phase !== 'flying') return;
  chime([350]);
  target = land(topFloor,position,topFloor.combo);
  phase = 'falling';
  guide.hidden = true;
  elapsed = 0;
}
function finishFloor() {
  level++;
  maxCombo = Math.max(maxCombo,target.combo);
  byId('score').textContent = level;
  if (level > record) {
    record = level;
    byId('best').textContent = level;
    save('record',record);
  }
  const block = makeFloor(target.width,level);
  block.style.left = target.center - target.width / 2 + 'px';
  block.style.top = '-88px';
  stack.append(block);
  flyer.hidden = true;
  chime(target.combo ? [659,830,988] : [490,586]);
  feedback.textContent = target.expanded ? '完美扩建！' : target.combo ? '完美 × ' + target.combo : '+1';
  feedback.animate([{transform:'translateY(10px)'},{transform:'translateY(-54px)',opacity:0}],
    { duration:520, fill:'forwards' });
  phase = 'lifting';
  elapsed = 0;
  topFloor = target;
}
function liftDone() {
  stack.style.transform = '';
  for (const block of Array.from(stack.children)) {
    const newY = Number.parseFloat(block.style.top || 0) + 88;
    if (newY > 900) block.remove();
    else block.style.top = newY + 'px';
  }
  spawn();
}
function frame(time) {
  const delta = Math.min(45, time - (previous || time));
  previous = time;
  requestAnimationFrame(frame);
  if (dialog.open) return;
  elapsed += delta;
  if (phase === 'flying') {
    const limit = 216 - topFloor.width / 2;
    const speed = Math.min(355,145 + level * 9);
    position += direction * speed * delta / 1000;
    if (Math.abs(position) >= limit) {
      direction *= -1;
      position = -direction * limit;
    }
    placeFlyer(-184);
  } else if (phase === 'falling') {
    placeFlyer(-184 + 96 * (elapsed / 155) ** 2);
    if (elapsed >= 155 && target) finishFloor();
    else if (!target && elapsed >= 405) {
      phase = 'lost';
      chime([392,311,196]);
      showDialog(true);
    }
  } else if (phase === 'lifting') {
    const fraction = Math.min(1,elapsed / 210);
    stack.style.transform = 'translateY(' + 88 * (1 - (1 - fraction) ** 3) + 'px)';
    if (fraction === 1) liftDone();
  }
}
function showDialog(lost = false) {
  if (dialog.open) return;
  byId('heading').textContent = lost ? '本局结束' : '游戏暂停';
  byId('total').textContent = level;
  byId('stats').textContent = '最高 ' + record + ' 层  ·  最佳连击 ' + maxCombo;
  byId('resume').hidden = lost;
  byId('retry').classList.toggle('action',lost);
  dialog.showModal();
}
byId('sound').onclick = () => {
  muted = !muted;
  save('mute',muted ? 'yes' : 'no');
  setSoundIcon();
  chime([659,988]);
};
byId('hold').onclick = () => showDialog();
byId('resume').onclick = () => dialog.close();
byId('retry').onclick = restart;
dialog.oncancel = event => { if (phase === 'lost') event.preventDefault(); };
main.onpointerdown = event => {
  if (event.isPrimary && event.button === 0 && !event.target.closest('header')) drop();
};
byId('drop').onclick = event => { if (!event.detail) drop(); };
document.onkeydown = event => {
  if (dialog.open || event.repeat) return;
  if (event.code === 'Space') {
    event.preventDefault();
    drop();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    showDialog();
  }
};
document.onvisibilitychange = () => {
  if (document.hidden && (level || phase !== 'flying')) showDialog();
};
window.onresize = resize;
resize();
setSoundIcon();
restart();
requestAnimationFrame(frame);
