import type { AbilityId, ChainId, FactionId, Missile, ModelSpec, Trait, UnitCat, UnitDef } from '@/core/types';

/* Compact roster table. Stat order:
   [count, hp, armor, atk, def, dmg, charge, morale, speed, cost, upkeep]
   Baseline tier-1 infantry: 80 men, 100hp, 10 armor, 25 atk, 25 def, 24 dmg. */
type S = [number, number, number, number, number, number, number, number, number, number, number];
interface R { range: number; ammo: number; m: Missile; dmg: number; reload: number; splash?: number }
const out: UnitDef[] = [];
function u(faction: FactionId, id: string, name: string, cat: UnitCat, tier: 1 | 2 | 3 | 4, s: S, req: [ChainId, number], traits: Trait[], abilities: AbilityId[], blurb: string, model: ModelSpec, r?: R) {
  const [count, hp, armor, atk, def, dmg, charge, morale, speed, cost, upkeep] = s;
  out.push({
    id, name, faction, cat, tier, cost, upkeep, count, hp, armor, atk, def, dmg, charge, morale, speed, traits, abilities, blurb, model,
    req: { chain: req[0], level: req[1] },
    ...(r ? { range: r.range, ammo: r.ammo, missile: r.m, missileDmg: r.dmg, reload: r.reload, splash: r.splash } : {}),
  });
}
const H = (m: Partial<ModelSpec>): ModelSpec => ({ kind: 'human', hat: 'none', hair: 'short', top: 'tee', bottom: 'jeans', face: 'none', back: 'none', weapon: 'none', offhand: 'none', mount: 'none', ...m });

/* ═════ DESERET: cheerful, organized, extremely well-snacked ═════ */
u('deseret', 'ward_militia', 'Ward Basketball League', 'infantry', 1, [96, 100, 8, 24, 26, 22, 8, 62, 2.2, 260, 32], ['main', 1], ['disciplined'], ['potluck'],
  'Undefeated in the stake gym since 1987. Will foul you, then help you move.', H({ top: 'tank', topColor: '#f4f1e6', bottom: 'shorts', bottomColor: '#24416b', weapon: 'bat', offhand: 'lid', accent: '#e8a317' }));
u('deseret', 'handcart_company', 'Handcart Company', 'spear', 1, [88, 105, 14, 22, 34, 22, 5, 70, 2.0, 300, 36], ['barracks', 1], ['antiCav', 'disciplined'], ['testudo'],
  'Great-great-grandpa pulled one of these across Wyoming, and you will be hearing about it.', H({ hat: 'bonnet', hair: 'long', hairColor: '#c99b4f', top: 'flannel', topColor: '#7d9ab5', bottom: 'prairie', bottomColor: '#5b6f8f', weapon: 'pitchfork', back: 'backpack' }));
u('deseret', 'casserole_guard', 'Funeral Potato Guard', 'infantry', 2, [80, 125, 30, 30, 40, 26, 8, 74, 2.0, 520, 58], ['barracks', 2], ['shielded', 'disciplined', 'regenerate'], ['potluck', 'testudo'],
  'Nine-by-thirteen steel pans, front and back. The cornflake crust is load-bearing.', H({ hair: 'bun', hairColor: '#8a5a2b', top: 'apron', topColor: '#e8a317', bottom: 'prairie', bottomColor: '#47356b', weapon: 'spatula', offhand: 'lid', girth: .4 }));
u('deseret', 'bicycle_elders', 'Bicycle Elders', 'cavalry', 1, [48, 110, 10, 30, 24, 28, 34, 66, 6.4, 480, 52], ['garage', 1], ['annoying'], ['doorKnock', 'wedge'],
  'Two by two, at terrifying speed, in short sleeves. They have a question for you.', H({ hat: 'helmet_bike', top: 'shirttie', topColor: '#ffffff', bottom: 'slacks', bottomColor: '#1d2230', weapon: 'spear', back: 'backpack', mount: 'bicycle', accent: '#2b5fb8' }));
u('deseret', 'food_storage_slingers', 'Food Storage Slingers', 'ranged', 1, [72, 90, 6, 16, 18, 16, 3, 58, 2.3, 340, 40], ['range', 1], ['skirmish'], [],
  'A two-year supply of canned peaches, delivered at 90 miles an hour.', H({ hat: 'cap', top: 'polo', topColor: '#5c86b8', bottom: 'jeans', weapon: 'slingshot', back: 'cooler' }), { range: 110, ammo: 26, m: 'can', dmg: 22, reload: 4.2 });
u('deseret', 'dirty_soda_grenadiers', 'Dirty Soda Grenadiers', 'ranged', 2, [60, 95, 8, 20, 22, 18, 6, 64, 2.4, 560, 60], ['range', 2], ['slowing'], ['rally'],
  'Forty-four ounces, coconut syrup, a splash of half-and-half and a lit fuse.', H({ hat: 'visor', hair: 'long', hairColor: '#e6c067', top: 'puffer', topColor: '#d96b8f', bottom: 'leggings', bottomColor: '#2c2c34', weapon: 'throw' }), { range: 78, ammo: 14, m: 'kombucha', dmg: 40, reload: 6, splash: 3 });
u('deseret', 'twelve_passenger', 'Twelve-Passenger Chariot', 'monster', 3, [6, 1500, 55, 48, 30, 110, 80, 80, 7.0, 1150, 118], ['garage', 3], ['antiLarge', 'fearsome'], ['stampede', 'honk'],
  'Seats twelve. Everybody already went potty. Nobody is turning this van around.', { kind: 'vehicle', vehicle: 'minivan', topColor: '#d8d2c0', accent: '#e8a317' });
u('deseret', 'jello_mortar', 'Lime Jell-O Mortar', 'siege', 3, [4, 420, 15, 12, 10, 20, 0, 60, 1.1, 1050, 105], ['workshop', 2], ['wallbreaker', 'slowing'], [],
  'Contains shredded carrots. The conventions on warfare did not anticipate shredded carrots.', { kind: 'engine', engine: 'trebuchet', topColor: '#7bd04a', accent: '#e8a317' }, { range: 260, ammo: 22, m: 'casserole', dmg: 190, reload: 11, splash: 7 });
u('deseret', 'temple_square_choir', 'The Really Big Choir', 'support', 4, [60, 150, 25, 36, 44, 30, 10, 96, 2.0, 1400, 140], ['barracks', 3], ['inspiring', 'unbreakable', 'disciplined'], ['encore', 'rally'],
  'Three hundred and sixty voices were unavailable, so here are sixty. The low brass has been weaponized.', H({ hair: 'short', top: 'robe', topColor: '#f3e6bf', bottom: 'prairie', bottomColor: '#f3e6bf', weapon: 'mic', offhand: 'lantern', accent: '#e8a317' }), { range: 90, ammo: 40, m: 'sound', dmg: 26, reload: 5 });

