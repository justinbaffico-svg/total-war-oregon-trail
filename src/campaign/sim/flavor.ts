/** Words only. No rules live here. */
import type { AgentAction, FactionId } from '@/core/types';

export const ARMY_NAMES: Record<FactionId, string[]> = {
  deseret: ['The Casserole Column', 'Minivan Division', 'The Folding Chair Brigade', 'Ninth Ward Irregulars', 'The Bread Dough Rising', 'Jell-O Wrestlers', 'Second Helping Host', 'The Punctual Ones'],
  chaz: ['Working Group on Violence', 'The Pine Street Bloc', 'Direct Action Subcommittee', 'The Snack Committee (Armed)', 'Mutual Aid Column', 'The Breakout Group', 'Ad Hoc Barricade Unit', 'Point of Order Brigade'],
  dads: ['The Carpool', 'Weekend Warriors, Literal', 'The Tailgate', '1st Garage Division', 'Neighborhood Watch Expeditionary', 'The Beat-Traffic Boys', 'Thermostat Defense Force', 'The Lawn Rangers'],
  stumptown: ['The Opening Act', 'Farm-to-Table Militia', 'The Bike Swarm', 'Limited Release', 'Vinyl Revival', 'The Second Printing', 'The Waitlist', 'Heirloom Column'],
  tech: ['Growth Team', 'Project Blitzscale', 'The Beta Horde', 'Go-to-Market Force', 'Customer Success', 'The Standup', 'Tiger Team', 'Skunkworks (Loud)'],
  bigsky: ['The Quiet Ones', 'Fellas', 'The Long Driveway', 'Fence Repair Crew', 'No Trespassing', 'The Cattle Drive', 'Couple of Trucks', 'The Far Pasture'],
  highcmd: ['Dawn Patrol', 'The Apres Guard', 'Fourteener Division', 'Chairlift Company', 'The Late Risers', 'Bluebird Battalion', 'I-70 Survivors', 'Powder Hounds'],
  house: ['The Touring Company', 'High Limit Room', 'The Late Show', 'Buffet Line', 'Double Down Division', 'The Entourage', 'Lounge Lizards', 'The Pit'],
  spuds: ['The Mashers', 'Royal Fryers', 'Twice-Baked Guard', 'The Hash Brigade', 'Gravy Boats'], jefferson: ['Double Cross Militia', 'The Big Fella and Friends', 'Secession Committee', 'Chain Gang (Chainsaws)', 'The 51st Staters'],
  burners: ['Camp Ruin Your City', 'The Dust Parade', 'Sunrise Set', 'Camp Consequences', 'Art Car Armada', 'Gifting Economy'], wyoming: ['Unconfirmed Sighting', 'Some Horses', 'A Rumor', 'The Wind'], wild: ['Local Trouble', 'Trash Night', 'A Situation', 'Concerned Residents', 'The Unscheduled'],
};
export const REBEL_NAMES = ['Citizens Against This', 'The Strongly Worded Letter', 'Angry Town Hall', 'The Recall Campaign', 'Parking Protest', 'The Comment Section'];
export const GEESE_NAMES = ['Geese', 'More Geese', 'The Goose Situation', 'Honk of Destiny', 'So Many Geese'];

export const BATTLE_WORDS = ['made short work of', 'outlasted', 'embarrassed', 'politely dismantled', 'ran out the clock on', 'out-shouted', 'sent home', 'rearranged'];
export const REBEL_TEXT = ['has formed a committee to overthrow you', 'would like to speak to whoever replaces you', 'has moved from yard signs to pitchforks', 'held a town hall. It went badly'];
export const DEATHS_FIELD = ['a tactical folding chair', 'overconfidence', 'a misread map', 'leading from slightly too far in front', 'an unlicensed firework', 'friendly dodgeball'];
export const DESERT_NOTES = ['Dysentery is going around.', 'Someone ate the emergency jerky. All of it.', 'The army is down to condiments.', 'Lunch was belts.'];

/** agent outcome lines: [success, failure, caught] with {town}, {who}, {army} */
export const AGENT_TEXT: Record<AgentAction, [string[], string[], string[]]> = {
  spy: [['{who} counted every guard in {town}. Twice, because somebody waved.', '{who} joined the {town} group chat. Nobody asked who invited them.'], ['{who} spent a week in {town} and only learned where to park.', '{who} followed the wrong convoy to a lovely farm stand.'], ['{who} asked "where do you keep the secrets" at the front desk in {town}.']],
  sabotage: [['Something in {town} is on fire. {who} is already two counties away, whistling.', '{who} swapped every bolt in {town} for one a quarter inch smaller.'], ['{who} cut the red wire in {town}. It was the porch light.', '{who} brought the wrong size wrench to {town}.'], ['{who} was found in {town} holding a match and a very detailed map.']],
  convert: [['Half of {town} is now on the mailing list. {who} is thrilled.', '{who} gave a talk in {town}. People took pamphlets. People READ the pamphlets.'], ['{town} was polite about it, which is worse.', '{who} drew a crowd in {town}. They were waiting for the bus.'], ['{town} has asked {who} to leave, using a hose.']],
  charm: [['{who} brought a pie. Diplomacy is mostly pie.', '{who} remembered everybody’s name and one person’s birthday. Doors opened.'], ['{who} told the joke about the bridge. They built that bridge.', 'The gift basket was accepted without comment. Ominous.'], ['{who} attempted charm and was escorted out by two people who had also been charmed, but not enough.']],
  assassinate: [['A tragic incident with a loose patio umbrella. {who} sends condolences and an invoice.', 'The enemy commander has "retired to a farm". {who} drove them there.'], ['{who} waited nine hours in a hedge. The target had called in sick.', 'The poisoned potato salad was refused on sight. Everyone knows not to eat the potato salad.'], ['{who} yelled "SURPRISE" slightly too early.']],
};
export const POWER_TEXT: Record<string, string> = {
  potluck: 'The Potluck was a triumph. Nine kinds of potatoes, one salad, no survivors on the dessert table.', missionaries: 'Two very cheerful people on bicycles have arrived in {town}. Order is already slipping.',
  assembly: 'The General Assembly ran seven hours. Nobody marched anywhere, but everybody felt heard.', strike: '{fac} woke up to picket lines and no coffee. Nothing will be earned this month.',
  hoa: '{fac} has been fined for visible trash cans. They paid {n} scrip and swore a lot.', costco: 'Went in for one screw. Came out with {town} fully built and a kayak.',
  coffee: '{army} has had three shots and is vibrating toward the horizon.', review: '{town}: two stars. "Ambience was fine." Bookings have collapsed.',
  raise: 'Raised 2,500 scrip on the strength of one slide. The slide said "Growth".', acquihire: '{unit} has accepted an exciting new opportunity in {army}. They were told there would be snacks.',
  posted: 'The land is posted. {n} trespassers found out what the signs were about.', hunkerdown: 'Everyone is in the basement. The basement is very well armed.',
  powderday: 'Fourteen inches overnight. All enemy armies in the mountains are putting on chains, badly.', hotbox: '{fac} forgot why they were mad. They are looking at a cloud.',
  double_win: 'The coin came up YES. The House always wins, and today the House is you.', double_lose: 'The coin landed on its edge, wobbled, and ruined you for 1,500 scrip.', comp: '{fac} are enjoying the suite. They found the robe. They are keeping the robe.',
};
export const RESEARCH_IDLE = 'The scholars are idle and have started a trivia night. Pick something to research.';
export const fill = (t: string, m: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k) => String(m[k] ?? ''));
