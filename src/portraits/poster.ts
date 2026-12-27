import type { FactionId } from '@/core/types';
import { B, G, L, O, P, Q, RNG, T, at, cloud, cut, dark, fir, firs, flip, hills, lite, mix, peak, poly, r1, rays, ridge, rings, sky } from './kit';
import { CREAM, INK, cyclist, frame, windows } from './posterkit';

/* ───────── Deseret: the hive at dawn ───────── */
function deseret() {
  const gold = '#eaa61f', sh = '#b8651b', plum = '#5a3a5e';
  let a = rings(300, 300, 95, 62, ['#d9772a', '#e58b2e', '#eda03a', '#f3b650', '#f8cd74', '#fde3a0', '#fff3cd']) + rays(300, 300, 620, 22, '#fff0c0', .16, .07);
  const m = { lit: '#d98e6a', shade: '#7a5277', snow: '#fff4dc', snowShade: '#b59ac0' };
  a += peak(80, 215, 380, 470, m, 5, { snow: .4 }) + peak(520, 190, 400, 470, m, 11, { snow: .42 }) + peak(225, 262, 260, 470, { ...m, lit: '#cf805f' }, 21, { snow: .32 }) + peak(400, 276, 250, 470, { ...m, lit: '#cf805f' }, 31, { snow: .3 });
  a += ridge('#5f4365', 8, 600, 446, 12, 520, 26);
  // skep
  const coils: string[] = [], n = 10; let sil = '';
  for (let i = 0; i < n; i++) { const t = (i + 1) / n, w = 236 * Math.pow(Math.sin(Math.min(1, t * 1.02) * Math.PI / 2), .62), y = 212 + i * 29.5; sil += `M${r1(300 - w / 2 + 15)} ${y}h${r1(w - 30)}a15.500 15.500 0 0 1 0 31h-${r1(w - 30)}a15.500 15.500 0 0 1 0-31z`; coils.push(B('#8c4715', 2.500, `M${r1(300 - w / 2 + 6)} ${y + 29}Q300 ${y + 35} ${r1(300 + w / 2 - 6)} ${y + 29}`) + B('#f9cf62', 3, `M${r1(300 - w / 2 + 14)} ${y + 6}h${r1(w * .42)}`)); }
  a += cut(gold, sil, P(sh, 'M318 190C352 260 372 380 364 520H460V190z'), P('#8f4a18', 'M366 230C408 300 418 420 412 520H460V230z'), ...coils);
  a += P('#8c4715', 'M262 508v-52a38 38 0 0 1 76 0v52z') + P('#ffe9a8', 'M270 508v-50a30 30 0 0 1 60 0v50z') + P(plum, 'M297 428h6v80h-6zM270 466h60v5h-60z');
  a += L('#8c4715', 5, 'M300 212v-34') + P(gold, 'M300 176l34 9-34 10z');
  // village
  for (const [x, w, h] of [[92, 40, 24], [140, 34, 20], [182, 30, 26], [392, 32, 24], [434, 42, 20], [486, 36, 27]]) a += Q('#f7e6bb', x, 508 - h, w, h) + P('#a23f2a', `M${x - 5} ${508 - h}l${w / 2 + 5}-${w * .42} ${w / 2 + 5} ${w * .42}z`) + Q('#c9a477', x + w * .62, 508 - h, w * .38, h) + Q('#5a3a5e', x + 7, 508 - h + 7, 6, 8);
  a += P('#f7e6bb', 'M52 508v-40l7-22 7 22v40z') + firs(3, 20, 80, 508, 44, 4, '#4d4a34') + firs(4, 528, 590, 508, 50, 5, '#4d4a34');
  // wheat rows
  a += Q('#d98f1e', 0, 506, 600, 160); let d = ''; for (let i = -14; i < 14; i++) d += `M${300 + i * 13} 506L${300 + (i + .5) * 13} 506L${300 + (i + .5) * 74} 662L${300 + i * 74} 662z`; a += P('#f3bd45', d) + P('#e9cf97', 'M286 506h28l64 156H222z') + P('#c9a566', 'M306 506h8l64 156h-30z');
  const stalk = (x: number, y: number, h: number, lean: number) => { const tx = x + lean, ty = y - h; let e = L('#8f5a16', 3, `M${x} ${y}Q${x} ${ty + h * .4} ${tx} ${ty}`); for (let i = 0; i < 5; i++) { const yy = ty + i * 9, xx = tx - lean * i * .06; e += P('#f9d978', `M${xx} ${yy}q-11-3-9-14q9 3 9 14z`) + P('#b8741c', `M${xx} ${yy}q11-3 9-14q-9 3-9 14z`); } return e; };
  for (let i = 0; i < 9; i++) a += stalk(26 + i * 15, 662, 128 - i * 9 + (i % 3) * 12, 9 + (i % 2) * 8) + stalk(574 - i * 15, 662, 122 - i * 9 + (i % 3) * 14, -9 - (i % 2) * 8);
  a += O('#a3621d', 250, 640, 58, 6) + O('#a3621d', 386, 648, 62, 6);
  a += at(212, 640, .92, cyclist({ shirt: '#fffaf0', pants: '#26304e', skin: '#d99a6c', hat: '#2b5fb8', bike: '#2a1c22', tie: '#a3242b', pack: '#1f2538', phase: 1 })) + at(344, 648, 1, cyclist({ shirt: '#fffaf0', pants: '#26304e', skin: '#9c6240', hat: '#fffaf0', bike: '#2a1c22', tie: '#2b5fb8', pack: '#1f2538' }));
  const bee = (x: number, y: number, s: number) => at(x, y, s, O('#fff7dd', -3, -8, 5, 9, 'transform="rotate(-24)"'), O('#fff7dd', 4, -8, 5, 9, 'transform="rotate(20)"'), cut(gold, 'M-12 0a12 8 0 1 0 24 0a12 8 0 1 0-24 0z', Q(INK, -6, -9, 4, 18), Q(INK, 1, -9, 4, 18), Q(INK, 8, -9, 6, 18)));
  a += bee(180, 220, 1.100) + flip(436, 262, 1, bee(0, 0, 1)) + bee(452, 150, .8) + flip(142, 330, .7, bee(0, 0, 1));
  return frame(a, { pre: 'PLEASE COME IN. PLEASE. COME IN.', title: 'DESERET', size: 80, tag: 'You Will Leave With a Casserole', bg: '#2a3d73', accent: '#f3bd45', seed: 1, dy: -13, ls: 5 });
}

/* ───────── CHAZ: the Needle in the drizzle ───────── */
function chaz() {
  let a = Q('#2f464c', 0, 480, 600, 80) + sky(['#3c5660', '#5f7f84', '#93aba5', '#c8cdb8'], 600, 0, 500, 9);
  const cl = '#4d6a72'; a += cloud(120, 92, 300, cl, '#435d66') + cloud(500, 140, 260, cl, '#435d66') + cloud(300, 52, 380, '#35505a');
  a += peak(120, 330, 420, 480, { lit: '#a9bab0', shade: '#8ea39d', snow: '#dfe0cd', snowShade: '#b9c4b8' }, 4, { snow: .5 });
  const far = '#7b9593', mid = '#4f6c72';
  for (const [x, w, h] of [[20, 50, 120], [76, 40, 160], [120, 60, 96], [250, 46, 150], [300, 40, 110], [470, 48, 170], [522, 60, 130]]) a += Q(far, x, 500 - h, w, h + 40) + Q(mix(far, mid, .4), x + w * .6, 500 - h, w * .4, h + 40);
  for (const [x, w, h] of [[-6, 62, 86], [60, 54, 120], [168, 66, 112], [236, 44, 76], [452, 56, 104], [512, 40, 146], [556, 60, 90]]) a += Q(mid, x, 520 - h, w, h + 20) + Q('#3d575f', x + w * .62, 520 - h, w * .38, h + 20) + windows(x + 1, x, 520 - h, w * .62, h, '#f0c755', 5, 7, .3);
  // needle
  const nl = '#f1e6c8', nd = '#2c4048', cx = 372;
  a += P(nd, `M${cx - 2} 52h4l3 74h-10z`) + P(nl, `M${cx - 2} 52h2v74h-5z`);
  const leg = `M${cx - 14} 200Q${cx - 6} 340 ${cx - 50} 530h22Q${cx - 4} 380 ${cx} 330Q${cx + 4} 380 ${cx + 28} 530h22Q${cx + 6} 340 ${cx + 14} 200z`;
  a += Q('#8a9a92', cx - 7, 200, 14, 330) + cut(nl, leg, Q(nd, cx, 180, 70, 360)) + Q(nd, cx - 24, 398, 48, 8) + Q(nl, cx - 24, 398, 24, 8);
  a += P(nl, `M${cx - 16} 126h32l22 22h-76z`) + P(nd, `M${cx} 126h16l22 22h-38z`)
    + cut(nl, `M${cx - 86} 168Q${cx} 134 ${cx + 86} 168L${cx + 74} 178H${cx - 74}z`, Q(nd, cx + 14, 130, 90, 60)) + cut('#f0c755', `M${cx - 68} 178h136l-8 14H${cx - 60}z`, Q('#b98a2a', cx + 14, 170, 90, 30), B(nd, 2, 'M' + Array.from({ length: 14 }, (_, i) => `${cx - 66 + i * 10} 176v18`).join('M'))) + cut(nl, `M${cx - 78} 192h156Q${cx + 40} 214 ${cx + 14} 220h-28Q${cx - 40} 214 ${cx - 78} 192z`, Q(nd, cx + 10, 180, 90, 50));
  // bedsheet banner
  a += L(INK, 2, `M${cx - 74} 186L190 268M${cx - 16} 322L196 372`) + G('translate(268 296) rotate(-16)', P('#d7263d', 'M-80 -44Q-40 -52 0 -44T80 -46L82 42Q40 50 0 42T-78 46z'), P('#a01b31', 'M-80 -44Q-60 -48 -46 -48L-52 46Q-66 48 -78 46zM40 -47Q60 -50 80 -46L82 42Q66 46 50 46z', 'opacity=".55"'), T('NO LEADERS', 0, -9, 23, CREAM), T('ASK MOSS', 0, 22, 28, '#ffcf33'));
  a += Q('#2f464c', 0, 516, 600, 40) + ridge('#2f464c', 12, 600, 512, 6, 560, 40) + Q('#5c7577', 0, 540, 600, 130);
  // wet street
  for (const [x, y, w] of [[60, 556, 120], [300, 552, 180], [470, 570, 110], [200, 580, 160]]) a += Q('#9fb3ab', x, y, w, 3) + Q('#d9cfa4', x + 30, y + 8, w * .4, 2.500);
  // garden box
  a += P('#6b4226', 'M36 560h120v26H36z') + P('#4d2c18', 'M120 560h36v26h-36z'); for (let i = 0; i < 6; i++) a += P('#6fae4b', `M${46 + i * 20} 562q-12-10-6-22q8 4 6 22q0-18 10-20q2 14-10 20z`);
  a += Q('#c9a26b', 92, 520, 3, 40) + Q(CREAM, 72, 510, 44, 20) + T('KALE?', 94, 525, 13, INK);
  // crowd of umbrellas from behind
  const um = (x: number, y: number, s: number, c: string, body: string) => at(x, y, s, P(body, 'M-26 120V34Q-24 8 0 6Q24 8 26 34V120z'), P(dark(body, .45), 'M6 7Q24 8 26 34V120H8z'), O(body, 0, -2, 13, 15), L(INK, 3, 'M18 40L10 -52'),
    cut(c, 'M-62 -26Q-56 -78 8 -80Q70 -78 78 -26Q66 -36 56 -26Q46 -38 32 -28Q20 -40 6 -28Q-8 -40 -20 -28Q-32 -38 -42 -26Q-52 -36 -62 -26z', P(dark(c, .38), 'M8 -80Q34 -60 32 -20H90V-90z'), P(lite(c, .3), 'M8 -80Q-34 -66 -42 -26L-62 -20V-80z')), L(INK, 3, 'M8 -80v-8'));
  a += um(286, 560, .62, '#3a4d54', '#1f2a30') + um(352, 566, .66, '#ffcf33', '#26262c') + um(470, 560, .64, '#d7263d', '#1f2a30') + um(540, 572, .7, '#3a4d54', '#26262c') + um(412, 580, .8, '#17171b', '#3a2430') + um(236, 590, .82, '#d7263d', '#17171b') + um(330, 612, 1.050, '#e8dcc0', '#1c1c22') + um(478, 622, 1.150, '#d7263d', '#17171b') + um(560, 632, 1.100, '#ffcf33', '#26262c');
  // barricade
  const bar = (x: number, y: number, w: number) => { let e = Q('#d8d2bf', x + 8, y - 4, 9, 66) + Q('#8f8a7c', x + w - 18, y - 4, 9, 66); for (const yy of [y, y + 28]) e += cut(CREAM, `M${x} ${yy}h${w}v18h-${w}z`, P('#e8740c', Array.from({ length: 9 }, (_, i) => `M${x + i * 30 - 12} ${yy + 20}l16-22h15l-16 22z`).join(''))); return e + O('#ffcf33', x + 12, y - 10, 7) + O('#ffcf33', x + w - 14, y - 10, 7); };
  a += bar(24, 604, 178) + bar(196, 616, 150);
  let rain = ''; const r = new RNG(5); for (let i = 0; i < 120; i++) { const x = r.int(-10, 620), y = r.int(20, 640), l = r.int(14, 34); rain += `M${x} ${y}l${r1(-l * .28)} ${l}`; } a += B('#e4ead9', 1.500, rain, 'opacity=".55"');
  return frame(a, { pre: 'NOW ENTERING, PENDING A VOTE', title: 'THE ZONE', size: 80, tag: 'Bring Your Own Umbrella', bg: '#17171b', accent: '#ffcf33', seed: 2, dy: -13, ls: 3 });
}