/* ═════ CHAZ: no leaders, forty-one subcommittees ═════ */
u('chaz', 'black_bloc', 'Black Bloc', 'infantry', 1, [90, 95, 10, 30, 22, 26, 14, 58, 2.4, 260, 32], ['main', 1], ['frenzy'], ['adrenaline'],
  'Dressed identically so nobody is in charge. Bought the hoodies in bulk.', H({ hat: 'hood', top: 'hoodie', topColor: '#17171b', bottom: 'cargo', bottomColor: '#111114', face: 'bandana', weapon: 'bat', accent: '#d7263d' }));
u('chaz', 'umbrella_phalanx', 'Umbrella Phalanx', 'spear', 1, [90, 95, 16, 20, 40, 18, 4, 64, 2.1, 320, 36], ['barracks', 1], ['shielded', 'antiCav', 'disciplined'], ['testudo'],
  'The only Seattleites who own umbrellas. Arrows, tear gas and drizzle all bounce off.', H({ hat: 'helmet_bike', top: 'hoodie', topColor: '#232329', bottom: 'jeans', bottomColor: '#24262e', face: 'gasmask', weapon: 'umbrella', offhand: 'umbrella', accent: '#d7263d' }));
u('chaz', 'picket_line', 'Permanent Picket Line', 'spear', 2, [88, 110, 14, 30, 34, 28, 8, 80, 2.1, 480, 52], ['barracks', 2], ['antiCav', 'antiLarge', 'inspiring'], ['consensus'],
  'Nobody remembers what the strike was about. Nobody will cross it either.', H({ hat: 'beanie', hair: 'long', top: 'flannel', topColor: '#a3313d', bottom: 'jeans', weapon: 'picket', face: 'glasses' }));
u('chaz', 'leafblower_brigade', 'Leaf Blower Brigade', 'ranged', 2, [54, 95, 10, 18, 22, 16, 5, 66, 2.3, 520, 56], ['range', 2], ['slowing'], ['pivot'],
  'Clears gas, leaves and cavalry. Fully electric, except for the ones that are not.', H({ hat: 'helmet_bike', top: 'hivis', topColor: '#e7d23b', bottom: 'cargo', bottomColor: '#24262e', face: 'gasmask', back: 'leafblower', weapon: 'blower' }), { range: 45, ammo: 60, m: 'air', dmg: 13, reload: 2.2 });
u('chaz', 'street_medics', 'Street Medics', 'support', 2, [40, 100, 10, 14, 28, 14, 2, 72, 2.5, 420, 46], ['culture', 1], ['medic'], ['rally'],
  'Milk of magnesia, granola, and a laminated card with your rights on it.', H({ hat: 'helmet_bike', hair: 'undercut', hairColor: '#d84f9c', top: 'hoodie', topColor: '#f0f0f0', bottom: 'cargo', back: 'backpack', weapon: 'none', accent: '#d7263d' }));
u('chaz', 'molotov_mixologists', 'Molotov Mixologists', 'ranged', 2, [56, 90, 6, 20, 18, 18, 8, 60, 2.5, 600, 62], ['range', 1], ['fire', 'fearsome'], ['molotovs'],
  'Small batch, barrel-aged, garnished with a burning rag.', H({ hat: 'beanie', top: 'apron', topColor: '#2a2a30', bottom: 'jeans', face: 'bandana', weapon: 'throw', hair: 'undercut' }), { range: 70, ammo: 12, m: 'molotov', dmg: 55, reload: 7, splash: 4 });
u('chaz', 'e_scooter_swarm', 'Abandoned Scooter Swarm', 'cavalry', 1, [52, 90, 6, 28, 20, 26, 26, 52, 7.2, 430, 46], ['garage', 1], ['skirmish', 'skittish'], ['wedge'],
  'Left on every sidewalk in the city. Now it is your problem.', H({ hat: 'hood', top: 'hoodie', topColor: '#1c1c22', bottom: 'jeans', weapon: 'hockey', mount: 'scooter', accent: '#39d98a' }));
u('chaz', 'art_bus', 'Mutual Aid Bus', 'monster', 3, [4, 2300, 45, 40, 30, 120, 60, 84, 5.6, 1200, 120], ['garage', 3], ['inspiring', 'regenerate'], ['honk', 'potluck'],
  'Free soup, free books, free parking on top of enemy infantry.', { kind: 'vehicle', vehicle: 'schoolbus', topColor: '#7f3fbf', accent: '#ffcf33' });
u('chaz', 'sound_system', 'Direct Action Sound System', 'siege', 3, [4, 460, 15, 12, 10, 18, 0, 64, 1.2, 1100, 108], ['workshop', 2], ['wallbreaker', 'fearsome'], ['bassDrop'],
  'Plays one song. It is eleven hours long and the drop has not come yet.', { kind: 'engine', engine: 'speakers', topColor: '#1b1b1f', accent: '#d7263d' }, { range: 220, ammo: 40, m: 'sound', dmg: 105, reload: 6, splash: 6 });
u('chaz', 'steering_committee', 'The Steering Committee', 'infantry', 4, [64, 150, 40, 46, 42, 38, 18, 92, 2.3, 1350, 138], ['barracks', 3], ['shielded', 'frenzy', 'armorPiercing'], ['consensus', 'adrenaline'],
  'Riot shields acquired through "community reallocation". Every charge requires a two-thirds vote.', H({ hat: 'helmet_riot', top: 'pads', topColor: '#141418', bottom: 'cargo', bottomColor: '#141418', face: 'gasmask', weapon: 'hammer', offhand: 'stopsign', back: 'cape', accent: '#d7263d' }));

/* ═════ SUBURBAN DADS: we have warband at home ═════ */
u('dads', 'cargo_shorts', 'Cargo Shorts Infantry', 'infantry', 1, [80, 120, 10, 26, 28, 25, 8, 66, 2.0, 270, 34], ['main', 1], ['disciplined'], ['dadJoke'],
  'Eleven pockets, every one of them full. Knees make a noise.', H({ hat: 'cap', top: 'polo', topColor: '#6fa356', bottom: 'cargo', bottomColor: '#b7a37c', weapon: 'shovel', offhand: 'lid', face: 'sunglasses', girth: .8 }));
