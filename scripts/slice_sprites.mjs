#!/usr/bin/env node
/**
 * Sprite Slicer & Debug Contact Sheet Generator
 *
 * - Removes exterior background via border flood-fill (preserving interior whites
 *   such as clouds, eyes, teeth, '?' marks, bee wings, and the FINISH banner).
 * - Strips faint corner bracket guides from character_sheet.png (including brackets
 *   touching crawl_3).
 * - Extracts individual transparent PNGs into ./assets/sprites/{character,tileset}/
 * - Writes structured metadata + animation definitions to ./assets/sprites/atlas.json
 * - Renders ./debug_sprites_preview.png showing every sprite on a checkerboard
 *   with bounding box, dimensions, and assigned name/role.
 */

import fs from 'node:fs';
import path from 'node:path';
import { readPng, writePng } from './png_utils.mjs';

const ROOT = process.cwd();
const CHAR_SHEET_PATH = path.join(ROOT, 'assets', 'character_sheet.png');
const TILE_SHEET_PATH = path.join(ROOT, 'assets', 'tileset_sheet.png');
const OUT_SPRITES_DIR = path.join(ROOT, 'assets', 'sprites');
const OUT_CHAR_DIR = path.join(OUT_SPRITES_DIR, 'character');
const OUT_TILE_DIR = path.join(OUT_SPRITES_DIR, 'tileset');
const DEBUG_PREVIEW_PATH = path.join(ROOT, 'debug_sprites_preview.png');

fs.mkdirSync(OUT_CHAR_DIR, { recursive: true });
fs.mkdirSync(OUT_TILE_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Border Flood-Fill Background Removal (Preserves Interior Whites)
// ---------------------------------------------------------------------------
function isExteriorBgCandidate(data, idx) {
  const i = idx * 4;
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  const a = data[i + 3];
  if (a < 24) return true;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mn > 240 && (mx - mn) <= 15;
}

function floodFillExteriorBg(img) {
  const { width, height, data } = img;
  const out = new Uint8Array(data);
  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  let top = 0;

  const pushIfBg = (idx) => {
    if (!visited[idx] && isExteriorBgCandidate(out, idx)) {
      visited[idx] = 1;
      stack[top++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x);
    pushIfBg((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    pushIfBg(y * width);
    pushIfBg(y * width + (width - 1));
  }

  while (top > 0) {
    const idx = stack[--top];
    const x = idx % width;
    const y = (idx - x) / width;

    const pi = idx * 4;
    out[pi] = 0;
    out[pi + 1] = 0;
    out[pi + 2] = 0;
    out[pi + 3] = 0;

    if (x > 0) pushIfBg(idx - 1);
    if (x + 1 < width) pushIfBg(idx + 1);
    if (y > 0) pushIfBg(idx - width);
    if (y + 1 < height) pushIfBg(idx + width);
  }

  return { width, height, data: out };
}

// ---------------------------------------------------------------------------
// 2. Strip Corner Bracket Guides from character_sheet.png
// ---------------------------------------------------------------------------
function isBracketColor(r, g, b, a) {
  if (a < 16) return false;
  // Corner brackets are cool light gray: avgRGB ~ [165..175, 180..190, 188..198]
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return r >= 130 && r <= 225 && g >= 145 && g <= 235 && b >= 155 && b <= 240 && b >= r - 4 && (mx - mn) <= 45;
}

function stripCharacterBrackets(img) {
  const { width, height, data } = img;
  const out = new Uint8Array(data);

  // First: remove all standalone bracket connected components (~25x26, area 150..360, cool gray)
  // and ignore the bottom-right corner watermark (x > 2500, y > 1350).
  const vis = new Uint8Array(width * height);
  const q = new Int32Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (vis[idx] || out[idx * 4 + 3] < 16) continue;
      let head = 0, tail = 0;
      q[tail++] = idx;
      vis[idx] = 1;
      let minX = x, maxX = x, minY = y, maxY = y;
      let rSum = 0, gSum = 0, bSum = 0;

      while (head < tail) {
        const cur = q[head++];
        const cx = cur % width;
        const cy = (cur - cx) / width;
        const pi = cur * 4;
        rSum += out[pi];
        gSum += out[pi + 1];
        bSum += out[pi + 2];
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx;
            if (nx < 0 || nx >= width) continue;
            const ni = ny * width + nx;
            if (!vis[ni] && out[ni * 4 + 3] >= 16) {
              vis[ni] = 1;
              q[tail++] = ni;
            }
          }
        }
      }

      const area = tail;
      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      const avgR = rSum / area;
      const avgG = gSum / area;
      const avgB = bSum / area;
      const isCornerBracket =
        area >= 120 && area <= 380 && w <= 34 && h <= 34 && isBracketColor(avgR, avgG, avgB, 255);
      const isWatermark = minX > 2500 && minY > 1350 && area < 1500;
      const isStrayDust = area <= 5;

      if (isCornerBracket || isWatermark || isStrayDust) {
        for (let k = 0; k < tail; k++) {
          const pi = q[k] * 4;
          out[pi] = 0;
          out[pi + 1] = 0;
          out[pi + 2] = 0;
          out[pi + 3] = 0;
        }
      }
    }
  }

  // Second: crawl_3 (Row 4, Frame 3) touches the two bottom corner brackets at
  // BL (~1089..1125, y=1150..1182) and BR (~1315..1370, y=1150..1182).
  // Clear bracket-colored pixels in those exact bracket-corner zones via local flood-fill
  // seeded from bracket-colored edge pixels so dark shoes/skin/outlines remain untouched.
  const touchingBracketZones = [
    { x0: 1085, y0: 1150, x1: 1130, y1: 1185 }, // crawl_3 bottom-left bracket
    { x0: 1315, y0: 1150, x1: 1370, y1: 1185 }, // crawl_3 bottom-right bracket
  ];

  for (const z of touchingBracketZones) {
    for (let y = z.y0; y <= z.y1; y++) {
      for (let x = z.x0; x <= z.x1; x++) {
        const pi = (y * width + x) * 4;
        const r = out[pi], g = out[pi + 1], b = out[pi + 2], a = out[pi + 3];
        if (a > 0 && isBracketColor(r, g, b, a)) {
          out[pi] = 0;
          out[pi + 1] = 0;
          out[pi + 2] = 0;
          out[pi + 3] = 0;
        }
      }
    }
    // Also clean any low-alpha antialiased fringe left around those removed brackets
    for (let y = z.y0; y <= z.y1; y++) {
      for (let x = z.x0; x <= z.x1; x++) {
        const pi = (y * width + x) * 4;
        const r = out[pi], g = out[pi + 1], b = out[pi + 2], a = out[pi + 3];
        if (a > 0 && a < 140 && b >= r - 6 && r > 110) {
          out[pi] = 0;
          out[pi + 1] = 0;
          out[pi + 2] = 0;
          out[pi + 3] = 0;
        }
      }
    }
  }

  return { width, height, data: out };
}

