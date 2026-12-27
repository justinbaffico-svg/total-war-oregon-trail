import type { AbilityId, AgentAction, ChainId, ModKey, Mods, Stance, Trait, Treaty, UnitCat, Weather } from '@/core/types';

/** key -> [label, 'pct' | 'flat', is a positive number good?] */
export const MOD: Record<ModKey, [string, 'pct' | 'flat', boolean]> = {
  incomePct: ['income', 'pct', true], incomeFlat: ['scrip per turn', 'flat', true], foodPct: ['food', 'pct', true], foodFlat: ['food per turn', 'flat', true], growthPct: ['growth', 'pct', true], orderFlat: ['order', 'flat', true],
  cloutFlat: ['clout per turn', 'flat', true], researchPct: ['research', 'pct', true], tradePct: ['trade income', 'pct', true], recruitCostPct: ['recruit cost', 'pct', false], upkeepPct: ['army upkeep', 'pct', false], buildCostPct: ['build cost', 'pct', false],
  moveRangePct: ['movement', 'pct', true], attritionPct: ['attrition', 'pct', false], siegePct: ['siege damage', 'pct', true], garrisonPct: ['garrison strength', 'pct', true], diploFlat: ['relations', 'flat', true], recruitSlots: ['recruit slots', 'flat', true],
  moralePct: ['morale', 'pct', true], meleeAtkPct: ['melee attack', 'pct', true], meleeDefPct: ['melee defense', 'pct', true], dmgPct: ['damage', 'pct', true], rangedDmgPct: ['missile damage', 'pct', true], rangePct: ['range', 'pct', true], armorFlat: ['armor', 'flat', true],
  chargePct: ['charge', 'pct', true], ammoPct: ['ammo', 'pct', true], speedPct: ['speed', 'pct', true], hpPct: ['health', 'pct', true], xpPct: ['experience', 'pct', true],
};
export interface ModLine { text: string; good: boolean }
export function modLines(m: Mods, times = 1): ModLine[] {
  return (Object.entries(m) as [ModKey, number][]).filter(([k, v]) => v && MOD[k]).map(([k, v]) => {
    const [label, kind, up] = MOD[k], n = v * times, abs = kind === 'pct' ? Math.round(Math.abs(n) * 100) + '%' : String(Math.round(Math.abs(n) * 10) / 10);
    return { text: `${n > 0 ? '+' : '−'}${abs} ${label}`, good: n > 0 === up };
  });
}