u('dads', 'rake_wall', 'Neighborhood Watch', 'spear', 1, [84, 115, 14, 22, 36, 22, 5, 70, 1.9, 320, 37], ['barracks', 1], ['antiCav', 'disciplined'], ['testudo', 'speakToManager'],
  'Can I help you find something? You live around here? Which house?', H({ hat: 'visor', top: 'hivis', topColor: '#ff8a1f', bottom: 'shorts', bottomColor: '#4c5a70', weapon: 'rake', face: 'mustache', girth: .7 }));
u('dads', 'grill_sergeants', 'Grill Sergeants', 'infantry', 2, [72, 135, 26, 36, 36, 32, 12, 80, 2.0, 560, 60], ['barracks', 2], ['fire', 'inspiring'], ['grillSmoke', 'dadJoke'],
  'If you are looking, you are not cooking. If you are cooking, you are winning.', H({ hat: 'chef', top: 'apron', topColor: '#b8322c', bottom: 'shorts', bottomColor: '#3d4a5f', weapon: 'spatula', offhand: 'lid', face: 'mustache', girth: .9 }));
u('dads', 'mower_cavalry', 'Zero-Turn Lancers', 'cavalry', 2, [36, 210, 34, 36, 30, 42, 46, 74, 5.6, 700, 74], ['garage', 2], ['armorPiercing', 'fearsome'], ['wedge', 'stampede'],
  'Fifty-four inch deck. Diagonal stripes. The Mongols never had cup holders.', H({ hat: 'cap', top: 'polo', topColor: '#4c9f38', bottom: 'shorts', bottomColor: '#b7a37c', weapon: 'golfclub', mount: 'mower', face: 'sunglasses', girth: .8, accent: '#4c9f38' }));
u('dads', 'youth_coaches', 'Youth Football Coaches', 'ranged', 1, [66, 105, 8, 22, 22, 18, 5, 66, 2.2, 360, 42], ['range', 1], [], ['rally'],
  'Could have gone pro if coach had put them in. Tight spiral. Real tight.', H({ hat: 'cap', top: 'polo', topColor: '#3e6fb0', bottom: 'shorts', bottomColor: '#2c2f38', weapon: 'throw', girth: .6 }), { range: 105, ammo: 22, m: 'football', dmg: 26, reload: 4.6 });
u('dads', 'pressure_washers', 'Pressure Washer Corps', 'ranged', 2, [52, 105, 16, 20, 26, 18, 4, 70, 2.0, 580, 62], ['range', 2], ['armorPiercing', 'slowing'], ['pivot'],
  'It just strips it right off. Look at that. Look at that. Come look at this.', H({ hat: 'bucket', top: 'tee', topColor: '#d7d7d2', bottom: 'cargo', bottomColor: '#6f6a55', weapon: 'watergun', back: 'propane', girth: .7 }), { range: 62, ammo: 60, m: 'water', dmg: 17, reload: 1.8 });
u('dads', 'garage_technical', 'Lifted Pickup Technical', 'monster', 3, [5, 1700, 50, 42, 28, 105, 78, 78, 7.2, 1180, 120], ['garage', 3], ['fearsome', 'antiLarge'], ['honk', 'stampede'],
  'Has never hauled anything. Today it hauls.', { kind: 'vehicle', vehicle: 'pickup', topColor: '#a32a24', accent: '#e9e4d4' }, { range: 95, ammo: 30, m: 'golfball', dmg: 60, reload: 3.4 });
u('dads', 'smoker_cannon', 'The Fourteen-Hour Brisket', 'siege', 3, [4, 480, 25, 12, 14, 20, 0, 66, 1.0, 1080, 106], ['workshop', 2], ['wallbreaker', 'fire'], ['grillSmoke'],
  'Low and slow until it leaves the barrel. Then very, very fast.', { kind: 'engine', engine: 'smoker', topColor: '#22252a', accent: '#b8322c' }, { range: 250, ammo: 22, m: 'brisket', dmg: 200, reload: 11, splash: 6 });
u('dads', 'hoa_board', 'The HOA Board', 'infantry', 4, [60, 160, 48, 44, 50, 36, 12, 96, 1.9, 1400, 142], ['barracks', 3], ['fearsome', 'shielded', 'unbreakable'], ['speakToManager', 'dadJoke'],
  'Your fence is four inches too tall. Prepare to die.', H({ hat: 'none', hair: 'short', hairColor: '#b9b9b4', top: 'suit', topColor: '#3d4632', bottom: 'slacks', bottomColor: '#3d4632', weapon: 'golfclub', offhand: 'cardoor', face: 'glasses', back: 'cape', girth: .5, accent: '#e9e4d4' }));

/* ═════ STUMPTOWN: was into the apocalypse before it was cool ═════ */
u('stumptown', 'barista_line', 'Barista Skirmishers', 'infantry', 1, [84, 92, 8, 28, 26, 24, 10, 56, 2.4, 260, 31], ['main', 1], ['annoying'], ['latte'],
  'Your name has been written on the cup, and on the blade. Both are misspelled.', H({ hat: 'beanie', hair: 'undercut', hairColor: '#1fb5d6', top: 'apron', topColor: '#5a4636', bottom: 'jeans', bottomColor: '#22262e', weapon: 'portafilter', offhand: 'board', face: 'glasses' }));
u('stumptown', 'lumbersexuals', 'Artisanal Axemen', 'infantry', 2, [76, 120, 14, 40, 26, 36, 20, 70, 2.3, 520, 56], ['barracks', 2], ['armorPiercing', 'frenzy'], ['adrenaline'],
  'Hand-forged axes, waxed mustaches. Not one of them has met a tree.', H({ hat: 'beanie', hair: 'bun', hairColor: '#6e4526', top: 'flannel', topColor: '#b23a32', bottom: 'jeans', weapon: 'axe', face: 'beard' }));
u('stumptown', 'community_theater', 'Pike Theater Collective', 'spear', 1, [84, 98, 12, 22, 34, 24, 6, 64, 2.1, 320, 36], ['barracks', 1], ['antiCav'], ['encore'],
  'Classically trained pikemen. It is a nine-hour experimental piece and you are in it.', H({ hat: 'tophat', hair: 'long', hairColor: '#8e4fd1', top: 'duster', topColor: '#3a2f55', bottom: 'leggings', weapon: 'spear', face: 'paint', accent: '#1fb5d6' }));