// ---------------------------------------------------------------------------
// 3. Crop Helpers & Tight Trimming
// ---------------------------------------------------------------------------
function extractRegionTrimmed(img, rx, ry, rw, rh, maskFn = null) {
  const { width, height, data } = img;
  const x0 = Math.max(0, rx);
  const y0 = Math.max(0, ry);
  const x1 = Math.min(width - 1, rx + rw - 1);
  const y1 = Math.min(height - 1, ry + rh - 1);

  let minX = x1 + 1, maxX = x0 - 1, minY = y1 + 1, maxY = y0 - 1;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (maskFn && !maskFn(x, y)) continue;
      const a = data[(y * width + x) * 4 + 3];
      if (a >= 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error(`Empty sprite region at (${rx},${ry},${rw},${rh})`);
  }

  const outW = maxX - minX + 1;
  const outH = maxY - minY + 1;
  const rgba = new Uint8Array(outW * outH * 4);

  for (let y = 0; y < outH; y++) {
    const sy = minY + y;
    for (let x = 0; x < outW; x++) {
      const sx = minX + x;
      if (maskFn && !maskFn(sx, sy)) continue;
      const si = (sy * width + sx) * 4;
      const di = (y * outW + x) * 4;
      if (data[si + 3] < 16) continue;
      rgba[di] = data[si];
      rgba[di + 1] = data[si + 1];
      rgba[di + 2] = data[si + 2];
      rgba[di + 3] = data[si + 3];
    }
  }

  return {
    x: minX,
    y: minY,
    w: outW,
    h: outH,
    rgba,
  };
}

// ---------------------------------------------------------------------------
// 4. Exact Sprite Definitions (Verified against both sheets)
// ---------------------------------------------------------------------------

// Character sheet: 5 horizontal rows, 25 canonical frames + 2 bonus split frames for Row 5 Frame 2
const CHARACTER_SPECS = [
  // Row 1: Idle (4 frames)
  { name: 'char_idle_0', row: 1, group: 'idle', role: 'Idle Frame 1', box: [580, 65, 200, 265] },
  { name: 'char_idle_1', row: 1, group: 'idle', role: 'Idle Frame 2', box: [850, 65, 200, 265] },
  { name: 'char_idle_2', row: 1, group: 'idle', role: 'Idle Frame 3', box: [1120, 65, 200, 265] },
  { name: 'char_idle_3', row: 1, group: 'idle', role: 'Idle Frame 4', box: [1390, 65, 200, 265] },

  // Row 2: Run (6 frames)
  { name: 'char_run_0', row: 2, group: 'run', role: 'Run Frame 1', box: [570, 355, 225, 255] },
  { name: 'char_run_1', row: 2, group: 'run', role: 'Run Frame 2', box: [840, 355, 225, 255] },
  { name: 'char_run_2', row: 2, group: 'run', role: 'Run Frame 3', box: [1110, 355, 230, 255] },
  { name: 'char_run_3', row: 2, group: 'run', role: 'Run Frame 4', box: [1390, 355, 210, 255] },
  { name: 'char_run_4', row: 2, group: 'run', role: 'Run Frame 5', box: [1660, 355, 210, 255] },
  { name: 'char_run_5', row: 2, group: 'run', role: 'Run Frame 6', box: [1930, 355, 225, 255] },

  // Row 3: Jump / Air / Land (6 frames)
  { name: 'char_jump_0_takeoff', row: 3, group: 'jump', role: 'Jump Takeoff', box: [570, 635, 225, 280] },
  { name: 'char_jump_1_rise', row: 3, group: 'jump', role: 'Jump Rise', box: [840, 635, 225, 280] },
  { name: 'char_jump_2_apex', row: 3, group: 'jump', role: 'Jump Apex', box: [1110, 635, 225, 280] },
  { name: 'char_jump_3_fall', row: 3, group: 'jump', role: 'Jump Fall', box: [1380, 635, 225, 280] },
  { name: 'char_jump_4_land', row: 3, group: 'jump', role: 'Land Squash', box: [1660, 635, 210, 280] },
  { name: 'char_jump_5_recover', row: 3, group: 'jump', role: 'Land Recover', box: [1935, 635, 195, 280] },

  // Row 4: Crouch & Crawl (4 frames)
  { name: 'char_crouch_0', row: 4, group: 'crouch', role: 'Crouch Kneel', box: [575, 955, 195, 225] },
  { name: 'char_crawl_0', row: 4, group: 'crawl', role: 'Crawl Frame 1', box: [830, 955, 210, 225] },
  { name: 'char_crawl_1', row: 4, group: 'crawl', role: 'Crawl Frame 2', box: [1080, 955, 295, 230] },
  { name: 'char_crouch_1', row: 4, group: 'crouch', role: 'Crouch Rise', box: [1405, 955, 185, 225] },

  // Row 5: Attack, Hurt & Victory (5 frames + separated punch/fireball helpers)
  { name: 'char_attack_strike', row: 5, group: 'attack', role: 'Palm Strike / Windup', box: [570, 1205, 225, 265] },
  { name: 'char_attack_fireball_punch', row: 5, group: 'attack', role: 'Fireball Punch (Full)', box: [840, 1205, 340, 265] },
  { name: 'char_attack_punch_only', row: 5, group: 'attack', role: 'Punch (No Fireball)', box: [840, 1205, 219, 265] },
  { name: 'char_fireball_blast', row: 5, group: 'vfx', role: 'Punch Fireball FX', box: [1058, 1275, 120, 100] },
  { name: 'char_hurt_0', row: 5, group: 'hurt', role: 'Hurt Recoil', box: [1215, 1205, 200, 265] },
  { name: 'char_hurt_1_knockback', row: 5, group: 'hurt', role: 'Knockback / Defeat', box: [1460, 1205, 230, 265] },
  { name: 'char_victory', row: 5, group: 'victory', role: 'Victory Cheer', box: [1720, 1200, 210, 270] },
];

