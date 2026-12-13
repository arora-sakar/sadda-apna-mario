import { SpriteAtlas } from './sprite_loader.js';
import { DebugSpriteOverlay } from './debug_overlay.js';
import { Game } from './game.js';

const canvas = document.getElementById('stage');
const statusEl = document.getElementById('status');
const btnContactEl = document.getElementById('btn-contact');
const btnHitboxEl = document.getElementById('btn-hitbox');
const btnMuteEl = document.getElementById('btn-mute');
const btnRestartEl = document.getElementById('btn-restart');

let game = null;
let overlay = null;
let lastTime = performance.now();

function syncToolbarUI() {
  if (!game || !overlay) return;
  btnContactEl.textContent = overlay.visible ? 'Resume Game [V]' : 'Contact Sheet [V]';
  btnContactEl.classList.toggle('active', overlay.visible);
  btnHitboxEl.textContent = game.showHitboxes ? 'Hitboxes: ON [H]' : 'Hitboxes: OFF [H]';
  btnHitboxEl.classList.toggle('active', game.showHitboxes);
  btnMuteEl.textContent = game.sfx.muted ? 'Sound: OFF [M]' : 'Sound: ON [M]';
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (game && overlay) {
    if (!overlay.visible) {
      game.update(dt);
    }
    game.render();
    if (overlay.visible) {
      overlay.render(game.ctx);
    }
  }

  requestAnimationFrame(tick);
}

async function init() {
  try {
    const atlas = await SpriteAtlas.load('./assets/sprites/atlas.json');
    game = new Game(atlas, canvas);
    overlay = new DebugSpriteOverlay(atlas, canvas);
    statusEl.textContent =
      'Move: A/D or Arrows | Jump: Space/W/Up | Crouch/Crawl: S/Down | Attack/Fireball: J/X/Z | [V] Sprites | [H] Hitboxes';
    syncToolbarUI();
  } catch (err) {
    statusEl.textContent = `Failed to load game assets: ${err.message}`;
    console.error(err);
    return;
  }

  // Prevent arrow/space page scrolling while playing
  const BLOCKED_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

  window.addEventListener('keydown', (e) => {
    if (BLOCKED_KEYS.has(e.code)) e.preventDefault();
    game.sfx.unlock();

    if (!e.repeat) {
      if (e.code === 'KeyV') {
        overlay.toggle();
        game.keys.clear();
        syncToolbarUI();
        return;
      }
      if (e.code === 'KeyH') {
        game.showHitboxes = !game.showHitboxes;
        overlay.showHitboxes = game.showHitboxes;
        overlay.showBounds = game.showHitboxes;
        syncToolbarUI();
        return;
      }
      if (e.code === 'KeyM') {
        game.sfx.toggleMute();
        syncToolbarUI();
        return;
      }
    }

    if (!overlay.visible) {
      game.keys.add(e.code);
    }
  });

  window.addEventListener('keyup', (e) => {
    game.keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    if (game) game.keys.clear();
  });

  btnContactEl.addEventListener('click', () => {
    overlay.toggle();
    game.keys.clear();
    syncToolbarUI();
    canvas.focus();
  });

  btnHitboxEl.addEventListener('click', () => {
    game.showHitboxes = !game.showHitboxes;
    overlay.showHitboxes = game.showHitboxes;
    overlay.showBounds = game.showHitboxes;
    syncToolbarUI();
    canvas.focus();
  });

  btnMuteEl.addEventListener('click', () => {
    game.sfx.unlock();
    game.sfx.toggleMute();
    syncToolbarUI();
    canvas.focus();
  });

  btnRestartEl.addEventListener('click', () => {
    game.sfx.unlock();
    game.restart();
    if (overlay.visible) overlay.toggle();
    syncToolbarUI();
    canvas.focus();
  });

  requestAnimationFrame(tick);
}

init();
