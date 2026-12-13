/**
 * Core Game Simulation, Physics, Collisions, Rendering, and HUD.
 * Always renders onto HTML5 Canvas with ctx.imageSmoothingEnabled = false.
 */

import { createLevelData, WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y } from './level.js';
import {
  GRAVITY,
  Player,
  Enemy,
  MechaBulldog,
  PowerUp,
  FireballProjectile,
  aabbOverlap,
} from './entities.js';
import { VFXManager } from './vfx.js';
import { SoundFX } from './audio.js';

const STORAGE_CHAR_KEY = 'custom_mario_selected_character';

export class Game {
  constructor(atlas, canvas, opts = {}) {
    this.atlas = atlas;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.vfx = new VFXManager();
    this.sfx = new SoundFX();

    this.onCharacterChange = opts.onCharacterChange || null;
    this.onModeChange = opts.onModeChange || null;

    this.devMode = false;
    this.showHitboxes = false;
    this.toastText = '';
    this.toastColor = '#fde047';
    this.toastTimer = 0;
    this.keys = new Set();
    this.prevKeys = new Set();

    const saved = this._loadSavedCharacter();
    this.selectedCharacterId =
      atlas.characters.some((c) => c.id === saved) ? saved : atlas.defaultCharacter;
    this.hoveredSelectCharId = null;
    this.hoveredStartBtn = false;
    this.hoveredFreshBtn = false;
    this._selectCardRects = [];
    this._startBtnRect = null;
    this._freshBtnRect = null;
    this.hasStarted = false;

    this.restart({ openSelect: opts.startInSelect ?? true });
  }

  _loadSavedCharacter() {
    try {
      return globalThis.localStorage?.getItem(STORAGE_CHAR_KEY) || null;
    } catch {
      return null;
    }
  }

  _saveSelectedCharacter(charId) {
    try {
      globalThis.localStorage?.setItem(STORAGE_CHAR_KEY, charId);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  setDevMode(enabled) {
    this.devMode = Boolean(enabled);
    if (!this.devMode) {
      this.showHitboxes = false;
    }
    this.showToast(
      this.devMode ? 'DEVELOPER MODE ON  ([V] Sprites  |  [H] Hitboxes)' : 'USER MODE',
      this.devMode ? '#fde047' : '#94a3b8'
    );
  }

  showToast(text, color = '#fde047', duration = 2.0) {
    this.toastText = text;
    this.toastColor = color;
    this.toastTimer = duration;
  }

  getSelectedCharacter() {
    return this.atlas.getCharacter(this.selectedCharacterId);
  }

  setCharacter(charId, { announce = false } = {}) {
    const ch = this.atlas.characters.find((c) => c.id === charId);
    if (!ch) return;
    const changed = this.selectedCharacterId !== ch.id;
    this.selectedCharacterId = ch.id;
    this._saveSelectedCharacter(ch.id);

    if (this.player) {
      this.player.characterId = ch.id;
      if (announce && changed && this.mode === 'playing') {
        this.sfx.powerup();
        this.vfx.spawnCoinSparkle(this.player.x + this.player.w / 2, this.player.y + this.player.h * 0.45);
        this.vfx.spawnPopup(`HERO: ${ch.name.toUpperCase()}!`, this.player.x + this.player.w / 2, this.player.y - 14, '#fde047');
      }
    }
    if (this.onCharacterChange) this.onCharacterChange(ch);
  }

  openCharacterSelect() {
    this.keys.clear();
    this.mode = 'select';
    if (this.onModeChange) this.onModeChange(this.mode);
  }

  confirmCharacterSelection(forceFresh = false) {
    this.sfx.unlock();
    this.sfx.checkpoint();
    if (forceFresh || !this.hasStarted || this.mode === 'gameover' || this.mode === 'victory') {
      this.restart({ openSelect: false });
    } else {
      this.player.characterId = this.selectedCharacterId;
      this.mode = 'playing';
      const ch = this.getSelectedCharacter();
      this.vfx.spawnCoinSparkle(this.player.x + this.player.w / 2, this.player.y + this.player.h * 0.45);
      this.vfx.spawnPopup(`GO ${ch.name.toUpperCase()}!`, this.player.x + this.player.w / 2, this.player.y - 14, '#fde047');
      if (this.onModeChange) this.onModeChange(this.mode);
    }
  }

  handleSelectMouseMove(x, y) {
    if (this.mode !== 'select') return false;
    this.hoveredSelectCharId = null;
    for (const r of this._selectCardRects) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        this.hoveredSelectCharId = r.id;
        break;
      }
    }
    this.hoveredStartBtn = Boolean(
      this._startBtnRect &&
        x >= this._startBtnRect.x &&
        x <= this._startBtnRect.x + this._startBtnRect.w &&
        y >= this._startBtnRect.y &&
        y <= this._startBtnRect.y + this._startBtnRect.h
    );
    this.hoveredFreshBtn = Boolean(
      this._freshBtnRect &&
        x >= this._freshBtnRect.x &&
        x <= this._freshBtnRect.x + this._freshBtnRect.w &&
        y >= this._freshBtnRect.y &&
        y <= this._freshBtnRect.y + this._freshBtnRect.h
    );
    return Boolean(this.hoveredSelectCharId || this.hoveredStartBtn || this.hoveredFreshBtn);
  }