/* ───────── Suburban Dads: golden hour on the lawn ───────── */
function dads() {
  let a = sky(['#3f4f86', '#8a5a8a', '#d9695f', '#f49345', '#fbc55c'], 600, 0, 420, 11) + rings(410, 372, 58, 30, ['#f7a94c', '#fbc35e', '#fddb84', '#fff0b8']);
  a += cloud(170, 120, 260, '#e58a72', '#b5607a') + cloud(480, 200, 210, '#fbb368', '#e58a5c') + cloud(90, 230, 180, '#f3a061', '#d9735e');
  a += hills('#7a4a6d', 600, 470, [[80, 378], [230, 398], [400, 384], [600, 402]]);
  const house = (x: number, y: number, s: number, wall: string, roof: string, flag = false) => at(x, y, s,
    Q(wall, 0, -58, 130, 58), Q(dark(wall, .28), 84, -58, 46, 58), P(roof, 'M-10 -56L38 -104L96 -56z'), P(dark(roof, .35), 'M38 -104H108L142 -56H96z'), P(dark(wall, .1), 'M8 -58L38 -88L68 -58z'),
    Q(CREAM, 12, -42, 48, 42), B(dark(wall, .3), 2, 'M12 -31h48M12 -21h48M12 -11h48'), Q('#ffe08a', 92, -44, 14, 18), Q('#ffe08a', 112, -44, 12, 18), Q('#6b2f22', 68, -34, 13, 34), flag ? L(INK, 2, 'M64 -44l-16 -20') : '');
  const pal = ['#d9b98a', '#b9c0a0', '#c98f6e', '#a9b3b8', '#e0cfa0'], rf = ['#6e3b4a', '#4e3f5a', '#7a4636', '#51506a'];
  for (let i = 0; i < 9; i++) a += house(-20 + i * 72, 424 + (i % 2) * 2, .42, mix(pal[i % 5], '#c06a66', .35), rf[i % 4]);
  for (let i = 0; i < 5; i++) a += house(-46 + i * 138, 470, .8, mix(pal[(i + 2) % 5], '#c06a66', .12), rf[(i + 1) % 4]);
  for (const x of [108, 246, 384, 520]) a += P('#36552f', `M${x - 12} 472q-8-30 12-52q20 22 12 52z`) + P('#5d8a3a', `M${x - 12} 472q-8-30 12-52q-2 30-4 52z`);
  // cul-de-sac + lawn stripes
  a += Q('#5a5364', 0, 468, 600, 200) + P('#776e7d', 'M0 468h600v16H0z') + B('#d8cfae', 3, 'M0 486h600');
  a += P('#3c7a33', 'M0 500Q300 488 600 500V670H0z'); let d = ''; for (let i = -9; i < 13; i++) d += `M${i * 60} 494L${i * 60 + 30} 494L${i * 98 - 270} 668L${i * 98 - 319} 668z`;
  a += cut('#4c9a3a', 'M0 500Q300 488 600 500V670H0z', P('#7cc24b', d)) + L('#2c5a2c', 4, 'M0 500Q300 488 600 500');
  // sprinkler
  a += L('#dff0e6', 2.200, 'M196 548q-38-52-84-14M196 548q-20-60-58-50M196 548q38-52 84-14M196 548q20-60 58-50M196 548q-52-24-88 22M196 548q52-24 88 22', 'stroke-dasharray="7 5"') + Q('#3b3b46', 190, 546, 12, 9);
  // no-trespass lawn sign
  a += Q('#c9b58a', 72, 562, 5, 52) + G('rotate(-3 74 548)', Q('#8d1f1a', 30, 522, 92, 46, 3), Q(CREAM, 34, 526, 84, 38, 2), T('KEEP OFF', 76, 542, 14, '#8d1f1a'), T('(THIS MEANS YOU)', 76, 557, 8.500, '#8d1f1a'));
  // flamingo
  a += at(300, 600, .9, L(INK, 2, 'M-4 0v-26M6 0v-26'), P('#ff6f91', 'M-20 -36q18-18 34-2q-6 16-34 2z'), L('#ff6f91', 5, 'M14 -36q14-12 4-24q-8-8-14 0'), P(INK, 'M2 -60l-6 7 7-3z'));
  // grill
  a += at(222, 662, 1, L('#2a2a33', 6, 'M-34 0L-20 -66M34 0L20 -66M-28 -22h56'), P('#ffb020', 'M-30 -86q-8-26 8-44q0 16 9 21q-3-26 15-42q-3 22 11 30q3-10 1-17q18 18 10 52z'), P('#fff0b8', 'M-14 -86q-3-17 8-28q3 10 9 13q2-6 1-10q10 11 6 25z'), cut('#c5332a', 'M-46 -88h92Q42 -46 0 -46Q-42 -46 -46 -88z', P('#7e1c1f', 'M8 -90h50v50H-4Q12 -60 8 -90z')), Q('#e8e0cc', -52, -92, 104, 7, 3));
  // the dad, from behind, hands on hips
  const polo = '#e9e2cc', kh = '#c79a5b', sk = '#d8986b';
  a += O('#2f6a2c', 440, 648, 96, 12) + at(436, 652, 1.360,
    P('#fff', 'M-34 -9q-2 -14 14 -14h12v18q0 5 -6 5h-24q-8 0 -4 -9z') + P('#fff', 'M34 -9q2 -14 -14 -14h-12v18q0 5 6 5h24q8 0 4 -9z') + P('#b9c0c8', 'M20 -23h-12v18q0 5 6 5h8z') + B('#4c9f38', 3, 'M-30 -14h20') + Q(CREAM, -25, -38, 17, 16) + Q('#c9bfa4', 9, -38, 17, 16) + B('#4c9f38', 2.500, 'M-25 -33h17M9 -33h17'),
    P(sk, 'M-28 -62h22l-3 26h-15z') + P(dark(sk, .3), 'M6 -62h22l-4 26h-15z'),
    cut(kh, 'M-34 -116h68l0 58h-29l-5 -34l-5 34h-29z', P(dark(kh, .3), 'M4 -120h40v70H4z')) + Q(dark(kh, .4), -26, -102, 16, 14, 2) + Q('#4a2c1a', -34, -120, 68, 8) + Q('#22222a', 20, -124, 13, 16, 2) + Q('#e8740c', 23, -121, 7, 5),
    cut(polo, 'M-13 -200Q-34 -196 -42 -186L-36 -116H36L42 -186Q34 -196 13 -200z', P(dark(polo, .26), 'M6 -204Q26 -160 14 -112H60V-204z'), B('#4c9f38', 7, 'M-50 -164h100M-50 -148h100M-50 -132h100')),
    L(polo, 17, 'M-38 -184L-54 -164') + L(sk, 12, 'M-55 -162L-66 -142L-42 -120') + L(dark(polo, .26), 17, 'M38 -184L54 -164') + L(dark(sk, .25), 12, 'M55 -162L66 -142L42 -120'),
    P(sk, 'M-10 -212h20v14h-20z') + P(dark(sk, .3), 'M2 -212h8v14h-8z') + O(sk, 0, -224, 18, 19) + P('#6e5a48', 'M-18 -222q2 14 8 16h20q6 -2 8 -16z') + O(sk, -18, -221, 4, 6) + O(dark(sk, .25), 18, -221, 4, 6),
    cut('#4c9f38', 'M-20 -224Q-22 -248 0 -248Q22 -248 20 -224Q0 -230 -20 -224z', P('#2f6a2c', 'M5 -250Q14 -236 10 -220H30V-250z')) + P(CREAM, 'M-7 -231a7 6 0 0 1 14 0z') + Q('#4c9f38', -7, -231, 14, 4),
    L('#8d99a4', 3, 'M-50 -124L-88 -186') + P('#c3ccd2', 'M-96 -212l16 -7 8 22 -16 7z'));
  return frame(a, { pre: 'VISIT SCENIC', title: 'CUL-DE-SAC', size: 78, tag: 'You Wipe Your Feet, You Can Stay', bg: '#2b5a2b', accent: '#ffb347', seed: 3, dy: -13, ls: 1 });
}

