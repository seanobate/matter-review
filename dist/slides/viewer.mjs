import {slides} from './slides.mjs?v=390c8dddc9';

// Keep cached artwork and the transcript on the same presentation revision.
const revision = new URL(import.meta.url).search;
const artwork = n => n + '.webp' + revision;
const byId = id => document.getElementById(id);
const stage = byId('stage');
const read = byId('read');
const full = byId('fullscreen');
const loading = byId('loading');
const unavailable = byId('unavailable');
const status = byId('status');
let page = byId('page');
let current = 1;
let displayed = 0;
let request = 0;
let noticeTimer;

function source({name, url}) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.setAttribute('aria-label',name);
  return a;
}

function describe(n) {
  const {title,body,links} = slides[n-1];
  byId('count').textContent = n + ' / ' + slides.length;
  byId('title').textContent = title;
  byId('words').replaceChildren(...body.map(line => {
    const p = document.createElement('p');
    p.textContent = line;
    return p;
  }));
  byId('sources').replaceChildren(...links.map(link => {
    const a = source(link);
    a.textContent = link.name;
    return a;
  }));
}

function turn(n, image) {
  const sheet = document.createElement('div');
  sheet.id = 'page';
  if (displayed) sheet.dataset.turn = n > displayed ? 'next' : 'prev';
  const links = document.createElement('div');
  links.id = 'links';
  links.append(...slides[n-1].links.map(link => {
    const a = source(link);
    a.title = link.name;
    ['left','top','width','height'].forEach((key,i) => {
      a.style[key] = link.rect[i] + '%';
    });
    return a;
  }));
  sheet.append(image,links);
  page.replaceWith(sheet);
  page = sheet;
  displayed = n;
}

function ready() {
  clearTimeout(noticeTimer);
  stage.setAttribute('aria-busy','false');
  page.inert = false;
  loading.hidden = true;
}

async function show() {
  const n = Number(location.hash.slice(1));
  current = Number.isInteger(n) && n >= 1 && n <= slides.length ? n : 1;
  const ticket = ++request;
  const title = slides[current-1].title;
  const label = 'Slide ' + current + ' of ' + slides.length + '. ' + title;
  byId('prev').disabled = current === 1;
  byId('next').disabled = current === slides.length;
  unavailable.hidden = true;
  if (displayed === current) {
    ready();
    status.textContent = label;
    return;
  }

  // Keep the last complete page until the new artwork is decoded.
  if (!displayed) describe(current);
  stage.setAttribute('aria-busy','true');
  page.inert = true;
  const pending = 'Loading slide ' + current + ' of ' + slides.length;
  byId('loading-label').textContent = pending;
  clearTimeout(noticeTimer);
  if (loading.hidden) {
    noticeTimer = setTimeout(() => {
      loading.hidden = false;
      status.textContent = pending;
    }, 180);
  } else {
    status.textContent = pending;
  }

  const image = new Image(2560,1440);
  image.id = 'slide';
  image.className = 'artwork';
  image.draggable = false;
  image.alt = title;
  image.setAttribute('aria-describedby','words');
  image.src = artwork(current);
  try {
    await image.decode();
  } catch {
    if (ticket !== request) return;
    ready();
    page.hidden = true;
    page.replaceChildren();
    displayed = 0;
    describe(current);
    const message = 'Couldn’t load slide ' + current + '.';
    byId('error-label').textContent = message;
    unavailable.hidden = false;
    textMode(true);
    status.textContent = message + ' Try again or open the PDF.';
    return;
  }
  // A slower request must never overwrite a more recent navigation.
  if (ticket !== request) return;
  ready();
  const neighbor = current + (current < displayed ? -1 : 1);
  if (displayed) describe(current);
  turn(current, image);
  status.textContent = label;
  if (slides[neighbor-1] && !navigator.connection?.saveData) {
    new Image().src = artwork(neighbor);
  }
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
byId('retry').onclick = show;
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
  start = e.touches.length === 1 && !e.target.closest('a,button') ? e.touches[0] : null;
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
textMode(matchMedia('(max-width:700px) and (orientation:portrait)').matches);
document.querySelector('nav').hidden = false;
show();