  handleSelectClick(x, y) {
    if (this.mode !== 'select') return false;
    this.sfx.unlock();

    for (const r of this._selectCardRects) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        if (this.selectedCharacterId === r.id) {
          this.confirmCharacterSelection(false);
        } else {
          this.setCharacter(r.id);
          this.sfx.coin();
        }
        return true;
      }
    }

    if (
      this._startBtnRect &&
      x >= this._startBtnRect.x &&
      x <= this._startBtnRect.x + this._startBtnRect.w &&
      y >= this._startBtnRect.y &&
      y <= this._startBtnRect.y + this._startBtnRect.h
    ) {
      this.confirmCharacterSelection(false);
      return true;
    }

    if (
      this._freshBtnRect &&
      x >= this._freshBtnRect.x &&
      x <= this._freshBtnRect.x + this._freshBtnRect.w &&
      y >= this._freshBtnRect.y &&
      y <= this._freshBtnRect.y + this._freshBtnRect.h
    ) {
      this.confirmCharacterSelection(true);
      return true;
    }

    return false;
  }

  restart({ openSelect = false } = {}) {
    this.level = createLevelData();
    this.player = new Player(this.level.spawn.x, this.level.spawn.y, this.selectedCharacterId);
    this.enemies = [];
    this.boss = null;

    for (const sp of this.level.enemySpawns) {
      if (sp.kind === 'boss') {
        this.boss = new MechaBulldog(sp);
      } else {
        this.enemies.push(new Enemy(sp));
      }
    }

    this.powerups = this.level.worldPowerups.map(
      (p) => new PowerUp(p.x, p.y, p.kind, p.staticFloat)
    );
    this.fireballs = [];
    this.vfx.clear();

    this.score = 0;
    this.coins = 0;
    this.elapsed = 0;
    this.stageTime = 0;
    this.camX = 0;
    this.camY = 0;
    this.checkpointPos = { x: this.level.spawn.x, y: this.level.spawn.y };
    this.mode = openSelect ? 'select' : 'playing'; // 'select' | 'playing' | 'victory' | 'gameover'
    if (!openSelect) this.hasStarted = true;
    this.victoryTimer = 0;
    this.introHintTimer = 7.0;
    if (this.onModeChange) this.onModeChange(this.mode);
  }

  isDown(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  justPressed(...codes) {
    return codes.some((c) => this.keys.has(c) && !this.prevKeys.has(c));
  }

  getActiveSolids() {
    const list = [...this.level.solids];
    for (const b of this.level.blocks) {
      if (!b.broken && b.crumbleState !== 'fallen') {
        list.push(b);
      }
    }
    if (this.boss && !this.boss.defeated) {
      list.push({
        x: this.level.goal.gateX,
        y: GROUND_Y - 190,
        w: 22,
        h: 190,
        style: 'boss_gate',
      });
    }
    return list;
  }

  canStandBox(box) {
    const solids = this.getActiveSolids();
    for (const s of solids) {
      if (aabbOverlap(box, s)) return false;
    }
    return true;
  }

  _slopeSurfaceY(slope, footX) {
    const t = Math.max(0, Math.min(1, (footX - slope.x) / slope.w));
    if (slope.dir === 'up_right') {
      return slope.y + slope.h - t * slope.h;
    }
    return slope.y + t * slope.h;
  }

  _isNearSlope(box) {
    const cx = box.x + box.w / 2;
    for (const sl of this.level.slopes) {
      if (cx >= sl.x - 24 && cx <= sl.x + sl.w + 24 && box.y + box.h >= sl.y - 8 && box.y <= sl.y + sl.h + 8) {
        return true;
      }
    }
    return false;
  }

  _hitBlockFromBelow(block) {
    if (block.kind === 'caution') {
      this.sfx.bump();
      return;
    }

    if (block.kind === 'brick') {
      block.broken = true;
      this.score += 50;
      this.sfx.brickBreak();
      this.vfx.addShake(4, 0.12);
      this.vfx.spawnBrickDebris(block.x + block.w / 2, block.y + block.h / 2);
      this.vfx.spawnPopup('+50', block.x + block.w / 2, block.y - 8, '#fdba74');
      return;
    }

    if (block.used) {
      this.sfx.bump();
      block.bumpVel = -110;
      return;
    }

    block.used = true;
    block.bumpVel = -190;

    if (block.contents === 'coin') {
      this.coins += 1;
      this.score += 100;
      this.sfx.coin();
      this.vfx.spawnCoinSparkle(block.x + block.w / 2, block.y - 16);
      this.vfx.spawnPopup('+100', block.x + block.w / 2, block.y - 26, '#fde047');
    } else if (block.contents) {
      this.sfx.powerup();
      this.powerups.push(new PowerUp(block.x + block.w / 2, block.y - 4, block.contents, false));
      const label =
        block.contents === 'dumbbell'
          ? 'FIREBALL PUNCH!'
          : block.contents === 'star'
          ? 'STAR POWER!'
          : '+1 HEART!';
      this.vfx.spawnPopup(label, block.x + block.w / 2, block.y - 24, '#38bdf8');
    } else {
      this.sfx.bump();
    }
  }

  _damagePlayer(amount = 2, knockDir = -1, fellInHazard = false) {
    const p = this.player;
    if (p.victory || p.dead) return;
    if (p.starTimer > 0 && !fellInHazard) return;
    if (p.invulnTimer > 0 && !fellInHazard) return;

    p.hp = Math.max(0, p.hp - amount);
    this.sfx.hurt();
    this.vfx.addShake(7, 0.2);
    this.vfx.spawnImpact(p.x + p.w / 2, p.y + p.h / 2, 0.45);

    if (p.hp <= 0) {
      p.dead = true;
      p.vx = 0;
      p.vy = -420;
      this.mode = 'gameover';
      return;
    }

    if (fellInHazard) {
      // Respawn cleanly at last checkpoint with brief invulnerability
      p.resetAt(this.checkpointPos.x, this.checkpointPos.y, false);
      p.invulnTimer = 2.0;
      this.vfx.spawnDust(this.checkpointPos.x, this.checkpointPos.y - 14);
      this.vfx.spawnPopup('CHECKPOINT RESPAWN', this.checkpointPos.x, this.checkpointPos.y - 84, '#f87171');
    } else {
      p.hurtTimer = 0.36;
      p.invulnTimer = 1.5;
      p.vx = knockDir * 220;
      p.vy = -340;
      p.onGround = false;
    }
  }

  update(dt) {
    this.elapsed += dt;
    if (this.introHintTimer > 0) this.introHintTimer = Math.max(0, this.introHintTimer - dt);
    if (this.toastTimer > 0) this.toastTimer = Math.max(0, this.toastTimer - dt);

    if (this.mode === 'select') {
      const chars = this.atlas.characters;
      if (chars.length > 0) {
        const curIdx = Math.max(0, chars.findIndex((c) => c.id === this.selectedCharacterId));
        if (this.justPressed('ArrowRight', 'KeyD')) {
          this.setCharacter(chars[(curIdx + 1) % chars.length].id);
          this.sfx.coin();
        } else if (this.justPressed('ArrowLeft', 'KeyA')) {
          this.setCharacter(chars[(curIdx - 1 + chars.length) % chars.length].id);
          this.sfx.coin();
        }
        for (let i = 0; i < Math.min(9, chars.length); i++) {
          if (this.justPressed(`Digit${i + 1}`)) {
            this.setCharacter(chars[i].id);
            this.sfx.coin();
          }
        }
        if (this.justPressed('Enter', 'Space')) {
          this.confirmCharacterSelection(false);
        } else if (this.justPressed('Escape') && this.hasStarted) {
          this.confirmCharacterSelection(false);
        }
      }
      this.prevKeys = new Set(this.keys);
      return;
    }

    // Quick restart key
    if (this.justPressed('KeyR')) {
      this.restart({ openSelect: false });
      this.prevKeys = new Set(this.keys);
      return;
    }

    if (this.mode === 'gameover') {
      this.vfx.update(dt);
      if (this.justPressed('Space', 'Enter')) {
        this.restart({ openSelect: false });
      }
      this.prevKeys = new Set(this.keys);
      return;
    }

    if (this.mode === 'victory') {
      this.victoryTimer += dt;
      this.player.animTime += dt;
      this.vfx.update(dt);
      // Celebratory fireworks around the FINISH arch
      if (Math.floor(this.victoryTimer * 3) !== Math.floor((this.victoryTimer - dt) * 3)) {
        const fxX = this.level.goal.archX + (Math.random() * 240 - 120);
        const fxY = GROUND_Y - 120 - Math.random() * 140;
        this.vfx.spawnExplosion(fxX, fxY, 0.46);
        this.vfx.spawnCoinSparkle(fxX + 20, fxY + 12);
      }
      if (this.victoryTimer > 1.2 && this.justPressed('Space', 'Enter')) {
        this.restart({ openSelect: false });
      }
      this.prevKeys = new Set(this.keys);
      return;
    }

    this.stageTime += dt;
    this._updateBlocks(dt);
    this._updatePlayer(dt);
    this._updateFireballs(dt);
    this._updatePowerups(dt);
    this._updateEnemiesAndBoss(dt);
    this._updateCollectiblesAndGoals();
    this.vfx.update(dt);
    this._updateCamera(dt);

    this.prevKeys = new Set(this.keys);
  }

  _updateBlocks(dt) {
    for (const b of this.level.blocks) {
      if (b.broken) continue;

      if (b.bumpOffset !== 0 || b.bumpVel !== 0) {
        b.bumpOffset += b.bumpVel * dt;
        b.bumpVel += 1200 * dt;
        if (b.bumpOffset >= 0) {
          b.bumpOffset = 0;
          b.bumpVel = 0;
        }
      }

      if (b.kind === 'caution') {
        if (b.crumbleState === 'shaking') {
          b.crumbleTimer -= dt;
          if (b.crumbleTimer <= 0) {
            b.crumbleState = 'fallen';
            b.crumbleTimer = 3.0;
            this.vfx.spawnDust(b.x + b.w / 2, b.y + b.h / 2);
          }
        } else if (b.crumbleState === 'fallen') {
          b.crumbleTimer -= dt;
          if (b.crumbleTimer <= 0) {
            b.crumbleState = 'idle';
          }
        }
      }
    }
  }

  _updatePlayer(dt) {
    const p = this.player;
    p.animTime += dt;
    if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    if (p.jumpBufferTimer > 0) p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    if (p.landTimer > 0) p.landTimer = Math.max(0, p.landTimer - dt);
    if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
    if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.starTimer > 0) p.starTimer = Math.max(0, p.starTimer - dt);
    if (p.dustTimer > 0) p.dustTimer = Math.max(0, p.dustTimer - dt);

    const moveLeft = this.isDown('ArrowLeft', 'KeyA');
    const moveRight = this.isDown('ArrowRight', 'KeyD');
    const downHeld = this.isDown('ArrowDown', 'KeyS');
    const jumpPressed = this.justPressed('Space', 'ArrowUp', 'KeyW');
    const jumpHeld = this.isDown('Space', 'ArrowUp', 'KeyW');
    const attackPressed = this.justPressed('KeyJ', 'KeyX', 'KeyZ', 'Enter');

    if (jumpPressed) {
      p.jumpBufferTimer = 0.12;
      this.sfx.unlock();
    }

    const inputDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

    // Crouch / Crawl pose & ceiling clearance
    const wantsLow = downHeld && p.onGround && p.hurtTimer <= 0;
    if (wantsLow) {
      if (inputDir !== 0) {
        p.crouching = true;
        p.crawling = true;
        p.setPoseHeight(38, 46, null);
      } else {
        p.crouching = true;
        p.crawling = false;
        p.setPoseHeight(46, 36, null);
      }
    } else if (p.crouching || p.crawling) {
      // Only stand up if ceiling allows it (so you stay safely crouched inside the crawl tunnel!)
      if (p.setPoseHeight(74, 32, (box) => this.canStandBox(box))) {
        p.crouching = false;
        p.crawling = false;
      } else {
        p.crouching = true;
        p.crawling = Math.abs(p.vx) > 15 || inputDir !== 0;
      }
    }

    // Horizontal movement
    if (p.hurtTimer <= 0) {
      const starBoost = p.starTimer > 0 ? 1.32 : 1.0;
      const maxSpeed = (p.crawling ? 135 : p.crouching ? 0 : 295) * starBoost;
      const accel = p.onGround ? 1950 : 1350;
      const decel = p.onGround ? 2100 : 650;

      if (inputDir !== 0 && maxSpeed > 0) {
        if (p.onGround && Math.sign(p.vx) !== 0 && Math.sign(p.vx) !== inputDir && Math.abs(p.vx) > 140 && p.dustTimer <= 0) {
          this.vfx.spawnDust(p.x + p.w / 2, p.y + p.h - 8, inputDir === 1);
          p.dustTimer = 0.22;
        }
        p.facing = inputDir;
        p.vx += inputDir * accel * dt;
        if (Math.abs(p.vx) > maxSpeed) {
          p.vx = Math.sign(p.vx) * maxSpeed;
        }
      } else {
        if (Math.abs(p.vx) <= decel * dt) {
          p.vx = 0;
        } else {
          p.vx -= Math.sign(p.vx) * decel * dt;
        }
      }
    }

    // Attack: Melee Palm Strike OR Fireball Punch (if Dumbbell active)
    if (attackPressed && p.attackCooldown <= 0 && p.hurtTimer <= 0 && !p.crawling) {
      this.sfx.unlock();
      if (p.hasFireball) {
        p.attackType = 'fireball';
        p.attackTimer = 0.24;
        p.attackCooldown = 0.32;
        const spawnX = p.facing === 1 ? p.x + p.w + 14 : p.x - 14;
        const spawnY = p.y + p.h * 0.42;
        this.fireballs.push(new FireballProjectile(spawnX, spawnY, p.facing));
        this.vfx.spawnSprite(this.atlas.getCharacterSprite(p.characterId, 'char_fireball_blast'), spawnX, spawnY, {
          scaleStart: 0.34,
          scaleEnd: 0.22,
          life: 0.14,
          flipX: p.facing === -1,
        });
        this.sfx.fireball();
      } else {
        p.attackType = 'strike';
        p.attackTimer = 0.2;
        p.attackCooldown = 0.28;
        p.attackDidHit = false;
        this.sfx.punch();
      }
    }

    // Jump (with Coyote Time + Jump Buffer + Drop-Through Semi-Solids)
    let dropThrough = false;
    if (p.jumpBufferTimer > 0 && (p.onGround || p.coyoteTimer > 0) && p.hurtTimer <= 0) {
      if (downHeld && this._isStandingOnSemiSolid(p)) {
        dropThrough = true;
        p.y += 6;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
      } else if (this.canStandBox({ x: p.x, y: p.y - 4, w: p.w, h: p.h })) {
        p.vy = -700;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.jumpHeld = true;
        this.sfx.jump();
        this.vfx.spawnDust(p.x + p.w / 2, p.y + p.h - 6, p.facing === -1);
      }
    }

    // Variable jump height (short hop when releasing jump early)
    if (!jumpHeld && p.jumpHeld && p.vy < -240) {
      p.vy *= 0.52;
      p.jumpHeld = false;
    }

    // Apply gravity
    p.vy = Math.min(860, p.vy + GRAVITY * dt);

    const solids = this.getActiveSolids();
    const nearSlope = this._isNearSlope(p);

    // --- X-Axis Sweep ---
    p.x += p.vx * dt;
    p.x = Math.max(0, Math.min(WORLD_WIDTH - p.w, p.x));
    const pBoxX = p.getHitbox();
    for (const s of solids) {
      if (!aabbOverlap(pBoxX, s)) continue;
      // Smooth step-up over slope-to-plateau lip!
      if (nearSlope && p.y + p.h - s.y <= 22 && p.y + p.h - s.y >= 0) {
        continue;
      }
      if (p.vx > 0) {
        p.x = s.x - p.w;
        p.vx = 0;
      } else if (p.vx < 0) {
        p.x = s.x + s.w;
        p.vx = 0;
      }
      pBoxX.x = p.x;
    }

    // --- Y-Axis Sweep ---
    const wasOnGround = p.onGround;
    const prevBottom = p.y + p.h;
    p.y += p.vy * dt;
    p.onGround = false;

    const pBoxY = p.getHitbox();
    for (const s of solids) {
      if (!aabbOverlap(pBoxY, s)) continue;
      if (p.vy >= 0) {
        p.y = s.y - p.h;
        p.vy = 0;
        p.onGround = true;
        p.jumpHeld = false;
        if (s.kind === 'caution' && s.crumbleState === 'idle') {
          s.crumbleState = 'shaking';
          s.crumbleTimer = 0.62;
        }
      } else {
        p.y = s.y + s.h;
        p.vy = 20;
        if (s.kind) {
          this._hitBlockFromBelow(s);
        }
      }
      pBoxY.y = p.y;
    }

    // One-way semi-solid platforms
    if (!dropThrough && p.vy >= 0) {
      const newBottom = p.y + p.h;
      for (const plat of this.level.platforms) {
        const horiz = p.x + p.w > plat.x + 6 && p.x < plat.x + plat.w - 6;
        if (horiz && prevBottom <= plat.y + 10 && newBottom >= plat.y) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
          p.jumpHeld = false;
          break;
        }
      }
    }

    // Diagonal Slopes (smooth ramp walking up & down!)
    if (p.vy >= -40) {
      const footX = p.x + p.w / 2;
      for (const sl of this.level.slopes) {
        if (footX >= sl.x && footX <= sl.x + sl.w) {
          const surfaceY = this._slopeSurfaceY(sl, footX);
          const curBottom = p.y + p.h;
          if (curBottom >= surfaceY - 10 && prevBottom <= surfaceY + 20) {
            p.y = surfaceY - p.h;
            p.vy = 0;
            p.onGround = true;
            p.jumpHeld = false;
            break;
          }
        }
      }
    }

    // Landing squash & dust
    if (p.onGround && !wasOnGround) {
      p.landTimer = 0.12;
      this.vfx.spawnDust(p.x + p.w / 2, p.y + p.h - 6, p.facing === -1);
    }
    if (p.onGround) {
      p.coyoteTimer = 0.1;
    }

    // Hazards (spikes & lava)
    const pBox = p.getHitbox();
    for (const h of this.level.hazards) {
      const hBox =
        h.kind === 'spikes'
          ? { x: h.x + 6, y: h.y + 10, w: h.w - 12, h: h.h - 10 }
          : { x: h.x + 4, y: h.y + 10, w: h.w - 8, h: h.h - 10 };
      if (aabbOverlap(pBox, hBox)) {
        this._damagePlayer(2, -p.facing, h.kind === 'lava');
        break;
      }
    }

    // Pit fall
    if (p.y > WORLD_HEIGHT + 80) {
      this._damagePlayer(2, -p.facing, true);
    }
  }

  _isStandingOnSemiSolid(p) {
    const bottom = p.y + p.h;
    return this.level.platforms.some(
      (plat) =>
        p.x + p.w > plat.x + 6 &&
        p.x < plat.x + plat.w - 6 &&
        Math.abs(bottom - plat.y) <= 4
    );
  }

  _updateFireballs(dt) {
    const solids = this.getActiveSolids();

    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.life -= dt;
      if (fb.life <= 0) {
        this.fireballs.splice(i, 1);
        continue;
      }

      fb.vy += 1100 * dt;
      fb.x += fb.vx * dt;

      // Wall impact check
      const fBoxX = fb.getHitbox();
      for (const s of solids) {
        if (aabbOverlap(fBoxX, s)) {
          fb.dead = true;
          this.vfx.spawnExplosion(fb.x + fb.w / 2, fb.y + fb.h / 2, 0.36);
          break;
        }
      }
      if (fb.dead) {
        this.fireballs.splice(i, 1);
        continue;
      }

      fb.y += fb.vy * dt;
      const fBoxY = fb.getHitbox();
      for (const s of solids) {
        if (aabbOverlap(fBoxY, s)) {
          if (fb.vy > 0) {
            fb.y = s.y - fb.h;
            fb.vy = -290;
            fb.bounces += 1;
            if (fb.bounces > 3) fb.dead = true;
          } else {
            fb.dead = true;
          }
          break;
        }
      }

      if (fb.dead || fb.y > WORLD_HEIGHT + 40) {
        this.vfx.spawnExplosion(fb.x + fb.w / 2, fb.y + fb.h / 2, 0.34);
        this.fireballs.splice(i, 1);
      }
    }
  }

  _updatePowerups(dt) {
    const solids = this.getActiveSolids();
    const pBox = this.player.getHitbox();

    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      pu.age += dt;

      if (!pu.staticFloat) {
        pu.vy = Math.min(600, pu.vy + GRAVITY * 0.72 * dt);
        pu.x += pu.vx * dt;
        const boxX = pu.getHitbox();
        for (const s of solids) {
          if (aabbOverlap(boxX, s)) {
            pu.vx = -pu.vx;
            pu.x += pu.vx * dt * 2;
            break;
          }
        }
        pu.y += pu.vy * dt;
        const boxY = pu.getHitbox();
        for (const s of solids) {
          if (aabbOverlap(boxY, s)) {
            if (pu.vy >= 0) {
              pu.y = s.y - pu.h;
              pu.vy = pu.kind === 'star' ? -380 : 0;
            }
          }
        }
      }

      if (aabbOverlap(pBox, pu.getHitbox())) {
        this.sfx.powerup();
        this.score += 300;
        const cx = pu.x + pu.w / 2;
        const cy = pu.y + pu.h / 2;
        this.vfx.spawnCoinSparkle(cx, cy);

        if (pu.kind === 'dumbbell') {
          this.player.hasFireball = true;
          this.vfx.spawnPopup('FIREBALL PUNCH READY!', cx, cy - 16, '#fb923c');
        } else if (pu.kind === 'heart') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 2);
          this.vfx.spawnPopup('+1 HEART!', cx, cy - 16, '#f87171');
        } else if (pu.kind === 'star') {
          this.player.starTimer = 10.0;
          this.vfx.spawnPopup('STAR INVINCIBILITY!', cx, cy - 16, '#fde047');
        }
        this.powerups.splice(i, 1);
      }
    }
  }

  _resolveGroundY(x, bottomY) {
    let best = null;
    for (const s of this.level.solids) {
      if (x >= s.x && x <= s.x + s.w && s.y >= bottomY - 24) {
        if (best === null || s.y < best) best = s.y;
      }
    }
    return best;
  }

  _updateEnemiesAndBoss(dt) {
    const p = this.player;
    const pBox = p.getHitbox();
    const meleeBox = p.getMeleeHitbox();

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.update(dt, (x, by) => this._resolveGroundY(x, by));
      if (e.remove) {
        this.enemies.splice(i, 1);
        continue;
      }
      if (e.state !== 'alive') continue;

      const eBox = e.getHitbox();

      // Fireball hits enemy
      for (let f = this.fireballs.length - 1; f >= 0; f--) {
        const fb = this.fireballs[f];
        if (aabbOverlap(fb.getHitbox(), eBox)) {
          e.defeat(false);
          this.score += 200;
          this.sfx.enemyDefeat();
          this.vfx.spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, 0.45);
          this.vfx.spawnPopup('+200', e.x + e.w / 2, e.y - 10, '#fb923c');
          this.fireballs.splice(f, 1);
          break;
        }
      }
      if (e.state !== 'alive') continue;

      // Melee Palm Strike hits enemy
      if (meleeBox && aabbOverlap(meleeBox, eBox)) {
        e.defeat(false);
        this.score += 200;
        this.sfx.enemyDefeat();
        this.vfx.spawnImpact(e.x + e.w / 2, e.y + e.h / 2, 0.46);
        this.vfx.spawnPopup('+200', e.x + e.w / 2, e.y - 10, '#fde047');
        continue;
      }

      // Player vs Enemy contact
      if (aabbOverlap(pBox, eBox)) {
        if (p.starTimer > 0) {
          e.defeat(false);
          this.score += 250;
          this.sfx.enemyDefeat();
          this.vfx.spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, 0.44);
          this.vfx.spawnPopup('STAR KO +250', e.x + e.w / 2, e.y - 10, '#fde047');
        } else {
          const stomp = p.vy > 40 && p.y + p.h - p.vy * dt <= e.y + 18;
          if (stomp && e.canBeStomped()) {
            e.defeat(true);
            p.vy = -440;
            this.score += 200;
            this.sfx.stomp();
            this.vfx.spawnImpact(e.x + e.w / 2, e.y + 8, 0.36);
            this.vfx.spawnPopup('+200', e.x + e.w / 2, e.y - 12, '#38bdf8');
          } else {
            const knockDir = p.x + p.w / 2 < e.x + e.w / 2 ? -1 : 1;
            this._damagePlayer(1, knockDir, false);
          }
        }
      }
    }

    // Mecha-Bulldog Mini-Boss
    if (this.boss && !this.boss.remove) {
      this.boss.update(dt, p, this.vfx, this.sfx);
      if (!this.boss.defeated) {
        const bBox = this.boss.getHitbox();

        // Fireball hits boss
        for (let f = this.fireballs.length - 1; f >= 0; f--) {
          const fb = this.fireballs[f];
          if (aabbOverlap(fb.getHitbox(), bBox)) {
            if (this.boss.damage(1, this.vfx, this.sfx)) {
              if (this.boss.defeated) this.score += 1000;
            }
            this.vfx.spawnExplosion(fb.x + fb.w / 2, fb.y + fb.h / 2, 0.44);
            this.fireballs.splice(f, 1);
            break;
          }
        }

        // Melee Palm Strike hits boss
        if (meleeBox && !p.attackDidHit && aabbOverlap(meleeBox, bBox)) {
          p.attackDidHit = true;
          if (this.boss.damage(1, this.vfx, this.sfx)) {
            if (this.boss.defeated) this.score += 1000;
          }
        }

        // Player vs Boss contact
        if (!this.boss.defeated && aabbOverlap(pBox, bBox)) {
          if (p.starTimer > 0) {
            if (this.boss.damage(2, this.vfx, this.sfx)) {
              if (this.boss.defeated) this.score += 1000;
            }
          } else {
            const stomp = p.vy > 40 && p.y + p.h - p.vy * dt <= bBox.y + 24;
            if (stomp) {
              p.vy = -520;
              if (this.boss.damage(1, this.vfx, this.sfx)) {
                if (this.boss.defeated) this.score += 1000;
              }
            } else {
              const knockDir = p.x + p.w / 2 < bBox.x + bBox.w / 2 ? -1 : 1;
              this._damagePlayer(2, knockDir, false);
            }
          }
        }
      }
    }
  }

  _updateCollectiblesAndGoals() {
    const p = this.player;
    const pBox = p.getHitbox();

    // Coins
    for (const c of this.level.coins) {
      if (c.collected) continue;
      const cBox = { x: c.x - 16, y: c.y - 18, w: 32, h: 36 };
      if (aabbOverlap(pBox, cBox)) {
        c.collected = true;
        this.coins += 1;
        this.score += 100;
        this.sfx.coin();
        this.vfx.spawnCoinSparkle(c.x, c.y);
      }
    }

    // Checkpoints
    for (const cp of this.level.checkpoints) {
      if (cp.activated) continue;
      const cpBox = { x: cp.x - 24, y: cp.y - 90, w: 48, h: 90 };
      if (aabbOverlap(pBox, cpBox)) {
        cp.activated = true;
        this.checkpointPos = { x: cp.x, y: cp.y };
        this.score += 250;
        this.sfx.checkpoint();
        this.vfx.spawnCoinSparkle(cp.x, cp.y - 68);
        this.vfx.spawnPopup('CHECKPOINT!', cp.x, cp.y - 96, '#4ade80');
      }
    }

    // Goal FINISH Archway
    const goal = this.level.goal;
    if (!goal.reached && p.x + p.w / 2 >= goal.archX - 24) {
      goal.reached = true;
      p.victory = true;
      p.vx = 0;
      p.vy = 0;
      this.mode = 'victory';
      this.victoryTimer = 0;
      this.score += 1500;
      this.sfx.victory();
      this.vfx.spawnExplosion(goal.archX, goal.y - 110, 0.65);
      this.vfx.spawnPopup('STAGE CLEAR! +1500', goal.archX, goal.y - 140, '#fde047');
    }
  }

  _updateCamera(dt) {
    const viewW = this.canvas.width;
    const targetX = this.player.x + this.player.w / 2 + this.player.facing * 90 - viewW * 0.42;
    const clampedX = Math.max(0, Math.min(WORLD_WIDTH - viewW, targetX));
    this.camX += (clampedX - this.camX) * Math.min(1, dt * 7.5);
    this.camY = 0;
  }

  // -------------------------------------------------------------------------
  // Rendering (Always ctx.imageSmoothingEnabled = false)
  // -------------------------------------------------------------------------
  render() {
    const ctx = this.ctx;
    const atlas = this.atlas;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const shake = this.vfx.getShakeOffset();
    const camX = Math.round(this.camX) - shake.x;
    const camY = Math.round(this.camY) - shake.y;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Sky + Distant Parallax Mountains & Clouds
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, '#4f9cf9');
    skyGrad.addColorStop(0.65, '#96d0ff');
    skyGrad.addColorStop(1, '#d4efff');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle distant pixel-stepped hills (parallax 0.22)
    ctx.fillStyle = '#79b892';
    for (let i = -1; i < 14; i++) {
      const hx = Math.round(i * 280 - (camX * 0.22) % 280);
      ctx.beginPath();
      ctx.arc(hx + 140, GROUND_Y + 45, 165, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = '#62a47d';
    for (let i = -1; i < 14; i++) {
      const hx = Math.round(i * 340 + 90 - (camX * 0.34) % 340);
      ctx.beginPath();
      ctx.arc(hx + 110, GROUND_Y + 60, 125, Math.PI, 0);
      ctx.fill();
    }

    // Parallax Clouds (extracted white clouds!)
    for (const cl of this.level.clouds) {
      const sx = Math.round(cl.x - camX * cl.parallax);
      if (sx > -260 && sx < W + 260) {
        atlas.draw(ctx, cl.sprite, sx, cl.y, { scale: cl.scale });
      }
    }

    // 2. Decorative background props (bushes, flowers, mushrooms)
    for (const pr of this.level.props) {
      const sx = pr.x - camX;
      if (sx < -120 || sx > W + 120) continue;
      atlas.draw(ctx, pr.sprite, sx, pr.y - camY, {
        scale: pr.scale,
        anchor: 'bottom-center',
      });
    }

    // 3. Solid terrain, pipes, brick columns
    this._renderSolids(ctx, camX, camY, W);

    // 4. Diagonal slopes
    for (const sl of this.level.slopes) {
      const sx = sl.x - camX;
      if (sx + sl.w < -40 || sx > W + 40) continue;
      const img = atlas.getImage(sl.sprite);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, sl.y - camY, sl.w, sl.h);
      if (this.showHitboxes) {
        ctx.strokeStyle = '#00ebff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (sl.dir === 'up_right') {
          ctx.moveTo(sx, sl.y + sl.h - camY);
          ctx.lineTo(sx + sl.w, sl.y - camY);
        } else {
          ctx.moveTo(sx, sl.y - camY);
          ctx.lineTo(sx + sl.w, sl.y + sl.h - camY);
        }
        ctx.stroke();
      }
    }

    // 5. Semi-solid platforms
    for (const plat of this.level.platforms) {
      const sx = plat.x - camX;
      if (sx + plat.w < -40 || sx > W + 40) continue;
      const img = atlas.getImage(plat.sprite);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, plat.y - camY, plat.w, plat.h);
      if (this.showHitboxes) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, plat.y - camY);
        ctx.lineTo(sx + plat.w, plat.y - camY);
        ctx.stroke();
      }
    }

    // 6. Interactive Blocks (?, dark ?, empty, brick, crumbling caution)
    const qFrames = atlas.getAnimation('block_question');
    const qSprite = qFrames[Math.floor(this.elapsed * 4) % qFrames.length];
    for (const b of this.level.blocks) {
      if (b.broken || b.crumbleState === 'fallen') continue;
      const sx = b.x - camX;
      if (sx + b.w < -40 || sx > W + 40) continue;
      const shakeX = b.crumbleState === 'shaking' ? Math.round(Math.sin(this.elapsed * 55) * 3) : 0;
      let spName = 'block_empty';
      if (b.kind === 'brick') spName = 'block_brick';
      else if (b.kind === 'caution') spName = 'hazard_caution_block';
      else if (!b.used) spName = b.kind === 'question_dark' ? 'block_question_dark' : qSprite;
      const img = atlas.getImage(spName);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx + shakeX, Math.round(b.y + b.bumpOffset) - camY, b.w, b.h);
      if (this.showHitboxes) {
        ctx.strokeStyle = '#00ebff';
        ctx.strokeRect(sx + 0.5, b.y - camY + 0.5, b.w - 1, b.h - 1);
      }
    }

    // 7. Hazards (spikes & bubbling lava)
    for (const h of this.level.hazards) {
      const sx = h.x - camX;
      if (sx + h.w < -40 || sx > W + 40) continue;
      const bob = h.kind === 'lava' ? Math.round(Math.sin(this.elapsed * 5 + h.x * 0.04) * 3) : 0;
      const img = atlas.getImage(h.sprite);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, h.y - camY + bob, h.w, h.h);
      if (this.showHitboxes) {
        ctx.strokeStyle = '#ef4444';
        ctx.strokeRect(sx + 6, h.y - camY + 10, h.w - 12, h.h - 10);
      }
    }

    // 8. Checkpoints & Goal Flag / FINISH Archway + Boss Gate
    for (const cp of this.level.checkpoints) {
      const sx = cp.x - camX;
      if (sx < -100 || sx > W + 100) continue;
      const sprite = cp.activated ? 'checkpoint_flag_1' : 'checkpoint_flag_0';
      atlas.draw(ctx, sprite, sx, cp.y - camY + 4, {
        scale: 0.5,
        anchor: 'bottom-center',
        showBounds: this.showHitboxes,
      });
    }

    const goal = this.level.goal;
    if (this.boss && !this.boss.defeated) {
      const gx = goal.gateX - camX;
      if (gx > -40 && gx < W + 40) {
        ctx.save();
        ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.fillRect(gx, GROUND_Y - 190 - camY, 22, 190);
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 2;
        ctx.strokeRect(gx + 1, GROUND_Y - 190 - camY, 20, 190);
        ctx.fillStyle = '#fecaca';
        ctx.font = 'bold 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BOSS', gx + 11, GROUND_Y - 198 - camY);
        ctx.restore();
      }
    }
    atlas.draw(ctx, 'goal_flag', goal.flagX - camX, goal.y - camY + 4, {
      scale: 0.6,
      anchor: 'bottom-center',
    });
    atlas.draw(ctx, 'goal_finish_arch', goal.archX - camX, goal.y - camY + 4, {
      scale: 0.64,
      anchor: 'bottom-center',
      showBounds: this.showHitboxes,
    });

    // 9. Spinning Coins & Power-Ups
    const coinFrames = atlas.getAnimation('coin_spin');
    const coinSprite = coinFrames[Math.floor(this.elapsed * 9) % coinFrames.length];
    for (const c of this.level.coins) {
      if (c.collected) continue;
      const sx = c.x - camX;
      if (sx < -40 || sx > W + 40) continue;
      const bob = Math.sin(this.elapsed * 4.5 + c.x * 0.03) * 3;
      atlas.draw(ctx, coinSprite, sx, c.y - camY + bob, {
        scale: 0.36,
        anchor: 'center',
        showBounds: this.showHitboxes,
      });
    }

    for (const pu of this.powerups) {
      pu.render(ctx, atlas, camX, camY, this.showHitboxes);
    }

    // 10. Enemies, Boss, Fireballs, Player, VFX
    for (const e of this.enemies) {
      if (e.x - camX < -120 || e.x - camX > W + 120) continue;
      e.render(ctx, atlas, camX, camY, this.showHitboxes);
    }
    if (this.boss && !this.boss.remove) {
      this.boss.render(ctx, atlas, camX, camY, this.showHitboxes);
    }
    for (const fb of this.fireballs) {
      fb.render(ctx, atlas, camX, camY, this.showHitboxes);
    }
    this.player.render(ctx, atlas, camX, camY, this.showHitboxes);
    this.vfx.render(ctx, atlas, camX, camY);

    // 11. Crawl Tunnel Sign Hint in Zone 2
    const tunnelHintX = 1900 - camX;
    if (tunnelHintX > -120 && tunnelHintX < W + 120) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(tunnelHintX - 58, 344 - camY, 128, 22);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('HOLD [S/DOWN] CRAWL', tunnelHintX + 6, 359 - camY);
      ctx.textAlign = 'left';
    }

    // 12. HUD & Overlays
    if (this.mode === 'select') {
      this._renderCharacterSelect(ctx, W, H);
    } else {
      this._renderHUD(ctx, W, H);
      if (this.mode === 'victory') this._renderEndOverlay(ctx, W, H, true);
      else if (this.mode === 'gameover') this._renderEndOverlay(ctx, W, H, false);
    }

    if (this.toastTimer > 0 && this.toastText) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.toastTimer * 2);
      ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = Math.ceil(ctx.measureText(this.toastText).width) + 28;
      const tx = Math.round((W - tw) / 2);
      const ty = H - 72;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(tx, ty, tw, 30);
      ctx.strokeStyle = this.toastColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, 29);
      ctx.fillStyle = this.toastColor;
      ctx.textAlign = 'center';
      ctx.fillText(this.toastText, W / 2, ty + 19);
      ctx.restore();
    }

    ctx.restore();
  }

  _renderSolids(ctx, camX, camY, W) {
    const atlas = this.atlas;
    const grassMain = atlas.getImage('terrain_grass_main');
    const grassL = atlas.getImage('terrain_grass_left_edge');
    const grassR = atlas.getImage('terrain_grass_right_edge');

    for (const s of this.level.solids) {
      const sx = s.x - camX;
      if (sx + s.w < -60 || sx > W + 60) continue;
      const sy = s.y - camY;

      if (s.style === 'grass') {
        // Fill solid rich soil body underneath
        ctx.fillStyle = '#6c472b';
        ctx.fillRect(sx, sy + 24, s.w, s.h - 24);
        ctx.fillStyle = '#56361f';
        ctx.fillRect(sx, sy + 52, s.w, s.h - 52);

        // Tile crisp grass top chunks
        const tileW = 96;
        const tileH = 54;
        for (let ox = 0; ox < s.w; ox += tileW) {
          const drawW = Math.min(tileW, s.w - ox);
          const srcW = Math.round((drawW / tileW) * grassMain.width);
          ctx.drawImage(grassMain, 0, 0, srcW, grassMain.height, sx + ox, sy - 6, drawW, tileH);
        }
        // Subtle edge grass accents
        if (s.edgeLeft && s.w >= 48) {
          ctx.drawImage(grassL, sx, sy, 44, 48);
        }
        if (s.edgeRight && s.w >= 48) {
          ctx.drawImage(grassR, sx + s.w - 44, sy, 44, 48);
        }
      } else {
        const spriteMap = {
          brick_small: 'platform_brick_small',
          brick_col: 'platform_brick_column',
          pipe_tall: 'pipe_vertical_tall',
          pipe_short: 'pipe_vertical_short',
          pipe_ceil: 'pipe_vertical_ceiling',
          pipe_horiz: 'pipe_horizontal',
        };
        const img = atlas.getImage(spriteMap[s.style] || 'block_brick');
        ctx.drawImage(img, sx, sy, s.w, s.h);
      }

      if (this.showHitboxes) {
        ctx.strokeStyle = '#00ebff';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 0.5, sy + 0.5, s.w - 1, s.h - 1);
      }
    }
  }

  _renderHUD(ctx, W, H) {
    const atlas = this.atlas;
    const p = this.player;
    const hero = this.getSelectedCharacter();

    // Top-left HUD bar (Character Portrait + Name, Hearts, Coins, Score, Power-Ups)
    const hudW = 556;
    const hudH = 54;
    ctx.fillStyle = 'rgba(11, 17, 32, 0.82)';
    ctx.fillRect(14, 14, hudW, hudH);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.strokeRect(14.5, 14.5, hudW - 1, hudH - 1);

    // Character Mini Portrait Box
    const portX = 22;
    const portY = 20;
    const portSize = 42;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(portX, portY, portSize, portSize);
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(portX + 0.5, portY + 0.5, portSize - 1, portSize - 1);

    const portSprite = atlas.getCharacterSprite(
      p.characterId,
      this.mode === 'victory' ? 'char_victory' : 'char_idle_0'
    );
    const portMeta = atlas.getMeta(portSprite);
    if (portMeta) {
      const pScale = Math.min((portSize - 6) / portMeta.w, (portSize - 4) / portMeta.h);
      atlas.draw(ctx, portSprite, portX + portSize / 2, portY + portSize - 2, {
        scale: pScale,
        anchor: 'bottom-center',
      });
    }

    // Character Name + Switch Hint
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(hero.name.toUpperCase(), 74, 36);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('[C] HERO', 74, 52);

    // Divider
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(148, 22, 1, 38);

    // 3 Hearts (using extracted full & half heart HUD sprites)
    for (let i = 0; i < 3; i++) {
      const heartHp = Math.max(0, Math.min(2, p.hp - i * 2));
      const hx = 160 + i * 31;
      const hy = 28;
      ctx.save();
      if (heartHp === 2) {
        atlas.draw(ctx, i === 0 ? 'hud_heart_full_0' : 'hud_heart_full_1', hx, hy, { scale: 0.48 });
      } else if (heartHp === 1) {
        atlas.draw(ctx, 'hud_heart_half', hx, hy, { scale: 0.48 });
      } else {
        ctx.globalAlpha = 0.25;
        atlas.draw(ctx, 'hud_heart_full_0', hx, hy, { scale: 0.48 });
      }
      ctx.restore();
    }

    // Coin icon & count
    atlas.draw(ctx, 'hud_coin', 264, 27, { scale: 0.48 });
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`x${String(this.coins).padStart(2, '0')}`, 296, 47);

    // Score & Time
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`SCORE ${String(this.score).padStart(5, '0')}`, 362, 37);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`TIME ${Math.floor(this.stageTime)}s`, 362, 54);

    // Active Power-Up Icons
    if (p.hasFireball) {
      atlas.draw(ctx, 'powerup_dumbbell', 504, 41, { scale: 0.34, anchor: 'center' });
    }
    if (p.starTimer > 0) {
      atlas.draw(ctx, 'powerup_star', 542, 41, { scale: 0.34, anchor: 'center' });
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.fillText(`${Math.ceil(p.starTimer)}s`, 552, 55);
    }

    // Top-right progress bar & debug indicator
    const progress = Math.max(0, Math.min(1, p.x / this.level.goal.archX));
    ctx.fillStyle = 'rgba(11, 17, 32, 0.82)';
    ctx.fillRect(W - 234, 14, 220, 54);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.strokeRect(W - 233.5, 14.5, 219, 53);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillText('STAGE PROGRESS', W - 220, 34);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(W - 220, 42, 192, 10);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(W - 220, 42, Math.round(192 * progress), 10);

    // Boss HP Bar when in Zone 5 arena
    if (this.boss && this.boss.active && !this.boss.defeated) {
      const bw = 340;
      const bx = Math.round((W - bw) / 2) + 80;
      const by = 18;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(bx - 10, by - 6, bw + 20, 44);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx - 9.5, by - 5.5, bw + 19, 43);

      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.fillText('MECHA-BULLDOG MINI-BOSS', bx, by + 10);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, by + 18, bw, 12);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx, by + 18, Math.round(bw * (this.boss.hp / this.boss.maxHp)), 12);
    }

    // Subtle bottom controls banner for first few seconds
    if (this.introHintTimer > 0 && this.mode === 'playing') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.introHintTimer);
      ctx.fillStyle = 'rgba(11, 17, 32, 0.8)';
      ctx.fillRect(14, H - 38, W - 28, 26);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        this.devMode
          ? 'MOVE: A/D or Arrows  |  JUMP: Space/W/Up  |  CROUCH/CRAWL: S/Down  |  STRIKE / FIREBALL: J/X/Z  |  [C] Hero  |  [V] Sprites  |  [H] Hitboxes'
          : 'MOVE: A/D or Arrows  |  JUMP: Space/W/Up  |  CROUCH/CRAWL: S/Down  |  STRIKE / FIREBALL: J/X/Z  |  [C] Switch Hero',
        W / 2,
        H - 21
      );
      ctx.restore();
    }
  }

  _renderCharacterSelect(ctx, W, H) {
    const atlas = this.atlas;
    const chars = atlas.characters;
    const selectedHero = this.getSelectedCharacter();

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Soft backdrop over live Sunny Meadow stage
    ctx.fillStyle = 'rgba(9, 14, 26, 0.78)';
    ctx.fillRect(0, 0, W, H);

    // Main modal panel
    const panelW = Math.min(1160, W - 60);
    const panelH = 480;
    const px = Math.round((W - panelW) / 2);
    const py = Math.round((H - panelH) / 2);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
    ctx.fillRect(px, py, panelW, panelH);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, panelW - 2, panelH - 2);

    // Title & subtitle
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('SADDA APNA MARIO  —  CHOOSE YOUR HERO', W / 2, py + 52);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      'Click a character or use [A/D] / [Left/Right] / [1-5]  |  All heroes share balanced platforming physics',
      W / 2,
      py + 78
    );

    // Character cards row
    const count = chars.length;
    const cardGap = 18;
    const cardW = Math.min(196, Math.floor((panelW - 64 - cardGap * (count - 1)) / Math.max(1, count)));
    const cardH = 246;
    const totalRowW = count * cardW + (count - 1) * cardGap;
    const startX = Math.round((W - totalRowW) / 2);
    const cardY = py + 104;

    this._selectCardRects = [];

    chars.forEach((ch, idx) => {
      const cx = startX + idx * (cardW + cardGap);
      const isSelected = ch.id === this.selectedCharacterId;
      const isHovered = ch.id === this.hoveredSelectCharId;

      this._selectCardRects.push({ id: ch.id, x: cx, y: cardY, w: cardW, h: cardH });

      // Card container
      ctx.fillStyle = isSelected ? '#1e2f4d' : isHovered ? '#1a243b' : '#111827';
      ctx.fillRect(cx, cardY, cardW, cardH);
      ctx.strokeStyle = isSelected ? '#fde047' : isHovered ? '#38bdf8' : '#334155';
      ctx.lineWidth = isSelected ? 3 : 1.5;
      ctx.strokeRect(cx + 1, cardY + 1, cardW - 2, cardH - 2);

      // Selected badge
      if (isSelected) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx + 12, cardY + 10, cardW - 24, 20);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText('SELECTED', cx + cardW / 2, cardY + 24);
      } else {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`[${idx + 1}]`, cx + cardW / 2, cardY + 24);
      }

      // Stage podium well inside card
      const wellX = cx + 14;
      const wellY = cardY + 38;
      const wellW = cardW - 28;
      const wellH = 148;
      ctx.fillStyle = isSelected ? '#243a5e' : '#182234';
      ctx.fillRect(wellX, wellY, wellW, wellH);

      // Ground line inside podium
      ctx.fillStyle = '#334155';
      ctx.fillRect(wellX + 8, wellY + wellH - 14, wellW - 16, 4);

      // Animated sprite: selected hero runs enthusiastically; unselected heroes breathe in idle!
      const pose = isSelected
        ? `char_run_${Math.floor(this.elapsed * 10) % 6}`
        : `char_idle_${Math.floor(this.elapsed * 5 + idx) % 4}`;
      const spriteName = atlas.getCharacterSprite(ch.id, pose);
      const spMeta = atlas.getMeta(spriteName);
      if (spMeta) {
        const scale = Math.min((wellW - 20) / spMeta.w, (wellH - 24) / spMeta.h, 0.54);
        ctx.save();
        if (isSelected) {
          ctx.shadowColor = 'rgba(250, 204, 21, 0.55)';
          ctx.shadowBlur = 12;
        }
        atlas.draw(ctx, spriteName, cx + cardW / 2, wellY + wellH - 12, {
          scale,
          anchor: 'bottom-center',
        });
        ctx.restore();
      }

      // Character Display Name
      ctx.fillStyle = isSelected ? '#fde047' : '#f8fafc';
      ctx.font = 'bold 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(ch.name.toUpperCase(), cx + cardW / 2, cardY + 216);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(isSelected ? 'Ready to Run!' : 'Click to Select', cx + cardW / 2, cardY + 234);
    });

    // Action Buttons at bottom of panel
    const btnY = py + 384;
    const btnH = 48;
    const showFresh = this.hasStarted;

    if (showFresh) {
      const btn1W = 300;
      const btn2W = 210;
      const gap = 16;
      const b1X = Math.round(W / 2 - (btn1W + btn2W + gap) / 2);
      const b2X = b1X + btn1W + gap;

      this._startBtnRect = { x: b1X, y: btnY, w: btn1W, h: btnH };
      this._freshBtnRect = { x: b2X, y: btnY, w: btn2W, h: btnH };

      ctx.fillStyle = this.hoveredStartBtn ? '#0284c7' : '#0369a1';
      ctx.fillRect(b1X, btnY, btn1W, btnH);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.strokeRect(b1X + 1, btnY + 1, btn1W - 2, btnH - 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`RESUME AS ${selectedHero.name.toUpperCase()} [ENTER]`, b1X + btn1W / 2, btnY + 30);

      ctx.fillStyle = this.hoveredFreshBtn ? '#334155' : '#1e293b';
      ctx.fillRect(b2X, btnY, btn2W, btnH);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(b2X + 1, btnY + 1, btn2W - 2, btnH - 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('START FRESH', b2X + btn2W / 2, btnY + 30);
    } else {
      const btnW = 340;
      const bX = Math.round((W - btnW) / 2);
      this._startBtnRect = { x: bX, y: btnY, w: btnW, h: btnH };
      this._freshBtnRect = null;

      ctx.fillStyle = this.hoveredStartBtn ? '#0284c7' : '#0369a1';
      ctx.fillRect(bX, btnY, btnW, btnH);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.strokeRect(bX + 1, btnY + 1, btnW - 2, btnH - 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`PLAY AS ${selectedHero.name.toUpperCase()}  [ENTER]`, W / 2, btnY + 30);
    }

    if (this.devMode) {
      ctx.fillStyle = '#f59e0b';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('DEV MODE ACTIVE  |  [V] Contact Sheet  |  [H] Hitboxes  |  [Alt+Shift+D] User Mode', W / 2, py + panelH - 18);
    }

    ctx.restore();
  }

  _renderEndOverlay(ctx, W, H, isVictory) {
    const hero = this.getSelectedCharacter();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(11, 17, 32, 0.74)';
    ctx.fillRect(0, 0, W, H);

    const panelW = 560;
    const panelH = 264;
    const px = Math.round((W - panelW) / 2);
    const py = Math.round((H - panelH) / 2);

    ctx.fillStyle = '#111827';
    ctx.fillRect(px, py, panelW, panelH);
    ctx.strokeStyle = isVictory ? '#fde047' : '#ef4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 1.5, py + 1.5, panelW - 3, panelH - 3);

    // Draw cheering hero or knockback hero inside the panel!
    const pose = isVictory ? 'char_victory' : 'char_hurt_1_knockback';
    const heroSprite = this.atlas.getCharacterSprite(hero.id, pose);
    const hop = isVictory ? -Math.abs(Math.sin(this.victoryTimer * 7)) * 8 : 0;
    this.atlas.draw(ctx, heroSprite, px + 78, py + 186 + hop, {
      scale: 0.44,
      anchor: 'bottom-center',
    });

    const textCenterX = px + 332;
    ctx.textAlign = 'center';
    ctx.fillStyle = isVictory ? '#fde047' : '#f87171';
    ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      isVictory ? `${hero.name.toUpperCase()} CLEARED IT!` : 'GAME OVER',
      textCenterX,
      py + 64
    );

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `SCORE: ${this.score}  |  COINS: ${this.coins}  |  TIME: ${Math.floor(this.stageTime)}s`,
      textCenterX,
      py + 114
    );

    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      isVictory
        ? 'Mecha-Bulldog defeated & FINISH reached!'
        : `${hero.name} took one hit too many — try again!`,
      textCenterX,
      py + 150
    );

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('[SPACE] / [ENTER] Play Again   |   [C] Switch Hero', textCenterX, py + 206);
    ctx.restore();
  }
}