u('stumptown', 'tall_bikes', 'Tall Bike Jousters', 'cavalry', 2, [40, 125, 12, 38, 24, 40, 52, 66, 6.8, 660, 68], ['garage', 2], ['antiCav', 'fearsome'], ['wedge'],
  'Two frames, one weld, zero helmets that match. The view is incredible.', H({ hat: 'goggles', hair: 'mohawk', hairColor: '#1fb5d6', top: 'puffer', topColor: '#d9a13b', bottom: 'shorts', weapon: 'spear', mount: 'tallbike', accent: '#ff5fa2' }));
u('stumptown', 'roller_derby', 'Rose City Bruisers', 'cavalry', 1, [56, 112, 14, 34, 28, 30, 30, 72, 5.4, 470, 50], ['garage', 1], ['frenzy'], ['adrenaline', 'pivot'],
  'Skates, elbows, puns. Team captain Ruth Slayer Ginsberg has never lost a hip check.', H({ hat: 'helmet_bike', hair: 'pigtails', hairColor: '#4fd1c5', top: 'tank', topColor: '#1b1b22', bottom: 'shorts', bottomColor: '#ff4f93', weapon: 'bat', mount: 'skates', accent: '#1fb5d6' }));
u('stumptown', 'kombucha_bombers', 'Kombucha Bombardiers', 'ranged', 2, [58, 92, 6, 18, 20, 16, 5, 60, 2.3, 560, 58], ['range', 2], ['slowing', 'fearsome'], ['latte'],
  'Second fermentation was a mistake. A beautiful, pressurized mistake.', H({ hat: 'bucket', hair: 'long', hairColor: '#57c4a5', top: 'tee', topColor: '#9ec27a', bottom: 'skirt', bottomColor: '#6f4d8e', weapon: 'throw', back: 'keg' }), { range: 80, ammo: 14, m: 'kombucha', dmg: 44, reload: 6, splash: 4 });
u('stumptown', 'indie_archers', 'Indie Archers', 'ranged', 1, [70, 88, 6, 16, 20, 16, 3, 56, 2.3, 350, 40], ['range', 1], ['skirmish', 'stealth'], [],
  'You have probably not heard of them. That is because they are behind you.', H({ hat: 'beanie', hair: 'short', hairColor: '#1fb5d6', top: 'hoodie', topColor: '#4c6b57', bottom: 'jeans', weapon: 'bow', back: 'quiver', face: 'glasses' }), { range: 135, ammo: 24, m: 'arrow', dmg: 24, reload: 4.6 });
u('stumptown', 'food_cart_pod', 'Food Cart Pod', 'monster', 3, [4, 1900, 35, 34, 32, 90, 50, 82, 5.0, 1150, 114], ['garage', 3], ['inspiring', 'medic'], ['potluck', 'honk'],
  'Korean-Peruvian fusion crepes. The line is ninety minutes and it is a siege engine.', { kind: 'vehicle', vehicle: 'foodtruck', topColor: '#1fb5d6', accent: '#ff5fa2' }, { range: 85, ammo: 30, m: 'coffee', dmg: 55, reload: 3.6, splash: 2 });
u('stumptown', 'espresso_engine', 'La Marzocca Siege Boiler', 'siege', 3, [4, 420, 20, 12, 12, 18, 0, 62, 1.1, 1080, 104], ['workshop', 2], ['wallbreaker', 'armorPiercing'], ['latte'],
  'Fifteen bars of pressure, dialled in at dawn. Notes of cherry, chocolate and rubble.', { kind: 'engine', engine: 'espresso', topColor: '#c9ccd1', accent: '#1fb5d6' }, { range: 235, ammo: 26, m: 'coffee', dmg: 165, reload: 9, splash: 6 });
u('stumptown', 'blue_hairs', 'The Manic Panic Guard', 'infantry', 4, [68, 145, 30, 52, 40, 42, 24, 90, 2.5, 1380, 136], ['barracks', 3], ['frenzy', 'fearsome', 'annoying'], ['adrenaline', 'encore'],
  'Forty volume developer, no gloves, no fear. Every shade of blue the sky has forgotten.', H({ hat: 'none', hair: 'mohawk', hairColor: '#1fb5d6', top: 'pads', topColor: '#33244f', bottom: 'leggings', bottomColor: '#1b1b22', weapon: 'katana', offhand: 'board', face: 'paint', back: 'wings', accent: '#1fb5d6' }));

/* ═════ TECH: pre-revenue, post-society ═════ */
u('tech', 'unpaid_interns', 'Unpaid Interns', 'infantry', 1, [110, 80, 4, 20, 20, 20, 8, 42, 2.4, 170, 14], ['main', 1], ['skittish'], ['pivot'],
  'Compensated in exposure. Exposure to what is left unstated in the offer letter.', H({ top: 'tee', topColor: '#8f7dff', bottom: 'jeans', weapon: 'golfclub', offhand: 'laptop', back: 'backpack', face: 'glasses' }));
u('tech', 'vest_guard', 'Fleece Vest Guard', 'spear', 2, [80, 110, 24, 28, 38, 28, 8, 66, 2.2, 520, 60], ['barracks', 1], ['antiCav', 'shielded'], ['testudo'],
  'The vest says Series B. The eyes say down round.', H({ top: 'puffer', topColor: '#5a6272', bottom: 'slacks', bottomColor: '#b9ab8c', weapon: 'spear', offhand: 'board', accent: '#7c5cff' }));
u('tech', 'biohackers', 'Biohackers', 'infantry', 3, [70, 160, 14, 44, 34, 36, 18, 76, 2.7, 860, 88], ['barracks', 2], ['regenerate', 'frenzy'], ['adrenaline'],
  'Have not eaten since Tuesday. Resting heart rate of nine. Ask them about it. Do not ask them about it.', H({ hair: 'none', top: 'tank', topColor: '#e8e8ee', bottom: 'leggings', bottomColor: '#2c2c36', weapon: 'katana', face: 'glasses', accent: '#7c5cff' }));
u('tech', 'onewheel_lancers', 'Onewheel Lancers', 'cavalry', 2, [44, 105, 12, 34, 24, 34, 40, 62, 7.4, 640, 70], ['garage', 1], ['skirmish'], ['wedge', 'pivot'],
  'Disrupting the horse. The horse was fine.', H({ hat: 'helmet_moto', top: 'puffer', topColor: '#7c5cff', bottom: 'jeans', weapon: 'spear', mount: 'segway', accent: '#c6ff4a' }));
u('tech', 'drone_pilots', 'Drone Pilots', 'ranged', 2, [44, 80, 6, 12, 18, 12, 2, 54, 2.2, 640, 72], ['range', 2], ['stealth', 'armorPiercing'], ['disrupt'],
  'Same-hour delivery. Please rate your experience.', H({ hat: 'vr', top: 'hoodie', topColor: '#3b3f4c', bottom: 'jeans', weapon: 'controller', back: 'backpack', accent: '#c6ff4a' }), { range: 190, ammo: 16, m: 'drone', dmg: 62, reload: 7, splash: 2 });
