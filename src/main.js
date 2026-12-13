import { SpriteAtlas } from './sprite_loader.js';
import { DebugSpriteOverlay } from './debug_overlay.js';
import { Game } from './game.js';

const canvas = document.getElementById('stage');
const statusEl = document.getElementById('status');
const devBadgeEl = document.getElementById('dev-badge');
const charSelectEl = document.getElementById('char-select');
const btnHeroEl = document.getElementById('btn-hero');
const btnContactEl = document.getElementById('btn-contact');
const btnHitboxEl = document.getElementById('btn-hitbox');
const btnMuteEl = document.getElementById('btn-mute');
const btnRestartEl = document.getElementById('btn-restart');
const devOnlyEls = document.querySelectorAll('.dev-only');

const USER_STATUS_TEXT =
  'Move: A/D or Arrows | Jump: Space/W/Up | Crouch/Crawl: S/Down | Attack/Fireball: J/X/Z | [C] Heroes';
const DEV_STATUS_TEXT =
  'DEV MODE | [V] Contact Sheet | [H] Hitboxes | [Alt+Shift+D] Exit Dev Mode';

let game = null;
let overlay = null;
let devMode = false;
let lastTime = performance.now();

function setDevMode(next) {
  devMode = Boolean(next);
  if (game) game.setDevMode(devMode);
  if (!devMode && overlay && overlay.visible) {
    overlay.visible = false;
  }
  syncToolbarUI();
}

function syncToolbarUI() {
  if (!game || !overlay) return;
  charSelectEl.value = game.selectedCharacterId;
  btnHeroEl.classList.toggle('active', game.mode === 'select' && !overlay.visible);
  btnMuteEl.textContent = game.sfx.muted ? 'Sound: OFF [M]' : 'Sound: ON [M]';

  devBadgeEl.hidden = !devMode;
  for (const el of devOnlyEls) {
    el.hidden = !devMode;
  }
  statusEl.textContent = devMode ? DEV_STATUS_TEXT : USER_STATUS_TEXT;

  if (devMode) {
    btnContactEl.textContent = overlay.visible ? 'Resume [V]' : 'Contact Sheet [V]';
    btnContactEl.classList.toggle('active', overlay.visible);
    btnHitboxEl.textContent = game.showHitboxes ? 'Hitboxes: ON [H]' : 'Hitboxes: OFF [H]';
    btnHitboxEl.classList.toggle('active', game.showHitboxes);
  }
}

function getCanvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) * canvas.width) / rect.width,
    y: ((e.clientY - rect.top) * canvas.height) / rect.height,
  };
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (game && overlay) {
    if (!overlay.visible) {
      game.update(dt);
    }
    game.render();
    if (devMode && overlay.visible) {
      overlay.render(game.ctx);
    }
  }

  requestAnimationFrame(tick);
}

async function init() {
  try {
    const atlas = await SpriteAtlas.load('./assets/sprites/atlas.json');

    charSelectEl.innerHTML = '';
    for (const ch of atlas.characters) {
      const opt = document.createElement('option');
      opt.value = ch.id;
      opt.textContent = `Hero: ${ch.name}`;
      charSelectEl.appendChild(opt);
    }

    game = new Game(atlas, canvas, {
      startInSelect: true,
      onCharacterChange: () => syncToolbarUI(),
      onModeChange: () => syncToolbarUI(),
    });
    overlay = new DebugSpriteOverlay(atlas, canvas);

    syncToolbarUI();
  } catch (err) {
    statusEl.textContent = `Failed to load game assets: ${err.message}`;
    console.error(err);
    return;
  }

  const BLOCKED_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

  window.addEventListener('keydown', (e) => {
    // Secret Developer Mode toggle: Alt/Option + Shift + D
    if (!e.repeat && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyD') {
      e.preventDefault();
      game.sfx.unlock();
      setDevMode(!devMode);
      if (devMode) game.sfx.checkpoint();
      else game.sfx.bump();
      game.keys.clear();
      return;
    }

    if (document.activeElement === charSelectEl && e.code !== 'Escape') return;
    if (BLOCKED_KEYS.has(e.code)) e.preventDefault();
    game.sfx.unlock();

    if (!e.repeat) {
      if (devMode && e.code === 'KeyV') {
        overlay.toggle();
        game.keys.clear();
        syncToolbarUI();
        return;
      }
      if (devMode && e.code === 'KeyH') {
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
      if (e.code === 'KeyC' && !overlay.visible) {
        if (game.mode === 'select' && game.hasStarted) {
          game.confirmCharacterSelection(false);
        } else {
          game.openCharacterSelect();
        }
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

  canvas.addEventListener('mousemove', (e) => {
    if (!game || !overlay || overlay.visible) return;
    if (game.mode === 'select') {
      const { x, y } = getCanvasPoint(e);
      const interactive = game.handleSelectMouseMove(x, y);
      canvas.style.cursor = interactive ? 'pointer' : 'default';
    } else {
      canvas.style.cursor = 'default';
    }
  });

  canvas.addEventListener('click', (e) => {
    if (!game || !overlay || overlay.visible) return;
    if (game.mode === 'select') {
      const { x, y } = getCanvasPoint(e);
      game.handleSelectClick(x, y);
      syncToolbarUI();
    }
  });

  charSelectEl.addEventListener('change', () => {
    game.sfx.unlock();
    game.setCharacter(charSelectEl.value, { announce: true });
    charSelectEl.blur();
    canvas.focus();
  });

  btnHeroEl.addEventListener('click', () => {
    game.sfx.unlock();
    if (overlay.visible) overlay.toggle();
    if (game.mode === 'select' && game.hasStarted) {
      game.confirmCharacterSelection(false);
    } else {
      game.openCharacterSelect();
    }
    syncToolbarUI();
    canvas.focus();
  });

  btnContactEl.addEventListener('click', () => {
    if (!devMode) return;
    overlay.toggle();
    game.keys.clear();
    syncToolbarUI();
    canvas.focus();
  });

  btnHitboxEl.addEventListener('click', () => {
    if (!devMode) return;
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
    game.restart({ openSelect: false });
    if (overlay.visible) overlay.toggle();
    syncToolbarUI();
    canvas.focus();
  });

  requestAnimationFrame(tick);
}

init();