// Tileset sheet: 4 horizontal rows, 65 sprites matching the exact left-to-right inventory
const TILESET_SPECS = [
  // --- ROW 1: Terrain, Platforms, Pipes & Hazards ---
  // Grass & Dirt Blocks (5)
  { name: 'terrain_grass_main', row: 1, group: 'terrain', role: 'Main grass/dirt block', box: [125, 168, 280, 165] },
  { name: 'terrain_grass_left_edge', row: 1, group: 'terrain', role: 'Top-left edge grass/dirt', box: [420, 188, 135, 145] },
  { name: 'terrain_grass_right_edge', row: 1, group: 'terrain', role: 'Top-right edge grass/dirt', box: [125, 358, 135, 155] },
  { name: 'terrain_grass_bottom_edge', row: 1, group: 'terrain', role: 'Bottom grass/dirt block', box: [276, 358, 128, 155] },
  { name: 'terrain_grass_vertical_strip', row: 1, group: 'terrain', role: 'Vertical grass/dirt strip', box: [420, 358, 135, 155] },
  // Slopes (4)
  { name: 'terrain_slope_up_right', row: 1, group: 'slopes', role: 'Slope up-right (/)', box: [600, 188, 210, 145] },
  { name: 'terrain_slope_down_right', row: 1, group: 'slopes', role: 'Slope down-right (\\)', box: [824, 188, 210, 145] },
  { name: 'terrain_slope_ceil_left', row: 1, group: 'slopes', role: 'Ceiling slope left (\\)', box: [600, 358, 210, 155] },
  { name: 'terrain_slope_ceil_right', row: 1, group: 'slopes', role: 'Ceiling slope right (/)', box: [824, 358, 210, 155] },
  // Platforms & Ledges (5)
  { name: 'platform_floating_island', row: 1, group: 'platforms', role: 'Floating grass island', box: [1100, 188, 224, 105] },
  { name: 'platform_wooden_grate', row: 1, group: 'platforms', role: 'Wooden grate / bridge', box: [1370, 188, 285, 82] },
  { name: 'platform_wooden_bench', row: 1, group: 'platforms', role: 'Wooden bench semi-solid', box: [1082, 410, 260, 103] },
  { name: 'platform_brick_small', row: 1, group: 'platforms', role: 'Small brick piece', box: [1365, 410, 130, 103] },
  { name: 'platform_brick_column', row: 1, group: 'platforms', role: 'Tall brick column', box: [1503, 340, 152, 172] },
  // Pipes (4)
  { name: 'pipe_vertical_tall', row: 1, group: 'pipes', role: 'Green tall vertical pipe', box: [1756, 260, 148, 252] },
  { name: 'pipe_vertical_ceiling', row: 1, group: 'pipes', role: 'Green ceiling pipe', box: [1900, 155, 145, 175] },
  { name: 'pipe_vertical_short', row: 1, group: 'pipes', role: 'Green short vertical pipe', box: [1900, 344, 145, 168] },
  { name: 'pipe_horizontal', row: 1, group: 'pipes', role: 'Green horizontal pipe', box: [2049, 344, 138, 168] },
  // Hazards (4)
  { name: 'hazard_spikes_cluster', row: 1, group: 'hazards', role: 'Metal spikes cluster (4)', box: [2268, 228, 168, 105] },
  { name: 'hazard_spikes_tall', row: 1, group: 'hazards', role: 'Taller spikes pair (2)', box: [2440, 200, 153, 133] },
  { name: 'hazard_lava_block', row: 1, group: 'hazards', role: 'Bubbling lava block', box: [2268, 370, 168, 142] },
  { name: 'hazard_caution_block', row: 1, group: 'hazards', role: 'Caution hazard block', box: [2440, 358, 155, 155] },

  // --- ROW 2: Blocks, Coins, Power-Ups & Goals ---
  // ? Blocks (4)
  { name: 'block_question_0', row: 2, group: 'blocks', role: '? Block bright frame 1', box: [125, 702, 140, 140] },
  { name: 'block_question_1', row: 2, group: 'blocks', role: '? Block bright frame 2', box: [261, 702, 140, 140] },
  { name: 'block_question_dark', row: 2, group: 'blocks', role: '? Block darker brown', box: [398, 702, 140, 140] },
  { name: 'block_empty', row: 2, group: 'blocks', role: 'Empty / depleted block', box: [534, 702, 140, 140] },
  // Brick & Debris (2)
  { name: 'block_brick', row: 2, group: 'blocks', role: 'Breakable brick block', box: [737, 702, 140, 140] },
  { name: 'vfx_brick_debris', row: 2, group: 'blocks', role: 'Shattered debris burst', box: [880, 698, 145, 145] },
  // Coins (4)
  { name: 'coin_spin_0', row: 2, group: 'coins', role: 'Gold coin spin 1', box: [1094, 713, 97, 119] },
  { name: 'coin_spin_1', row: 2, group: 'coins', role: 'Gold coin spin 2', box: [1198, 713, 82, 119] },
  { name: 'coin_spin_2', row: 2, group: 'coins', role: 'Gold coin spin 3', box: [1288, 713, 82, 119] },
  { name: 'coin_spin_3', row: 2, group: 'coins', role: 'Gold coin spin 4', box: [1376, 713, 98, 119] },
  // Power-Ups (3)
  { name: 'powerup_dumbbell', row: 2, group: 'powerups', role: 'Dumbbell (Fireball Punch)', box: [1508, 714, 118, 118] },
  { name: 'powerup_heart', row: 2, group: 'powerups', role: 'Red Heart (+1 HP)', box: [1626, 723, 113, 105] },
  { name: 'powerup_star', row: 2, group: 'powerups', role: 'Yellow Star (Invincibility)', box: [1740, 712, 119, 120] },
  // Checkpoints & Goal (4)
  { name: 'checkpoint_flag_0', row: 2, group: 'goals', role: 'Checkpoint flag 1', box: [1937, 654, 124, 188] },
  { name: 'checkpoint_flag_1', row: 2, group: 'goals', role: 'Checkpoint flag 2', box: [2063, 654, 139, 188] },
  { name: 'goal_flag', row: 2, group: 'goals', role: 'Goal pole flag', box: [2269, 654, 124, 188] },
  { name: 'goal_finish_arch', row: 2, group: 'goals', role: 'FINISH archway banner', box: [2396, 659, 204, 183] },

  // --- ROW 3: Enemies & Mini-Boss ---
  // Mini-Robot (4)
  { name: 'enemy_robot_walk_0', row: 3, group: 'enemy_robot', role: 'Mini-Robot walk 1', box: [125, 1020, 150, 155] },
  { name: 'enemy_robot_walk_1', row: 3, group: 'enemy_robot', role: 'Mini-Robot walk 2', box: [286, 1020, 140, 155] },
  { name: 'enemy_robot_walk_2', row: 3, group: 'enemy_robot', role: 'Mini-Robot walk 3', box: [435, 1020, 158, 155] },
  { name: 'enemy_robot_squashed', row: 3, group: 'enemy_robot', role: 'Mini-Robot squashed', box: [600, 1085, 175, 90] },
  // Bee (4)
  { name: 'enemy_bee_fly_0', row: 3, group: 'enemy_bee', role: 'Bee fly 1', box: [923, 1025, 155, 138] },
  { name: 'enemy_bee_fly_1', row: 3, group: 'enemy_bee', role: 'Bee fly 2', box: [1095, 1020, 156, 140] },
  { name: 'enemy_bee_fly_2', row: 3, group: 'enemy_bee', role: 'Bee fly 3', box: [1262, 1030, 163, 130] },
  { name: 'enemy_bee_sleep', row: 3, group: 'enemy_bee', role: 'Bee sleeping / KO (Z)', box: [1430, 1045, 202, 130] },
  // Hedgehog (2)
  { name: 'enemy_hedgehog_walk', row: 3, group: 'enemy_hedgehog', role: 'Hedgehog walk', box: [1773, 1030, 185, 145] },
  { name: 'enemy_hedgehog_ball', row: 3, group: 'enemy_hedgehog', role: 'Hedgehog spike-ball', box: [1985, 1020, 160, 156] },
  // Mecha-Bulldog Mini-Boss (1)
  { name: 'boss_mecha_bulldog', row: 3, group: 'boss', role: 'Mecha-Bulldog mini-boss', box: [2305, 967, 266, 209] },

  // --- ROW 4: Props, VFX & HUD ---
  // Scenery (6)
  { name: 'prop_bush', row: 4, group: 'scenery', role: 'Green bush', box: [124, 1367, 160, 103] },
  { name: 'prop_flower', row: 4, group: 'scenery', role: 'Flower', box: [305, 1367, 84, 103] },
  { name: 'prop_mushrooms_small', row: 4, group: 'scenery', role: 'Small brown mushrooms', box: [426, 1384, 117, 86] },
  { name: 'prop_mushroom_red', row: 4, group: 'scenery', role: 'Red-capped mushroom', box: [561, 1367, 103, 103] },
  { name: 'prop_cloud_large', row: 4, group: 'scenery', role: 'Cloud (large)', box: [718, 1356, 252, 114] },
  { name: 'prop_cloud_small', row: 4, group: 'scenery', role: 'Cloud (small)', box: [969, 1341, 170, 82] },
  // VFX (5)
  { name: 'vfx_dust_puff', row: 4, group: 'vfx', role: 'Dust puff', box: [1210, 1345, 135, 118] },
  { name: 'vfx_impact_burst', row: 4, group: 'vfx', role: 'Impact burst', box: [1367, 1342, 125, 118] },
  { name: 'vfx_coin_sparkle', row: 4, group: 'vfx', role: 'Coin sparkle VFX', box: [1504, 1328, 124, 134] },
  { name: 'vfx_fireball_streak', row: 4, group: 'vfx', role: 'Fireball streak VFX', box: [1622, 1360, 136, 86] },
  { name: 'vfx_flame_explosion', row: 4, group: 'vfx', role: 'Flame / explosion VFX', box: [1778, 1326, 125, 138] },
  // HUD (4)
  { name: 'hud_heart_full_0', row: 4, group: 'hud', role: 'HUD Heart full 1', box: [1992, 1333, 64, 60] },
  { name: 'hud_heart_full_1', row: 4, group: 'hud', role: 'HUD Heart full 2', box: [2055, 1333, 62, 60] },
  { name: 'hud_heart_half', row: 4, group: 'hud', role: 'HUD Heart half', box: [2116, 1333, 64, 60] },
  { name: 'hud_coin', row: 4, group: 'hud', role: 'HUD Coin icon', box: [1992, 1396, 64, 68] },
];

