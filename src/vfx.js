/**
 * Sprite-based VFX, debris bursts, and floating score text manager.
 * Uses extracted VFX sprites (dust puff, impact burst, coin sparkle,
 * fireball streak, flame explosion, brick debris) with crisp nearest rendering.
 */

export class VFXManager {
  constructor() {
    this.effects = [];
    this.popups = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
  }

  clear() {
    this.effects.length = 0;
    this.popups.length = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
  }

  addShake(intensity = 6, duration = 0.18) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  spawnSprite(spriteName, x, y, opts = {}) {
    this.effects.push({
      sprite: spriteName,
      x,
      y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      gravity: opts.gravity || 0,
      scaleStart: opts.scaleStart ?? 0.36,
      scaleEnd: opts.scaleEnd ?? opts.scaleStart ?? 0.44,
      life: opts.life ?? 0.32,
      maxLife: opts.life ?? 0.32,
      flipX: Boolean(opts.flipX),
      fadeOut: opts.fadeOut ?? true,
    });
  }

  spawnDust(x, y, flipX = false) {
    this.spawnSprite('vfx_dust_puff', x, y, {
      vx: flipX ? 28 : -28,
      vy: -18,
      scaleStart: 0.28,
      scaleEnd: 0.42,
      life: 0.28,
      flipX,
    });
  }

  spawnImpact(x, y, scale = 0.44) {
    this.spawnSprite('vfx_impact_burst', x, y, {
      scaleStart: scale * 0.7,
      scaleEnd: scale * 1.15,
      life: 0.2,
    });
  }

  spawnCoinSparkle(x, y) {
    this.spawnSprite('vfx_coin_sparkle', x, y, {
      vy: -65,
      scaleStart: 0.36,
      scaleEnd: 0.44,
      life: 0.34,
    });
  }

  spawnExplosion(x, y, scale = 0.5) {
    this.spawnSprite('vfx_flame_explosion', x, y, {
      vy: -24,
      scaleStart: scale * 0.65,
      scaleEnd: scale * 1.25,
      life: 0.34,
    });
  }

  spawnBrickDebris(x, y) {
    this.spawnSprite('vfx_brick_debris', x, y, {
      vy: -160,
      gravity: 680,
      scaleStart: 0.45,
      scaleEnd: 0.58,
      life: 0.45,
    });
  }

  spawnPopup(text, x, y, color = '#fde047') {
    this.popups.push({
      text,
      x,
      y,
      vy: -56,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  update(dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.effects.splice(i, 1);
        continue;
      }
      fx.vy += fx.gravity * dt;
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      p.y += p.vy * dt;
      p.vy *= 0.94;
    }
  }

  getShakeOffset() {
    if (this.shakeTime <= 0 || this.shakeIntensity <= 0) return { x: 0, y: 0 };
    const mag = this.shakeIntensity;
    return {
      x: Math.round((Math.random() * 2 - 1) * mag),
      y: Math.round((Math.random() * 2 - 1) * mag),
    };
  }

  render(ctx, atlas, camX, camY) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    for (const fx of this.effects) {
      const t = 1 - fx.life / fx.maxLife;
      const scale = fx.scaleStart + (fx.scaleEnd - fx.scaleStart) * t;
      ctx.globalAlpha = fx.fadeOut ? Math.max(0, 1 - t * 0.85) : 1;
      atlas.draw(ctx, fx.sprite, fx.x - camX, fx.y - camY, {
        scale,
        flipX: fx.flipX,
        anchor: 'center',
      });
    }

    ctx.globalAlpha = 1;
    ctx.font = 'bold 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    for (const p of this.popups) {
      const alpha = Math.min(1, (p.life / p.maxLife) * 1.6);
      ctx.globalAlpha = alpha;
      const sx = Math.round(p.x - camX);
      const sy = Math.round(p.y - camY);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(p.text, sx + 1, sy + 1);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, sx, sy);
    }
    ctx.restore();
  }
}
