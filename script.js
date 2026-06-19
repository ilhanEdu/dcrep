/* ============================================================
   dcRep — Waitlist + Manifesto (10x)
   Forms · scroll reveals · scroll progress · the leaderboard flip.
   Swap localStorage for a real endpoint at launch (see TODO).
   ============================================================ */

const STORAGE_KEY = 'dcrep_waitlist';
const BASE_COUNT = 0; // seed a starting number for social proof if you like
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- storage ---------- */
const getEntries = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
};
const saveEntry = (entry) => {
  const entries = getEntries();
  entries.push(entry);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  return entries.length;
};
const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/* ---------- live count ---------- */
const countEl = document.getElementById('waitlist-count');
function setCount(n) {
  if (!countEl) return;
  const end = BASE_COUNT + n;
  const start = parseInt(countEl.textContent) || 0;
  if (start === end) { countEl.textContent = end; return; }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min((now - t0) / 700, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    countEl.textContent = Math.round(start + (end - start) * eased);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
setCount(getEntries().length);

/* ---------- forms ---------- */
function wire(formId) {
  const form = document.getElementById(formId);
  if (!form) return;
  const btn = form.querySelector('button[type="submit"]');
  const btnText = btn.querySelector('.btn-text');
  const btnLoading = btn.querySelector('.btn-loading');
  const input = form.querySelector('input[type="email"]');
  const note = form.querySelector('.note');
  const success = form.parentElement.querySelector('.success');
  const noteDefault = note ? note.innerHTML : '';

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = (input.value || '').trim().toLowerCase();
    if (!validEmail(email)) {
      if (note) { note.textContent = 'Please enter a valid email address.'; note.classList.add('error'); }
      input.focus();
      return;
    }
    if (note) { note.innerHTML = noteDefault; note.classList.remove('error'); }
    if (getEntries().some(en => en.email === email)) { reveal(form, success); return; }

    btnText.hidden = true; btnLoading.hidden = false; btn.disabled = true;
    // TODO: POST `email` to your backend / form service here.
    await new Promise(r => setTimeout(r, 900));
    const count = saveEntry({ email, ref: formId, at: new Date().toISOString() });
    setCount(count);
    console.log('dcRep waitlist signup:', email, '— total:', count);
    btnText.hidden = false; btnLoading.hidden = true; btn.disabled = false;
    reveal(form, success);
  });
}
function reveal(form, success) { form.hidden = true; if (success) success.hidden = false; }
wire('form-top');
wire('form-bottom');

/* ---------- scroll reveals ---------- */
const io = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('in');
      entry.target.querySelectorAll('.underline').forEach(u => u.classList.add('animate-underline'));
      io.unobserve(entry.target);
    }
  });
}, { threshold: 0.25, rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

window.addEventListener('load', () => {
  document.querySelectorAll('.hero .underline').forEach(u => u.classList.add('animate-underline'));
});

/* ---------- scroll progress ---------- */
const progress = document.getElementById('progress');
function onScroll() {
  const h = document.documentElement;
  const max = h.scrollHeight - h.clientHeight;
  const p = max > 0 ? (h.scrollTop / max) * 100 : 0;
  progress.style.width = p + '%';
}
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ============================================================
   The leaderboard that flips (FLIP technique)
   Lie order = current DOM order (loudest on top).
   Truth order = who actually earned it (quiet_dev first).
   ============================================================ */
const TRUTH_ORDER = ['dev', 'side', 'hype', 'gm', 'plus'];

function flipLeaderboard() {
  const card = document.getElementById('lb-card');
  const list = document.getElementById('lb-list');
  if (!card || !list || card.classList.contains('flipped')) return;

  const rows = Array.from(list.children);

  if (reduceMotion) {
    TRUTH_ORDER.forEach(k => {
      const row = rows.find(r => r.dataset.key === k);
      if (row) list.appendChild(row);
    });
    card.classList.add('flipped');
    return;
  }

  // FIRST: record positions
  const first = new Map(rows.map(r => [r, r.getBoundingClientRect().top]));
  // reorder DOM
  TRUTH_ORDER.forEach(k => {
    const row = rows.find(r => r.dataset.key === k);
    if (row) list.appendChild(row);
  });
  // INVERT: jump each row back to its old spot
  rows.forEach(r => {
    const dy = first.get(r) - r.getBoundingClientRect().top;
    r.style.transition = 'none';
    r.style.transform = `translateY(${dy}px)`;
  });
  // PLAY: release to natural position
  requestAnimationFrame(() => requestAnimationFrame(() => {
    rows.forEach((r, i) => {
      r.style.transition = `transform 0.75s cubic-bezier(0.22,1,0.36,1) ${i * 0.04}s`;
      r.style.transform = '';
    });
  }));
  card.classList.add('flipped');
}

const trigger = document.getElementById('lb-trigger');
if (trigger) {
  const lbIo = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { flipLeaderboard(); lbIo.disconnect(); } });
  }, { threshold: 0, rootMargin: '0px 0px -45% 0px' });
  lbIo.observe(trigger);
}
