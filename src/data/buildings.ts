import type { BuildingChain, ChainId, FactionId } from '@/core/types';
/** `main` level = settlement size (1 Rest Stop … 4 Metropolis) and unlocks slots: main level + 2 other chains. */
export const CHAINS: BuildingChain[] = [
  { id: 'main', name: 'Settlement', icon: '🏚️', levels: [
    { name: 'Rest Stop', cost: 0, turns: 1, mods: { incomeFlat: 40 }, blurb: 'Two vending machines and a dream. One of them takes cards.' },
    { name: 'Strip Mall', cost: 1400, turns: 3, mods: { incomeFlat: 110, recruitSlots: 1 }, blurb: 'A nail salon, a vape shop, a government.' },
    { name: 'Walkable Downtown', cost: 3200, turns: 5, mods: { incomeFlat: 230, recruitSlots: 1, growthPct: .1 }, blurb: 'Mixed-use zoning, achieved by collapsing the zoning board.' },
    { name: 'Metropolis', cost: 6500, turns: 7, mods: { incomeFlat: 420, recruitSlots: 2, cloutFlat: 1 }, blurb: 'Brunch. Actual brunch.' }] },
  { id: 'barracks', name: 'Muster Hall', icon: '⚔️', levels: [
    { name: 'Rec Center', cost: 700, turns: 2, mods: {}, blurb: 'Pickleball courts converted at great emotional cost.' },
    { name: 'CrossFit Box', cost: 1900, turns: 3, mods: { xpPct: .1 }, blurb: 'The recruits will tell you all about it.' },
    { name: 'Megachurch Arena', cost: 4200, turns: 5, mods: { xpPct: .2, recruitCostPct: -.05 }, blurb: 'Seats 14,000. Fog machines included.' }],
    skins: { dads: ['Little League Field', 'Garage Gym', 'Clubhouse with Bylaws'], deseret: ['Stake Gym', 'Youth Camp', 'The Conference Center'], chaz: ['Free Speech Tent', 'Occupied Precinct', 'General Assembly'], stumptown: ['Bouldering Gym', 'Axe-Throwing Bar', 'Roseland Ballroom'], tech: ['Open-Plan Office', 'Offsite Retreat', 'Executive Bunker'], bigsky: ['VFW Hall', 'Compound', 'Bigger Compound'], highcmd: ['Trailhead', 'Base Lodge', 'Double Black Summit'], house: ['Bell Desk', 'Security Office', 'The Penthouse'] } },
  { id: 'range', name: 'Range', icon: '🎯', levels: [
    { name: 'Batting Cages', cost: 650, turns: 2, mods: {}, blurb: 'Token-operated marksmanship.' },
    { name: 'Outdoor Superstore', cost: 1800, turns: 3, mods: { rangedDmgPct: .05 }, blurb: 'The taxidermy counts as staff.' }] },
  { id: 'garage', name: 'Motor Pool', icon: '🛞', levels: [
    { name: 'Bike Co-op', cost: 800, turns: 2, mods: {}, blurb: 'Someone will fix your wheel and explain fixies to you.' },
    { name: 'Tire Shop', cost: 2000, turns: 3, mods: { moveRangePct: .03 }, blurb: 'You need four. They always say four.' },
    { name: 'Monster Truck Arena', cost: 4400, turns: 5, mods: { moveRangePct: .05 }, blurb: 'SUNDAY SUNDAY SUNDAY.' }] },
  { id: 'workshop', name: 'Workshop', icon: '🔧', levels: [
    { name: 'Makerspace', cost: 1200, turns: 3, mods: { siegePct: .05 }, blurb: 'Eleven 3D printers. Nine are printing parts for the others.' },
    { name: 'Abandoned Hardware Megastore', cost: 3000, turns: 4, mods: { siegePct: .15 }, blurb: 'The one guy who knew where everything was is dead. Long live his notebook.' }] },
  { id: 'farm', name: 'Food', icon: '🌽', levels: [
    { name: 'Community Garden', cost: 500, turns: 2, mods: { foodFlat: 35 }, blurb: 'Mostly zucchini. So much zucchini.' },
    { name: 'Farmers Market', cost: 1500, turns: 3, mods: { foodFlat: 80, growthPct: .05 }, blurb: 'Local honey, local cheese, local militia.' },
    { name: 'Bulk Warehouse Club', cost: 3400, turns: 4, mods: { foodFlat: 160, growthPct: .1, orderFlat: 3 }, blurb: 'The hot dog is still $1.50. Civilization endures.' }],
    skins: { deseret: ['Basement Storage', 'Bishop’s Pantry', 'Mountain of Wheat'], chaz: ['Garden on Cardboard', 'Garden with Soil', 'Free Store'] } },
  { id: 'market', name: 'Commerce', icon: '💰', levels: [
    { name: 'Yard Sale', cost: 600, turns: 2, mods: { incomeFlat: 90 }, blurb: 'Everything must go. Including, eventually, the yard.' },
    { name: 'Flea Market', cost: 1700, turns: 3, mods: { incomeFlat: 200, tradePct: .05 }, blurb: 'Socks. Swords. Sword socks.' },
    { name: 'Outlet Mall', cost: 3900, turns: 5, mods: { incomeFlat: 400, tradePct: .1 }, blurb: 'Was 900. Now 400. Was never 900.' }] },
  { id: 'culture', name: 'Vibes', icon: '🎪', levels: [
    { name: 'Drum Circle', cost: 550, turns: 2, mods: { orderFlat: 6, cloutFlat: .5 }, blurb: 'It has not stopped. It cannot be stopped.' },
    { name: 'Dive Bar', cost: 1500, turns: 3, mods: { orderFlat: 11, cloutFlat: 1 }, blurb: 'Two-drink minimum, no-stab maximum.' },
    { name: 'Outdoor Amphitheater', cost: 3600, turns: 5, mods: { orderFlat: 18, cloutFlat: 2.5 }, blurb: 'Every surviving jam band plays nightly. Unfortunately.' }],
    skins: { deseret: ['Ward Potluck', 'Dirty Soda Shop', 'Road Show Stadium'], dads: ['Block Party', 'Sports Bar with 60 TVs', 'Fourth of July Spectacular'], house: ['Penny Slots', 'Lounge Act', 'Vegas Residency'] } },
  { id: 'library', name: 'Know-How', icon: '📚', levels: [
    { name: 'Little Free Library', cost: 700, turns: 2, mods: { researchPct: .1 }, blurb: 'Take a book, leave a siege manual.' },
    { name: 'Community College', cost: 2100, turns: 4, mods: { researchPct: .22 }, blurb: 'Credits transfer to nowhere, because nowhere is left.' },
    { name: 'The Last Data Center', cost: 4600, turns: 6, mods: { researchPct: .4 }, blurb: 'Contains 40% of all human knowledge and 100% of the cat videos.' }] },
  { id: 'walls', name: 'Defenses', icon: '🧱', levels: [
    { name: 'Orange Cones', cost: 600, turns: 2, mods: { garrisonPct: .2 }, blurb: 'A surprisingly strong psychological barrier. Plus some pallets.' },
    { name: 'Jersey Barriers', cost: 1800, turns: 3, mods: { garrisonPct: .4, orderFlat: 2 }, blurb: 'The highway department would be proud.' },
    { name: 'Shipping Container Wall', cost: 4200, turns: 5, mods: { garrisonPct: .7, orderFlat: 4 }, blurb: 'Three stories tall, still tagged "FRAGILE".' }] },
  { id: 'special', name: 'Landmark', icon: '⭐', levels: [
    { name: 'Roadside Attraction', cost: 2200, turns: 4, mods: { cloutFlat: 2, orderFlat: 5, incomePct: .04 }, blurb: "World's Largest something. Everyone has to stop." },
    { name: 'National Monument', cost: 6000, turns: 7, mods: { cloutFlat: 5, orderFlat: 10, incomePct: .1, moralePct: .04 }, blurb: 'There is a gift shop. The gift shop is the monument.' }],
    skins: { deseret: ['Pioneer Village', 'The Great Hive'], chaz: ['Tomb of the Unknown Barista', 'The Big Mural'], dads: ['The Perfect Lawn', 'Lawn of Lawns'], stumptown: ['Vortex of Bookstores', 'The Carpet'], tech: ['The Unicorn', 'The Singularity (Beta)'], bigsky: ['Biggest Ball of Barbed Wire', 'The Great Empty'], highcmd: ['The Blue Horse', 'The Last Lift'], house: ['Wedding Chapel', 'The Orb'] } },
];
export const CHAIN: Record<ChainId, BuildingChain> = Object.fromEntries(CHAINS.map(c => [c.id, c])) as never;
export const levelName = (c: ChainId, lvl: number, f: FactionId) => CHAIN[c].skins?.[f]?.[lvl - 1] ?? CHAIN[c].levels[lvl - 1]?.name ?? '-';
