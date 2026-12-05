// ARK — level definitions
// Brick chars (12 per row):
//   . empty
//   R O Y G C B P W   one-hit bricks (color-coded)
//   S                 silver, 2 hits
//   X                 steel, indestructible
'use strict';

const BRICK_COLORS = {
  R: '#ff3355', // red
  O: '#ff9933', // orange
  Y: '#ffcc00', // yellow
  G: '#33ff99', // green
  C: '#00eeff', // cyan
  B: '#4d7bff', // blue
  P: '#cc66ff', // purple
  W: '#ffffff', // white
  S: '#b8c4d4', // silver
  X: '#5a6472', // steel
};

const BRICK_POINTS = {
  R: 50, O: 50, Y: 60, G: 60, C: 70, B: 70, P: 80, W: 80,
  S: 100, X: 0,
};

const LEVELS = [
  {
    name: 'IGNITION',
    map: [
      'RRRRRRRRRRRR',
      'OOOOOOOOOOOO',
      'YYYYYYYYYYYY',
      'GGGGGGGGGGGG',
      'CCCCCCCCCCCC',
      'BBBBBBBBBBBB',
      'PPPPPPPPPPPP',
    ],
  },
  {
    name: 'CHECKERBOARD',
    map: [
      'R.O.O.O.O.O.',
      '.O.O.O.O.O.O',
      'Y.Y.Y.Y.Y.Y.',
      '.Y.Y.Y.Y.Y.Y',
      'C.C.C.C.C.C.',
      '.C.C.C.C.C.C',
      'B.B.B.B.B.B.',
      '.B.B.B.B.B.B',
    ],
  },
  {
    name: 'PYRAMID',
    map: [
      '.....SS.....',
      '....SYYS....',
      '...SYYGYS...',
      '..SYYGGYYS..',
      '.RROOBBOORR.',
      'ROOBGGCCOORR',
      'WWCCWWCCWWCC',
    ],
  },
  {
    name: 'FORTRESS',
    map: [
      'R..R..R..R..',
      'RRRRRRRRRRRR',
      'R..........R',
      'R..X....X..R',
      'R..G....G..R',
      'R..........R',
      'RRRRRRRRRRRR',
      'R..R..R..R..',
    ],
  },
  {
    name: 'DIAMOND',
    map: [
      '.....CC.....',
      '....CWWC....',
      '...WGGGGW...',
      '..GGBBBBGG..',
      '..GGBBBBGG..',
      '...WGGGGW...',
      '....CWWC....',
      '.....CC.....',
    ],
  },
  {
    name: 'WAVES',
    map: [
      'WWCCWWCCWWCC',
      'CWWCCWWCCWWC',
      'WWCCWWCCWWCC',
      'CWWSSWWSSWWC',
      'WWCCWWCCWWCC',
      'CWWCCWWCCWWC',
      'WWCCWWCCWWCC',
    ],
  },
  {
    name: 'SMILEY',
    map: [
      '..YYYYYYYY..',
      '.YYYYYYYYYY.',
      'YYBBYYYYBBYY',
      'YYBBYYYYBBYY',
      'YYYYYYYYYYYY',
      'Y.RYYYYYY.RY',
      'YR.YYYYYY.RY',
      '.YYYYYYYYYY.',
    ],
  },
  {
    name: 'INVADER',
    map: [
      '..G......G..',
      '...G....G...',
      '..GGGGGGGG..',
      '.GG.GGGG.GG.',
      'GGGGGGGGGGGG',
      'G.GGGGGGGG.G',
      'G.G......G.G',
      '...GG..GG...',
    ],
  },
];

// Level 9 — DOH boss fight. Core blocks are generated in game.js:
// an 8x3 grid of 3-HP cores that sways, plus steel side pillars.
const BOSS_LEVEL = {
  name: 'DÖOH',
  map: [
    'X..........X',
    'X..........X',
    'X..........X',
    'X..........X',
    'X..........X',
    'X..........X',
  ],
  coreCols: 8,
  coreRows: 3,
  coreHP: 3, // +1 per loop around the levels
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BRICK_COLORS, BRICK_POINTS, LEVELS, BOSS_LEVEL };
}