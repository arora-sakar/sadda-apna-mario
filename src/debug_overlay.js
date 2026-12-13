/**
 * Reusable In-Game Debug Contact Sheet & Hitbox Inspector (Toggle with 'V' key)
 * Renders extracted sprites with ctx.imageSmoothingEnabled = false on a checkerboard
 * so transparency, interior whites, tight bounds, and hitboxes can be inspected live.
 */

const TABS = [
  { id: 'all', label: 'All (92)', filter: () => true },
  { id: 'character', label: 'Character (27)', filter: (s) => s.sheet === 'character' },
  { id: 'row1', label: 'Row 1: Terrain/Pipes/Hazards (22)', filter: (s) => s.sheet === 'tileset' && s.row === 1 },
  { id: 'row2', label: 'Row 2: Blocks/Coins/Goal (17)', filter: (s) => s.sheet === 'tileset' && s.row === 2 },
  { id: 'row3', label: 'Row 3: Enemies & Boss (11)', filter: (s) => s.sheet === 'tileset' && s.row === 3 },
  { id: 'row4', label: 'Row 4: Props/VFX/HUD (15)', filter: (s) => s.sheet === 'tileset' && s.row === 4 },
];

export class DebugSpriteOverlay {
  constructor(atlas, canvas) {
    this.atlas = atlas;
    this.canvas = canvas;
    this.visible = false;
    this.activeTab = 'all';
    this.scrollY = 0;
    this.maxScrollY = 0;
    this.showBounds = true;
    this.showHitboxes = true;
    this.hoveredSprite = null;
    this.selectedSprite = null;
    this.mouseX = -1;
    this.mouseY = -1;
    this._tabRects = [];
    this._cardRects = [];

    this._onWheel = this._onWheel.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onClick = this._onClick.bind(this);

    canvas.addEventListener('wheel', this._onWheel, { passive: false });
    canvas.addEventListener('mousemove', this._onMouseMove);
    canvas.addEventListener('click', this._onClick);
  }

  toggle() {
    this.visible = !this.visible;
    if (this.visible) {
      this.scrollY = 0;
    }
    return this.visible;
  }

  setTab(tabId) {
    this.activeTab = tabId;
    this.scrollY = 0;
  }

  _getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  _onWheel(e) {
    if (!this.visible) return;
    e.preventDefault();
    this.scrollY = Math.max(0, Math.min(this.maxScrollY, this.scrollY + e.deltaY * 0.9));
  }