// Compute suggested gameplay hitbox (relative to sprite w/h) for preview & game engine
function computeDefaultHitbox(spec, w, h) {
  if (spec.sheet === 'character') {
    if (spec.group === 'crawl') {
      return { x: Math.round(w * 0.14), y: Math.round(h * 0.22), w: Math.round(w * 0.72), h: Math.round(h * 0.76) };
    }
    if (spec.group === 'crouch') {
      return { x: Math.round(w * 0.18), y: Math.round(h * 0.12), w: Math.round(w * 0.64), h: Math.round(h * 0.86) };
    }
    if (spec.name === 'char_attack_fireball_punch') {
      return { x: Math.round(w * 0.08), y: Math.round(h * 0.08), w: Math.round(w * 0.44), h: Math.round(h * 0.90) };
    }
    return { x: Math.round(w * 0.20), y: Math.round(h * 0.08), w: Math.round(w * 0.60), h: Math.round(h * 0.90) };
  }
  if (spec.group === 'hazards' && spec.name.includes('spikes')) {
    return { x: Math.round(w * 0.08), y: Math.round(h * 0.25), w: Math.round(w * 0.84), h: Math.round(h * 0.75) };
  }
  if (spec.group === 'enemy_robot' || spec.group === 'enemy_bee' || spec.group === 'enemy_hedgehog' || spec.group === 'boss') {
    return { x: Math.round(w * 0.12), y: Math.round(h * 0.12), w: Math.round(w * 0.76), h: Math.round(h * 0.84) };
  }
  if (spec.group === 'platforms' && spec.name === 'platform_wooden_bench') {
    return { x: 0, y: 0, w, h: Math.round(h * 0.38) };
  }
  return { x: 0, y: 0, w, h };
}