/* ───────── Stumptown: Hood, a gothic bridge, a very tall bike ───────── */
function stumptown() {
  let a = sky(['#2c2350', '#5a3b7c', '#b0568e', '#f07f8f', '#ffb98a'], 600, 0, 440, 10);
  a += rings(150, 330, 50, 34, ['#f98f8d', '#ffae8c', '#ffcf9e', '#ffeac2']);
  // steam from the mountain
  const steam = (x: number, y: number, k: number, c: string) => P(c, `M${x} ${y}c${-30 * k} ${-26 * k} ${26 * k} ${-44 * k} ${-4 * k} ${-84 * k}c${34 * k} ${30 * k} ${-14 * k} ${50 * k} ${22 * k} ${84 * k}z`);
  a += steam(312, 146, 1, '#c06a9b') + steam(334, 132, 1.200, '#f3b7bd') + steam(354, 150, .95, '#c06a9b');
  a += peak(330, 148, 620, 480, { lit: '#7c86c0', shade: '#3f3a78', snow: '#ffe6d8', snowShade: '#a78cc4' }, 17, { snow: .56 });
  a += ridge('#3b2f63', 4, 600, 420, 14, 480, 22) + firs(21, -10, 610, 462, 60, 26, '#2c2550') + firs(22, 0, 600, 476, 46, 30, '#231d42');
  // river
  a += Q('#2f8fb0', 0, 470, 600, 200); for (const [x, y, w, c] of [[90, 484, 180, '#ffcf9e'], [120, 496, 110, '#ffeac2'], [60, 508, 200, '#f98f8d'], [300, 500, 220, '#57b9cf'], [380, 520, 190, '#57b9cf'], [20, 528, 260, '#57b9cf'], [130, 520, 80, '#ffcf9e']] as [number, number, number, string][]) a += Q(c, x, y, w, 4, 2);
  // suspension bridge with gothic towers
  const br = '#1f6f5a', bl = '#4db08a', tower = (x: number, s: number) => at(x, 540, s, Q(br, -30, -300, 13, 300), Q(dark(br, .4), 17, -300, 13, 300), Q(bl, -30, -300, 5, 300), P(br, 'M-30 -300L-24 -340L-17 -300zM30 -300L24 -340L17 -300z'), `<path fill-rule="evenodd" fill="${br}" d="M-20 -292h40v66h-40zM-13 -226v-26q0 -22 13 -32q13 10 13 32v26z"/>`, `<path fill-rule="evenodd" fill="${br}" d="M-20 -160h40v60h-40zM-13 -100v-18q0 -22 13 -32q13 10 13 32v18z"/>`);
  const cab = (x: number) => x < 158 ? 262 + 170 * (1 - Math.pow(x / 158, 2) * 1) : x < 456 ? 250 + 178 * (1 - Math.pow((x - 307) / 149, 2)) - (x - 307) * .04 : 238 + 190 * (1 - Math.pow(1 - (x - 456) / 150, 2));
  a += B(bl, 4, 'M' + Array.from({ length: 101 }, (_, i) => `${i * 6} ${r1(cab(i * 6))}`).join('L')) + B(br, 1.600, Array.from({ length: 38 }, (_, i) => { const x = 8 + i * 16; return `M${x} ${r1(cab(x))}V452`; }).join(''));
  a += tower(158, .92) + tower(456, 1);
  a += Q(br, 0, 450, 600, 13) + Q(bl, 0, 450, 600, 4) + B(br, 3, Array.from({ length: 31 }, (_, i) => `M${i * 20} 463l10 14 10-14`).join('')) + Q(br, 0, 476, 600, 4);
  a += Q('#8a7f9b', 128, 528, 60, 34) + Q('#5e5576', 166, 528, 22, 34) + Q('#8a7f9b', 424, 528, 66, 40) + Q('#5e5576', 466, 528, 24, 40);
  // near bank
  a += hills('#241a3d', 600, 670, [[60, 566], [210, 592], [360, 586], [480, 604], [600, 578]]) + P('#3a2b5c', 'M0 606Q300 590 600 610V670H0z') + fir(34, 640, 250, 104, '#1b1430', '#4a3a74') + fir(566, 640, 290, 118, '#1b1430', '#4a3a74') + fir(92, 646, 160, 70, '#1b1430', '#4a3a74') + fir(510, 650, 150, 66, '#1b1430', '#4a3a74');
  const rose = (x: number, y: number, s: number) => at(x, y, s, P('#2f8f5e', 'M-20 6q-12-14 4-16zM20 8q14-10-2-18z'), O('#ff5fa2', 0, 0, 14), O('#c93377', 3, 3, 9), O('#ff9cc4', -3, -3, 7), O('#c93377', -1, -1, 3));
  a += L('#c9bfe0', 3, 'M150 646h300', 'opacity=".5"') + O('#150f27', 300, 646, 74, 7) + at(258, 644, 1.120, cyclist({ shirt: '#e85d3f', pants: '#20304f', skin: '#e2ab86', hat: '#ffcf33', hair: '#1fc8e6', bike: '#f4e9cd', h: 74, shoe: '#f4e9cd', phase: 1 }));
  a += rose(60, 640, 1.200) + rose(104, 652, .9) + rose(540, 644, 1.250) + rose(492, 654, .85) + rose(22, 652, .8) + rose(580, 652, .8);
  return frame(a, { pre: 'END OF THE TRAIL. FOUR-HOUR WAIT.', title: 'STUMPTOWN', size: 77, tag: 'You Probably Haven’t Heard of It', bg: '#1d1533', accent: '#ff8fbf', seed: 4, dy: -13, ls: 1 });
}


/* ───────── Series A Khanate: fog, bridge, founder on a unicycle ───────── */
function tech() {
  let a = sky(['#1b1440', '#33246e', '#5a3fb0', '#8f74dd', '#d2b4ee'], 600, 0, 470, 10) + rings(168, 172, 46, 22, ['#5236a3', '#7a5bd0', '#f1ead8']) + O('#d9cde6', 154, 160, 9) + O('#d9cde6', 182, 186, 13, 11);
  const r = new RNG(9); for (let i = 0; i < 40; i++) a += Q('#e9e2ff', r.int(20, 580), r.int(20, 220), 2.5, 2.5);
  const c1 = '#6b51bd', c2 = '#4a3591';
  for (const [x, w, h] of [[30, 40, 90], [76, 46, 130], [128, 36, 80], [214, 44, 150], [262, 34, 100]]) a += Q(c1, x, 470 - h, w, h) + Q(c2, x + w * .55, 470 - h, w * .45, h) + windows(x + 3, x, 470 - h, w * .6, h, '#c6ff4a', 4, 5, .22);
  a += P('#8d73d6', 'M186 470L176 470L198 268L220 470z') + P('#4a3591', 'M198 268L220 470H200z') + Q('#c6ff4a', 197, 262, 2.500, 12);
  a += Q('#cbb5ea', 0, 452, 600, 60) + cloud(120, 446, 260, '#dccbf2', '#b79be0') + cloud(420, 456, 300, '#dccbf2', '#b79be0');
  // bridge, foreshortened tower
  const s1 = '#2a1d5e', s2 = '#8f7ae6';
  a += B(s2, 5, 'M410 96Q300 360 -10 404') + B(s2, 5, 'M496 96Q560 260 620 300') + B(s1, 3.500, 'M418 100Q330 330 40 398') + B(s1, 1.500, Array.from({ length: 24 }, (_, i) => { const t = i / 24, x = 402 - t * 400; return `M${r1(x)} ${r1(404 - Math.pow(1 - t, 2.300) * 290)}V${r1(424 + (1 - t) * 22)}`; }).join(''));
  a += P(s1, 'M-5 412L600 436V462L-5 424z') + P(s2, 'M-5 412L600 436V441L-5 414z') + P('#1d1446', 'M-5 424L600 462V480L-5 432z');
  a += P(s1, 'M404 90h16l-6 420h-24zM484 90h16l20 420h-26z') + P(s2, 'M404 90h6l-10 420h-10zM484 90h6l14 420h-10z') + B(s1, 9, 'M408 150h86M404 244h96M400 340h106') + B(s1, 6, 'M412 156l84 84M494 156l-86 84M408 250l92 84M498 250l-94 84') + P(s1, 'M396 80h112v14H396z') + Q('#ff5b6e', 409, 70, 6, 10) + Q('#ff5b6e', 489, 70, 6, 10);
  a += Q('#e6d8f5', 0, 500, 600, 170) + cloud(80, 492, 300, '#efe5fa', '#cbb5ea') + cloud(330, 512, 330, '#f6effc', '#cbb5ea') + cloud(560, 496, 240, '#efe5fa', '#cbb5ea');
  // glass yurts on the headland
  a += hills('#4a3591', 600, 670, [[70, 560], [190, 590], [330, 604], [600, 560]]);
  const yurt = (x: number, y: number, k: number) => at(x, y, k, cut('#b7a4f2', 'M-60 0V-34L-14 -72H14L60 -34V0z', P('#7c5cff', 'M8 -80h70V10H16z'), B('#efe5fa', 2, 'M-60 -34H60M-30 0V-34L-6 -72M30 0V-34L6 -72M0 0V-72M-60 -17H60')), P('#c6ff4a', 'M-12 0v-26h24V0z'), Q('#efe5fa', -14, -76, 28, 5), L('#efe5fa', 2.500, 'M0 -76v-26'), P('#c6ff4a', 'M0 -102l24 7-24 8z'));
  a += yurt(82, 582, .82) + yurt(178, 602, .58) + hills('#211650', 600, 670, [[90, 624], [230, 622], [380, 566], [470, 556], [600, 610]]) + P('#36257c', 'M300 604Q400 562 470 556Q500 556 520 566Q440 584 380 670H250z');
  // drones
  const drone = (x: number, y: number, k: number, box: string) => at(x, y, k, B(INK, 4, 'M-34 -6h68'), O('#d9cdf7', -34, -12, 22, 3), O('#d9cdf7', 34, -12, 22, 3), P('#2a1d5e', 'M-16 -12h32l-5 16h-22z'), O('#c6ff4a', 0, -3, 4), L(INK, 1.500, 'M-8 4l-4 14M8 4l4 14'), box);
  const latte = P('#f4e9cd', 'M-12 18h24l-4 26h-16z') + P('#7c5cff', 'M-11 26h22l-1.500 9h-19z') + Q('#fff', -13, 14, 26, 5, 2), parcel = Q('#d9a566', -15, 18, 30, 22) + Q('#a87539', 4, 18, 11, 22) + Q('#c6ff4a', -3, 18, 6, 22);
  a += drone(300, 176, 1, latte) + drone(236, 72, .62, parcel) + drone(556, 200, .74, parcel) + drone(90, 268, .52, latte);
  // the Khan
  const vest = '#7c5cff', dk = '#1d1446';
  a += at(438, 562, 1.250, O('#14102b', 0, -24, 24), `<circle cx="0" cy="-24" r="17" fill="none" stroke="#c6ff4a" stroke-width="4"/>`, P('#e9e9f2', 'M-13 -58h26l-5 34h-16z'), Q(dk, -22, -28, 44, 6, 2),
    L('#33415f', 15, 'M-4 -96L-14 -62L-12 -34') + L('#24304a', 15, 'M8 -96L20 -66L12 -34') + L('#f4f4f4', 8, 'M-18 -31h12M8 -31h14'),
    P('#3a3450', 'M-6 -160Q-60 -150 -92 -92Q-60 -104 -44 -84Q-34 -110 -12 -100z') + P('#c6ff4a', 'M-92 -92Q-60 -104 -44 -84L-46 -78Q-62 -96 -92 -92z'),
    cut('#cfd3e4', 'M-20 -150Q0 -162 24 -150L22 -92H-20z', P(vest, 'M-22 -156H-4L0 -90H-24zM12 -156H30V-90H10z'), P('#5636c9', 'M12 -156H30V-90H10z'), B('#5636c9', 1.500, 'M-24 -136H-2M-24 -118H-1')),
    L('#cfd3e4', 11, 'M20 -146L44 -134') + L('#e0ab84', 9, 'M46 -133L72 -146L80 -147') + L('#cfd3e4', 11, 'M-18 -146L-28 -124') + L('#e0ab84', 9, 'M-28 -122L-16 -104'),
    L('#f4e9cd', 3.500, 'M-20 -60L-8 -222') + P('#c6ff4a', 'M-8 -226L-86 -232L-72 -214L-88 -194L-10 -190z') + T('SERIES A', -43, -206, 13, dk, { x: 'transform="rotate(4 -43 -206)"' }),
    P('#e0ab84', 'M-6 -164h14v16h-14z') + O('#e0ab84', 3, -174, 15, 17) + P('#b87c5c', 'M-12 -172q2 16 14 14l-6-30z') + P('#2a1a16', 'M-14 -172q-4-26 20-24q18 2 14 16q-14 2-20-4q-4 8-8 14z') + Q('#17171b', 5, -179, 17, 6, 2) + P('#6e4b38', 'M-3 -164q10 8 19 2l0 -4q-8 2-14-2z'));
  return frame(a, { pre: 'NOW IN OPEN BETA', title: 'THE KHANATE', size: 70, tag: 'Your Homeland Is Our Greenfield Opportunity', tagSize: 18, bg: '#1b1440', accent: '#c6ff4a', seed: 5, ls: 1 });
}