export const CHAIN_ICON: Record<ChainId, string> = { main: 'flag', barracks: 'sword', range: 'target', garage: 'wagon', workshop: 'hammer', farm: 'food', market: 'scrip', culture: 'music', library: 'book', walls: 'shield', special: 'star' };
export const SKILL_ICON: Record<string, string> = { loud: 'sound', aux: 'music', early: 'clock', coupon: 'treaty', aim: 'target', brawl: 'sword', stubborn: 'shield', cook: 'food', demo: 'fire' };
export const CAT: Record<UnitCat, { name: string; icon: string }> = {
  infantry: { name: 'Infantry', icon: 'sword' }, spear: { name: 'Spears', icon: 'shield' }, ranged: { name: 'Ranged', icon: 'bow' }, cavalry: { name: 'Cavalry', icon: 'horse' }, siege: { name: 'Siege', icon: 'siege' }, monster: { name: 'Monstrous', icon: 'monster' }, support: { name: 'Support', icon: 'support' },
};
export const TRAIT: Record<Trait, [string, string]> = {
  antiCav: ['Anti-cavalry', 'Big damage bonus against anything riding something.'], antiLarge: ['Anti-large', 'Big damage bonus against vehicles and beasts.'], armorPiercing: ['Armor-piercing', 'Ignores much of the target’s armor.'], shielded: ['Shielded', 'Blocks many missiles from the front.'],
  fearsome: ['Fearsome', 'Nearby enemies lose morale.'], inspiring: ['Inspiring', 'Nearby friends keep their nerve.'], medic: ['Medic', 'Patches up nearby friends.'], fire: ['Fire', 'Burns. Bad for morale and flannel.'], frenzy: ['Frenzy', 'Hits harder while winning.'], disciplined: ['Disciplined', 'Holds formation, recovers from fear quickly.'],
  skittish: ['Skittish', 'Runs early.'], stealth: ['Stealthy', 'Hidden in trees until close.'], skirmish: ['Skirmisher', 'Backs away from melee while shooting.'], flying: ['Flying', 'Ignores terrain and walls.'], wallbreaker: ['Wallbreaker', 'Knocks down walls and gates.'], climber: ['Climber', 'Goes over walls without asking.'],
  slowing: ['Slowing', 'Hits leave targets sluggish.'], drunk: ['Drunk', 'Unpredictable. Hard to scare.'], unbreakable: ['Unbreakable', 'Never routs.'], snow: ['Snow-ready', 'No penalty in snow or mountains.'], regenerate: ['Regenerates', 'Slowly heals during battle.'], loot: ['Looters', 'Earns scrip from kills.'], annoying: ['Annoying', 'Enemies fighting them get distracted.'],
};
export const ABILITY: Record<AbilityId, [string, string]> = {
  testudo: ['Testudo', 'Lock shields: huge missile defense, barely moves.'], wedge: ['Wedge', 'Charge deeper into the enemy line.'], adrenaline: ['Adrenaline', 'Faster and stronger for a while, tired after.'], dadJoke: ['Dad Joke', 'Direct morale damage. Groans audible.'], consensus: ['Consensus', 'Steadies nearby friends once everybody agrees.'],
  potluck: ['Potluck', 'Heals nearby friends. Bring a dish.'], doorKnock: ['Door Knock', 'Pins an enemy unit in polite conversation.'], latte: ['Latte', 'Removes fatigue from nearby friends.'], disrupt: ['Disrupt', 'Breaks an enemy formation.'], stampede: ['Stampede', 'Unstoppable run. Do not stand in front.'],
  hotbox: ['Hotbox', 'A cloud that slows everyone in it.'], allIn: ['All In', 'Gamble: big buff or big regret.'], molotovs: ['Molotovs', 'Throws fire at a target area.'], grillSmoke: ['Grill Smoke', 'Blocks missiles in an area.'], speakToManager: ['Speak to the Manager', 'Severe morale damage to one unit.'],
  bassDrop: ['Bass Drop', 'Knocks enemies off their feet.'], honk: ['Honk', 'Scares cavalry and creatures.'], rally: ['Rally', 'Returns routing friends to the fight.'], pivot: ['Pivot', 'Turns on the spot and shoots.'], encore: ['Encore', 'Morale surge for the whole neighborhood.'],
};
export const STANCE: Record<Stance, { name: string; icon: string; text: string }> = {
  normal: { name: 'Standard march', icon: 'walk', text: 'Full movement. No surprises, good or bad.' },
  forcedMarch: { name: 'Forced march', icon: 'run', text: '40% more movement next month. Morale drops, supplies burn faster, and you cannot attack.' },
  camp: { name: 'Make camp', icon: 'tent', text: 'Movement falls to a quarter. Soldiers heal faster, upkeep drops 15%, and the army defends better.' },
  forage: { name: 'Forage', icon: 'food', text: 'Movement falls to 60%. Supplies barely drain in unfriendly country.' },
  ambush: { name: 'Ambush', icon: 'eye', text: 'Movement is halved. Hide behind a billboard and wait for someone to walk past it.' },
};
export const TREATY: Record<Treaty, { name: string; icon: string }> = { war: { name: 'At war', icon: 'war' }, peace: { name: 'Neutral', icon: 'minus' }, nap: { name: 'Non-aggression', icon: 'halt' }, trade: { name: 'Trade partner', icon: 'trade' }, alliance: { name: 'Ally', icon: 'treaty' }, vassal: { name: 'Your vassal', icon: 'flag' }, overlord: { name: 'Your overlord', icon: 'flag' } };
export const TAX = [
  { name: 'None', text: 'No tax income. Order +14.', order: 14, mult: 0 }, { name: 'Low', text: '60% of normal income. Order +7.', order: 7, mult: .6 }, { name: 'Normal', text: 'The going rate.', order: 0, mult: 1 }, { name: 'High', text: '135% of normal income. Order −14. They will write letters.', order: -14, mult: 1.35 },
];
export const WEATHER: Record<Weather, { name: string; icon: string; text: string }> = {
  clear: { name: 'Clear', icon: 'sun', text: 'Good visibility. No excuses.' }, rain: { name: 'Rain', icon: 'rain', text: 'Shorter range, slower feet.' }, snow: { name: 'Snow', icon: 'snow', text: 'Slow going. Colorado is thrilled.' }, dust: { name: 'Dust storm', icon: 'dust', text: 'Missiles wander off.' }, fog: { name: 'Fog', icon: 'fog', text: 'Short sight. Good for sneaking.' }, smoke: { name: 'Wildfire smoke', icon: 'smoke', text: 'Everyone tires faster.' },
};
export const BIOME: Record<string, string> = { rainforest: 'Rainforest', forest: 'Forest', plains: 'Plains', desert: 'Desert', redrock: 'Red rock', alpine: 'Alpine', playa: 'Playa', coast: 'Coast', sagebrush: 'Sagebrush', farmland: 'Farmland' };
export const AGENT_ACTION: Record<AgentAction, { name: string; icon: string; clout: number; text: string }> = {
  spy: { name: 'Snoop', icon: 'eye', clout: 3, text: 'Reveals strength, supplies and order for five months.' }, sabotage: { name: 'Sabotage', icon: 'hammer', clout: 8, text: 'Damages a town, delays construction, or burns an army’s supplies.' }, convert: { name: 'Convert', icon: 'people', clout: 8, text: 'Rival town: order −20. Your own town: order +14.' },
  charm: { name: 'Charm', icon: 'heart', clout: 6, text: 'Improves their opinion of you by 14.' }, assassinate: { name: 'Get rid of', icon: 'skull', clout: 15, text: 'Removes the general. Natural causes, extremely.' },
};
export const DIFFICULTY = [
  { name: 'Scenic Byway', text: 'Rivals dawdle, food is plentiful, dysentery is rare. For enjoying the view.', sign: 'byway' }, { name: 'Two-Lane Highway', text: 'A fair fight. Rivals play by the rules you play by.', sign: 'speed' },
  { name: 'Chains Required', text: 'Rivals earn more and trust you less. Winter means it.', sign: 'chains' }, { name: 'Donner Pass', text: 'Rivals are rich, hungry and coordinated. Bring snacks. Guard the snacks.', sign: 'donner' },
];
export const ROLES = ['Driver', 'Mechanic', 'Cook', 'Medic', 'DJ'] as const;
export const ROLE_ICON: Record<string, string> = { Driver: 'wagon', Mechanic: 'hammer', Cook: 'food', Medic: 'support', DJ: 'music' };
export const ROLE_TEXT: Record<string, string> = { Driver: 'While alive: their army moves 5% farther.', Mechanic: 'While alive: buildings cost 3% less and sieges hit 6% harder.', Cook: 'While alive: 10% less attrition for their army.', Medic: 'While alive: ailments clear up faster.', DJ: 'While alive: +4% morale for their army and a little clout every month.' };
export const PARTY_NAMES: Record<string, string[]> = {
  Driver: ['Uncle Terry', 'Shotgun Denise', 'Left-Lane Larry', 'Nadine', 'Speed Limit Steve', 'Aunt Carol', 'Three-Point Tina'], Mechanic: ['Dale (No Refunds)', 'Wrench', 'Marguerite', 'Greg from Work', 'Duct Tape Deb', 'Lefty', 'Olga'],
  Cook: ['Grandma Peg', 'Chef Boyd', 'Crockpot Cindy', 'Hot Dish Hank', 'Beans', 'Lorraine', 'Extra Crispy'], Medic: ['Kyle, Almost a Nurse', 'Doc Martinez', 'Band-Aid Barb', 'WebMD Wendy', 'Phil', 'Ointment', 'Cousin Ruth'], DJ: ['DJ Potholes', 'Mixtape Mike', 'Aux Cord Abby', 'Bass Clef Beth', 'Static', 'Little Brian', 'Marimba'],
};
export const FARMING_LINES = ['Have a safe trip.', 'Pack it in, pack it out.', 'Do not feed the militia.'];