// ---------------------------------------------------------------------------
// 5. Crisp 5x7 Pixel Bitmap Font (Zero External Dependencies)
// ---------------------------------------------------------------------------
const FONT_5X7 = {
  ' ': [0x00,0x00,0x00,0x00,0x00,0x00,0x00],
  '!': [0x04,0x04,0x04,0x04,0x04,0x00,0x04],
  '"': [0x0A,0x0A,0x00,0x00,0x00,0x00,0x00],
  '#': [0x0A,0x1F,0x0A,0x0A,0x1F,0x0A,0x00],
  '&': [0x0C,0x12,0x14,0x08,0x15,0x12,0x0D],
  '(': [0x02,0x04,0x08,0x08,0x08,0x04,0x02],
  ')': [0x08,0x04,0x02,0x02,0x02,0x04,0x08],
  '+': [0x00,0x04,0x04,0x1F,0x04,0x04,0x00],
  ',': [0x00,0x00,0x00,0x00,0x00,0x04,0x08],
  '-': [0x00,0x00,0x00,0x1F,0x00,0x00,0x00],
  '.': [0x00,0x00,0x00,0x00,0x00,0x04,0x00],
  '/': [0x01,0x02,0x02,0x04,0x08,0x08,0x10],
  '\\':[0x10,0x08,0x08,0x04,0x02,0x02,0x01],
  ':': [0x00,0x04,0x00,0x00,0x00,0x04,0x00],
  '=': [0x00,0x00,0x1F,0x00,0x1F,0x00,0x00],
  '?': [0x0E,0x11,0x01,0x02,0x04,0x00,0x04],
  '|': [0x04,0x04,0x04,0x04,0x04,0x04,0x04],
  '_': [0x00,0x00,0x00,0x00,0x00,0x00,0x1F],
  '[': [0x0E,0x08,0x08,0x08,0x08,0x08,0x0E],
  ']': [0x0E,0x02,0x02,0x02,0x02,0x02,0x0E],
  '0': [0x0E,0x11,0x13,0x15,0x19,0x11,0x0E],
  '1': [0x04,0x0C,0x04,0x04,0x04,0x04,0x0E],
  '2': [0x0E,0x11,0x01,0x06,0x08,0x10,0x1F],
  '3': [0x1F,0x02,0x04,0x02,0x01,0x11,0x0E],
  '4': [0x02,0x06,0x0A,0x12,0x1F,0x02,0x02],
  '5': [0x1F,0x10,0x1E,0x01,0x01,0x11,0x0E],
  '6': [0x06,0x08,0x10,0x1E,0x11,0x11,0x0E],
  '7': [0x1F,0x01,0x02,0x04,0x08,0x08,0x08],
  '8': [0x0E,0x11,0x11,0x0E,0x11,0x11,0x0E],
  '9': [0x0E,0x11,0x11,0x0F,0x01,0x02,0x0C],
  'A': [0x0E,0x11,0x11,0x1F,0x11,0x11,0x11],
  'B': [0x1E,0x11,0x11,0x1E,0x11,0x11,0x1E],
  'C': [0x0E,0x11,0x10,0x10,0x10,0x11,0x0E],
  'D': [0x1C,0x12,0x11,0x11,0x11,0x12,0x1C],
  'E': [0x1F,0x10,0x10,0x1E,0x10,0x10,0x1F],
  'F': [0x1F,0x10,0x10,0x1E,0x10,0x10,0x10],
  'G': [0x0E,0x11,0x10,0x17,0x11,0x11,0x0F],
  'H': [0x11,0x11,0x11,0x1F,0x11,0x11,0x11],
  'I': [0x0E,0x04,0x04,0x04,0x04,0x04,0x0E],
  'J': [0x07,0x02,0x02,0x02,0x02,0x12,0x0C],
  'K': [0x11,0x12,0x14,0x18,0x14,0x12,0x11],
  'L': [0x10,0x10,0x10,0x10,0x10,0x10,0x1F],
  'M': [0x11,0x1B,0x15,0x15,0x11,0x11,0x11],
  'N': [0x11,0x19,0x15,0x13,0x11,0x11,0x11],
  'O': [0x0E,0x11,0x11,0x11,0x11,0x11,0x0E],
  'P': [0x1E,0x11,0x11,0x1E,0x10,0x10,0x10],
  'Q': [0x0E,0x11,0x11,0x11,0x15,0x12,0x0D],
  'R': [0x1E,0x11,0x11,0x1E,0x14,0x12,0x11],
  'S': [0x0F,0x10,0x10,0x0E,0x01,0x01,0x1E],
  'T': [0x1F,0x04,0x04,0x04,0x04,0x04,0x04],
  'U': [0x11,0x11,0x11,0x11,0x11,0x11,0x0E],
  'V': [0x11,0x11,0x11,0x11,0x11,0x0A,0x04],
  'W': [0x11,0x11,0x11,0x15,0x15,0x1B,0x11],
  'X': [0x11,0x11,0x0A,0x04,0x0A,0x11,0x11],
  'Y': [0x11,0x11,0x0A,0x04,0x04,0x04,0x04],
  'Z': [0x1F,0x01,0x02,0x04,0x08,0x10,0x1F],
  'a': [0x00,0x00,0x0E,0x01,0x0F,0x11,0x0F],
  'b': [0x10,0x10,0x16,0x19,0x11,0x11,0x1E],
  'c': [0x00,0x00,0x0E,0x10,0x10,0x11,0x0E],
  'd': [0x01,0x01,0x0D,0x13,0x11,0x11,0x0F],
  'e': [0x00,0x00,0x0E,0x11,0x1F,0x10,0x0E],
  'f': [0x06,0x09,0x08,0x1C,0x08,0x08,0x08],
  'g': [0x00,0x00,0x0F,0x11,0x0F,0x01,0x0E],
  'h': [0x10,0x10,0x16,0x19,0x11,0x11,0x11],
  'i': [0x04,0x00,0x0C,0x04,0x04,0x04,0x0E],
  'j': [0x02,0x00,0x06,0x02,0x02,0x12,0x0C],
  'k': [0x10,0x10,0x12,0x14,0x18,0x14,0x12],
  'l': [0x0C,0x04,0x04,0x04,0x04,0x04,0x0E],
  'm': [0x00,0x00,0x1A,0x15,0x15,0x11,0x11],
  'n': [0x00,0x00,0x16,0x19,0x11,0x11,0x11],
  'o': [0x00,0x00,0x0E,0x11,0x11,0x11,0x0E],
  'p': [0x00,0x00,0x1E,0x11,0x1E,0x10,0x10],
  'q': [0x00,0x00,0x0D,0x13,0x0F,0x01,0x01],
  'r': [0x00,0x00,0x16,0x19,0x10,0x10,0x10],
  's': [0x00,0x00,0x0E,0x10,0x0E,0x01,0x1E],
  't': [0x08,0x08,0x1C,0x08,0x08,0x09,0x06],
  'u': [0x00,0x00,0x11,0x11,0x11,0x13,0x0D],
  'v': [0x00,0x00,0x11,0x11,0x11,0x0A,0x04],
  'w': [0x00,0x00,0x11,0x11,0x15,0x15,0x0A],
  'x': [0x00,0x00,0x11,0x0A,0x04,0x0A,0x11],
  'y': [0x00,0x00,0x11,0x11,0x0F,0x01,0x0E],
  'z': [0x00,0x00,0x1F,0x02,0x04,0x08,0x1F],
};

