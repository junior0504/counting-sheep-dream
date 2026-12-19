'use strict';
// 六個夜晚的關卡資料。座標以 960x600 的邏輯畫面為準。
// pen.gate：羊圈入口（矮柵欄）在哪一邊。circles：樹/石頭/灌木。rects：柵欄/水。
// mix：特殊的羊（black 黑羊、golden 金羊、sleepy 瞌睡羊、ram 公羊），其餘是白羊。
// items：會出現的夢境道具。events：夢境事件（wind 大風、stars 流星雨）。
// fresh：這一夜新登場的東西，在關卡介紹裡特別標出來。
const LEVELS = [
  {
    name: '青草坡',
    story: '第一晚，小咩翻來覆去睡不著。阿嗚，把草坡上的羊趕進羊圈吧！',
    fresh: '牧羊犬阿嗚：移動、吠叫、衝刺',
    seed: 11, palette: ['#a6df7a', '#82c95e', '#5e9f45', '#6fb353'],
    time: 100, sheep: 6, mix: {}, need: 4, wolves: [], items: [], events: [],
    pen: { x: 760, y: 210, w: 170, h: 190, gate: 'left', gw: 90 },
    dog: [110, 320], area: { x: 300, y: 220, w: 250, h: 200 },
    circles: [
      { type: 'tree', x: 330, y: 140, r: 20 }, { type: 'tree', x: 620, y: 530, r: 22 },
      { type: 'tree', x: 170, y: 520, r: 20 }, { type: 'rock', x: 560, y: 140, r: 14 },
      { type: 'bush', x: 450, y: 480, r: 16 },
    ],
    rects: [], bridges: [], tutorial: true,
  },
  {
    name: '籬笆迷宮',
    story: '夢境變成了一座籬笆迷宮，草地上還冒出了奇怪的東西……從右下角繞過柵欄，把羊帶回左上的羊圈。',
    fresh: '夢境道具：骨頭（加速）、月亮糖（+12 秒）',
    seed: 23, palette: ['#9fd875', '#79bf58', '#5a9a42', '#6aaf50'],
    time: 120, sheep: 9, mix: {}, need: 6, wolves: [], items: ['bone', 'moon'], itemEvery: 11, events: [],
    pen: { x: 60, y: 112, w: 180, h: 160, gate: 'right', gw: 90 },
    dog: [870, 420], area: { x: 600, y: 380, w: 240, h: 150 },
    circles: [
      { type: 'tree', x: 700, y: 160, r: 22 }, { type: 'tree', x: 830, y: 210, r: 18 },
      { type: 'tree', x: 300, y: 530, r: 18 }, { type: 'rock', x: 520, y: 450, r: 14 },
      { type: 'bush', x: 610, y: 210, r: 15 },
    ],
    rects: [
      { type: 'fence', x: 415, y: 64, w: 10, h: 296 },
      { type: 'fence', x: 560, y: 295, w: 386, h: 10 },
      { type: 'fence', x: 140, y: 375, w: 190, h: 10 },
    ],
    bridges: [],
    tip: '一群羊連續跳進羊圈，會有「連數」加分！',
  },
  {
    name: '月光小溪',
    story: '小溪流過夢境，只有兩座小橋能過去。有幾隻羊戴著睡帽，走著走著就睡著了……',
    fresh: '瞌睡羊、黑羊、夢境事件「流星雨」',
    seed: 37, palette: ['#97d27a', '#6fb35e', '#4f9047', '#62a553'],
    time: 130, sheep: 10, mix: { black: 1, sleepy: 2 }, need: 7, wolves: [], items: ['bone', 'moon'], itemEvery: 13, events: ['stars'],
    pen: { x: 730, y: 290, w: 180, h: 170, gate: 'top', gw: 90 },
    dog: [60, 320], area: { x: 120, y: 180, w: 240, h: 280 },
    circles: [
      { type: 'tree', x: 250, y: 110, r: 20 }, { type: 'tree', x: 640, y: 140, r: 24 },
      { type: 'tree', x: 860, y: 150, r: 20 }, { type: 'rock', x: 300, y: 530, r: 16 },
      { type: 'rock', x: 640, y: 530, r: 14 }, { type: 'bush', x: 620, y: 330, r: 14 },
    ],
    rects: [
      { type: 'water', x: 440, y: 56, w: 80, h: 110 },
      { type: 'water', x: 440, y: 236, w: 80, h: 180 },
      { type: 'water', x: 440, y: 486, w: 80, h: 114 },
    ],
    bridges: [{ x: 436, y: 166, w: 88, h: 70 }, { x: 436, y: 416, w: 88, h: 70 }],
    tip: '瞌睡羊睡著時不會動：碰牠一下或「汪！」叫醒牠。黑羊也只怕吠叫。',
  },
  {
    name: '夢魘來了',
    story: '夢開始變得不安穩……紫色的夢魘狼會叼走羊。還好，夢裡也飄著能安撫羊兒的搖籃曲。',
    fresh: '夢魘狼、金羊、搖籃曲音符（羊會跟著你走）',
    seed: 41, palette: ['#8fcb7c', '#67a862', '#4a8649', '#5c9c56'],
    time: 140, sheep: 11, mix: { golden: 1 }, need: 7, wolves: [{ delay: 12 }], wolfSpeed: 92,
    items: ['bone', 'moon', 'note'], itemEvery: 12, events: [],
    pen: { x: 390, y: 210, w: 180, h: 150, gate: 'bottom', gw: 90 },
    dog: [480, 470], area: { x: 100, y: 120, w: 760, h: 420 },
    circles: [
      { type: 'rock', x: 200, y: 200, r: 18 }, { type: 'rock', x: 760, y: 180, r: 16 },
      { type: 'rock', x: 220, y: 470, r: 16 }, { type: 'rock', x: 740, y: 470, r: 18 },
      { type: 'bush', x: 480, y: 540, r: 16 }, { type: 'bush', x: 110, y: 330, r: 14 },
      { type: 'bush', x: 850, y: 330, r: 14 },
    ],
    rects: [
      { type: 'fence', x: 300, y: 420, w: 120, h: 10 },
      { type: 'fence', x: 540, y: 420, w: 120, h: 10 },
    ],
    bridges: [],
    tip: '金色的羊很膽小、跑得快，趕進去可以拿 500 分！',
  },
  {
    name: '公羊山丘',
    story: '山丘上住著脾氣很差的公羊。靠太近牠會低頭衝過來，把阿嗚撞得頭昏眼花！',
    fresh: '公羊（會衝撞）、夢境事件「大風」',
    seed: 61, palette: ['#a3d07a', '#7fb35c', '#5e9446', '#6ea653'],
    time: 150, sheep: 12, mix: { ram: 2, sleepy: 1 }, need: 8, wolves: [{ delay: 28 }], wolfSpeed: 92,
    items: ['bone', 'moon', 'note'], itemEvery: 12, events: ['wind'],
    pen: { x: 60, y: 330, w: 180, h: 170, gate: 'top', gw: 90 },
    dog: [880, 130], area: { x: 560, y: 160, w: 300, h: 300 },
    circles: [
      { type: 'rock', x: 420, y: 170, r: 20 }, { type: 'rock', x: 700, y: 520, r: 18 },
      { type: 'rock', x: 380, y: 480, r: 16 }, { type: 'rock', x: 800, y: 330, r: 14 },
      { type: 'tree', x: 150, y: 170, r: 22 }, { type: 'tree', x: 560, y: 560, r: 20 },
      { type: 'bush', x: 480, y: 360, r: 15 },
    ],
    rects: [
      { type: 'fence', x: 300, y: 250, w: 10, h: 200 },
    ],
    bridges: [],
    tip: '公羊生氣（冒💢）時趕快「汪！」，牠就會乖乖跑開。',
  },
  {
    name: '星星草原',
    story: '最後一晚，星星落滿草原。兩隻夢魘狼在徘徊——把羊全部數完，小咩就能睡著了。',
    fresh: '所有的羊、狼、道具和事件一起登場！',
    seed: 53, palette: ['#86c27e', '#5d9a6a', '#477d52', '#558f5c'],
    time: 180, sheep: 15, mix: { golden: 1, black: 2, ram: 1, sleepy: 1 }, need: 10,
    wolves: [{ delay: 10 }, { delay: 40 }], wolfSpeed: 98,
    items: ['bone', 'moon', 'note'], itemEvery: 11, events: ['wind', 'stars'],
    pen: { x: 720, y: 108, w: 200, h: 160, gate: 'bottom', gw: 90 },
    dog: [80, 200], area: { x: 60, y: 380, w: 220, h: 180 },
    circles: [
      { type: 'tree', x: 100, y: 540, r: 22 }, { type: 'tree', x: 330, y: 120, r: 20 },
      { type: 'tree', x: 560, y: 525, r: 18 }, { type: 'tree', x: 860, y: 440, r: 20 },
      { type: 'rock', x: 680, y: 470, r: 14 }, { type: 'rock', x: 250, y: 405, r: 16 },
      { type: 'bush', x: 620, y: 150, r: 15 },
    ],
    rects: [
      { type: 'water', x: 380, y: 250, w: 200, h: 130 },
      { type: 'fence', x: 180, y: 120, w: 10, h: 220 },
      { type: 'fence', x: 600, y: 380, w: 220, h: 10 },
      { type: 'fence', x: 300, y: 440, w: 10, h: 148 },
    ],
    bridges: [],
    tip: '兩隻狼、各種羊，還有大風和流星雨。阿嗚，加油！',
  },
];