u('tech', 'laser_pointers', 'Keynote Presenters', 'ranged', 1, [66, 84, 4, 16, 18, 16, 4, 52, 2.3, 380, 42], ['range', 1], [], ['disrupt'],
  'Next slide, please. Next slide. It is not advancing. FIRE.', H({ hat: 'none', top: 'tee', topColor: '#17171b', bottom: 'jeans', weapon: 'rifle', face: 'glasses', accent: '#c6ff4a' }), { range: 125, ammo: 28, m: 'laser', dmg: 22, reload: 4 });
u('tech', 'robotaxi', 'Robotaxi Fleet', 'monster', 3, [6, 1350, 48, 44, 26, 100, 82, 100, 7.8, 1200, 126], ['garage', 3], ['unbreakable', 'antiLarge'], ['stampede', 'disrupt'],
  'No driver, no fear, no understanding of traffic cones.', { kind: 'vehicle', vehicle: 'robotaxi', topColor: '#f1f2f5', accent: '#7c5cff' });
u('tech', 'drone_hub', 'Minimum Viable Artillery', 'siege', 3, [4, 380, 20, 10, 10, 16, 0, 58, 1.3, 1160, 116], ['workshop', 2], ['wallbreaker'], ['disrupt'],
  'Ships now, patched later. Known issue: explodes. Marked as "working as intended".', { kind: 'engine', engine: 'dronehub', topColor: '#d9dbe2', accent: '#7c5cff' }, { range: 280, ammo: 20, m: 'firework', dmg: 170, reload: 9, splash: 6 });
u('tech', 'exit_strategists', 'The Exit Strategists', 'cavalry', 4, [36, 190, 44, 50, 40, 48, 54, 84, 7.6, 1500, 160], ['garage', 3], ['armorPiercing', 'fearsome'], ['wedge', 'allIn'],
  'Golden parachutes, carbon frames. They will be leaving shortly to spend more time with their bunkers.', H({ hat: 'helmet_moto', top: 'suit', topColor: '#23252f', bottom: 'slacks', bottomColor: '#23252f', weapon: 'katana', mount: 'motorcycle', back: 'cape', accent: '#c6ff4a' }));

/* ═════ BIG SKY: please leave ═════ */
u('bigsky', 'ranch_hands', 'Ranch Hands', 'infantry', 1, [78, 112, 10, 29, 27, 26, 10, 68, 2.2, 270, 33], ['main', 1], [], ['rally'],
  'Up at four. Already fixed the fence, the truck and your attitude.', H({ hat: 'cowboy', top: 'flannel', topColor: '#7c5136', bottom: 'jeans', weapon: 'shovel', face: 'mustache' }));
u('bigsky', 'posted_signs', 'No Trespassing Pikes', 'spear', 1, [80, 110, 12, 24, 34, 24, 6, 72, 2.0, 320, 36], ['barracks', 1], ['antiCav', 'antiLarge'], ['testudo'],
  'The sign is on the pike. The pike is on you. It was all very clearly posted.', H({ hat: 'cap', top: 'duster', topColor: '#5b4632', bottom: 'jeans', weapon: 'picket', face: 'beard' }));
u('bigsky', 'preppers', 'Preppers', 'infantry', 2, [70, 130, 36, 34, 38, 30, 8, 78, 2.0, 560, 58], ['barracks', 2], ['shielded', 'regenerate'], ['testudo'],
  'Ready since 1999. Honestly a little smug about it.', H({ hat: 'helmet_riot', top: 'pads', topColor: '#59603f', bottom: 'cargo', bottomColor: '#4b4a36', weapon: 'machete', offhand: 'cardoor', face: 'gasmask', back: 'backpack' }));
u('bigsky', 'hunting_party', 'Opening Day Hunters', 'ranged', 1, [60, 100, 8, 20, 20, 18, 4, 70, 2.1, 420, 46], ['range', 1], ['stealth', 'armorPiercing'], [],
  'School is closed for this. Everything is closed for this.', H({ hat: 'cap', top: 'hivis', topColor: '#ff6a13', bottom: 'cargo', bottomColor: '#6a5b3d', weapon: 'rifle', face: 'beard' }), { range: 170, ammo: 20, m: 'bullet', dmg: 38, reload: 8 });
u('bigsky', 'bison_riders', 'Bison Riders', 'cavalry', 3, [28, 380, 34, 42, 30, 58, 74, 78, 5.8, 980, 96], ['garage', 2], ['fearsome', 'antiLarge'], ['stampede', 'wedge'],
  'The park brochure said fifty yards. The park brochure was not about steering.', H({ hat: 'cowboy', top: 'duster', topColor: '#3f3024', bottom: 'jeans', weapon: 'spear', mount: 'bison', face: 'bandana' }));
u('bigsky', 'rodeo_circuit', 'Rodeo Circuit', 'cavalry', 1, [48, 125, 10, 32, 26, 30, 40, 72, 7.2, 500, 54], ['garage', 1], ['slowing'], ['wedge'],
  'Eight seconds is a career. They have been out here for hours.', H({ hat: 'cowboy', top: 'flannel', topColor: '#b23a32', bottom: 'jeans', weapon: 'lasso', mount: 'horse' }));
u('bigsky', 'grizzly', 'Emotional Support Grizzly', 'monster', 3, [5, 1600, 22, 56, 28, 120, 60, 86, 5.0, 1150, 108], ['workshop', 1], ['fearsome', 'frenzy'], ['adrenaline'],
  'Wears a little vest. Do not pet. Do not make eye contact with the little vest.', { kind: 'creature', creature: 'bear', topColor: '#6b4a2e', accent: '#ff6a13' });
u('bigsky', 'fireworks_stand', 'Roadside Fireworks Stand', 'siege', 3, [4, 380, 10, 12, 10, 18, 0, 62, 1.2, 1000, 98], ['workshop', 2], ['wallbreaker', 'fire', 'fearsome'], [],
  'Illegal in nine states, all of which are gone now. Buy one, get eleven.', { kind: 'engine', engine: 'fireworks', topColor: '#b22234', accent: '#f4f1e6' }, { range: 245, ammo: 24, m: 'firework', dmg: 160, reload: 8, splash: 7 });