class PixelCanvas {
  constructor(width, height, bg = [20, 24, 34, 255]) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = bg[0];
      this.data[i + 1] = bg[1];
      this.data[i + 2] = bg[2];
      this.data[i + 3] = bg[3];
    }
  }

  setPixel(x, y, r, g, b, a = 255) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    if (a === 255) {
      this.data[i] = r;
      this.data[i + 1] = g;
      this.data[i + 2] = b;
      this.data[i + 3] = 255;
    } else if (a > 0) {
      const alpha = a / 255;
      const inv = 1 - alpha;
      this.data[i] = Math.round(r * alpha + this.data[i] * inv);
      this.data[i + 1] = Math.round(g * alpha + this.data[i + 1] * inv);
      this.data[i + 2] = Math.round(b * alpha + this.data[i + 2] * inv);
      this.data[i + 3] = 255;
    }
  }

  fillRect(x, y, w, h, color) {
    const [r, g, b, a = 255] = color;
    for (let py = y; py < y + h; py++) {
      for (let px = x; px < x + w; px++) {
        this.setPixel(px, py, r, g, b, a);
      }
    }
  }

  fillCheckerboard(x, y, w, h, cell = 10, c1 = [54, 62, 78, 255], c2 = [42, 48, 62, 255]) {
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const even = (((px / cell) | 0) + ((py / cell) | 0)) % 2 === 0;
        const col = even ? c1 : c2;
        this.setPixel(x + px, y + py, col[0], col[1], col[2], 255);
      }
    }
  }

  strokeRect(x, y, w, h, color, thickness = 1, dashed = false) {
    const [r, g, b, a = 255] = color;
    for (let t = 0; t < thickness; t++) {
      for (let px = x + t; px < x + w - t; px++) {
        if (!dashed || ((px >> 2) & 1) === 0) {
          this.setPixel(px, y + t, r, g, b, a);
          this.setPixel(px, y + h - 1 - t, r, g, b, a);
        }
      }
      for (let py = y + t; py < y + h - t; py++) {
        if (!dashed || ((py >> 2) & 1) === 0) {
          this.setPixel(x + t, py, r, g, b, a);
          this.setPixel(x + w - 1 - t, py, r, g, b, a);
        }
      }
    }
  }

  blitNearest(srcRgba, sw, sh, dx, dy, dw, dh) {
    for (let y = 0; y < dh; y++) {
      const sy = Math.min(sh - 1, Math.floor((y * sh) / dh));
      for (let x = 0; x < dw; x++) {
        const sx = Math.min(sw - 1, Math.floor((x * sw) / dw));
        const si = (sy * sw + sx) * 4;
        const a = srcRgba[si + 3];
        if (a > 0) {
          this.setPixel(dx + x, dy + y, srcRgba[si], srcRgba[si + 1], srcRgba[si + 2], a);
        }
      }
    }
  }

  drawText(text, x, y, color = [240, 244, 255, 255], scale = 2) {
    let cx = x;
    for (const ch of text) {
      const glyph = FONT_5X7[ch] || FONT_5X7[ch.toUpperCase()] || FONT_5X7['?'];
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row];
        for (let col = 0; col < 5; col++) {
          if (bits & (1 << (4 - col))) {
            this.fillRect(cx + col * scale, y + row * scale, scale, scale, color);
          }
        }
      }
      cx += 6 * scale;
    }
  }
}