// 無盡模式：羊一波一波從雲上掉下來，數得越多夜晚越長。
const ENDLESS = {
  name: '無盡夢境',
  story: '羊會從夢裡的雲朵一直掉下來。每數一隻，夜晚就變長一點——你能數到幾隻？',
  fresh: '每三波羊，羊圈入口就會換邊！',
  seed: 77, palette: ['#9ad37c', '#72b35f', '#539447', '#64a655'],
  time: 50, sheep: 0, mix: {}, need: 0, wolves: [], wolfSpeed: 92,
  items: ['bone', 'moon', 'note'], itemEvery: 10, events: ['wind', 'stars'],
  pen: { x: 395, y: 235, w: 170, h: 150, gate: 'bottom', gw: 90 },
  dog: [480, 500], area: { x: 60, y: 100, w: 840, h: 470 },
  circles: [
    { type: 'tree', x: 120, y: 160, r: 20 }, { type: 'tree', x: 840, y: 170, r: 22 },
    { type: 'tree', x: 130, y: 520, r: 20 }, { type: 'tree', x: 780, y: 470, r: 20 },
    { type: 'rock', x: 290, y: 430, r: 15 }, { type: 'rock', x: 670, y: 180, r: 15 },
    { type: 'bush', x: 260, y: 230, r: 14 }, { type: 'bush', x: 690, y: 400, r: 14 },
  ],
  rects: [], bridges: [], endless: true,
};
