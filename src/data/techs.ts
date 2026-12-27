import type { Mods, TechDef } from '@/core/types';
const t = (id: string, name: string, branch: TechDef['branch'], tier: number, cost: number, req: string[], mods: Mods, blurb: string): TechDef => ({ id, name, branch, tier, cost, req, mods, blurb });
/** cost is in research points; a typical early faction makes ~10/turn */
export const TECHS: TechDef[] = [
  t('stretching', 'Stretching First', 'war', 1, 30, [], { meleeAtkPct: .05 }, 'Nobody over thirty may charge without it.'),
  t('duct_tape', 'Duct Tape Doctrine', 'war', 1, 30, [], { armorFlat: 3 }, 'If it moves and should not, tape. If it does not move and should, also tape.'),
  t('trick_shots', 'Trick Shots', 'war', 2, 55, ['stretching'], { rangedDmgPct: .1, rangePct: .05 }, 'Off the backboard, off the billboard, nothing but neck.'),
  t('stop_signs', 'Stop Sign Metallurgy', 'war', 2, 60, ['duct_tape'], { meleeDefPct: .1, armorFlat: 3 }, 'It says STOP right there on the shield. Legally binding.'),
  t('hype_music', 'Walk-Up Music', 'war', 3, 90, ['trick_shots', 'stop_signs'], { moralePct: .1, chargePct: .1 }, 'Every soldier gets one song. No more "Free Bird".'),
  t('aftermarket', 'Aftermarket Parts', 'war', 4, 130, ['hype_music'], { speedPct: .08, dmgPct: .08 }, 'Cold air intake: +5 horsepower, +50 personality.'),
  t('wikihow', 'Printed Copy of WikiHow', 'war', 5, 190, ['aftermarket'], { siegePct: .25, xpPct: .2 }, 'How to Take a City (with Pictures).'),
  t('final_boss', 'Final Boss Energy', 'war', 6, 270, ['wikihow'], { hpPct: .1, moralePct: .1, meleeAtkPct: .1 }, 'The health bar appears at the bottom of the screen.'),
  t('chore_wheel', 'The Chore Wheel', 'civic', 1, 30, [], { orderFlat: 3, buildCostPct: -.04 }, 'Civilization begins here. So do most civil wars.'),
  t('coupons', 'Coupon Stacking', 'civic', 1, 30, [], { recruitCostPct: -.06 }, 'The fine print did not survive the apocalypse. The coupons did.'),
  t('sourdough', 'Sourdough Starter', 'civic', 2, 55, ['chore_wheel'], { foodPct: .12 }, 'Its name is Clint Yeastwood and it outranks you.'),
  t('zoning', 'Zoning Reform', 'civic', 2, 65, ['coupons'], { buildCostPct: -.08, growthPct: .1 }, 'It took the end of the world, but we did it.'),
  t('loyalty_cards', 'Loyalty Cards', 'civic', 3, 90, ['sourdough', 'zoning'], { incomePct: .1, tradePct: .1 }, 'Buy nine provinces, get the tenth free.'),
  t('spreadsheet', 'The Spreadsheet', 'civic', 4, 130, ['loyalty_cards'], { upkeepPct: -.08, researchPct: .15 }, 'One person understands it. Protect them at all costs.'),
  t('branding', 'Personal Branding', 'civic', 5, 190, ['spreadsheet'], { cloutFlat: 3, diploFlat: 10 }, 'We are not a warlord. We are a movement.'),
  t('utopia', 'Reasonable Meeting Lengths', 'civic', 6, 270, ['branding'], { incomePct: .15, orderFlat: 8, buildCostPct: -.1 }, 'This could have been an email. Now, at last, it is.'),
  t('road_snacks', 'Road Snacks', 'trail', 1, 30, [], { attritionPct: -.12 }, 'Combos, sunflower seeds, one suspicious egg sandwich.'),
  t('paper_maps', 'Paper Maps', 'trail', 1, 35, [], { moveRangePct: .06 }, 'Nobody can fold them. A small price to pay.'),
  t('caulk', 'Advanced Caulking', 'trail', 2, 55, ['paper_maps'], { moveRangePct: .04, attritionPct: -.05 }, 'Caulk the minivan and float it across.'),
  t('hand_washing', 'Washing Your Hands', 'trail', 2, 60, ['road_snacks'], { attritionPct: -.2, growthPct: .05 }, 'Dysentery hates this one weird trick.'),
  t('cruise_control', 'Cruise Control', 'trail', 3, 90, ['caulk', 'hand_washing'], { moveRangePct: .1 }, 'Set it to 74. Tell no one.'),
  t('scenic_route', 'Local Knowledge', 'trail', 4, 130, ['cruise_control'], { attritionPct: -.15, moralePct: .05 }, 'Turn left where the diner used to be.'),
  t('jerky', 'The Jerky Accords', 'trail', 5, 190, ['scenic_route'], { ammoPct: .2, upkeepPct: -.06, foodPct: .1 }, 'Teriyaki and Original, at last, at peace.'),
  t('manifest', 'Manifest Density', 'trail', 6, 270, ['jerky'], { moveRangePct: .12, garrisonPct: .3, incomePct: .08 }, 'The West was never empty. It was just bad at apartments.'),
];
export const TECH: Record<string, TechDef> = Object.fromEntries(TECHS.map(x => [x.id, x]));