u('bigsky', 'last_best_guard', 'Last Best Guard', 'infantry', 4, [62, 165, 42, 48, 44, 40, 18, 96, 2.1, 1380, 134], ['barracks', 3], ['unbreakable', 'fearsome', 'armorPiercing'], ['rally', 'adrenaline'],
  'They came out here for peace and quiet, and by God they will have it.', H({ hat: 'antlers', hair: 'long', top: 'duster', topColor: '#33271d', bottom: 'jeans', weapon: 'chainsaw', face: 'beard', back: 'cape', accent: '#8b4a2b' }));

/* ═════ HIGH COMMAND: elevation 5,280 and climbing ═════ */
u('highcmd', 'trail_crew', 'Trail Runners', 'infantry', 1, [82, 98, 6, 27, 25, 24, 12, 64, 2.9, 270, 32], ['main', 1], ['climber'], ['adrenaline'],
  'This is their recovery day.', H({ hat: 'visor', top: 'tank', topColor: '#f26b21', bottom: 'shorts', bottomColor: '#24416b', weapon: 'skipole', back: 'backpack', face: 'sunglasses' }));
u('highcmd', 'ski_patrol', 'Ski Patrol Pikes', 'spear', 1, [80, 108, 16, 24, 36, 24, 6, 72, 2.2, 330, 37], ['barracks', 1], ['antiCav', 'snow', 'disciplined'], ['testudo'],
  'Terrain park is closed. YOU are closed.', H({ hat: 'goggles', top: 'puffer', topColor: '#c62828', bottom: 'snowpants', bottomColor: '#1f222a', weapon: 'spear', accent: '#ffffff' }));
u('highcmd', 'snowboard_bros', 'Snowboard Berserkers', 'infantry', 2, [70, 115, 14, 42, 26, 38, 26, 70, 2.6, 540, 56], ['barracks', 2], ['frenzy', 'snow', 'armorPiercing'], ['adrenaline', 'pivot'],
  'Two-handed. Freshly waxed. Bro. BRO. Send it.', H({ hat: 'beanie', hair: 'long', hairColor: '#d6b25e', top: 'hoodie', topColor: '#2aa198', bottom: 'snowpants', bottomColor: '#6d4fa3', weapon: 'snowboard' }));
u('highcmd', 'frisbee_golfers', 'Disc Golf Irregulars', 'ranged', 1, [68, 94, 4, 18, 20, 16, 4, 58, 2.3, 340, 38], ['range', 1], ['skirmish'], ['hotbox'],
  'Been playing through since the nineties. Nice throw, man. Nice throw.', H({ hat: 'bucket', hair: 'long', hairColor: '#7a5230', top: 'poncho', topColor: '#7fae5a', bottom: 'shorts', weapon: 'throw', face: 'beard' }), { range: 108, ammo: 28, m: 'frisbee', dmg: 21, reload: 3.9 });
u('highcmd', 'dispensary_defense', 'Dispensary Security', 'infantry', 3, [66, 170, 34, 34, 46, 32, 8, 100, 1.8, 820, 78], ['barracks', 2], ['unbreakable', 'shielded'], ['hotbox'],
  'Cannot be panicked. Can be distracted by snacks. Need to see some ID.', H({ hat: 'cap', hair: 'long', top: 'hivis', topColor: '#58b04a', bottom: 'cargo', weapon: 'hammer', offhand: 'cooler', face: 'sunglasses', girth: .8 }));
u('highcmd', 'fourteener_goats', 'Fourteener Goat Riders', 'cavalry', 2, [40, 140, 14, 34, 28, 34, 38, 74, 6.2, 640, 64], ['garage', 1], ['climber', 'snow'], ['wedge'],
  'Has summited all fifty-eight. Has mentioned it fifty-eight times. So has the goat.', H({ hat: 'helmet_bike', top: 'puffer', topColor: '#f2b705', bottom: 'leggings', weapon: 'skipole', mount: 'goat', face: 'sunglasses' }));
u('highcmd', 'snowcat', 'Apocalypse Snowcat', 'monster', 3, [4, 2500, 62, 40, 32, 125, 52, 86, 4.6, 1240, 122], ['garage', 3], ['snow', 'fearsome', 'antiLarge'], ['stampede', 'bassDrop'],
  'Groomed runs. Groomed enemies. Corduroy as far as the eye can see.', { kind: 'vehicle', vehicle: 'snowcat', topColor: '#c62828', accent: '#f2b705' });
u('highcmd', 'ski_ballista', 'Black Diamond Ballista', 'siege', 3, [4, 400, 15, 12, 10, 18, 0, 66, 1.2, 1040, 100], ['workshop', 2], ['wallbreaker', 'antiLarge', 'armorPiercing'], [],
  'Fires a full-length pair of 190s. Bindings not included.', { kind: 'engine', engine: 'skiballista', topColor: '#7b5a3a', accent: '#f26b21' }, { range: 290, ammo: 26, m: 'ski', dmg: 175, reload: 9, splash: 2 });
u('highcmd', 'tenth_mountain', 'The Tenth Mountain Dewvision', 'cavalry', 4, [40, 165, 28, 50, 38, 46, 56, 90, 7.4, 1420, 140], ['garage', 3], ['snow', 'climber', 'frenzy', 'fearsome'], ['wedge', 'adrenaline'],
  'Extreme. Radical. Hydrated in the technical sense only.', H({ hat: 'helmet_moto', top: 'jumpsuit', topColor: '#2f6fd0', bottom: 'snowpants', bottomColor: '#2f6fd0', weapon: 'axe', mount: 'snowmobile', back: 'cape', accent: '#c6ff4a' }));

/* ═════ THE HOUSE: always wins ═════ */
u('house', 'pit_bosses', 'Pit Bosses', 'infantry', 1, [80, 104, 12, 28, 28, 26, 10, 64, 2.2, 280, 35], ['main', 1], ['loot'], ['allIn'],
  'Sir. Sir. Step away from the frontline, sir.', H({ top: 'suit', topColor: '#1c1c24', bottom: 'slacks', bottomColor: '#1c1c24', weapon: 'cue', face: 'sunglasses', accent: '#ff3ea5' }));
u('house', 'valet_pikes', 'Valet Stand', 'spear', 1, [80, 100, 12, 23, 34, 24, 6, 62, 2.4, 320, 36], ['barracks', 1], ['antiCav'], ['pivot'],
  'They will take your horse from here. You will not be getting it back.', H({ top: 'puffer', topColor: '#b3122d', bottom: 'slacks', bottomColor: '#15151b', weapon: 'spear', hair: 'short', accent: '#ffcf33' }));
