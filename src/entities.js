/**
 * Gameplay Entities: Player, Enemies (Mini-Robot, Bee, Hedgehog),
 * Mecha-Bulldog Mini-Boss, Power-Ups, and Fireball Projectiles.
 */

export const GRAVITY = 1850;
const MAX_FALL = 860;

export function aabbOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------
export class Player {
  constructor(x, y, characterId = 'sakar') {
    this.spawnX = x;
    this.spawnY = y;
    this.characterId = characterId;
    this.resetAt(x, y, true);
  }

  resetAt(x, y, fullReset = false) {
    this.w = 32;
    this.h = 74;
    this.x = x - this.w / 2;
    this.y = y - this.h;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1; // 1 right, -1 left
    this.onGround = false;
    this.crouching = false;
    this.crawling = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpHeld = false;
    this.landTimer = 0;
    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.attackDidHit = false;
    this.attackType = 'strike'; // 'strike' | 'fireball'
    this.hurtTimer = 0;
    this.invulnTimer = 0;
    this.animTime = 0;
    this.dustTimer = 0;
    this.victory = false;
    this.dead = false;

    if (fullReset) {
      this.maxHp = 6; // 3 full hearts (each heart = 2 units so half-heart HUD works!)
      this.hp = 6;
      this.hasFireball = false;
      this.starTimer = 0;
    }
  }

  getHitbox() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  getMeleeHitbox() {
    if (this.attackTimer <= 0 || this.attackType !== 'strike') return null;
    const reach = 38;
    return {
      x: this.facing === 1 ? this.x + this.w - 4 : this.x - reach + 4,
      y: this.y + 12,
      w: reach,
      h: this.h - 20,
    };
  }

  setPoseHeight(newH, newW, canStandFn) {
    if (newH === this.h && newW === this.w) return true;
    const bottom = this.y + this.h;
    const centerX = this.x + this.w / 2;
    const nextX = centerX - newW / 2;
    const nextY = bottom - newH;

    if (newH > this.h && canStandFn) {
      if (!canStandFn({ x: nextX, y: nextY, w: newW, h: newH })) {
        return false;
      }
    }
    this.x = nextX;
    this.y = nextY;
    this.w = newW;
    this.h = newH;
    return true;
  }

  getSpriteName() {
    if (this.victory) return 'char_victory';
    if (this.dead) return 'char_hurt_1_knockback';
    if (this.hurtTimer > 0) {
      return this.hurtTimer > 0.22 ? 'char_hurt_1_knockback' : 'char_hurt_0';
    }
    if (this.attackTimer > 0) {
      if (this.attackType === 'fireball') {
        return this.attackTimer > 0.14 ? 'char_attack_punch_only' : 'char_attack_strike';
      }
      return 'char_attack_strike';
    }
    if (!this.onGround) {
      if (this.vy < -280) return 'char_jump_1_rise';
      if (this.vy < 120) return 'char_jump_2_apex';
      return 'char_jump_3_fall';
    }
    if (this.crawling) {
      const f = Math.floor(this.animTime * 8) % 2;
      return f === 0 ? 'char_crawl_0' : 'char_crawl_1';
    }
    if (this.crouching) {
      return 'char_crouch_0';
    }
    if (this.landTimer > 0) {
      return this.landTimer > 0.06 ? 'char_jump_4_land' : 'char_jump_5_recover';
    }
    if (Math.abs(this.vx) > 22) {
      const speedRate = 8 + Math.min(8, Math.abs(this.vx) / 38);
      const idx = Math.floor(this.animTime * speedRate) % 6;
      return `char_run_${idx}`;
    }
    const idleIdx = Math.floor(this.animTime * 5) % 4;
    return `char_idle_${idleIdx}`;
  }

  render(ctx, atlas, camX, camY, showHitboxes) {
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0 && !this.victory) {
      return;
    }