/** side-on bison facing left, feet at y=0 */
export function bison(body: string, mane: string, lit: string): string {
  return cut(body, 'M128 -86Q120 -112 66 -112Q22 -112 -8 -150Q-34 -178 -66 -166Q-92 -154 -106 -130Q-134 -116 -140 -82Q-146 -62 -138 -48Q-128 -42 -122 -36Q-120 -16 -108 -12Q-104 -26 -96 -36Q-84 -26 -74 -26L-72 0H-50L-46 -44Q0 -40 52 -58L62 -30L58 0H80L88 -34L98 -44L100 0H122L122 -48Q134 -62 128 -86z',
    P(mane, 'M20 -190Q14 -120 -20 -92Q-28 -60 -44 -40L-52 -20H-160V-200z'), P(dark(mane, .4), 'M-150 -84Q-120 -70 -106 -96Q-84 -70 -78 -20H-160z'), P(lit, 'M140 -120V-96Q80 -104 30 -108Q-2 -122 -18 -148Q-50 -166 -80 -150L-60 -190H60z'), P(dark(body, .35), 'M-46 -44Q0 -38 52 -58Q100 -60 130 -50V-30H-46z'))
    + L(lit, 3.500, 'M128 -88q14 14 8 40') + P(dark(mane, .5), 'M134 -56l-6 18 12-2z') + L(CREAM, 6, 'M-104 -124q-14-2-12-20') + O(CREAM, -122, -90, 3) + O(INK, -122, -90, 1.600) + O(dark(mane, .6), -139, -62, 4, 3);
}
/* ───────── Big Sky: mostly sky ───────── */
function bigsky() {
  let a = sky(['#2f6f9f', '#5e9fc4', '#9cc9da', '#dcead9', '#fbe3b4'], 600, 0, 430, 12);
  const puff = (x: number, y: number, k: number, c: string, u: string) => at(x, y, k, cut(c, 'M-150 0Q-170 -34 -126 -44Q-128 -86 -84 -82Q-66 -130 -14 -112Q22 -146 62 -106Q106 -112 108 -68Q160 -66 150 0z', P(u, 'M-170 10V-22Q-110 -42 -84 -24Q-40 -52 6 -26Q50 -50 84 -26Q130 -40 170 -20V10z'), P(mix(c, u, .5), 'M-100 -30Q-80 -66 -40 -60Q-60 -40 -50 -28zM20 -30Q40 -80 86 -66Q66 -48 70 -30z')));
  a += puff(160, 240, 1.150, '#fff6df', '#e3b79a') + puff(470, 176, .9, '#fff6df', '#e3b79a') + puff(300, 330, .6, '#fff1d0', '#e9c39c') + puff(540, 326, .52, '#fff1d0', '#e9c39c') + puff(40, 356, .46, '#fff1d0', '#e9c39c') + puff(330, 86, .5, '#f4efe0', '#c5cfd0') + cloud(420, 372, 260, '#fff1d0');
  a += peak(90, 372, 210, 446, { lit: '#8fa3b8', shade: '#5c6f91', snow: '#fff4dc', snowShade: '#b7c0d4' }, 3) + peak(210, 356, 240, 446, { lit: '#8fa3b8', shade: '#5c6f91', snow: '#fff4dc', snowShade: '#b7c0d4' }, 8) + peak(520, 378, 220, 446, { lit: '#9aabba', shade: '#6a7b99', snow: '#fff4dc', snowShade: '#b7c0d4' }, 13) + peak(390, 390, 190, 446, { lit: '#9aabba', shade: '#6a7b99', snow: '#fff4dc', snowShade: '#b7c0d4' }, 14);
  a += hills('#b9a45c', 600, 670, [[90, 440], [260, 432], [420, 442], [600, 430]]) + hills('#d9b45a', 600, 670, [[120, 462], [330, 452], [600, 468]]) + hills('#c4913f', 600, 670, [[90, 508], [250, 520], [420, 496], [600, 506]]);
  // the one neighbour, too close
  a += at(478, 462, .34, P('#5a3320', 'M-60 -60Q-50 -78 0 -72Q30 -78 44 -110L66 -96L62 -78Q50 -60 44 -46L48 0h-10L30 -40Q0 -34 -30 -42L-34 0h-10L-52 -44Q-66 -30 -68 -10Q-76 -40 -60 -60z'), P('#8b4a2b', 'M-12 -74L-8 -118H14L16 -70z'), O('#d8986b', 3, -128, 9), P('#2a1a12', 'M-20 -134h46l-8-5-5-16h-18l-5 16z')) + Q('#7a6a3a', 380, 446, 1, 1);
  for (const [x, y, k] of [[80, 486, .16], [108, 492, .13], [140, 484, .15], [340, 482, .13], [372, 486, .16]]) a += at(x, y, k, bison('#5a3320', '#3a2016', '#7d4a2c'));
  a += O('#8c5f28', 214, 612, 190, 14) + at(214, 612, 1.180, bison('#8b4a2b', '#4a2618', '#c57a45'));
  // fence and sign
  const post = (x: number, y: number, h: number) => cut('#9a7a58', `M${x - 9} ${y}L${x - 8} ${y - h}l9-6 8 7L${x + 10} ${y}z`, Q('#5f4432', x + 2, y - h - 10, 14, h + 14)) + B('#5f4432', 1.500, `M${x - 4} ${y - h + 14}v${h * .4}M${x} ${y - h * .4}v${h * .3}`);
  let barb = ''; for (const [y0, sag] of [[532, 10], [560, 9], [590, 8]]) { barb += `M0 ${y0 + 4}Q50 ${y0 + sag + 4} 96 ${y0}Q250 ${y0 + sag * 2.500} 396 ${y0}Q500 ${y0 + sag * 1.500} 600 ${y0 + 4}`; for (let x = 14; x < 600; x += 34) { const yy = y0 + 6 + Math.sin(x / 48) * 3; barb += `M${x - 4} ${r1(yy - 4)}l8 8M${x + 4} ${r1(yy - 4)}l-8 8`; } }
  const tuft = (x: number, y: number, k: number, c: string) => at(x, y, k, P(c, 'M-26 4Q-24 -18 -34 -30Q-14 -20 -12 0Q-14 -30 -20 -46Q0 -30 -2 0Q2 -34 14 -44Q8 -20 10 0Q16 -22 32 -28Q22 -12 24 4z'));
  a += tuft(180, 646, 1.100, '#a8742d') + tuft(330, 640, 1, '#a8742d') + tuft(500, 634, 1.200, '#a8742d');
  a += post(96, 660, 150) + post(396, 660, 152) + post(572, 660, 144) + B('#3b3330', 2, barb);
  a += G('rotate(3 470 560)', Q('#5f4432', 416, 514, 118, 72, 3), Q('#f4e9cd', 412, 510, 118, 72, 3), `<rect x="417" y="515" width="108" height="62" rx="2" fill="none" stroke="#a3321e" stroke-width="3"/>`, T('NOPE', 471, 552, 36, '#a3321e'), T('ALSO NO', 471, 569, 12, '#a3321e', { ls: 2 }), O('#5f4432', 419, 517, 2.500), O('#5f4432', 523, 517, 2.500));
  a += tuft(40, 652, 1.500, '#7d5420') + tuft(270, 658, 1.500, '#7d5420') + tuft(452, 656, 1.300, '#7d5420') + tuft(556, 660, 1.500, '#7d5420') + tuft(130, 660, 1.200, '#7d5420');
  return frame(a, { pre: 'NOTHING TO SEE HERE. TURN AROUND.', title: 'BIG SKY', size: 82, tag: 'Please Leave', bg: '#5a2c19', accent: '#ffb35c', seed: 6, ls: 5 });
}