// ---------------------------------------------------------------------------
// 6. Execute Extraction + Contact Sheet Generation
// ---------------------------------------------------------------------------
console.log('Loading sprite sheets...');
const rawChar = readPng(CHAR_SHEET_PATH);
const rawTile = readPng(TILE_SHEET_PATH);

console.log('Running outer-border flood-fill background cleanup & bracket removal...');
const cleanChar = stripCharacterBrackets(floodFillExteriorBg(rawChar));
const cleanTile = floodFillExteriorBg(rawTile);

const extracted = [];

function processSpecs(specs, sheetName, img, outDir, relDir) {
  for (const spec of specs) {
    const [bx, by, bw, bh] = spec.box;
    const crop = extractRegionTrimmed(img, bx, by, bw, bh);
    const filePath = path.join(outDir, `${spec.name}.png`);
    writePng(filePath, crop.w, crop.h, crop.rgba);

    const entry = {
      name: spec.name,
      sheet: sheetName,
      row: spec.row,
      group: spec.group,
      role: spec.role,
      file: `${relDir}/${spec.name}.png`,
      source: { x: crop.x, y: crop.y, w: crop.w, h: crop.h },
      w: crop.w,
      h: crop.h,
      anchor: { x: Math.round(crop.w / 2), y: crop.h }, // bottom-center default
      hitbox: computeDefaultHitbox({ ...spec, sheet: sheetName }, crop.w, crop.h),
      _rgba: crop.rgba,
    };
    extracted.push(entry);
  }
}

processSpecs(CHARACTER_SPECS, 'character', cleanChar, OUT_CHAR_DIR, 'assets/sprites/character');
processSpecs(TILESET_SPECS, 'tileset', cleanTile, OUT_TILE_DIR, 'assets/sprites/tileset');

console.log(`Extracted ${extracted.length} sprites (${CHARACTER_SPECS.length} character + ${TILESET_SPECS.length} tileset).`);

// Build structured atlas.json
const atlas = {
  generatedAt: new Date().toISOString(),
  sheets: {
    character: { path: 'assets/character_sheet.png', width: rawChar.width, height: rawChar.height },
    tileset: { path: 'assets/tileset_sheet.png', width: rawTile.width, height: rawTile.height },
  },
  animations: {
    player_idle: ['char_idle_0', 'char_idle_1', 'char_idle_2', 'char_idle_3'],
    player_run: ['char_run_0', 'char_run_1', 'char_run_2', 'char_run_3', 'char_run_4', 'char_run_5'],
    player_jump: [
      'char_jump_0_takeoff',
      'char_jump_1_rise',
      'char_jump_2_apex',
      'char_jump_3_fall',
      'char_jump_4_land',
      'char_jump_5_recover',
    ],
    player_crouch: ['char_crouch_0', 'char_crouch_1'],
    player_crawl: ['char_crawl_0', 'char_crawl_1'],
    player_attack: ['char_attack_strike', 'char_attack_fireball_punch'],
    player_hurt: ['char_hurt_0', 'char_hurt_1_knockback'],
    player_victory: ['char_victory'],
    block_question: ['block_question_0', 'block_question_1'],
    coin_spin: ['coin_spin_0', 'coin_spin_1', 'coin_spin_2', 'coin_spin_3'],
    enemy_robot_walk: ['enemy_robot_walk_0', 'enemy_robot_walk_1', 'enemy_robot_walk_2'],
    enemy_bee_fly: ['enemy_bee_fly_0', 'enemy_bee_fly_1', 'enemy_bee_fly_2'],
  },
  sprites: Object.fromEntries(
    extracted.map(({ _rgba, ...meta }) => [meta.name, meta])
  ),
};

fs.writeFileSync(path.join(OUT_SPRITES_DIR, 'atlas.json'), JSON.stringify(atlas, null, 2));
console.log('Wrote assets/sprites/atlas.json');