export interface SkillDef { id: string; name: string; icon: string; max: number; mods: Mods; blurb: string; agent?: boolean }
/** Generals: mods apply to their army; each level multiplies. */
export const SKILLS: SkillDef[] = [
  { id: 'loud', name: 'Extremely Loud', icon: '📣', max: 3, mods: { moralePct: .05 }, blurb: 'Does not need the megaphone. Has the megaphone.' },
  { id: 'aux', name: 'Controls the Aux', icon: '🎧', max: 3, mods: { chargePct: .08, speedPct: .03 }, blurb: 'Skips no songs. Accepts no requests.' },
  { id: 'early', name: 'Leaves at 4 a.m.', icon: '⏰', max: 3, mods: { moveRangePct: .07 }, blurb: 'We have to beat traffic. There is no traffic.' },
  { id: 'coupon', name: 'Knows a Guy', icon: '🤝', max: 3, mods: { recruitCostPct: -.06, upkeepPct: -.04 }, blurb: 'The guy also knows a guy.' },
  { id: 'aim', name: 'Good at Darts', icon: '🎯', max: 3, mods: { rangedDmgPct: .07, ammoPct: .08 }, blurb: 'Learned everything at Applebee-adjacent establishments.' },
  { id: 'brawl', name: 'Did Karate Once', icon: '🥋', max: 3, mods: { meleeAtkPct: .06, dmgPct: .04 }, blurb: 'Yellow belt. Dangerous stage.' },
  { id: 'stubborn', name: 'Will Not Ask Directions', icon: '🧱', max: 3, mods: { meleeDefPct: .06, armorFlat: 2 }, blurb: 'We are not lost. We are advancing.' },
  { id: 'cook', name: 'Camp Stove Virtuoso', icon: '🍳', max: 3, mods: { attritionPct: -.12, xpPct: .06 }, blurb: 'One pot. Forty meals. No questions.' },
  { id: 'demo', name: 'Loves Demolition', icon: '🧨', max: 2, mods: { siegePct: .15 }, blurb: 'Open floor plan, whether you like it or not.' },
];
export const SKILL: Record<string, SkillDef> = Object.fromEntries(SKILLS.map(s => [s.id, s]));
export interface CharTraitDef { id: string; name: string; mods: Mods; blurb: string; bad?: boolean }
export const CHAR_TRAITS: CharTraitDef[] = [
  { id: 'gluten', name: 'Gluten-Free', mods: { attritionPct: .06 }, blurb: 'You will hear about it before the battle, during, and after.', bad: true },
  { id: 'podcaster', name: 'Has a Podcast', mods: { cloutFlat: 1, moralePct: -.03 }, blurb: 'Four hours an episode. Two listeners. Both are captives.' },
  { id: 'marathon', name: 'Marathon Runner', mods: { moveRangePct: .06 }, blurb: '26.2 sticker on every shield.' },
  { id: 'theaterkid', name: 'Former Theater Kid', mods: { moralePct: .06 }, blurb: 'Projects from the diaphragm.' },
  { id: 'crypto', name: 'Still Holding', mods: { incomePct: -.02, moralePct: .02 }, blurb: 'It will come back.', bad: true },
  { id: 'eaglescout', name: 'Eagle Scout', mods: { attritionPct: -.1, garrisonPct: .1 }, blurb: 'Can tie forty knots. Will show you.' },
  { id: 'eldest', name: 'Eldest Daughter', mods: { orderFlat: 3, upkeepPct: -.05 }, blurb: 'Has been running logistics since age six.' },
  { id: 'allergies', name: 'Seasonal Allergies', mods: { meleeAtkPct: -.05 }, blurb: 'The sneeze gave away the ambush.', bad: true },
  { id: 'violinist', name: 'Electric Violinist', mods: { moralePct: .05, chargePct: .05 }, blurb: 'Plays in an alternative rock band. The solo is a war crime.' },
  { id: 'drama', name: 'Taught Middle School', mods: { moralePct: .08, meleeDefPct: .04 }, blurb: 'You cannot frighten someone who has done lunch duty.' },
  { id: 'coldplunge', name: 'Cold Plunger', mods: { armorFlat: 2 }, blurb: 'Every morning. Ask them. They hope you ask them.' },
  { id: 'gemini', name: 'Such a Gemini', mods: { diploFlat: -5, dmgPct: .05 }, blurb: 'Two faces, both of them yelling.' },
  { id: 'exec', name: 'Reply-All Offender', mods: { moralePct: -.04 }, blurb: 'Please remove me from this war.', bad: true },
  { id: 'grillmaster', name: 'Grill Whisperer', mods: { attritionPct: -.06, moralePct: .03 }, blurb: 'Tongs clicked twice before every engagement.' },
];
export const CHAR_TRAIT: Record<string, CharTraitDef> = Object.fromEntries(CHAR_TRAITS.map(s => [s.id, s]));