    const poseName = this.getSpriteName();
    const spriteName = atlas.getCharacterSprite(this.characterId, poseName);
    const scale = 0.34;
    const footX = this.x + this.w / 2 - camX;
    const footY = this.y + this.h - camY + 2;

    ctx.save();
    if (this.starTimer > 0) {
      // Rainbow / golden star invincibility aura
      const hue = (performance.now() * 0.4) % 360;
      ctx.shadowColor = `hsl(${hue}, 100%, 62%)`;
      ctx.shadowBlur = 14;
    } else if (this.hasFireball && this.attackTimer > 0) {
      ctx.shadowColor = '#fb923c';
      ctx.shadowBlur = 10;
    }

    atlas.draw(ctx, spriteName, footX, footY, {
      scale,
      flipX: this.facing === -1,
      anchor: 'bottom-center',
      showBounds: showHitboxes,
    });
    ctx.restore();

    if (showHitboxes) {
      ctx.save();
      ctx.strokeStyle = '#ff48b4';
      ctx.fillStyle = 'rgba(255, 72, 180, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.fillRect(Math.round(this.x - camX), Math.round(this.y - camY), this.w, this.h);
      ctx.strokeRect(Math.round(this.x - camX) + 0.5, Math.round(this.y - camY) + 0.5, this.w, this.h);

      const melee = this.getMeleeHitbox();
      if (melee) {
        ctx.strokeStyle = '#facc15';
        ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.fillRect(Math.round(melee.x - camX), Math.round(melee.y - camY), melee.w, melee.h);
        ctx.strokeRect(Math.round(melee.x - camX) + 0.5, Math.round(melee.y - camY) + 0.5, melee.w, melee.h);
      }
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------------
// Standard Enemies: Mini-Robot, Bee, Hedgehog
// ---------------------------------------------------------------------------
export class Enemy {
  constructor(spawn) {
    this.kind = spawn.kind; // 'robot' | 'bee' | 'hedgehog'
    this.minX = spawn.minX;
    this.maxX = spawn.maxX;
    this.facing = -1;
    this.animTime = Math.random() * 4;
    this.state = 'alive'; // 'alive' | 'defeated'
    this.defeatTimer = 0;
    this.remove = false;

    if (this.kind === 'robot') {
      this.w = 40;
      this.h = 48;
      this.vx = -72;
      this.vy = 0;
      this.x = spawn.x - this.w / 2;
      this.y = spawn.y - this.h;
    } else if (this.kind === 'bee') {
      this.w = 42;
      this.h = 34;
      this.vx = -92;
      this.vy = 0;
      this.baseY = spawn.y;
      this.x = spawn.x - this.w / 2;
      this.y = spawn.y;
    } else if (this.kind === 'hedgehog') {
      this.w = 48;
      this.h = 40;
      this.vx = -85;
      this.vy = 0;
      this.x = spawn.x - this.w / 2;
      this.y = spawn.y - this.h;
      this.modeTimer = 2.0 + Math.random() * 1.2;
      this.spikyBall = false;
    }
  }

  getHitbox() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  canBeStomped() {
    if (this.state !== 'alive') return false;
    if (this.kind === 'hedgehog' && this.spikyBall) return false;
    return true;
  }

  defeat(fromStomp = false) {
    if (this.state !== 'alive') return;
    this.state = 'defeated';
    this.vx = 0;
    if (this.kind === 'bee') {
      this.vy = -120;
      this.defeatTimer = 1.1;
    } else if (this.kind === 'robot') {
      this.h = 26;
      this.y += 22;
      this.defeatTimer = fromStomp ? 0.8 : 0.45;
    } else {
      this.vy = -240;
      this.defeatTimer = 0.65;
    }
  }

  update(dt, resolveGroundY) {
    this.animTime += dt;

    if (this.state === 'defeated') {
      this.defeatTimer -= dt;
      if (this.kind === 'bee' || this.kind === 'hedgehog') {
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * 0.75 * dt);
        this.y += this.vy * dt;
        const gy = resolveGroundY(this.x + this.w / 2, this.y + this.h);
        if (gy !== null && this.y + this.h >= gy) {
          this.y = gy - this.h;
          this.vy = 0;
        }
      }
      if (this.defeatTimer <= 0) this.remove = true;
      return;
    }

    if (this.kind === 'bee') {
      this.x += this.vx * dt;
      this.y = this.baseY + Math.sin(this.animTime * 3.6) * 26;
      if (this.x < this.minX) {
        this.x = this.minX;
        this.vx = Math.abs(this.vx);
      } else if (this.x + this.w > this.maxX) {
        this.x = this.maxX - this.w;
        this.vx = -Math.abs(this.vx);
      }
      this.facing = this.vx >= 0 ? 1 : -1;
      return;
    }

    if (this.kind === 'hedgehog') {
      this.modeTimer -= dt;
      if (this.modeTimer <= 0) {
        this.spikyBall = !this.spikyBall;
        this.modeTimer = this.spikyBall ? 1.8 : 2.6;
        const speed = this.spikyBall ? 155 : 78;
        this.vx = (this.vx >= 0 ? 1 : -1) * speed;
      }
    }

    this.x += this.vx * dt;
    if (this.x < this.minX) {
      this.x = this.minX;
      this.vx = Math.abs(this.vx);
    } else if (this.x + this.w > this.maxX) {
      this.x = this.maxX - this.w;
      this.vx = -Math.abs(this.vx);
    }
    this.facing = this.vx >= 0 ? 1 : -1;
  }

  getSpriteName() {
    if (this.kind === 'robot') {
      if (this.state === 'defeated') return 'enemy_robot_squashed';
      return `enemy_robot_walk_${Math.floor(this.animTime * 7) % 3}`;
    }
    if (this.kind === 'bee') {
      if (this.state === 'defeated') return 'enemy_bee_sleep';
      return `enemy_bee_fly_${Math.floor(this.animTime * 12) % 3}`;
    }
    // hedgehog
    if (this.spikyBall) return 'enemy_hedgehog_ball';
    return 'enemy_hedgehog_walk';
  }

  render(ctx, atlas, camX, camY, showHitboxes) {
    const sprite = this.getSpriteName();
    const scale = 0.38;
    const cx = this.x + this.w / 2 - camX;
    const bottomY = this.y + this.h - camY + 2;

    // Notice bee & hedgehog & robot face RIGHT in the source sprite sheet
    const flipX = this.facing === -1;

    ctx.save();
    if (this.state === 'defeated' && this.defeatTimer < 0.28) {
      ctx.globalAlpha = Math.max(0.15, this.defeatTimer / 0.28);
    }
    atlas.draw(ctx, sprite, cx, bottomY, {
      scale,
      flipX,
      anchor: 'bottom-center',
      showBounds: showHitboxes,
    });
    ctx.restore();

    if (showHitboxes) {
      ctx.save();
      ctx.strokeStyle = this.canBeStomped() ? '#ff48b4' : '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(Math.round(this.x - camX) + 0.5, Math.round(this.y - camY) + 0.5, this.w, this.h);
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------------
// Mecha-Bulldog Mini-Boss
// ---------------------------------------------------------------------------
export class MechaBulldog {
  constructor(spawn) {
    this.w = 104;
    this.h = 84;
    this.x = spawn.x - this.w / 2;
    this.y = spawn.y - this.h;
    this.groundY = spawn.y;
    this.minX = spawn.minX;
    this.maxX = spawn.maxX;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1; // Source sprite faces LEFT!
    this.maxHp = 6;
    this.hp = 6;
    this.active = false;
    this.defeated = false;
    this.remove = false;
    this.phase = 'patrol'; // 'patrol' | 'telegraph' | 'charge' | 'leap' | 'recover'
    this.phaseTimer = 1.6;
    this.hurtFlash = 0;
    this.invulnTimer = 0;
    this.animTime = 0;
  }

  getHitbox() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  damage(amount, vfx, sfx) {
    if (this.defeated || this.invulnTimer > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hurtFlash = 0.22;
    this.invulnTimer = 0.35;
    vfx.spawnImpact(this.x + this.w / 2, this.y + this.h * 0.38, 0.55);
    vfx.addShake(6, 0.16);

    if (this.hp <= 0) {
      this.defeated = true;
      this.vx = 0;
      this.vy = -260;
      sfx.bossDefeat();
      vfx.addShake(11, 0.45);
      vfx.spawnExplosion(this.x + this.w * 0.3, this.y + this.h * 0.5, 0.65);
      vfx.spawnExplosion(this.x + this.w * 0.7, this.y + this.h * 0.4, 0.75);
      vfx.spawnPopup('BOSS DEFEATED! +1000', this.x + this.w / 2, this.y - 18, '#fde047');
    } else {
      sfx.bossHit();
      vfx.spawnPopup(`HIT! (${this.hp}/${this.maxHp})`, this.x + this.w / 2, this.y - 12, '#fb923c');
    }
    return true;
  }

  update(dt, player, vfx, sfx) {
    this.animTime += dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    if (this.defeated) {
      this.vy += GRAVITY * 0.6 * dt;
      this.y += this.vy * dt;
      if (this.y > this.groundY + 140) {
        this.remove = true;
      }
      return;
    }

    if (!this.active) {
      if (player.x > this.minX - 180) {
        this.active = true;
      } else {
        return;
      }
    }

    const playerCenterX = player.x + player.w / 2;
    const bossCenterX = this.x + this.w / 2;
    const dirToPlayer = playerCenterX < bossCenterX ? -1 : 1;

    this.phaseTimer -= dt;

    if (this.phase === 'patrol') {
      this.facing = dirToPlayer;
      this.vx = this.facing * 85;
      if (this.phaseTimer <= 0) {
        this.phase = 'telegraph';
        this.phaseTimer = 0.55;
        this.vx = 0;
        vfx.spawnDust(bossCenterX - this.facing * 40, this.groundY - 12, this.facing === 1);
      }
    } else if (this.phase === 'telegraph') {
      this.facing = dirToPlayer;
      this.vx = 0;
      if (this.phaseTimer <= 0) {
        // Alternate between Charge Dash and Leap Slam
        if (Math.random() < 0.58) {
          this.phase = 'charge';
          this.phaseTimer = 1.05;
          this.vx = this.facing * 310;
          vfx.spawnDust(bossCenterX - this.facing * 45, this.groundY - 14, this.facing === 1);
        } else {
          this.phase = 'leap';
          this.phaseTimer = 1.4;
          this.vx = this.facing * 205;
          this.vy = -560;
        }
      }
    } else if (this.phase === 'charge') {
      if (this.phaseTimer <= 0 || this.x <= this.minX + 4 || this.x + this.w >= this.maxX - 4) {
        this.phase = 'recover';
        this.phaseTimer = 0.85;
        this.vx = 0;
        vfx.spawnImpact(bossCenterX + this.facing * 42, this.groundY - 24, 0.4);
      }
    } else if (this.phase === 'leap') {
      this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * 0.82 * dt);
      if (this.y + this.h >= this.groundY && this.vy > 0) {
        this.y = this.groundY - this.h;
        this.vy = 0;
        this.vx = 0;
        this.phase = 'recover';
        this.phaseTimer = 0.95;
        sfx.bossSlam();
        vfx.addShake(8, 0.22);
        vfx.spawnDust(this.x + 12, this.groundY - 12, false);
        vfx.spawnDust(this.x + this.w - 12, this.groundY - 12, true);
      }
    } else if (this.phase === 'recover') {
      this.vx = 0;
      if (this.phaseTimer <= 0) {
        this.phase = 'patrol';
        this.phaseTimer = 1.35;
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.y + this.h > this.groundY) {
      this.y = this.groundY - this.h;
      this.vy = 0;
    }

    if (this.x < this.minX) {
      this.x = this.minX;
      this.vx = 0;
    } else if (this.x + this.w > this.maxX) {
      this.x = this.maxX - this.w;
      this.vx = 0;
    }
  }

  render(ctx, atlas, camX, camY, showHitboxes) {
    if (this.remove) return;
    const cx = this.x + this.w / 2 - camX;
    const hopOffset = this.phase === 'charge' ? -Math.abs(Math.sin(this.animTime * 22)) * 5 : 0;
    const shakeX = this.phase === 'telegraph' ? Math.sin(this.animTime * 60) * 3 : 0;
    const bottomY = this.y + this.h - camY + 3 + hopOffset;

    // Source sprite `boss_mecha_bulldog` naturally faces LEFT
    const flipX = this.facing === 1;

    ctx.save();
    if (this.hurtFlash > 0) {
      ctx.filter = 'brightness(2.2)';
    } else if (this.phase === 'telegraph') {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;
    }
    atlas.draw(ctx, 'boss_mecha_bulldog', cx + shakeX, bottomY, {
      scale: 0.52,
      flipX,
      anchor: 'bottom-center',
      showBounds: showHitboxes,
    });
    ctx.restore();

    if (showHitboxes) {
      ctx.save();
      ctx.strokeStyle = '#ff48b4';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(Math.round(this.x - camX) + 0.5, Math.round(this.y - camY) + 0.5, this.w, this.h);
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------------
// Power-Up Pickups (Dumbbell, Heart, Star)
// ---------------------------------------------------------------------------
export class PowerUp {
  constructor(x, y, kind, staticFloat = false) {
    this.kind = kind; // 'dumbbell' | 'heart' | 'star'
    this.w = 34;
    this.h = 34;
    this.x = x - this.w / 2;
    this.y = y - this.h;
    this.baseY = this.y;
    this.staticFloat = staticFloat;
    this.vx = staticFloat ? 0 : kind === 'star' ? 110 : 75;
    this.vy = staticFloat ? 0 : -260;
    this.age = 0;
    this.collected = false;
  }

  getHitbox() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  getSpriteName() {
    if (this.kind === 'dumbbell') return 'powerup_dumbbell';
    if (this.kind === 'heart') return 'powerup_heart';
    return 'powerup_star';
  }

  render(ctx, atlas, camX, camY, showHitboxes) {
    const bob = this.staticFloat ? Math.sin(this.age * 4) * 5 : 0;
    const cx = this.x + this.w / 2 - camX;
    const cy = this.y + this.h / 2 - camY + bob;

    ctx.save();
    if (this.kind === 'star') {
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 12;
    } else if (this.kind === 'dumbbell') {
      ctx.shadowColor = '#fb923c';
      ctx.shadowBlur = 8;
    }
    atlas.draw(ctx, this.getSpriteName(), cx, cy, {
      scale: 0.42,
      anchor: 'center',
      showBounds: showHitboxes,
    });
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Player Fireball Projectile (Unlocked by Dumbbell Power-Up)
// ---------------------------------------------------------------------------
export class FireballProjectile {
  constructor(x, y, dir) {
    this.w = 30;
    this.h = 22;
    this.x = x - this.w / 2;
    this.y = y - this.h / 2;
    this.dir = dir;
    this.vx = dir * 520;
    this.vy = -40;
    this.life = 1.6;
    this.bounces = 0;
    this.dead = false;
  }

  getHitbox() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  render(ctx, atlas, camX, camY, showHitboxes) {
    ctx.save();
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 10;
    // vfx_fireball_streak naturally streaks rightward
    atlas.draw(ctx, 'vfx_fireball_streak', this.x + this.w / 2 - camX, this.y + this.h / 2 - camY, {
      scale: 0.38,
      flipX: this.dir === -1,
      anchor: 'center',
      showBounds: showHitboxes,
    });
    ctx.restore();
  }
}