export const TIPS = [
  'Take only photographs. Leave only garrisons.', 'Armies far from home run out of supplies. Then they run out of dignity.', 'Dysentery is preventable. Research Washing Your Hands.', 'If a river looks shallow, it is lying.',
  'Roads are fast. Mountains are not. Oxen knew this.', 'Spears stop cavalry. Cavalry stops archers. Archers stop conversations.', 'Raccoons cannot be reasoned with, but they can be paid.', 'High taxes raise scrip and pitchforks at roughly the same rate.',
  'The Playa Horde arrives in August. Please do not leave cities out overnight.', 'Winter closes the high passes. The Donner Party left a review.', 'You may retreat from most battles. Nobody will bring it up more than weekly.', 'Flank them. Nobody has ever been happy to be flanked.',
  'A general with no skills is just a person shouting.', 'Your wagon party rides with your faction leader. Choose that army’s hobbies carefully.', 'The hot dog is still $1.50. Everything else has changed.', 'Bears can smell fear, menthol and unattended supply wagons.',
  'Clout is money that people have to agree about.', 'Forage only what you need. Need everything.', 'Montana would like you to know it is full.', 'In a siege, the wall is the hard part. In a suburb, it is the parking.',
  'Press F in battle to fight in your officer’s boots. The boots are used.', 'Wildfire season runs from June until morale improves.', 'Checking on Wyoming. Still inconclusive.', 'Low order leads to rebellion. Drum circles help, somehow.',
  'Allies remember. So do geese.', 'Hold the high ground. Then hold a gift shop on it.', 'An army in camp heals. An army in a casino does not.', 'Every tombstone you leave stays on the map. Spell-check accordingly.',
  'This loading screen is ADA compliant. The apocalypse was not.', 'Autosave happens every turn. Regret happens on its own schedule.', 'Hunting tip: you can shoot 1,200 pounds and carry 100. It was always like this.', 'Do not pet the bison. The bison are cavalry now.',
  'Trade routes pay both sides. War pays one side, briefly.', 'Portland is at the end of the trail. There is a wait for a table.', 'If two factions hate each other, stand slightly to the left and wait.', 'Unit cards show soldiers left. The gray part went home, spiritually.',
  'Rest areas are neutral ground. Please flush.', 'Las Vegas has never lost, statistically, if you wait long enough.', 'Agents work alone. Mostly because of their podcasts.', 'Consider caulking the minivan.',
];