  _onMouseMove(e) {
    if (!this.visible) return;
    const { x, y } = this._getCanvasCoords(e);
    this.mouseX = x;
    this.mouseY = y;

    this.hoveredSprite = null;
    for (const c of this._cardRects) {
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
        this.hoveredSprite = c.sprite;
        break;
      }
    }
  }

  _onClick(e) {
    if (!this.visible) return;
    const { x, y } = this._getCanvasCoords(e);

    for (const t of this._tabRects) {
      if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) {
        this.setTab(t.id);
        return;
      }
    }

    for (const c of this._cardRects) {
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
        this.selectedSprite = c.sprite;
        return;
      }
    }
  }

  _drawCheckerboard(ctx, x, y, w, h, cell = 8) {
    ctx.save();
    for (let py = 0; py < h; py += cell) {
      for (let px = 0; px < w; px += cell) {
        const even = (((px / cell) | 0) + ((py / cell) | 0)) % 2 === 0;
        ctx.fillStyle = even ? '#394254' : '#2a3040';
        ctx.fillRect(x + px, y + py, Math.min(cell, w - px), Math.min(cell, h - py));
      }
    }
    ctx.restore();
  }

  render(ctx) {
    if (!this.visible) return;

    const W = this.canvas.width;
    const H = this.canvas.height;
    const headerH = 92;
    const footerH = 44;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Dimmed backdrop
    ctx.fillStyle = 'rgba(12, 16, 26, 0.96)';
    ctx.fillRect(0, 0, W, H);

    // Grid region (clipped between header and footer)
    const tab = TABS.find((t) => t.id === this.activeTab) || TABS[0];
    const items = this.atlas.listAll().filter(tab.filter);

    const padX = 20;
    const gap = 12;
    const cols = Math.max(3, Math.floor((W - padX * 2 + gap) / 210));
    const cardW = Math.floor((W - padX * 2 - gap * (cols - 1)) / cols);
    const cardH = 156;
    const totalRows = Math.ceil(items.length / cols);
    const contentH = totalRows * (cardH + gap) + 24;
    const viewH = H - headerH - footerH;
    this.maxScrollY = Math.max(0, contentH - viewH);
    if (this.scrollY > this.maxScrollY) this.scrollY = this.maxScrollY;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, headerH, W, viewH);
    ctx.clip();

    this._cardRects = [];
    items.forEach((sp, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = padX + col * (cardW + gap);
      const cy = headerH + 12 + row * (cardH + gap) - this.scrollY;

      if (cy + cardH < headerH || cy > H - footerH) return;

      this._cardRects.push({ x: cx, y: cy, w: cardW, h: cardH, sprite: sp });

      const isSelected = this.selectedSprite?.name === sp.name;
      const isHovered = this.hoveredSprite?.name === sp.name;

      // Card panel
      ctx.fillStyle = isSelected ? '#233252' : isHovered ? '#1e2840' : '#182032';
      ctx.fillRect(cx, cy, cardW, cardH);
      ctx.strokeStyle = isSelected ? '#facc15' : isHovered ? '#38bdf8' : '#334155';
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, cardH - 1);

      // Checkerboard well
      const wellX = cx + 8;
      const wellY = cy + 8;
      const wellW = cardW - 16;
      const wellH = 92;
      this._drawCheckerboard(ctx, wellX, wellY, wellW, wellH, 8);

      // Draw sprite fitted with nearest-neighbor crispness
      const pad = 8;
      const scale = Math.min(1, (wellW - pad * 2) / sp.w, (wellH - pad * 2) / sp.h);
      const drawW = Math.max(1, Math.round(sp.w * scale));
      const drawH = Math.max(1, Math.round(sp.h * scale));
      const drawX = wellX + Math.floor((wellW - drawW) / 2);
      const drawY = wellY + Math.floor((wellH - drawH) / 2);

      this.atlas.draw(ctx, sp.name, drawX, drawY, {
        scale,
        showBounds: this.showBounds,
        showHitbox: this.showHitboxes,
      });

      // Labels
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(sp.name, cx + 8, wellY + wellH + 16, cardW - 16);

      ctx.fillStyle = '#93c5fd';
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.fillText(sp.role, cx + 8, wellY + wellH + 31, cardW - 16);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${sp.w}x${sp.h}  src(${sp.source.x},${sp.source.y})`, cx + 8, wellY + wellH + 45, cardW - 16);
    });

    ctx.restore();

    // Scrollbar indicator
    if (this.maxScrollY > 0) {
      const trackX = W - 10;
      const trackY = headerH + 6;
      const trackH = viewH - 12;
      const thumbH = Math.max(28, (viewH / contentH) * trackH);
      const thumbY = trackY + (this.scrollY / this.maxScrollY) * (trackH - thumbH);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.fillRect(trackX, trackY, 6, trackH);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(trackX, thumbY, 6, thumbH);
    }

    // Header bar
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, W, headerH);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, headerH - 2, W, 2);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('SPRITE CONTACT SHEET & HITBOX VERIFIER  [PAUSED]', 20, 26);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('Press [V] to resume  |  [H] toggle hitboxes  |  Scroll wheel to browse  |  Cyan = Bounds, Magenta = Hitbox', 20, 46);

    // Filter tabs
    this._tabRects = [];
    let tx = 20;
    const ty = 58;
    ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (const t of TABS) {
      const tw = Math.ceil(ctx.measureText(t.label).width) + 18;
      const th = 24;
      const active = t.id === this.activeTab;
      ctx.fillStyle = active ? '#0284c7' : '#1e293b';
      ctx.fillRect(tx, ty, tw, th);
      ctx.strokeStyle = active ? '#7dd3fc' : '#334155';
      ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
      ctx.fillStyle = active ? '#ffffff' : '#cbd5e1';
      ctx.fillText(t.label, tx + 9, ty + 16);
      this._tabRects.push({ id: t.id, x: tx, y: ty, w: tw, h: th });
      tx += tw + 8;
    }

    // Footer status / inspector bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, H - footerH, W, footerH);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, H - footerH, W, 1);

    const inspected = this.hoveredSprite || this.selectedSprite;
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    if (inspected) {
      const hb = inspected.hitbox;
      ctx.fillStyle = '#facc15';
      ctx.fillText(
        `INSPECT: ${inspected.name}  ("${inspected.role}")  |  Size: ${inspected.w}x${inspected.h}  |  Src: (${inspected.source.x}, ${inspected.source.y})  |  Hitbox: x=${hb.x} y=${hb.y} w=${hb.w} h=${hb.h}`,
        20,
        H - 17
      );
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(
        `Showing ${items.length} sprites in "${tab.label}". Hover or click any card to inspect exact dimensions & hitbox.`,
        20,
        H - 17
      );
    }

    ctx.restore();
  }
}