u('house', 'elvi', 'Legion of Elvises', 'infantry', 2, [80, 125, 22, 36, 34, 30, 16, 82, 2.3, 580, 60], ['barracks', 2], ['inspiring', 'fearsome'], ['encore', 'rally'],
  'Eighty kings. No waiting. Weddings, bar mitzvahs, flanking maneuvers.', H({ hat: 'pompadour', hair: 'none', top: 'jumpsuit', topColor: '#f6f3ee', bottom: 'slacks', bottomColor: '#f6f3ee', weapon: 'mic', back: 'cape', face: 'sunglasses', accent: '#ffcf33', girth: .5 }));
u('house', 'card_sharks', 'Card Sharps', 'ranged', 1, [66, 90, 6, 20, 22, 18, 5, 60, 2.4, 360, 41], ['range', 1], ['skirmish', 'armorPiercing'], ['allIn'],
  'Fifty-two shots per clip. Fifty-three if you are not watching their sleeves.', H({ hat: 'visor', top: 'suit', topColor: '#4b1d3f', bottom: 'slacks', weapon: 'throw', accent: '#38d39f' }), { range: 95, ammo: 52, m: 'card', dmg: 17, reload: 2.6 });
u('house', 'showgirl_dragoons', 'Showgirl Dragoons', 'cavalry', 2, [44, 118, 12, 38, 28, 36, 44, 76, 7.4, 680, 70], ['garage', 1], ['inspiring', 'fearsome'], ['wedge', 'encore'],
  'Two shows nightly. Twelve pounds of ostrich each. Nobody has ever survived the kick line.', H({ hat: 'plume', hair: 'bun', top: 'sequin', topColor: '#ff3ea5', bottom: 'leggings', bottomColor: '#ff3ea5', weapon: 'spear', mount: 'horse', back: 'wings', accent: '#ffcf33' }));
u('house', 'tshirt_cannoneers', 'Residency Hype Crew', 'ranged', 2, [52, 98, 8, 20, 22, 16, 5, 68, 2.2, 560, 60], ['range', 2], ['inspiring'], ['bassDrop'],
  'WHO WANTS A FREE T-SHIRT. The correct answer is nobody.', H({ hat: 'cap', top: 'sequin', topColor: '#38d39f', bottom: 'jeans', weapon: 'tshirtcannon', accent: '#ff3ea5' }), { range: 115, ammo: 24, m: 'shirt', dmg: 34, reload: 5, splash: 1.5 });
u('house', 'party_limo', 'Bachelorette Limo', 'monster', 3, [4, 2100, 46, 44, 26, 125, 70, 90, 7.0, 1220, 124], ['garage', 3], ['drunk', 'fearsome'], ['honk', 'stampede'],
  'WOOOOOOOOOOO. She only gets married once. You only get run over once.', { kind: 'vehicle', vehicle: 'limo', topColor: '#ff3ea5', accent: '#ffffff' });
u('house', 'slot_mortar', 'Progressive Jackpot', 'siege', 3, [4, 420, 25, 12, 12, 18, 0, 64, 1.1, 1100, 108], ['workshop', 2], ['wallbreaker', 'loot'], ['allIn'],
  'Loosest mortar on the Strip. Pays out in nickels at nine hundred feet per second.', { kind: 'engine', engine: 'slotmortar', topColor: '#b3122d', accent: '#ffcf33' }, { range: 240, ammo: 30, m: 'chip', dmg: 155, reload: 8, splash: 7 });
u('house', 'high_rollers', 'The High Rollers', 'infantry', 4, [56, 160, 44, 50, 46, 42, 20, 92, 2.3, 1480, 150], ['barracks', 3], ['shielded', 'fearsome', 'loot'], ['allIn', 'encore'],
  'Comped suite, comped armor, comped war crimes.', H({ hat: 'tophat', top: 'suit', topColor: '#ffcf33', bottom: 'slacks', bottomColor: '#15151b', weapon: 'cue', offhand: 'lid', back: 'cape', face: 'mustache', accent: '#ff3ea5' }));

