/** The cut. 120 bpm: one bar = 2 s = 120 frames, every start is in bars. */
export const BAR = 2, END = 57.5; // bars
/** [start bar, length in bars, clip, in-point seconds, options: zoom, cx, cy (punch-in), sfx (gain), rate] */
export const CUT = [
  [0, 2, 'black', 0], [2, 3, 'swoop', .2], [5, 1, 'select', .1, { sfx: .7 }],
  [6, 1, 'fac-deseret', .5], [7, 1, 'fac-dads', .5], [8, 1, 'fac-house', .5], [9, 1, 'fac-tech', .5], [10, 1, 'fac-bigsky', .5], [11, 1, 'fac-highcmd', .5],
  [12, 1, 'fac-stumptown2', .5], [13, 1, 'fac-stumptown', .5], [14, 1, 'fac-chaz', .5], [15, 1, 'fac-chaz2', .5],
  [16, 2, 'march', .2], [18, 1, 'build', .1, { sfx: 1 }], [19, 1, 'diplo', .25, { sfx: 1, zoom: 1.3 }], [20, 2, 'conquest', .1, { sfx: .5 }],
  [22, 1, 'party', .2], [23, 2, 'event', .1, { sfx: .8, zoom: 1.2, cx: .25, cy: .95 }], [25, 1, 'river', 2, { sfx: 1 }], [26, 1, 'hunt', 3, { sfx: 1 }], [27, 2, 'tomb', .2, { sfx: .9 }],
  [29, 1, 'offer', 0, { sfx: .8 }], [30, 2, 'wide', .2, { sfx: .5 }], [32, 1, 'guns', .6, { sfx: 1 }], [33, 1, 'wall', .4, { sfx: 1 }], [34, 2, 'sally', .3, { sfx: .7 }],
  [36, 8, 'hero', 0, { sfx: .75 }],
  [44, 1, 'lobby', .3, { sfx: 1 }], [45, 2, 'net', 2, { sfx: .6 }], [47, 1, 'boards', .4],
  [48, .5, 'cl-joust', .1, { sfx: .7 }], [48.5, .5, 'cl-bison', .3, { sfx: .7 }], [49, 1, 'cl-geese', .7, { sfx: .9 }], [50, .5, 'cl-elvis', .9, { sfx: .7 }], [50.5, .5, 'cl-squatch', .8, { sfx: .7 }], [51, .5, 'cl-goats', .4, { sfx: .7 }], [51.5, .5, 'cl-night', 2.4, { sfx: .8 }],
  [52, 5.5, 'end', 0],
];
/** hand-placed effects: [bar, name, volume, variant?] */
export const FX = [
  [0, 'bell', .5], [2, 'horn', .5], [2, 'explosion', .45], [3.25, 'wallBreak', .3], [3.25, 'crowdCheer', .35],
  [6, 'crowdCheer', .3], [7, 'honk', .6, 1], [8, 'crowdCheer', .45], [9, 'laser', .6], [9.25, 'laser', .45], [10, 'charge', .55], [11, 'goose', .01], [11, 'horn', .35], [12, 'charge', .4], [13, 'honk', .4, 2], [14, 'bass', .6], [15, 'charge', .5],
  [19.36, 'war', .6], [27, 'death', .45], [29, 'war', .5], [30, 'horn', .6], [34, 'charge', .55], [36, 'march', .3], [38, 'levelup', .3], [38, 'explosion', .35], [39.5, 'charge', .45],
  [44, 'open', .6], [45, 'horn', .4], [47, 'coin', .7], [48, 'charge', .6], [49, 'goose', .8], [49.3, 'goose', .7], [49.7, 'goose', .6], [50.5, 'explosion', .4], [51.5, 'explosion', .6],
  [52, 'crowdCheer', .5], [52, 'horn', .45], [53, 'wallBreak', .15], [56.1, 'goose', .9],
];
/** ambience bed: [bar, kind, level] */
export const AMB = [[0, 'wind', .6], [5, 'none', 0], [16, 'birds', .3], [22, 'none', 0], [30, 'battle', .45], [44, 'none', 0], [48, 'battle', .5], [52, 'none', 0]];
const S = (n, ch, lay, mel, o = {}) => ({ n, ch, lay, mel, ...o });
/** arranged for the game's own band (src/audio/score.ts); the groove changes hands with every faction */
export const SCORE = { bpm: 120, swing: 0, trim: 1, intro: [
  S(2, 'Dm|Dm', 'men:.8 jawslow:.7 toll:.8 swell'),
  S(3, 'D|C|G', 'big boom2:.9 choir:.8 brass:.8 bass crash timp:.6', [['fiddle', 'A', 0, .95], ['brass', 'A', -12, .6]]),
  S(1, 'D', 'claps bass stomp roll:.7'),
  S(1, 'D', 'hymn organ:.8 bass:.7 choirhi:.6 tamb:.6', [['choir', 'deseret', 0, 1]]), S(1, 'D', 'power:.8 rootrock rock:.9 cow', [['dist2', 'dads', 0, .9]]), S(1, 'Dm', 'surfch:.7 walk surfkit:.9', [['surf', 'house', 0, 1]], { minor: true }),
  S(1, 'Dm9', 'arp sub techno', [['lead', 'tech', 0, .9]], { minor: true }), S(1, 'D', 'big bass war:.8', [['harm', 'bigsky', 12, 1]]), S(1, 'D', 'skank dubbass onedrop bubble:.7', [['eg', 'highcmd', 0, 1]]),
  S(2, 'D|F#m', 'uke bass indie gbell:.7', [['glock', 'stumptown', 0, 1], ['whistle', 'stumptown', 0, .5]]), S(2, 'D5|F5', 'punk punkkit chug power:.7', [['dist2', 'chaz', 0, 1]], { minor: true }),
  S(6, 'D|C|G|D|D|C', 'strum bass train stomp:.9 roll:.8 choir:.4@2 boom:.7@4 crash:.6', [['fiddle', 'A', 0, .95], ['whistle', 'A', 12, .35]]),
  S(5, 'D|C|G|D|D', 'nbass nkit narp', [['pulse', 'A', 0, .95], ['pulse2', 'A', 0, .5, true]]),
  S(2, 'Dm|Dm', 'toll pianolow:.7 men:.7', [['harm', 'taps', 0, .9]]),
  S(1, 'Dm', 'heart lowbrass:.8 swell'), S(2, 'Dm|Dm', 'half:.9 men lowbrass crash'),
  S(4, 'Bb|Gm|Dm|A5', 'half heavy:.8 choir:.8 bass crash', [['brass', 'B', -12, 1], ['fiddle', 'B', 0, .5]], { minor: true }),
  S(2, 'Dm|Dm', 'men wartoms:.7 swell jaw:.6'), S(1, 'Dm', 'boom jaw:.7 claps:.6'),
  S(5, 'Dm|C|Gm|Dm|Dm', 'war punkkit:.9 chug bass roll16:.8 crash', [['fiddle', 'A', 0, 1], ['brass', 'A', -12, .7]], { minor: true }),
  S(4, 'Dm|Bb|F|C', 'arp sub techno crash', [['lead', 'tech', 0, .9]], { minor: true }),
  S(4, 'Dm|C|Gm|Dm', 'war roll16 big:.8 brass:.8 choirhi:.7 wartoms:.6 bass crash', [['fiddle', 'A', 0, 1, true], ['brass', 'A', -12, .8]], { minor: true }),
  S(4, 'D|G D|C G|D', 'big timp brass:.9 crash boom2:.9 choir:.7 bass', [['brass', 'fan', 0, 1], ['brass', 'fan', -12, .7], ['fiddle', 'fan', 0, .8]]),
  S(1, 'D', 'ring choir crash long'),
] };
