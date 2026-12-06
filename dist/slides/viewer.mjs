import {slides} from './slides.mjs';

const byId = id => document.getElementById(id);
const image = byId('slide');
const stage = byId('stage');
const read = byId('read');
const full = byId('fullscreen');
let current = 1;

function source({name, url}) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.setAttribute('aria-label',name);
  return a;
}

function show() {
  const n = Number(location.hash.slice(1));
  current = Number.isInteger(n) && n >= 1 && n <= slides.length ? n : 1;
  const {title,body,links} = slides[current-1];
  image.alt = title;
  image.src = current + '.webp';
  byId('title').textContent = title;
  byId('words').replaceChildren(...body.map(line => {
    const p = document.createElement('p');
    p.textContent = line;
    return p;
  }));
  byId('links').replaceChildren(...links.map(link => {
    const a = source(link);
    a.title = link.name;
    ['left','top','width','height'].forEach((key,i) => {
      a.style[key] = link.rect[i] + '%';
    });
    return a;
  }));
  byId('sources').replaceChildren(...links.map(link => {
    const a = source(link);
    a.textContent = link.name;
    return a;
  }));
  byId('prev').disabled = current === 1;
  byId('next').disabled = current === slides.length;
  byId('count').textContent = current + ' / ' + slides.length;
  byId('status').textContent = 'Slide ' + current + ' of ' + slides.length + '. ' + title;
  if (current < slides.length) new Image().src = (current + 1) + '.webp';
}

function go(n) {
  if (n < 1 || n > slides.length || n === current) return;
  history.replaceState(null,'','#'+n);
  show();
}

function textMode(open) {
  byId('transcript').hidden = !open;
  read.setAttribute('aria-expanded',String(open));
  read.textContent = open ? 'Hide text' : 'Slide text';
}

byId('prev').onclick = () => go(current-1);
byId('next').onclick = () => go(current+1);
read.onclick = () => {
  textMode(byId('transcript').hidden);
  if (!byId('transcript').hidden) byId('transcript').scrollIntoView({block:'nearest'});
};

document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  if (e.key === ' ' && e.target.closest('button, a')) return;
  const keys = {ArrowLeft: current-1, PageUp: current-1, ArrowRight: current+1,
    PageDown: current+1, ' ': current+1, Home: 1, End: slides.length};
  if (Object.hasOwn(keys,e.key)) {
    e.preventDefault();
    go(keys[e.key]);
  }
});

let start;
stage.addEventListener('touchstart', e => {
  start = e.touches.length === 1 && !e.target.closest('a') ? e.touches[0] : null;
},{passive:true});
stage.addEventListener('touchend', e => {
  if (!start || e.touches.length) return;
  const dx = e.changedTouches[0].clientX - start.clientX;
  const dy = e.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx)>50 && Math.abs(dx)>2*Math.abs(dy)) go(current-Math.sign(dx));
  start = null;
});
full.hidden = !document.fullscreenEnabled;
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.body.requestFullscreen();
  } catch {
    full.textContent = 'Full screen unavailable';
    full.disabled = true;
  }
};
document.addEventListener('fullscreenchange', () => {
  full.firstChild.textContent = document.fullscreenElement ? 'Exit' : 'Full screen';
});
window.addEventListener('hashchange',show);
image.onerror = () => {
  image.alt = 'Slide unavailable. Download the PDF or read the slide text below.';
  byId('links').replaceChildren();
  textMode(true);
};
textMode(matchMedia('(max-width:700px) and (orientation:portrait)').matches);
document.querySelector('nav').hidden = false;
show();