// ---------------------------------------------------------------------------
// 7. Render Debug Contact Sheet (./debug_sprites_preview.png)
// ---------------------------------------------------------------------------
const SECTIONS = [
  { title: 'CHARACTER SHEET - ROW 1-5 (IDLE, RUN, JUMP, CROUCH/CRAWL, ATTACK/HURT/VICTORY)', filter: (s) => s.sheet === 'character' },
  { title: 'TILESET ROW 1 - TERRAIN, SLOPES, PLATFORMS, PIPES & HAZARDS', filter: (s) => s.sheet === 'tileset' && s.row === 1 },
  { title: 'TILESET ROW 2 - ? BLOCKS, BRICK, COINS, POWER-UPS, CHECKPOINTS & GOAL', filter: (s) => s.sheet === 'tileset' && s.row === 2 },
  { title: 'TILESET ROW 3 - ENEMIES (ROBOT, BEE, HEDGEHOG) & MECHA-BULLDOG MINI-BOSS', filter: (s) => s.sheet === 'tileset' && s.row === 3 },
  { title: 'TILESET ROW 4 - SCENERY PROPS, VFX & HUD ICONS', filter: (s) => s.sheet === 'tileset' && s.row === 4 },
];

const COLS = 6;
const MARGIN = 28;
const CARD_W = 350;
const CARD_H = 230;
const CARD_GAP = 14;
const HEADER_H = 88;
const SECTION_HEADER_H = 44;

const CANVAS_W = MARGIN * 2 + COLS * CARD_W + (COLS - 1) * CARD_GAP;
let totalHeight = MARGIN + HEADER_H;
const sectionBlocks = SECTIONS.map((sec) => {
  const items = extracted.filter(sec.filter);
  const rows = Math.ceil(items.length / COLS);
  const blockH = SECTION_HEADER_H + rows * (CARD_H + CARD_GAP) + 18;
  const startY = totalHeight;
  totalHeight += blockH;
  return { ...sec, items, rows, startY };
});
totalHeight += MARGIN;

console.log(`Rendering debug contact sheet (${CANVAS_W}x${totalHeight})...`);
const canvas = new PixelCanvas(CANVAS_W, totalHeight, [16, 20, 30, 255]);

// Top banner
canvas.fillRect(0, 0, CANVAS_W, HEADER_H, [24, 30, 46, 255]);
canvas.fillRect(0, HEADER_H - 3, CANVAS_W, 3, [64, 196, 255, 255]);
canvas.drawText('SPRITE EXTRACTION & VERIFICATION CONTACT SHEET', MARGIN, 18, [255, 255, 255, 255], 3);
canvas.drawText(
  `TOTAL: ${extracted.length} SPRITES (${CHARACTER_SPECS.length} CHARACTER + ${TILESET_SPECS.length} TILESET) | CYAN = TIGHT BOUNDS | MAGENTA = GAMEPLAY HITBOX`,
  MARGIN,
  52,
  [148, 210, 255, 255],
  2
);

for (const sec of sectionBlocks) {
  // Section header bar
  canvas.fillRect(MARGIN, sec.startY, CANVAS_W - MARGIN * 2, 32, [34, 44, 66, 255]);
  canvas.fillRect(MARGIN, sec.startY, 6, 32, [250, 204, 21, 255]);
  canvas.drawText(`${sec.title} (${sec.items.length})`, MARGIN + 16, sec.startY + 9, [250, 224, 120, 255], 2);

  sec.items.forEach((sp, idx) => {
    const col = idx % COLS;
    const row = Math.floor(idx / COLS);
    const cx = MARGIN + col * (CARD_W + CARD_GAP);
    const cy = sec.startY + SECTION_HEADER_H + row * (CARD_H + CARD_GAP);

    // Card background
    canvas.fillRect(cx, cy, CARD_W, CARD_H, [26, 32, 46, 255]);
    canvas.strokeRect(cx, cy, CARD_W, CARD_H, [56, 68, 92, 255], 1);

    // Checkerboard preview well (left side or top area)
    const wellX = cx + 10;
    const wellY = cy + 10;
    const wellW = CARD_W - 20;
    const wellH = 148;
    canvas.fillCheckerboard(wellX, wellY, wellW, wellH, 10);

    // Scale sprite to fit well with padding (preserve integer/nearest crispness)
    const pad = 12;
    const maxW = wellW - pad * 2;
    const maxH = wellH - pad * 2;
    const scale = Math.min(1.0, maxW / sp.w, maxH / sp.h);
    const drawW = Math.max(1, Math.round(sp.w * scale));
    const drawH = Math.max(1, Math.round(sp.h * scale));
    const drawX = wellX + Math.floor((wellW - drawW) / 2);
    const drawY = wellY + Math.floor((wellH - drawH) / 2);

    canvas.blitNearest(sp._rgba, sp.w, sp.h, drawX, drawY, drawW, drawH);

    // Cyan tight bounding box
    canvas.strokeRect(drawX - 1, drawY - 1, drawW + 2, drawH + 2, [0, 235, 255, 255], 1);

    // Magenta hitbox overlay (if tighter than full bounds)
    if (
      sp.hitbox.x !== 0 ||
      sp.hitbox.y !== 0 ||
      sp.hitbox.w !== sp.w ||
      sp.hitbox.h !== sp.h
    ) {
      const hx = drawX + Math.round(sp.hitbox.x * scale);
      const hy = drawY + Math.round(sp.hitbox.y * scale);
      const hw = Math.max(2, Math.round(sp.hitbox.w * scale));
      const hh = Math.max(2, Math.round(sp.hitbox.h * scale));
      canvas.strokeRect(hx, hy, hw, hh, [255, 72, 180, 255], 1, true);
    }

    // Labels below preview well
    const labelY = wellY + wellH + 8;
    canvas.drawText(sp.name, cx + 10, labelY, [255, 255, 255, 255], 2);
    canvas.drawText(sp.role, cx + 10, labelY + 20, [160, 195, 235, 255], 2);
    canvas.drawText(`${sp.w}x${sp.h}  src:(${sp.source.x},${sp.source.y})`, cx + 10, labelY + 40, [120, 145, 175, 255], 2);
  });
}

writePng(DEBUG_PREVIEW_PATH, canvas.width, canvas.height, canvas.data);
console.log(`Wrote ${DEBUG_PREVIEW_PATH}`);