/* ═════ MINORS ═════ */
u('spuds', 'spud_farmers', 'Spud Militia', 'infantry', 1, [90, 108, 8, 24, 27, 24, 8, 64, 2.0, 240, 30], ['main', 1], [], ['rally'], 'Famous. Potatoes.', H({ hat: 'cap', top: 'jumpsuit', topColor: '#4a6590', bottom: 'jeans', bottomColor: '#4a6590', weapon: 'pitchfork', girth: .5 }));
u('spuds', 'tater_gunners', 'Tater Gunners', 'ranged', 1, [64, 98, 6, 18, 20, 16, 3, 62, 2.1, 380, 42], ['range', 1], [], [], 'Hairspray, PVC pipe and a dream.', H({ hat: 'bucket', top: 'flannel', topColor: '#c9a26b', bottom: 'jeans', weapon: 'potatogun', back: 'quiver' }), { range: 120, ammo: 24, m: 'potato', dmg: 30, reload: 5.4, splash: 1 });
u('spuds', 'mega_spudder', 'The Big Idaho', 'siege', 3, [4, 460, 15, 12, 10, 18, 0, 64, 1.0, 1000, 98], ['workshop', 1], ['wallbreaker'], [], 'One potato. Six tons. Loaded with sour cream and intent.', { kind: 'engine', engine: 'potatocannon', topColor: '#8a6a43', accent: '#e6d3a3' }, { range: 270, ammo: 18, m: 'potato', dmg: 230, reload: 13, splash: 6 });
u('spuds', 'combine_cav', 'Harvest Riders', 'cavalry', 2, [40, 150, 18, 32, 28, 34, 40, 68, 6.2, 600, 62], ['garage', 1], [], ['wedge'], 'Half-ton of quarter horse, quarter-ton of hash browns.', H({ hat: 'cowboy', top: 'jumpsuit', topColor: '#4a6590', bottom: 'jeans', weapon: 'pitchfork', mount: 'horse' }));
u('jefferson', 'jefferson_loggers', 'Double Cross Loggers', 'infantry', 1, [80, 116, 10, 32, 24, 30, 14, 68, 2.2, 290, 34], ['main', 1], ['armorPiercing'], ['adrenaline'], 'Seceded in 1941 and nobody noticed. Seceded again. Still nothing.', H({ hat: 'hardhat', top: 'flannel', topColor: '#5b6e3a', bottom: 'jeans', weapon: 'chainsaw', face: 'beard' }));
u('jefferson', 'grow_op_guards', 'Trespass Grow Guards', 'ranged', 1, [62, 98, 8, 20, 22, 18, 4, 66, 2.2, 400, 44], ['range', 1], ['stealth'], ['hotbox'], 'There is no trail here. There was never a trail here.', H({ hat: 'bucket', top: 'hoodie', topColor: '#46553a', bottom: 'cargo', weapon: 'crossbow', face: 'bandana' }), { range: 130, ammo: 20, m: 'bolt', dmg: 32, reload: 6 });
u('jefferson', 'sasquatch', 'Sasquatch Auxiliary', 'monster', 3, [6, 1450, 18, 60, 32, 130, 56, 92, 4.6, 1100, 100], ['workshop', 1], ['stealth', 'fearsome', 'climber'], ['adrenaline'], 'Always slightly out of focus. This is not a camera problem.', { kind: 'creature', creature: 'sasquatch', topColor: '#5a4029' });
u('burners', 'ravers', 'Dust Ravers', 'infantry', 1, [96, 92, 4, 28, 20, 26, 16, 72, 2.6, 240, 26], ['main', 1], ['frenzy', 'drunk'], ['bassDrop'], 'It is Thursday. It has been Thursday for nine days.', H({ hat: 'goggles', hair: 'pigtails', hairColor: '#ff5fa2', top: 'tank', topColor: '#d9b38c', bottom: 'leggings', bottomColor: '#6d4fa3', weapon: 'hammer', face: 'bandana', back: 'wings', accent: '#ff7a00' }));
u('burners', 'fire_spinners', 'Fire Spinners', 'ranged', 2, [54, 96, 4, 28, 22, 24, 10, 74, 2.6, 520, 52], ['range', 1], ['fire', 'fearsome'], ['molotovs'], 'Safety third.', H({ hat: 'crown', hair: 'mohawk', hairColor: '#ff7a00', top: 'tank', topColor: '#b98a63', bottom: 'skirt', bottomColor: '#4b2e6b', weapon: 'throw', offhand: 'torch', face: 'paint' }), { range: 65, ammo: 16, m: 'molotov', dmg: 46, reload: 6, splash: 4 });
u('burners', 'mutant_vehicle', 'Mutant Vehicle', 'monster', 3, [4, 2200, 36, 44, 26, 120, 60, 94, 6.0, 1100, 104], ['garage', 1], ['fire', 'fearsome', 'inspiring'], ['bassDrop', 'honk'], 'It is a snail. It is a pirate ship. It has a permit from a department that no longer exists.', { kind: 'vehicle', vehicle: 'artcar', topColor: '#c2572b', accent: '#ffcf33' }, { range: 60, ammo: 40, m: 'molotov', dmg: 70, reload: 4, splash: 4 });
u('wyoming', 'unverified_cowboys', 'Unverified Cowboys', 'cavalry', 1, [48, 124, 10, 32, 26, 30, 38, 74, 7.0, 460, 48], ['main', 1], ['stealth'], ['wedge'], 'Have you ever met anyone from Wyoming? Exactly.', H({ hat: 'cowboy', top: 'duster', topColor: '#8d939c', bottom: 'jeans', bottomColor: '#6c727b', weapon: 'spear', mount: 'horse', face: 'bandana' }));
u('wyoming', 'jackalopes', 'Jackalope Warren', 'monster', 2, [24, 260, 6, 40, 34, 44, 40, 70, 7.6, 620, 54], ['garage', 1], ['skirmish', 'stealth'], ['stampede'], 'Taxidermists swore they were fake. Taxidermists were compromised.', { kind: 'creature', creature: 'jackalope', topColor: '#a5855c' });
u('wyoming', 'census_takers', 'The Entire Population', 'infantry', 1, [70, 110, 14, 28, 32, 26, 8, 80, 2.1, 300, 34], ['main', 1], ['disciplined'], ['rally'], 'All of them. This is all of them.', H({ hat: 'cowboy', top: 'flannel', topColor: '#7d848d', bottom: 'jeans', weapon: 'shovel', offhand: 'lid' }));
/* neutral / rebels */
u('wild', 'squatters', 'Parking Lot Settlers', 'infantry', 1, [80, 92, 6, 22, 22, 22, 6, 50, 2.1, 200, 24], ['main', 1], ['skittish'], [], 'Section C, Row 14. They have named it New Jerusalem.', H({ hat: 'cone', top: 'poncho', topColor: '#7a7a6c', bottom: 'cargo', weapon: 'bat', offhand: 'lid' }));
u('wild', 'karens', 'Unsupervised Managers', 'infantry', 2, [64, 105, 10, 30, 28, 28, 14, 78, 2.3, 420, 44], ['barracks', 1], ['fearsome', 'annoying'], ['speakToManager'], 'There is no manager any more. They are still asking.', H({ hair: 'short', hairColor: '#e0c47c', top: 'puffer', topColor: '#c46a8a', bottom: 'leggings', weapon: 'golfclub', face: 'sunglasses' }));
u('wild', 'raccoons', 'Organized Raccoons', 'monster', 1, [60, 70, 0, 26, 30, 20, 14, 56, 4.4, 260, 20], ['main', 1], ['loot', 'stealth'], [], 'They formed a union in the first week. Great dental.', { kind: 'creature', creature: 'raccoon' });
u('wild', 'geese', 'Canada Geese', 'monster', 2, [48, 85, 0, 38, 32, 28, 26, 95, 5.0, 380, 26], ['main', 1], ['flying', 'fearsome', 'annoying'], ['honk'], 'No allies. No demands. Only hate.', { kind: 'creature', creature: 'goose' });
u('wild', 'garden_archers', 'Farmers Market Volunteers', 'ranged', 1, [60, 88, 4, 16, 18, 16, 3, 50, 2.2, 280, 32], ['range', 1], [], [], 'Heirloom tomatoes, four dollars a pound, or free at velocity.', H({ hat: 'bucket', top: 'apron', topColor: '#7fae5a', bottom: 'jeans', weapon: 'slingshot' }), { range: 100, ammo: 22, m: 'rock', dmg: 19, reload: 4.4 });
u('wild', 'moose', 'A Moose', 'monster', 3, [3, 2600, 20, 54, 24, 150, 90, 88, 6.0, 900, 60], ['workshop', 1], ['fearsome', 'frenzy'], ['stampede'], 'Nobody recruited the moose.', { kind: 'creature', creature: 'moose' });

export const UNITS: UnitDef[] = out;
export const UNIT: Record<string, UnitDef> = Object.fromEntries(out.map(d => [d.id, d]));
/** units a faction can recruit (own roster + nothing else) */
export const rosterOf = (f: FactionId) => out.filter(d => d.faction === f);
