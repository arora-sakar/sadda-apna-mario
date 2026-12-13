/**
 * Sprite Atlas Loader & Crisp Pixel Renderer
 * Always renders with ctx.imageSmoothingEnabled = false.
 */

export class SpriteAtlas {
  constructor(atlasData, images) {
    this.data = atlasData;
    this.sprites = atlasData.sprites;
    this.animations = atlasData.animations;
    this.images = images;
  }

  static async load(atlasUrl = './assets/sprites/atlas.json') {
    const res = await fetch(atlasUrl);
    if (!res.ok) {
      throw new Error(`Failed to load sprite atlas from ${atlasUrl}: ${res.status}`);
    }
    const atlasData = await res.json();
    const entries = Object.entries(atlasData.sprites);

    const images = {};
    await Promise.all(
      entries.map(
        ([name, meta]) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
              images[name] = img;
              resolve();
            };
            img.onerror = () => reject(new Error(`Failed to load sprite image: ${meta.file}`));
            img.src = `./${meta.file}`;
          })
      )
    );

    return new SpriteAtlas(atlasData, images);
  }

  getMeta(name) {
    return this.sprites[name];
  }

  getImage(name) {
    return this.images[name];
  }

  getAnimation(animName) {
    return this.animations[animName] || [];
  }

  listAll() {
    return Object.values(this.sprites);
  }

  /**
   * Draw a sprite crisply onto a Canvas 2D context.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} name
   * @param {number} x - Screen/world X
   * @param {number} y - Screen/world Y
   * @param {object} [opts]
   * @param {number} [opts.scale=1]
   * @param {boolean} [opts.flipX=false]
   * @param {'top-left'|'bottom-center'|'center'} [opts.anchor='top-left']
   * @param {boolean} [opts.showBounds=false]
   * @param {boolean} [opts.showHitbox=false]
   */
  draw(ctx, name, x, y, opts = {}) {
    const meta = this.sprites[name];
    const img = this.images[name];
    if (!meta || !img) return null;

    const {
      scale = 1,
      flipX = false,
      anchor = 'top-left',
      showBounds = false,
      showHitbox = false,
    } = opts;

    const dw = Math.round(meta.w * scale);
    const dh = Math.round(meta.h * scale);

    let dx = Math.round(x);
    let dy = Math.round(y);
    if (anchor === 'bottom-center') {
      dx = Math.round(x - dw / 2);
      dy = Math.round(y - dh);
    } else if (anchor === 'center') {
      dx = Math.round(x - dw / 2);
      dy = Math.round(y - dh / 2);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (flipX) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, dw, dh);
    } else {
      ctx.drawImage(img, dx, dy, dw, dh);
    }
    ctx.restore();

    if (showBounds) {
      ctx.save();
      ctx.strokeStyle = '#00ebff';
      ctx.lineWidth = 1;
      ctx.strokeRect(dx + 0.5, dy + 0.5, dw, dh);
      ctx.restore();
    }

    if (showHitbox && meta.hitbox) {
      const hb = meta.hitbox;
      const hx = flipX
        ? dx + Math.round((meta.w - hb.x - hb.w) * scale)
        : dx + Math.round(hb.x * scale);
      const hy = dy + Math.round(hb.y * scale);
      const hw = Math.round(hb.w * scale);
      const hh = Math.round(hb.h * scale);

      ctx.save();
      ctx.strokeStyle = '#ff48b4';
      ctx.fillStyle = 'rgba(255, 72, 180, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.fillRect(hx, hy, hw, hh);
      ctx.strokeRect(hx + 0.5, hy + 0.5, hw, hh);
      ctx.restore();
    }

    return { x: dx, y: dy, w: dw, h: dh };
  }
}
