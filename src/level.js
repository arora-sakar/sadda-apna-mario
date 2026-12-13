/**
 * 5-Zone Hand-Crafted Level Builder
 * Utilizes all extracted terrain, slopes, platforms, pipes, blocks, coins,
 * power-ups, hazards, checkpoints, enemies, Mecha-Bulldog mini-boss, and FINISH goal.
 */

export const WORLD_WIDTH = 6900;
export const WORLD_HEIGHT = 620;
export const GROUND_Y = 510;
export const TILE = 48;

export function createLevelData() {
  // Solid rectangular ground/wall colliders
  // type: 'grass' | 'brick_col' | 'brick_small' | 'pipe_tall' | 'pipe_short' | 'pipe_ceil' | 'pipe_horiz' | 'dirt'
  const solids = [
    // Zone 1: Sunny Meadow
    { x: 0, y: GROUND_Y, w: 1860, h: 160, style: 'grass', edgeLeft: false, edgeRight: true },
    // Zone 1 raised plateau between slopes (x=680..776 up, 776..968 flat, 968..1064 down)
    { x: 776, y: GROUND_Y - 64, w: 192, h: 64, style: 'grass', edgeLeft: false, edgeRight: false },

    // Zone 2: Crawl Tunnel ceiling & Pipe Valley
    // Low brick overhang (bottom at y=456 -> 54px clearance above GROUND_Y=510; standing=74px blocked, crawling=38px fits!)
    { x: 1860, y: GROUND_Y, w: 420, h: 160, style: 'grass', edgeLeft: false, edgeRight: true },
    { x: 1920, y: 408, w: 48, h: 48, style: 'brick_small' },
    { x: 1968, y: 408, w: 48, h: 48, style: 'brick_small' },
    { x: 2016, y: 408, w: 48, h: 48, style: 'brick_small' },
    { x: 2064, y: 408, w: 48, h: 48, style: 'brick_small' },
    { x: 2112, y: 408, w: 48, h: 48, style: 'brick_small' },
    // Tall brick column entrance marker to crawl tunnel
    { x: 1866, y: 388, w: 54, h: 68, style: 'brick_col' },

    // Pipes in Zone 2
    { x: 1480, y: GROUND_Y - 68, w: 60, h: 68, style: 'pipe_short' },
    { x: 1680, y: GROUND_Y - 106, w: 60, h: 106, style: 'pipe_tall' },
    { x: 2335, y: 150, w: 60, h: 72, style: 'pipe_ceil' },

    // Ground after Zone 2 lava bridge
    { x: 2440, y: GROUND_Y, w: 680, h: 160, style: 'grass', edgeLeft: true, edgeRight: true },
    // Decorative horizontal pipe emerging from a small brick wall
    { x: 2515, y: GROUND_Y - 68, w: 54, h: 68, style: 'pipe_horiz' },
    { x: 2462, y: GROUND_Y - 70, w: 56, h: 70, style: 'brick_col' },

    // Zone 3: Post-lava solid run
    { x: 3780, y: GROUND_Y, w: 1060, h: 160, style: 'grass', edgeLeft: true, edgeRight: true },

    // Zone 4: Raised plateau between slopes (x=4320..4416 up, 4416..4660 flat, 4660..4756 down)
    { x: 4416, y: GROUND_Y - 64, w: 244, h: 64, style: 'grass', edgeLeft: false, edgeRight: false },

    // Zone 4-5: Checkpoint 2 & Boss Arena through FINISH
    { x: 5080, y: GROUND_Y, w: 1820, h: 160, style: 'grass', edgeLeft: true, edgeRight: false },
    // Arena entrance pillar & pipe accent
    { x: 5475, y: GROUND_Y - 68, w: 60, h: 68, style: 'pipe_short' },
  ];

  // Diagonal slopes (smooth walking up/down!)
  // dir: 'up_right' (/) or 'down_right' (\)
  const slopes = [
    // Zone 1 hill
    { x: 680, y: GROUND_Y - 64, w: 96, h: 64, dir: 'up_right', sprite: 'terrain_slope_up_right' },
    { x: 968, y: GROUND_Y - 64, w: 96, h: 64, dir: 'down_right', sprite: 'terrain_slope_down_right' },
    // Zone 4 slope sprint
    { x: 4320, y: GROUND_Y - 64, w: 96, h: 64, dir: 'up_right', sprite: 'terrain_slope_up_right' },
    { x: 4660, y: GROUND_Y - 64, w: 96, h: 64, dir: 'down_right', sprite: 'terrain_slope_down_right' },
  ];

  // One-way semi-solid platforms (jump up through from below, land cleanly on top)
  const platforms = [
    // Zone 1
    { x: 1090, y: 365, w: 96, h: 40, sprite: 'platform_floating_island' },
    // Zone 2
    { x: 2010, y: 312, w: 110, h: 38, sprite: 'platform_wooden_bench' },
    { x: 2295, y: 472, w: 124, h: 28, sprite: 'platform_wooden_grate' },
    // Zone 3 lava crossing
    { x: 3155, y: 466, w: 124, h: 28, sprite: 'platform_wooden_grate' },
    { x: 3530, y: 422, w: 96, h: 40, sprite: 'platform_floating_island' },
    { x: 3655, y: 466, w: 110, h: 38, sprite: 'platform_wooden_bench' },
    // Zone 3 spike-skip bench
    { x: 3930, y: 392, w: 110, h: 38, sprite: 'platform_wooden_bench' },
    // Zone 4 sky islands
    { x: 4865, y: 452, w: 96, h: 40, sprite: 'platform_floating_island' },
    { x: 4990, y: 392, w: 96, h: 40, sprite: 'platform_floating_island' },
    // Zone 5 boss arena tactical platforms
    { x: 5720, y: 392, w: 110, h: 38, sprite: 'platform_wooden_bench' },
    { x: 6080, y: 376, w: 96, h: 40, sprite: 'platform_floating_island' },
  ];

  // Interactive Blocks (?, brick, dark ?, caution crumbling)
  // kind: 'question' | 'question_dark' | 'brick' | 'caution'
  // contents: null | 'coin' | 'dumbbell' | 'heart' | 'star'
  const blocks = [
    // Zone 1 intro block row (y = 370)
    { x: 320, y: 370, w: TILE, h: TILE, kind: 'brick', contents: null },
    { x: 368, y: 370, w: TILE, h: TILE, kind: 'question', contents: 'coin' },
    { x: 416, y: 370, w: TILE, h: TILE, kind: 'brick', contents: null },
    { x: 464, y: 370, w: TILE, h: TILE, kind: 'question', contents: 'dumbbell' },
    { x: 512, y: 370, w: TILE, h: TILE, kind: 'brick', contents: null },
    { x: 1215, y: 370, w: TILE, h: TILE, kind: 'question', contents: 'coin' },

    // Zone 2 above crawl tunnel
    { x: 2040, y: 196, w: TILE, h: TILE, kind: 'question_dark', contents: 'coin' },
    { x: 2630, y: 370, w: TILE, h: TILE, kind: 'brick', contents: null },
    { x: 2678, y: 370, w: TILE, h: TILE, kind: 'question', contents: 'coin' },

    // Zone 3 checkpoint supply + crumbling caution bridge + secret star!
    { x: 2920, y: 370, w: TILE, h: TILE, kind: 'question', contents: 'dumbbell' },
    { x: 3328, y: 446, w: TILE, h: TILE, kind: 'caution', contents: null },
    { x: 3380, y: 446, w: TILE, h: TILE, kind: 'caution', contents: null },
    { x: 3432, y: 446, w: TILE, h: TILE, kind: 'caution', contents: null },
    { x: 3554, y: 292, w: TILE, h: TILE, kind: 'question_dark', contents: 'star' },

    // Zone 4 plateau blocks
    { x: 4464, y: 312, w: TILE, h: TILE, kind: 'brick', contents: null },
    { x: 4512, y: 312, w: TILE, h: TILE, kind: 'question', contents: 'coin' },
    { x: 4560, y: 312, w: TILE, h: TILE, kind: 'brick', contents: null },

    // Zone 5 pre-boss supply blocks
    { x: 5250, y: 370, w: TILE, h: TILE, kind: 'question', contents: 'heart' },
    { x: 5330, y: 370, w: TILE, h: TILE, kind: 'question', contents: 'dumbbell' },
  ].map((b, id) => ({
    ...b,
    id,
    used: false,
    broken: false,
    bumpOffset: 0,
    bumpVel: 0,
    // Caution crumbling block state
    crumbleState: 'idle', // 'idle' | 'shaking' | 'fallen'
    crumbleTimer: 0,
  }));

  // Hazards (spikes & bubbling lava pools)
  const hazards = [
    // Zone 2 lava pit under wooden grate
    { x: 2280, y: 544, w: 65, h: 54, kind: 'lava', sprite: 'hazard_lava_block' },
    { x: 2345, y: 544, w: 65, h: 54, kind: 'lava', sprite: 'hazard_lava_block' },
    { x: 2410, y: 544, w: 34, h: 54, kind: 'lava', sprite: 'hazard_lava_block' },

    // Zone 3 long lava canyon
    ...Array.from({ length: 11 }, (_, i) => ({
      x: 3120 + i * 62,
      y: 546,
      w: 65,
      h: 54,
      kind: 'lava',
      sprite: 'hazard_lava_block',
    })),

    // Zone 3 spikes on ground
    { x: 3890, y: GROUND_Y - 37, w: 65, h: 37, kind: 'spikes', sprite: 'hazard_spikes_cluster' },
    { x: 4075, y: GROUND_Y - 48, w: 58, h: 48, kind: 'spikes', sprite: 'hazard_spikes_tall' },
  ];

  // Loose collectibles (spinning coins + crawl-tunnel heart reward)
  const coins = [
    // Zone 1 hill arc
    { x: 740, y: 400 }, { x: 800, y: 368 }, { x: 872, y: 356 }, { x: 944, y: 368 }, { x: 1004, y: 400 },
    // Zone 1 island coins
    { x: 1110, y: 322 }, { x: 1154, y: 322 },
    // Zone 2 pipe jump arc
    { x: 1580, y: 370 }, { x: 1620, y: 350 },
    // Zone 2 crawl tunnel secret coin trail!
    { x: 1946, y: 486 }, { x: 1990, y: 486 }, { x: 2034, y: 486 }, { x: 2078, y: 486 }, { x: 2122, y: 486 },
    // Zone 2 over-bridge coins
    { x: 2335, y: 425 }, { x: 2375, y: 425 },
    // Zone 3 lava crossing coins
    { x: 3205, y: 416 }, { x: 3384, y: 396 }, { x: 3578, y: 372 },
    // Zone 3 spike-skip bench coins
    { x: 3955, y: 344 }, { x: 3995, y: 344 }, { x: 4035, y: 344 },
    // Zone 4 slope & sky island coins
    { x: 4380, y: 400 }, { x: 4445, y: 392 }, { x: 4905, y: 404 }, { x: 5030, y: 344 },
    // Boss arena victory trail
    { x: 6490, y: 468 }, { x: 6525, y: 448 },
  ].map((c, idx) => ({ id: idx, x: c.x, y: c.y, collected: false }));

  // Pre-placed world power-ups (crawl tunnel heart reward)
  const worldPowerups = [
    { x: 2195, y: GROUND_Y - 26, kind: 'heart', staticFloat: true },
  ];

  // Checkpoints (red flag variant 0 -> waves as variant 1 when activated)
  const checkpoints = [
    { id: 1, x: 2850, y: GROUND_Y, activated: false },
    { id: 2, x: 5160, y: GROUND_Y, activated: false },
  ];

  // Goal & FINISH Archway at end of Zone 5
  const goal = {
    flagX: 6560,
    archX: 6690,
    y: GROUND_Y,
    gateX: 6450,
    reached: false,
  };

  // Enemies & Mecha-Bulldog Mini-Boss
  const enemySpawns = [
    // Zone 1
    { kind: 'robot', x: 590, y: GROUND_Y, minX: 430, maxX: 665 },
    { kind: 'robot', x: 1200, y: GROUND_Y, minX: 1085, maxX: 1430 },
    // Zone 2
    { kind: 'bee', x: 1585, y: 320, minX: 1450, maxX: 1790 },
    { kind: 'robot', x: 2020, y: 408, minX: 1925, maxX: 2150 },
    { kind: 'robot', x: 2630, y: GROUND_Y, minX: 2575, maxX: 2770 },
    // Zone 3
    { kind: 'hedgehog', x: 3000, y: GROUND_Y, minX: 2890, maxX: 3095 },
    { kind: 'bee', x: 3560, y: 300, minX: 3350, maxX: 3720 },
    { kind: 'robot', x: 4000, y: GROUND_Y, minX: 3965, maxX: 4060 },
    // Zone 4
    { kind: 'hedgehog', x: 4520, y: GROUND_Y - 64, minX: 4425, maxX: 4645 },
    { kind: 'bee', x: 4920, y: 315, minX: 4780, maxX: 5080 },
    // Zone 5 Mini-Boss
    { kind: 'boss', x: 6160, y: GROUND_Y, minX: 5590, maxX: 6390 },
  ];

  // Decorative background props (bushes, flowers, mushrooms) + parallax clouds
  const props = [
    { sprite: 'prop_bush', x: 85, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_flower', x: 165, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_mushrooms_small', x: 255, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_bush', x: 625, y: GROUND_Y + 4, scale: 0.44 },
    { sprite: 'prop_mushroom_red', x: 865, y: GROUND_Y - 60, scale: 0.48 },
    { sprite: 'prop_flower', x: 1125, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_bush', x: 1365, y: GROUND_Y + 4, scale: 0.50 },
    { sprite: 'prop_mushrooms_small', x: 1785, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_flower', x: 2595, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_bush', x: 2770, y: GROUND_Y + 4, scale: 0.46 },
    { sprite: 'prop_mushroom_red', x: 3830, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_bush', x: 4235, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_flower', x: 4585, y: GROUND_Y - 60, scale: 0.48 },
    { sprite: 'prop_mushrooms_small', x: 5215, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_bush', x: 5410, y: GROUND_Y + 4, scale: 0.46 },
    { sprite: 'prop_flower', x: 6515, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_bush', x: 6620, y: GROUND_Y + 4, scale: 0.48 },
    { sprite: 'prop_mushroom_red', x: 6785, y: GROUND_Y + 4, scale: 0.48 },
  ];

  // Parallax clouds (factor < 1 scrolls slower than foreground)
  const clouds = [
    { sprite: 'prop_cloud_large', x: 110, y: 66, scale: 0.45, parallax: 0.35 },
    { sprite: 'prop_cloud_small', x: 440, y: 108, scale: 0.48, parallax: 0.28 },
    { sprite: 'prop_cloud_large', x: 840, y: 54, scale: 0.42, parallax: 0.35 },
    { sprite: 'prop_cloud_small', x: 1220, y: 98, scale: 0.46, parallax: 0.30 },
    { sprite: 'prop_cloud_large', x: 1640, y: 72, scale: 0.48, parallax: 0.35 },
    { sprite: 'prop_cloud_small', x: 2040, y: 114, scale: 0.44, parallax: 0.25 },
    { sprite: 'prop_cloud_large', x: 2450, y: 60, scale: 0.45, parallax: 0.35 },
    { sprite: 'prop_cloud_small', x: 2880, y: 95, scale: 0.48, parallax: 0.30 },
  ];

  return {
    spawn: { x: 120, y: GROUND_Y },
    bossArenaX: 5520,
    solids,
    slopes,
    platforms,
    blocks,
    hazards,
    coins,
    worldPowerups,
    checkpoints,
    goal,
    enemySpawns,
    props,
    clouds,
  };
}