/* ───────── High Command: powder, shorts, traffic ───────── */
function highcmd() {
  let a = sky(['#f26b21', '#f78a35', '#fbab55', '#fdcf86', '#fff0c9'], 600, 0, 460, 9) + rays(120, 118, 700, 26, '#fff0c9', .14, .05) + rings(120, 118, 48, 20, ['#fbab55', '#fdcf86', '#fff6df']);
  const m = { lit: '#5a7fb8', shade: '#1f3f77', snow: '#fffaf0', snowShade: '#9fb8dc' };
  a += peak(60, 250, 300, 500, { ...m, lit: '#7f9cc9', shade: '#46659c' }, 41, { snow: .5 }) + peak(560, 232, 320, 500, { ...m, lit: '#7f9cc9', shade: '#46659c' }, 43, { snow: .5 }) + peak(395, 132, 420, 520, m, 47, { snow: .6 }) + peak(222, 196, 360, 520, m, 45, { snow: .56 });
  // aspens
  const r = new RNG(3); let asp = ''; for (let i = 0; i < 46; i++) { const x = 6 + i * 13.200, y = 500 + r.range(-8, 10), k = r.range(.7, 1.150), c = r.pick(['#f6b731', '#f29a1f', '#ffd25c']); asp += Q('#f4e9cd', x - 1.500, y - 8, 3, 26) + P(c, `M${r1(x)} ${r1(y - 44 * k)}q${r1(16 * k)} ${r1(20 * k)} ${r1(9 * k)} ${r1(40 * k)}h${r1(-18 * k)}q${r1(-7 * k)} ${r1(-20 * k)} ${r1(9 * k)} ${r1(-40 * k)}z`); }
  a += firs(51, 0, 600, 508, 70, 24, '#16305c') + asp;
  // slope
  a += Q('#16305c', 0, 500, 600, 60) + P('#fffaf0', 'M0 500Q160 470 600 560V670H0z') + P('#cfdcf0', 'M0 560Q200 520 600 636V670H0z') + P('#9fb8dc', 'M120 670Q260 600 600 656V670z');
  // I-70
  a += P('#46597f', 'M0 612Q120 596 250 640L236 670H0z') + B('#ffd25c', 2, 'M0 632Q110 616 226 654', 'stroke-dasharray="12 9"');
  const car = (x: number, y: number, c: string, rot = 0, box = false) => G(`translate(${x} ${y}) rotate(${rot})`, P(dark(c, .25), 'M-20 0V-10Q-16 -14 -10 -14L-4 -24H12L18 -13H24V0z'), P(c, 'M-20 -4V-10Q-16 -14 -10 -14H24V-4z'), P('#d9ecf5', 'M-5 -14l5-8h4v8zM6 -22h5l4 8h-9z'), O(INK, -11, 0, 5), O(INK, 14, 0, 5), O('#ff4b3a', -20, -8, 2.500), box ? Q('#2a2a33', -6, -30, 22, 5, 2) : L('#f4e9cd', 2, 'M-8 -27l26-1'));
  a += car(34, 622, '#d7263d', -4) + car(88, 620, '#58b04a', 4, true) + car(142, 630, '#e8d8b0', 12) + car(196, 646, '#f26b21', 18, true) + car(28, 648, '#3b86b8', -4, true) + car(84, 648, '#f6b731', 4);
  // gondola
  a += B(INK, 2.500, 'M-5 300Q300 262 605 152') + at(98, 288, .86, L(INK, 3, 'M0 0V22M-10 0h20'), cut('#58b04a', 'M-26 22h52l8 30-8 26h-52l-8-26z', P('#2f7a33', 'M6 10h40v80H6z')), P('#e6f2f0', 'M-24 30h20v20h-26zM2 30h20l6 20H2z')) + at(508, 187, .7, L(INK, 3, 'M0 0V22M-10 0h20'), cut('#58b04a', 'M-26 22h52l8 30-8 26h-52l-8-26z', P('#2f7a33', 'M6 10h40v80H6z')), P('#e6f2f0', 'M-24 30h20v20h-26zM2 30h20l6 20H2z'));
  // powder spray
  a += P('#fff', 'M196 560Q150 520 158 470Q176 500 196 494Q190 460 214 430Q220 474 246 480Q262 452 288 450Q276 490 300 520Q330 560 360 590Q260 600 196 560z') + P('#cfdcf0', 'M206 566Q180 536 184 506Q206 528 226 520Q236 500 250 496Q256 530 286 552Q300 570 320 586Q250 590 206 566z'); for (const [x, y, k] of [[150, 440, 5], [180, 416, 7], [226, 404, 5], [268, 424, 6], [140, 484, 6], [300, 436, 4]]) a += O('#fff', x, y, k);
  // skier in shorts
  a += G('translate(372 470) rotate(14) scale(1.380)', L('#17233f', 7, 'M-92 56Q0 66 98 40Q108 36 110 28') + L('#c6ff4a', 3, 'M-88 53Q0 63 94 38') + L('#17233f', 7, 'M-78 70Q14 78 112 50Q122 46 124 38') + L('#ff5fa2', 3, 'M-74 67Q14 75 108 48'),
    L('#2a2a33', 13, 'M2 34L6 54') + L('#3a3a46', 13, 'M22 42L26 62') + Q('#e8740c', -4, 40, 13, 5) + Q('#e8740c', 16, 48, 13, 5),
    L('#c98256', 13, 'M22 -4L2 32') + L('#e6a578', 14, 'M36 2L22 40') + P('#58b04a', 'M-16 -34L14 -40L50 -4L38 14L8 6L-12 -8z') + P('#2f7a33', 'M-16 -34L0 -37L26 8L8 6L-12 -8z'),
    cut('#f26b21', 'M-22 -28Q-30 -64 0 -92L36 -84Q34 -50 20 -32z', P('#b8430f', 'M-40 -20V-90L-4 -96Q-14 -60 4 -28z'), P('#fff0c9', 'M-34 -58L40 -50V-42L-36 -50z')),
    L('#b8430f', 13, 'M2 -82L-22 -58') + L('#17233f', 8, 'M-26 -54L-28 -52') + L('#17233f', 3, 'M-28 -56L-84 -8') + L('#f26b21', 14, 'M28 -78L52 -62') + L('#17233f', 9, 'M58 -62L66 -66') + L('#17233f', 3, 'M66 -70L42 14'),
    P('#e6a578', 'M14 -98h16v16H14z') + O('#e6a578', 26, -108, 15, 16) + P('#f0c060', 'M10 -106Q-12 -100 -24 -112Q-16 -86 8 -88Q18 -90 18 -100z') + P('#1f3f77', 'M8 -106Q4 -130 26 -130Q46 -130 42 -112L10 -104z') + O('#fffaf0', 24, -132, 6) + P('#f4e9cd', 'M22 -116h22v11H24z') + P('#ff5fa2', 'M26 -114h16v7H27z') + L('#7a3b22', 2.500, 'M30 -98q5 4 9 0'));
  return frame(a, { pre: 'EXPECT DELAYS ON I-70', title: 'HIGH COMMAND', size: 63, tag: 'Shorts Are Appropriate in All Weather', bg: '#17305c', accent: '#ffb35c', seed: 7, ls: 1 });
}

/* ───────── The House: neon and a man in a cape ───────── */
function house() {
  const nav = '#141233', mag = '#ff3ea5', yel = '#ffcf33', teal = '#29d6d0';
  let a = sky(['#0e0c26', '#1d1748', '#46206f', '#92307f', '#ee5c84'], 600, 0, 470, 10);
  const r = new RNG(8); for (let i = 0; i < 60; i++) a += Q('#fff4dc', r.int(20, 580), r.int(20, 260), r.chance(.2) ? 3 : 2, 2);
  a += P('#fff0b8', 'M92 292L60 0H128z', 'opacity=".28"') + P('#fff0b8', 'M92 292L80 0H106z', 'opacity=".45"');
  a += ridge('#3a1d5c', 15, 600, 432, 20, 500, 16);
  a += P('#2b2560', 'M92 292L196 478H-12z') + P('#191640', 'M92 292L196 478H104z') + B(teal, 1.500, 'M92 292L-12 478M92 292L196 478') + B('#4a3f96', 1.500, 'M66 338h52M48 370h88M30 402h124M12 434h160');
  const tw = (x: number, w: number, h: number, c: string, s: number) => Q(c, x, 480 - h, w, h) + Q(dark(c, .4), x + w * .6, 480 - h, w * .4, h) + windows(s, x, 480 - h, w, h, s % 2 ? yel : '#ff9ccf', 5, 5, .6);
  a += tw(196, 44, 130, '#51327f', 3) + tw(244, 56, 180, '#64347f', 4) + tw(500, 50, 170, '#51327f', 5) + tw(546, 60, 120, '#64347f', 6);
  a += P(nav, 'M452 470l8-190h12l8 190z') + P('#fff0c9', 'M456 470l8-190h4l-4 190z') + P(mag, 'M438 262h56l-10 20h-36z') + P('#a81f6d', 'M466 262h28l-10 20h-18z') + Q(yel, 436, 256, 60, 7) + Q('#fff0c9', 464, 214, 4, 42);
  // ferris wheel
  a += `<circle cx="360" cy="392" r="62" fill="none" stroke="${teal}" stroke-width="4"/>` + B(teal, 1.500, Array.from({ length: 8 }, (_, i) => { const t = i / 8 * Math.PI; return `M${r1(360 - Math.cos(t) * 62)} ${r1(392 - Math.sin(t) * 62)}L${r1(360 + Math.cos(t) * 62)} ${r1(392 + Math.sin(t) * 62)}`; }).join('')) + Array.from({ length: 16 }, (_, i) => O(i % 2 ? yel : mag, 360 + Math.cos(i / 8 * Math.PI) * 62, 392 + Math.sin(i / 8 * Math.PI) * 62, 5)).join('') + L(teal, 4, 'M360 392L334 478M360 392L386 478');
  // strip floor
  a += Q('#221a4c', 0, 474, 600, 200) + P('#2f2466', 'M250 474h100L520 670H80z') + B(yel, 5, 'M300 480v10M300 502v16M300 534v22M300 576v30M300 628v34') + Q(mag, 0, 474, 600, 5) + Q(teal, 0, 482, 600, 2.500);
  for (const [x, y, w, c] of [[30, 520, 90, mag], [440, 540, 120, teal], [60, 580, 70, yel], [470, 592, 80, mag], [120, 624, 60, teal]] as [number, number, number, string][]) a += Q(c, x, y, w, 3, 1.500);
  // googie sign
  const bulbs = (x0: number, y0: number, x1: number, y1: number, k: number) => Array.from({ length: k }, (_, i) => O('#fff4dc', x0 + (x1 - x0) * i / (k - 1), y0 + (y1 - y0) * i / (k - 1), 3)).join('');
  a += Q('#f4e9cd', 112, 250, 12, 400) + Q('#a89f8d', 119, 250, 5, 400) + Q('#f4e9cd', 176, 250, 12, 400) + Q('#a89f8d', 183, 250, 5, 400);
  a += G('translate(150 250)', P(dark(mag, .45), 'M-112 -58L130 -70L102 66L-92 72z'), P(mag, 'M-118 -64L124 -76L96 60L-98 66z'), P(nav, 'M-106 -54L110 -65L86 50L-89 55z'), bulbs(-112, -59, 117, -71, 14), bulbs(-93, 60.5, 91, 55, 11), bulbs(-112, -59, -93, 60, 7), bulbs(117, -71, 91, 55, 7), G('rotate(-3)', T('FABULOUS', 0, -26, 25, yel, { ls: 1 }), T('THE HOUSE', 0, 7, 32, '#fff4dc'), T('EVENTUALLY WINS', 0, 32, 17, teal, { ls: 1 })));
  const star = (x: number, y: number, k: number, c: string) => at(x, y, k, P(c, 'M0 -50L8 -10L36 -34L12 -6L50 0L12 7L34 34L7 11L0 50L-7 11L-34 34L-12 7L-50 0L-12 -6L-36 -34L-8 -10z'));
  a += star(150, 146, 1.150, yel) + star(150, 146, .6, '#fff4dc');
  a += G('translate(150 372)', P(dark(yel, .35), 'M-78 -40H88V22H58l16 26-52-26H-78z'), P(yel, 'M-84 -46H82V16H50l16 28-50-28H-84z'), T('SHRIMP 99¢', 0, -14, 25, nav), T('DO NOT ASK', 0, 7, 16, '#a81f6d', { ls: 1 }));
  const palm = (x: number, y: number, k: number) => at(x, y, k, L('#1a1030', 9, 'M0 0Q8 -80 -4 -170'), P('#1a1030', 'M-4 -170Q-50 -210 -78 -160Q-50 -180 -12 -164Q-60 -160 -62 -112Q-44 -150 -6 -160Q-16 -120 0 -100Q10 -130 2 -160Q40 -150 50 -110Q56 -156 6 -168Q50 -182 74 -154Q56 -206 0 -174Q-8 -210 -40 -216Q-10 -196 -4 -170z'), L(mag, 2, 'M3 -6Q11 -80 0 -165'));
  a += palm(560, 640, 1.150) + palm(36, 630, 1);
  // the entertainer
  const w = '#fff4dc', ws = '#b9a7cf';
  a += P('#fff0b8', 'M404 648L300 0H470L520 648z', 'opacity=".16"') + O('#ffe27a', 436, 640, 108, 15) + O('#fff4c4', 436, 640, 80, 10) + at(436, 640, 1.420,
    P('#a81f6d', 'M-34 -172Q-94 -120 -88 -26Q-40 -44 0 -26Q40 -44 84 -30Q96 -110 32 -172z') + P(mag, 'M-34 -172Q-94 -120 -88 -26Q-62 -38 -36 -36L-20 -150z') + P(yel, 'M-88 -26Q-62 -38 -36 -36L-36 -30Q-62 -31 -88 -19zM84 -30Q60 -40 40 -38V-32Q60 -33 84 -23z'),
    P(w, 'M-24 -96L-52 0H-14L0 -66z') + P(ws, 'M24 -96L48 0H12L0 -66L4 -96z') + P(mag, 'M-42 -34L-52 0H-34zM40 -28L48 0H32z') + Q(INK, -54, -4, 40, 7, 3) + Q(INK, 12, -4, 40, 7, 3),
    cut(w, 'M-32 -172Q0 -182 32 -172L24 -88H-24z', P(ws, 'M8 -190H50V-80H12z'), P('#d99a6c', 'M-13 -184L0 -122L13 -184z'), O(yel, -18, -150, 3), O(yel, -16, -138, 3), O(yel, 19, -150, 3), O(yel, 17, -138, 3)),
    P(yel, 'M-27 -100H27L24 -86H-24z') + O(mag, 0, -93, 9, 7) + O(w, 0, -93, 4, 3),
    L(w, 15, 'M-26 -164L-52 -194') + L(w, 14, 'M-54 -196L-66 -228') + P(yel, 'M-76 -222l18-6 3 8-18 7z') + L('#d99a6c', 9, 'M-68 -236L-70 -244L-68 -256') + L(ws, 15, 'M27 -164L48 -142') + L(ws, 13, 'M48 -140L30 -152') + O('#b8754e', 24, -156, 7) + Q(INK, 14, -176, 5, 22, 2) + O('#6b6b78', 15, -180, 6),
    P(w, 'M-20 -170L-24 -196L-10 -182zM20 -170L24 -196L10 -182z') + P('#b8754e', 'M-9 -192h18v14q-9 8-18 0z') + O('#d99a6c', 0, -206, 17, 20) + P('#b8754e', 'M4 -226Q20 -220 17 -200Q14 -188 0 -186Q10 -200 4 -226z') + P(INK, 'M-19 -204Q-28 -240 -4 -246Q30 -252 30 -230Q28 -220 18 -222L20 -196L14 -198L13 -214Q2 -214 -4 -224Q-10 -212 -13 -212L-13 -196z') + P('#4a4a8a', 'M-14 -238Q0 -248 20 -240Q4 -240 -10 -230z') + P('#ffcf33', 'M-15 -211h13v8q-10 3-13-3zM2 -211h13q0 8-13 8z') + L('#7a3324', 2.500, 'M-5 -193q6 3 10-2'));
  return frame(a, { pre: 'CHECKOUT IS NOT AVAILABLE', title: 'THE HOUSE', size: 80, tag: 'There Are No Clocks Here', bg: '#1a1238', accent: '#ffcf33', seed: 8, ls: 1 });
}


