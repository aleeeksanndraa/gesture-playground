// Trove · the phone page (after scanning the QR code). Choose a photo, see it in the glass piece, send it: it flies into
// the house. With ?slot=N (the QR inside the house's edit-piece screen) the photo goes into that empty place.
// Layout: the Figma frames "Stories_Project" 333-1545 (choosing) and 340-1586 (send to house). Only the photo upload:
// drawing happens on the big screen.
// What the photo shows (people, food, places …) is guessed quietly on the phone, for the coloured threads in the house.
import { CONFIG } from './config.js';
import { api } from './api.js';
import { guessTopic, warmUp } from './classify.js';
import { createPiece3D } from './piece3d.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
let wantSlot = params.has('slot') && /^\d+$/.test(params.get('slot')) ? +params.get('slot') : null;
const state = { img: null, topic: null, panX: 0, panY: 0, guessing: null };
const words = {
  line: CONFIG.phoneLine || 'Choose an image that reminds you of home.',
  chosen: CONFIG.phoneChosenLine || CONFIG.phoneLine || 'Choose an image that reminds you of home.',
  sent: CONFIG.phoneSentLine || 'Your piece is flying to the house. Look up at the screen.',
};

let toastTimer = 0;
function toast(msg, ms = 2800) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, ms); }
// the moments of the one screen: 'pick' (nothing chosen yet: one pill), 'chosen' (the photo in the piece: send it, or
// choose another), 'sent'. The wordmark, the heading, the piece and the first pill never move.
function stage(s) {
  $('#chooseBtn').hidden = s !== 'pick'; $('#send').hidden = s !== 'chosen'; $('#changeBtn').hidden = s !== 'chosen'; $('#again').hidden = s !== 'sent';
  $('#line').textContent = s === 'pick' ? words.line : s === 'chosen' ? words.chosen : words.sent;
}

// ---------- the glass piece: the house's own piece, drawn live (js/piece3d.js, using js/glass.js) ----------
const TILT = 4.84 * Math.PI / 180;                                   // tilted as in the Figma (anticlockwise)
const BODY = 0.747;                                                  // the square body, as a part of the canvas (tabs and glow around it)
// the photo, cropped square (what the house shows)
const clampPan = (v, m) => Math.max(-m, Math.min(m, v));
function square(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), img = state.img;
  if (!img) return c;
  const k = Math.max(size / img.width, size / img.height), w = img.width * k, h = img.height * k;
  const mx = (w - size) / 2, my = (h - size) / 2;
  x.drawImage(img, -mx + clampPan(state.panX * size, mx), -my + clampPan(state.panY * size, my), w, h);
  return c;
}
const piece = $('#piece');
const glass = createPiece3D(piece, { body: BODY, tilt: TILT });
// the photo in the glass is exactly the square that will be sent to the house
const redraw = () => glass.setPhoto(state.img ? square(512) : null);

// drag the photo inside the piece to choose what shows
let drag = null;
piece.addEventListener('pointerdown', e => { if (!state.img || !$('#again').hidden) return; drag = { x: e.clientX, y: e.clientY }; piece.setPointerCapture(e.pointerId); });
piece.addEventListener('pointermove', e => {
  if (!drag) return;
  const px = piece.getBoundingClientRect().width * BODY;             // the piece on screen, in CSS pixels
  state.panX += (e.clientX - drag.x) / px; state.panY += (e.clientY - drag.y) / px; drag = { x: e.clientX, y: e.clientY };
  const img = state.img, s = Math.max(1 / img.width, 1 / img.height);
  state.panX = clampPan(state.panX, (img.width * s - 1) / 2); state.panY = clampPan(state.panY, (img.height * s - 1) / 2);
  redraw();
});
addEventListener('pointerup', () => { drag = null; });

// ---------- the photo ----------
function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));   // shrink big phone photos right away
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not open that photo')); };
    img.src = url;
  });
}
async function setPhoto(file) {
  if (!file) return;
  try {
    const img = await loadPhoto(file);
    state.img = img; state.panX = state.panY = 0; state.topic = null;
    stage('chosen'); redraw();
    state.guessing = guessTopic(square(320)).then(t => { if (state.img === img) state.topic = t; return t; });   // quietly, while they look
  } catch (e) { toast(e.message); }
}
for (const id of ['#photoIn', '#photoIn2']) $(id).addEventListener('change', e => { setPhoto(e.target.files[0]); e.target.value = ''; });

// ---------- send ----------
$('#send').addEventListener('click', async () => {
  if (!state.img) return;
  const btn = $('#send'); btn.disabled = true; btn.textContent = 'sending…'; document.body.classList.add('sending');
  try {
    if (!state.topic && state.guessing) await Promise.race([state.guessing, new Promise(r => setTimeout(r, 1500))]);
    await api.upload(square(512).toDataURL('image/jpeg', 0.86), { topic: state.topic || 'thing', slot: wantSlot });
    stage('sent'); if (navigator.vibrate) navigator.vibrate(30);
    piece.classList.remove('fly'); void piece.offsetWidth; piece.classList.add('fly');
  } catch (e) {
    toast(e.message === 'Failed to fetch' ? 'No connection to the house. Try again.' : e.message);
  } finally { btn.disabled = false; btn.textContent = CONFIG.phoneSendButton || 'Send it to the house'; document.body.classList.remove('sending'); }
});
$('#again').addEventListener('click', () => {
  state.img = null; state.topic = null; state.guessing = null; piece.classList.remove('fly');
  if (wantSlot != null) { wantSlot = null; history.replaceState(null, '', location.pathname); }   // the next photo finds its own place
  stage('pick'); redraw();
});

// ---------- start ----------
$('#heading').textContent = CONFIG.phoneHeading || 'Add a piece of your home';
$('#chooseBtn span').textContent = CONFIG.phoneChooseButton || 'choose your photo';
$('#send').textContent = CONFIG.phoneSendButton || 'Send it to the house';
$('#changeBtn span').textContent = CONFIG.phoneAnotherButton || 'Choose another photo';
$('#again').textContent = CONFIG.phoneAgainButton || 'add another photo';
stage('pick'); redraw();
warmUp();   // load the photo guesser while they choose