/* ───────── minors ───────── */
/** one very large potato, centred, ~260 wide */
export function potato(c = '#c9925a', x = ''): string {
  return cut(c, 'M-128 6Q-140 -62 -78 -84Q-26 -106 40 -88Q124 -74 130 -6Q134 62 62 78Q-10 94 -72 76Q-120 60 -128 6z', P(dark(c, .3), 'M140 -80Q100 -10 60 20Q-10 62 -120 48V110H150z'), P(lite(c, .35), 'M-104 -34Q-84 -72 -30 -78Q-60 -58 -84 -20z'), [[-60, -20], [10, -48], [70, -14], [-20, 34], [44, 40], [-86, 30], [96, 26]].map(([px, py]) => L(dark(c, .5), 4, `M${px - 9} ${py}q9 8 18 0`) + L(lite(c, .3), 2.500, `M${px - 7} ${py - 5}q7 5 14 0`)).join(''), x);
}
function spuds() {
  let a = rays(300, 290, 700, 28, '#f3c766', 1) + '' ; a = Q('#e9a93a', 0, 0, 600, 670) + a + rings(300, 290, 120, 40, ['#f7d583', '#fbe6ae', '#fff4d2']);
  a += cloud(90, 110, 180, '#fff4d2', '#f0c06a') + cloud(520, 90, 200, '#fff4d2', '#f0c06a');
  a += ridge('#b0774f', 31, 600, 424, 22, 520, 12) + hills('#8f9a4a', 600, 670, [[120, 462], [330, 448], [600, 470]]);
  a += at(470, 470, 1, Q('#a3321e', -40, -56, 60, 56), Q('#6e1f17', 0, -56, 20, 56), P('#f4e9cd', 'M-46 -54L-34 -82H-6L6 -54z'), P('#c9b58a', 'M-6 -82L6 -54H20L10 -82z'), Q('#f4e9cd', -28, -28, 20, 28), L('#a3321e', 2, 'M-28 -28l20 28M-8 -28l-20 28'), Q('#c3ccd2', 34, -96, 28, 96), Q('#8d99a4', 50, -96, 12, 96), P('#dfe4e6', 'M34 -96a14 14 0 0 1 28 0z'));
  a += firs(61, 20, 150, 470, 56, 8, '#4f5f2e', '#7d8a3a');
  a += P('#7a4a26', 'M0 490Q300 470 600 494V670H0z'); let d = ''; for (let i = -12; i < 12; i++) d += `M${300 + i * 22} 480L${311 + i * 22} 480L${300 + (i + .5) * 92} 670L${300 + i * 92} 670z`; a += cut('#7a4a26', 'M0 490Q300 470 600 494V670H0z', P('#9c6434', d));
  for (let i = 0; i < 26; i++) { const x = 20 + (i % 9) * 70 + (i > 8 ? 30 : 0), y = i > 17 ? 632 : i > 8 ? 570 : 520, k = i > 17 ? 1 : i > 8 ? .7 : .45; if (x > 150 && x < 460 && i < 18) continue; a += at(x, y, k, P('#5f8f3e', 'M0 4Q-26 0 -28 -18Q-10 -18 0 0Q-12 -24 0 -36Q14 -24 2 0Q12 -18 28 -18Q26 0 0 4z'), O('#fff4dc', 0, -34, 4), O('#f3bd45', 0, -34, 1.500)); }
  // parade float
  a += O('#4a2a15', 300, 616, 220, 16) + Q('#2f6d8a', 96, 520, 408, 58, 4) + Q('#1f4a63', 96, 556, 408, 22, 4) + P('#f4e9cd', Array.from({ length: 13 }, (_, i) => `M${100 + i * 31} 520h29q-2 24-14.500 26q-12.500-2-14.500-26z`).join('')) + P('#2f6d8a', 'M504 524h40q34 6 38 34v20h-78z') + P('#d9ecf5', 'M512 532h26q18 4 24 22h-50z');
  for (const x of [158, 250, 420, 540]) a += O(INK, x, 588, 27) + O('#f4e9cd', x, 588, 13) + O('#2f6d8a', x, 588, 6);
  a += at(300, 408, 1.420, potato()) + O('#5b3a1e', 300, 520, 150, 8);
  a += at(300, 286, 1.200, P('#8d6414', 'M-62 0L-74 -58L-40 -30L-22 -76L0 -34L22 -76L40 -30L74 -58L62 0z'), P('#ffcf4a', 'M-62 0L-74 -58L-40 -30L-22 -76L0 -34V0z'), P('#e0a21f', 'M0 0V-34L22 -76L40 -30L74 -58L62 0z'), Q('#f4e9cd', -62, -6, 124, 13, 4), ...[-74, -22, 22, 74].map((x, i) => O('#c9925a', x, i % 3 ? -80 : -62, 9, 7)), O('#a3321e', 0, -14, 7), O('#2f6d8a', -32, -12, 5), O('#2f6d8a', 32, -12, 5));
  return frame(a, { pre: 'ONE EXPORT. NO REGRETS.', title: 'THE DUCHY', size: 78, tag: 'Mind the Starch', bg: '#4a2a15', accent: '#ffcf4a', seed: 9, ls: 2 });
}
/** Sasquatch mid-stride, facing right, feet y=0, ~300 tall */
export function sasquatch(f = '#5a3a24'): string {
  return P(dark(f, .35), 'M-30 -120L-66 -70L-104 -8L-78 0L-34 -56L0 -110z') + P(dark(f, .35), 'M10 -210Q50 -180 62 -140Q70 -118 84 -104L74 -92Q50 -104 42 -130L0 -190z')
    + cut(f, 'M-44 -226Q-26 -250 2 -248Q-4 -292 34 -294Q66 -292 66 -258Q64 -240 44 -232Q52 -200 40 -160Q36 -130 28 -112L42 -64L34 -8L62 -6V2H6L8 -62L-14 -104Q-40 -112 -42 -150Q-52 -190 -44 -226z', P(dark(f, .3), 'M-50 -240Q-30 -160 0 -110L10 0H-60V-240z'), P(lite(f, .22), 'M30 -300H70V-240L44 -232Q54 -200 40 -150L30 -210z'))
    + P(f, 'M-34 -222Q-62 -200 -70 -160Q-80 -124 -100 -100L-84 -86Q-58 -106 -50 -146L-18 -196z') + O('#c79a74', 58, -262, 8, 11) + O(INK, 60, -266, 2) + L(INK, 2, 'M56 -253h8') + L(dark(f, .4), 3, 'M-20 -200l-6 14M-6 -170l-6 14M10 -190l-4 14M-26 -160l-6 14M14 -140l-5 12M20 -90l-3 12M22 -50l-3 12');
}
function jefferson() {
  let a = Q('#c8d49a', 0, 0, 600, 670) + rings(330, 210, 60, 58, ['#b9ca88', '#cfdb9e', '#e3e8b8', '#f4f2d2']);
  const trunk = (x: number, w: number, c: string, l: string) => P(c, `M${x - w / 2} -10L${x - w * .62} 560Q${x - w * .7} 610 ${x - w * 1.050} 640H${x + w * 1.050}Q${x + w * .7} 610 ${x + w * .62} 560L${x + w / 2} -10z`) + P(l, `M${x - w / 2} -10L${x - w * .62} 560Q${x - w * .7} 610 ${x - w * 1.050} 640H${x - w * .5}Q${x - w * .3} 600 ${x - w * .22} 540L${x - w * .12} -10z`) + B(c, 2.500, `M${x - w * .36} 0V500M${x - w * .24} 60V560`, 'opacity=".5"');
  for (const [x, w] of [[60, 24], [150, 30], [232, 20], [420, 22], [470, 30], [560, 24]]) a += trunk(x, w, '#a9b87f', '#bccb90');
  a += firs(71, 0, 600, 560, 110, 18, '#8aa566'); for (const [x, w] of [[110, 44], [505, 48], [380, 34]]) a += trunk(x, w, '#8a6248', '#b07f5a');
  a += P('#fbf7d8', 'M250 -10H360L250 640H40z', 'opacity=".32"') + P('#fbf7d8', 'M400 -10H450L420 640H320z', 'opacity=".32"');
  a += hills('#5f7a3a', 600, 670, [[120, 556], [300, 574], [480, 552], [600, 566]]) + firs(72, 160, 440, 578, 46, 9, '#4d6a34');
  a += O('#3c5226', 300, 612, 120, 12) + at(296, 612, 1.160, sasquatch('#6b4226'));
  a += trunk(18, 92, '#5a3020', '#8a4d30') + trunk(588, 104, '#5a3020', '#8a4d30');
  a += hills('#33471f', 600, 670, [[90, 622], [220, 640], [420, 636], [600, 612]]);
  const fern = (x: number, y: number, k: number, c: string) => at(x, y, k, ...[-58, -34, -10, 14, 38, 60].map(r => G(`rotate(${r})`, P(c, 'M0 0Q-13 -36 0 -84Q13 -36 0 0z'), B('#33471f', 1.500, 'M0 0V-76M0 -20l-8-7M0 -20l8-7M0 -36l-9-8M0 -36l9-8M0 -52l-7-7M0 -52l7-7'))));
  a += fern(86, 654, 1.100, '#7da048') + fern(176, 660, .8, '#5f8a3a') + fern(500, 652, 1.150, '#7da048') + fern(414, 662, .75, '#5f8a3a');
  // secession sign
  a += Q('#4a2c1a', 440, 470, 9, 150) + Q('#4a2c1a', 526, 470, 9, 150) + G('rotate(-2 488 470)', Q('#2e1a0f', 426, 434, 128, 84, 5), Q('#5b6e3a', 422, 430, 128, 84, 5), `<rect x="428" y="436" width="116" height="72" rx="3" fill="none" stroke="#e8d9a0" stroke-width="2.500"/>`, T('YOU ARE NOW', 486, 454, 12, '#e8d9a0'), T('LEAVING', 486, 476, 22, '#e8d9a0'), T('PLEASE ACKNOWLEDGE', 486, 494, 9.500, '#e8d9a0'));
  // the seal: a gold pan with two Xs
  a += O('#8d6414', 102, 126, 56) + O('#ffcf4a', 98, 122, 56) + O('#e0a21f', 98, 122, 43) + P('#b97f16', 'M98 79a43 43 0 0 1 0 86z', 'opacity=".5"') + L(INK, 8, 'M78 104l18 36M96 104l-18 36M103 104l18 36M121 104l-18 36');
  return frame(a, { pre: 'EST. 1941, 1956, 1971, 1998, TUESDAY', title: 'JEFFERSON', size: 78, tag: 'Seceded Again. Notice Us.', bg: '#33471f', accent: '#e8d9a0', seed: 10, ls: 1 });
}
function burners() {
  let a = sky(['#2a1548', '#5a2d82', '#a04a86', '#e2774a', '#f6b765'], 600, 0, 480, 11) + rings(300, 330, 90, 50, ['#ef9152', '#f7ab5c', '#fcc878', '#ffe6ab']);
  const r = new RNG(4); for (let i = 0; i < 36; i++) a += Q('#ffe6ab', r.int(20, 580), r.int(20, 170), 2.500, 2.500);
  a += ridge('#8a3f74', 21, 600, 440, 18, 500, 12) + ridge('#6b2f68', 22, 600, 458, 10, 500, 18) + Q('#e9b878', 0, 478, 600, 200) + Q('#f3cc92', 0, 478, 600, 12) + hills('#d9a062', 600, 670, [[160, 560], [380, 540], [600, 566]]);
  a += L('#c98a4e', 2, 'M20 600l60-20 40 24 70-30M80 580l-20-40M190 574l50 26 60-24 30 30M420 640l40-40 70 14 50-30M460 600l-16-36M530 614l24 40M240 600l-10 50 60 20');
  // effigy
  const ef = '#4a1f3a', el = '#ffcf6a';
  a += P(ef, 'M234 480h132l-18-46h-96z') + P(el, 'M234 480h20l14-46h-16z') + at(300, 436, 1, L(ef, 13, 'M-26 0L-10 -96M26 0L10 -96M-10 -96L-22 -186M10 -96L22 -186M-22 -186H22M-18 -140H18M-20 -30H20M-22 -186L-70 -250L-62 -312M22 -186L70 -250L62 -312M0 -186V-206'), L(el, 3.500, 'M-29 0L-13 -96L-25 -186L-73 -250L-65 -312'), B(ef, 3, 'M-22 -186L18 -140L-12 -96L24 -30M22 -186L-18 -140L12 -96L-24 -30M-66 -250l12-20M66 -250l-12-20'), P(ef, 'M-17 -206L-13 -248H13L17 -206z'), Q(el, -9, -238, 6, 8), Q(el, 3, -238, 6, 8), L(el, 2.500, 'M-6 -218h12'));
  const flame = (x: number, y: number, k: number) => at(x, y, k, P('#e8402a', 'M-34 0Q-52 -46 -14 -92Q-16 -60 0 -52Q-6 -100 26 -128Q20 -86 42 -70Q58 -30 34 0z'), P('#ff9a2a', 'M-22 0Q-34 -34 -8 -64Q-6 -40 6 -36Q4 -66 22 -86Q20 -56 32 -44Q42 -18 24 0z'), P('#fff0b8', 'M-10 0Q-16 -20 0 -40Q4 -24 10 -22Q12 -36 16 -44Q26 -16 14 0z'));
  a += flame(256, 482, .9) + flame(344, 482, 1) + flame(300, 484, .8) + flame(232, 126, .34) + flame(364, 126, .34); for (let i = 0; i < 40; i++) a += O(i % 3 ? '#ffcf6a' : '#ff7a3a', 300 + r.range(-150, 150), r.range(60, 420), r.range(1, 3));
  const dust = (x: number, y: number, w: number) => cloud(x, y, w, '#f6d9a8', '#dfae72'); a += dust(60, 486, 260) + dust(540, 482, 280);
  // sheep bus + duck art car
  a += at(116, 560, 1, P('#fff4dc', 'M-70 -10Q-90 -30 -66 -46Q-70 -76 -34 -70Q-18 -92 8 -74Q38 -88 48 -62Q76 -58 66 -32Q80 -14 60 -8z'), P('#d9b9c9', 'M-70 -10Q-40 -24 0 -20Q50 -22 66 -32Q80 -14 60 -8z'), O('#3a2030', 72, -56, 15, 19), O('#fff4dc', 76, -60, 3), O('#fff4dc', 72, -76, 12, 7), O(INK, -40, -4, 13), O(INK, 34, -4, 13), O('#ff5fa2', -40, -4, 6), O('#ff5fa2', 34, -4, 6), Q('#29d6d0', -48, -48, 18, 14, 3), Q('#29d6d0', -22, -48, 18, 14, 3), Q('#29d6d0', 4, -48, 18, 14, 3));
  // stilt walkers
  const stilt = (x: number, y: number, k: number, c: string, c2: string) => at(x, y, k, L('#3a1a30', 5, 'M-14 0L-6 -96M20 -2L10 -96'), P(c, 'M-18 -96Q-30 -30 -34 -20L-6 -30zM22 -96Q36 -30 40 -20L8 -30z'), P(c2, 'M-16 -168H20L24 -92H-20z'), P(dark(c2, .35), 'M6 -168H20L24 -92H6z'), L('#c98256', 8, 'M-14 -162L-44 -186M18 -162L50 -194'), L('#ffcf6a', 3, 'M-44 -230V-180M50 -238V-188'), flame(-44, -226, .16), flame(50, -234, .16), O('#c98256', 2, -186, 13, 15), P('#3a1a30', 'M-14 -188h32v8h-32z'), O('#29d6d0', -4, -184, 6), O('#29d6d0', 9, -184, 6), P(c, 'M-12 -194L-30 -224L-10 -210L-6 -236L4 -210L20 -234L18 -208L36 -216L16 -194z'));
  a += stilt(456, 636, 1.220, '#29d6d0', '#c0307e') + stilt(540, 612, .8, '#ffcf6a', '#5a2d82');
  a += at(232, 642, 1.150, cyclist({ shirt: '#ff5fa2', pants: '#29d6d0', skin: '#b8754e', hat: '#5a2d82', hair: '#fff4dc', bike: '#3a1a30' })) + dust(330, 656, 300);
  return frame(a, { pre: 'FIRST THEY BRING GRILLED CHEESE', title: 'THE PLAYA', size: 80, tag: 'Leave No Trace of the Other Army', bg: '#3b1a5a', accent: '#ffcf6a', seed: 11, ls: 2 });
}
function wyoming() {
  // printed like the plate ran out: half colour, half blue pencil
  const pc = '#5f86a8', paper = '#e9e2cf';
  let a = Q(paper, 0, 0, 600, 670); const grid = Array.from({ length: 21 }, (_, i) => `M${i * 30} 0V670M0 ${i * 33}H600`).join('');
  let c = sky(['#7f98a8', '#a9b7b8', '#cfcdb8', '#ecd9ac'], 600, 0, 470, 8) + rings(200, 210, 40, 26, ['#d9d0b0', '#eadfba', '#fbf3d6']);
  const tower = 'M300 190L386 186Q398 300 442 380Q480 430 540 462H150Q214 430 250 376Q288 300 300 190z';
  c += peak(60, 372, 240, 470, { lit: '#8f9ba0', shade: '#6d7a84' }, 5) + ridge('#7b858a', 5, 600, 440, 8, 480, 18);
  c += cut('#a3907a', tower, P('#6f625c', 'M352 180Q364 320 400 400L420 470H560V180z'), B('#5b504c', 3, Array.from({ length: 13 }, (_, i) => { const x = 303 + i * 7; return `M${x} 180Q${x + (i - 6) * 3} 320 ${x + (i - 6) * 13} 420`; }).join('')), P('#7d8a5a', 'M140 470Q300 420 560 450V480H140z'));
  c += hills('#b9a878', 600, 670, [[150, 466], [340, 474], [600, 460]]) + hills('#a08f62', 600, 670, [[200, 520], [420, 500], [600, 520]]) + hills('#857650', 600, 670, [[140, 590], [330, 604], [600, 580]]);
  c += P('#d9cfb0', 'M250 470h10L214 670H40z') + firs(91, 150, 260, 470, 26, 6, '#5a6648');
  const pencil = B(pc, 1, grid, 'opacity=".25"') + B(pc, 2, tower) + B(pc, 2, 'M0 466Q300 480 600 460M0 520Q300 490 600 520M0 590Q300 610 600 580') + B(pc, 1.500, Array.from({ length: 7 }, (_, i) => `M${304 + i * 13} 190Q${304 + i * 13 + (i - 3) * 4} 320 ${304 + i * 13 + (i - 3) * 20} 420`).join('')) + `<circle cx="470" cy="130" r="42" fill="none" stroke="${pc}" stroke-width="2"/>` + T('sun?', 470, 136, 18, pc, { w: 500 }) + L(pc, 2, 'M536 300l-60 14M536 300l-54-12') + T('is this real', 520, 284, 17, pc, { w: 500 }) + T('check with someone', 500, 560, 17, pc, { w: 500 }) + T('from there', 500, 580, 17, pc, { w: 500 });
  a += pencil + cut('none', 'M0 0H398L376 60L402 130L372 210L396 300L370 380L404 470L378 560L400 670H0z', c);
  a += L('#c9bfa4', 2, 'M398 0L376 60L402 130L372 210L396 300L370 380L404 470L378 560L400 670');
  // a man in a hat (fence post)
  a += O('#6b5d3c', 176, 628, 74, 8) + at(166, 630, 1.300, cut('#a58662', 'M-16 0L-14 -170Q0 -178 14 -170L17 0z', Q('#6b5138', 4, -180, 20, 184), B('#6b5138', 2, 'M-8 -150V-60M-3 -110V-20M-10 -40V-6')), O('#4a3626', -5, -132, 3.500, 4.500), O('#4a3626', 7, -132, 3.500, 4.500), L('#4a3626', 2.500, 'M-5 -112q6 3 12-1'), P('#5c4636', 'M-44 -164Q0 -150 44 -164Q34 -176 20 -174Q22 -206 8 -208Q0 -202 -8 -208Q-22 -206 -20 -174Q-34 -176 -44 -164z'), P('#3b2c24', 'M4 -205Q22 -206 20 -174Q34 -176 44 -164Q22 -156 4 -156z'), B('#c9a24a', 4, 'M-20 -178Q0 -172 20 -178'), P('#a3321e', 'M-16 -100Q0 -90 17 -100L19 -88L4 -66L-16 -88z'), P('#6e1f17', 'M4 -94Q12 -96 17 -100L19 -88L4 -66z'));
  a += B('#4b4038', 2, 'M-5 520Q80 536 150 512M182 512Q290 540 390 516M-5 560Q80 574 150 552M184 552Q290 580 384 556');
  a += G('translate(300 48)', Q('#4b5a66', -196, -20, 200, 34, 3), T('ARTIST’S IMPRESSION', -96, 4, 16, '#f4e9cd', { ls: 1 }));
  return frame(a, { pre: 'IF FOUND, PLEASE RETURN TO MAP', title: 'WYOMING?', size: 80, tag: 'Citation Needed', bg: '#3b3f45', accent: '#e2cf9a', seed: 12, ls: 2 });
}
/** seated raccoon, front on, ~200 tall, base y=0 */
export function raccoon(f = '#8b857c', extra = ''): string {
  const d = '#2c2830', l = '#e9e2d2';
  return P(dark(f, .1), 'M40 -20Q104 -10 112 -62Q116 -96 92 -104Q96 -76 78 -60Q60 -46 40 -46z') + P(d, 'M60 -47Q70 -48 78 -60L98 -36Q88 -20 72 -16zM92 -82Q96 -96 92 -104Q110 -98 113 -76z')
    + cut(f, 'M-58 0Q-70 -90 -30 -120H30Q70 -90 58 0z', P(dark(f, .35), 'M18 -130H80V0H10Q40 -60 18 -130z'), O(l, 0, -34, 30, 46), O(dark(l, .18), 14, -30, 18, 44))
    + P(d, 'M-52 0Q-58 -16 -34 -16Q-14 -14 -16 0zM52 0Q58 -16 34 -16Q14 -14 16 0z') + extra
    + P(f, 'M-62 -200Q-74 -236 -44 -232L-18 -212zM62 -200Q74 -236 44 -232L18 -212z') + P('#4a3f46', 'M-56 -206Q-62 -226 -44 -224L-30 -212zM56 -206Q62 -226 44 -224L30 -212z')
    + cut(f, 'M0 -222Q48 -224 64 -186Q74 -154 44 -132Q22 -112 0 -110Q-22 -112 -44 -132Q-74 -154 -64 -186Q-48 -224 0 -222z', P(dark(f, .25), 'M14 -230H90V-100H10Q40 -160 14 -230z'), P(l, 'M-66 -186Q-34 -206 -8 -190L-14 -178Q-40 -188 -68 -168zM66 -186Q34 -206 8 -190L14 -178Q40 -188 68 -168z'), P(d, 'M-74 -170Q-40 -194 -12 -178Q-8 -160 -22 -148Q-48 -136 -76 -142zM74 -170Q40 -194 12 -178Q8 -160 22 -148Q48 -136 76 -142z'), P(l, 'M-22 -146Q0 -168 22 -146Q30 -120 0 -106Q-30 -120 -22 -146z'), P(d, 'M-5 -230H5L3 -176H-3z'))
    + O(l, -30, -164, 9) + O(INK, -28, -163, 6) + O('#fff', -26, -166, 2) + O(l, 30, -164, 9) + O(INK, 32, -163, 6) + O('#fff', 34, -166, 2) + P(INK, 'M-10 -148Q0 -154 10 -148Q8 -138 0 -136Q-8 -138 -10 -148z') + L(INK, 2.500, 'M0 -136v7q-8 8-15 2M0 -129q8 8 15 2');
}
export function goose(c = '#8a7a66'): string {
  return L('#3a2c22', 4, 'M-8 0V-24M12 0V-24') + P('#3a2c22', 'M-8 0h-12l12-6zM12 0H0l12-6z') + cut(c, 'M-70 -58Q-30 -84 20 -74Q44 -66 40 -42Q34 -18 0 -18Q-44 -18 -70 -58z', P(dark(c, .35), 'M-70 -50Q-20 -20 40 -40V0H-70z'), P(lite(c, .3), 'M20 -80Q50 -60 36 -30L20 -36z')) + L(dark(c, .45), 2.500, 'M-46 -56q24 10 50 6M-36 -46q20 8 40 5') + L('#1c1a1e', 13, 'M28 -58Q48 -84 38 -112') + O('#1c1a1e', 42, -118, 11, 9) + P('#f4e9cd', 'M34 -116q4 12 12 6l-2-10z') + P('#1c1a1e', 'M50 -122l16 3-15 5z') + O('#fff', 45, -121, 1.800);
}
function wild() {
  let a = sky(['#101a30', '#1b2b48', '#2f4562', '#57708a', '#9db0ac'], 600, 0, 500, 10) + rings(420, 160, 62, 28, ['#24395a', '#3b5472', '#f4ecd0']) + O('#dcd2b4', 400, 146, 11) + O('#dcd2b4', 436, 180, 16, 13);
  const r = new RNG(14); for (let i = 0; i < 40; i++) a += Q('#dfe4d8', r.int(20, 580), r.int(20, 260), 2, 2);
  a += ridge('#33475c', 18, 600, 420, 26, 510, 10) + firs(81, 0, 600, 500, 80, 22, '#22334a');
  // motel
  a += Q('#5a6470', 250, 420, 350, 90) + P('#3b4450', 'M240 420h370v-14H250z') + Q('#444c58', 250, 480, 350, 30); for (let i = 0; i < 5; i++) a += Q('#2b323d', 268 + i * 66, 440, 24, 52) + Q(i === 1 ? '#ffd76a' : '#39424e', 298 + i * 66, 444, 26, 22) + (i === 3 ? L('#2b323d', 3, 'M494 442l28 26M522 442l-28 26') : '');
  a += Q('#2b323d', 80, 230, 10, 290) + Q('#2b323d', 156, 230, 10, 290) + G('rotate(-4 120 210)', P('#7e2b22', 'M36 140H214V254H36z'), P('#b8402e', 'M30 134H208V248H30z'), T('NO VACA', 118, 176, 34, '#ffe9b0'), T('NCY EVER', 126, 208, 30, '#ffe9b0'), Q('#22334a', 40, 218, 158, 22), T('POOL: GEESE', 119, 234, 16, '#8fd6d0'), L('#22334a', 3, 'M96 150l8 22M182 188l-8 16')) + P('#ffcf4a', 'M30 132q60-50 150-22l-6-18 44 30-46 26 4-16q-80-24-146 0z');
  a += Q('#2a3442', 0, 506, 600, 170) + Q('#384454', 0, 506, 600, 10) + B('#c9b04a', 4, 'M0 560H120M480 560H600');
  // dumpster dais
  a += O('#18202c', 330, 652, 210, 14) + cut('#3f6b52', 'M150 520H510L494 646H166z', P('#28483a', 'M400 510H520V660H380z'), B('#28483a', 5, 'M210 520l6 130M276 520l3 130M342 520l0 130M408 520l-3 130M464 520l-6 130')) + Q('#5b8f6e', 140, 508, 380, 18, 4) + Q('#28483a', 400, 508, 120, 18, 4) + T('CITY HALL', 330, 598, 40, '#f4ecd0', { ls: 3 });
  a += at(330, 512, 1.250, raccoon('#8b857c', P('#e8740c', 'M-46 -112L46 -124L40 -112L-52 -4L-60 -20z') + P('#a84e08', 'M10 -119L46 -124L40 -112L2 -62z') + T('MAYOR', 0, 0, 17, '#fff4dc', { x: 'transform="translate(-10 -58) rotate(-50)"' })), P('#26262e', 'M-34 -262h68v44h-68z'), P('#44444f', 'M-34 -262h18v44h-18z'), Q('#b8402e', -34, -230, 68, 10), Q('#26262e', -54, -222, 108, 9, 4));
  a += at(94, 640, 1.200, goose()) + flip(548, 634, .95, goose('#7a6e60')) + at(44, 602, .8, goose('#7a6e60'));
  a += flip(210, 510, .5, Q('#c3ccd2', -20, -52, 40, 52, 4), Q('#8d99a4', 4, -52, 16, 52, 4), Q('#a3321e', -20, -36, 40, 18));
  return frame(a, { pre: 'YOU ARE HERE. SORRY.', title: 'NOWHERE', size: 84, tag: 'No Mayor, No Mercy', bg: '#22262e', accent: '#e8a04a', seed: 13, ls: 3 });
}

const map: Record<FactionId, () => string> = { deseret, chaz, dads, stumptown, tech, bigsky, highcmd, house, spuds, jefferson, burners, wyoming, wild };
const cache = new Map<FactionId, string>();
/** WPA-style 3:4 travel poster (viewBox 600x800). Inline it (not <img>) so the page's National Park font applies. */
export function posterSVG(faction: FactionId): string {
  let s = cache.get(faction); if (!s) cache.set(faction, s = (map[faction] ?? wild)()); return s;
}
