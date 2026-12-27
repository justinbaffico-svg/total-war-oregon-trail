import type { Biome, LandmarkId, RegionDef, ResourceId } from '@/core/types';
const R: RegionDef[] = [];
const r = (id: string, name: string, nick: string, state: RegionDef['state'], lat: number, lon: number, biome: Biome, size: 1 | 2 | 3 | 4, wealth: number, food: number, landmark: LandmarkId | undefined, resource: ResourceId | undefined, blurb: string) =>
  R.push({ id, name, nick, state, lat, lon, biome, size, wealth, food, landmark, resource, blurb });

/* Washington */
r('seattle', 'Seattle', 'The Zone', 'WA', 47.61, -122.33, 'rainforest', 4, 260, 60, 'needle', 'coffee', 'Six blocks, forty-one subcommittees, one working espresso machine.');
r('bellingham', 'Bellingham', 'Almost Canada', 'WA', 48.75, -122.48, 'rainforest', 2, 120, 70, 'shipwreck', 'fish', 'Kept the border open out of politeness.');
r('olympia', 'Olympia', 'Zine Capital', 'WA', 47.04, -122.9, 'rainforest', 2, 130, 65, undefined, 'timber', 'Every building is a record store. Two of them are also governments.');
r('yakima', 'Yakima', 'The Palm Springs of Washington', 'WA', 46.6, -120.51, 'farmland', 2, 110, 130, undefined, 'wine', 'A real billboard said that. The billboard survived.');
r('tricities', 'Tri-Cities', 'The Glow', 'WA', 46.23, -119.2, 'sagebrush', 2, 140, 80, 'reactor', 'uranium', 'Night lights are free. Do not ask about the tumbleweeds.');
r('spokane', 'Spokane', 'Spokompton', 'WA', 47.66, -117.43, 'forest', 3, 170, 85, 'dam', 'scrap', 'It is pronounced spo-CAN. Wars have begun over less. This one, for instance.');
/* Oregon */
r('portland', 'Portland', 'Stumptown', 'OR', 45.52, -122.68, 'rainforest', 4, 240, 75, 'bridgeOfGods', 'coffee', 'End of the Trail. Beginning of the line for brunch.');
r('astoria', 'Astoria', 'Never Say Die', 'OR', 46.12, -123.75, 'coast', 1, 80, 75, 'shipwreck', 'fish', 'Local children keep finding pirate maps. It is a whole thing.');
r('eugene', 'Eugene', 'Tie-Dye Station', 'OR', 44.05, -123.09, 'rainforest', 3, 150, 90, undefined, 'weed', 'Track Town. The track is now a moat.');
r('bend', 'Bend', 'Brewery Row', 'OR', 44.06, -121.31, 'forest', 2, 150, 60, 'volcano', 'snow', 'One brewery per resident. The arms race ended in a tie.');
r('bakercity', 'Baker City', 'Ye Olde Rest Stop', 'OR', 44.78, -117.83, 'sagebrush', 1, 70, 60, 'reststop', 'copper', 'The Oregon Trail museum. Gift shop still fully operational.');
r('burns', 'Burns', 'The Occupied Birdwatch', 'OR', 43.59, -119.05, 'sagebrush', 1, 50, 45, 'windfarm', 'cattle', 'Send snacks.');
r('medford', 'Medford', 'Shakespeare in the Smoke', 'OR', 42.33, -122.87, 'forest', 2, 120, 90, undefined, 'wine', 'All the world is a stage and the stage is on fire.');
/* California */
r('yreka', 'Yreka', 'State of Jefferson', 'CA', 41.73, -122.63, 'forest', 2, 90, 65, 'volcano', 'timber', 'Capital of a state that has seceded nine times this year.');
r('eureka', 'Eureka', 'Bigfoot Country', 'CA', 40.8, -124.05, 'coast', 1, 90, 65, 'redwoods', 'weed', 'Every gift shop sells the same bear. The bear is not a bear.');
r('redding', 'Redding', 'Surface of the Sun', 'CA', 40.59, -122.39, 'forest', 2, 100, 70, 'dam', 'timber', '118 degrees in the shade. There is no shade.');
r('roseville', 'Roseville', 'The Cul-de-Sac', 'CA', 38.78, -121.2, 'farmland', 4, 250, 110, 'megamart', 'gas', 'Three big-box stores, one gate code, zero tolerance.');
r('sanfrancisco', 'San Francisco', 'Seed Round', 'CA', 37.7, -122.35, 'coast', 4, 330, 35, 'goldengate', 'chips', 'Studio apartment: nine thousand scrip a month. Still.');
r('sanjose', 'San Jose', 'The Campus', 'CA', 37.25, -121.7, 'coast', 3, 260, 50, 'pyramidtower', 'chips', 'Ping-pong tables as far as the eye can see.');
r('fresno', 'Fresno', 'The Raisin Kingdom', 'CA', 36.74, -119.78, 'farmland', 3, 130, 190, 'giantCow', 'cattle', 'Feeds the entire West. Would like a thank-you, just once.');
r('tahoe', 'Truckee', 'Donner, Party of Six', 'CA', 39.33, -120.35, 'alpine', 1, 130, 25, 'skilodge', 'snow', 'Your table is ready.');
/* Nevada */
r('reno', 'Reno', 'Biggest Little War', 'NV', 39.55, -119.7, 'desert', 3, 170, 45, 'rollercoaster', 'scrap', 'The arch still lights up. Three of the letters, anyway.');
r('blackrock', 'Black Rock City', 'The Playa', 'NV', 40.79, -119.2, 'playa', 2, 60, 20, 'burningman', 'scrap', 'Population: 0. Population in late August: oh no.');
r('elko', 'Elko', 'Cowboy Poetry', 'NV', 40.83, -115.76, 'sagebrush', 1, 110, 50, 'openpit', 'copper', 'Haikus at high noon.');
r('ely', 'Ely', 'Loneliest Road', 'NV', 39.25, -114.89, 'desert', 1, 70, 35, 'reststop', 'copper', 'There is a stamp for your passport. There is nothing else.');
r('tonopah', 'Tonopah', 'The Clown Motel', 'NV', 38.07, -117.23, 'desert', 1, 80, 25, 'clownmotel', 'scrap', 'Next door to a graveyard. Real place. Free parking.');
r('rachel', 'Rachel', 'Area Fifty-Something', 'NV', 37.65, -115.74, 'desert', 1, 90, 20, 'saucer', 'uranium', 'They did, in fact, storm it. The burritos were excellent.');
r('lasvegas', 'Las Vegas', 'The House', 'NV', 36.17, -115.14, 'desert', 4, 340, 25, 'strip', 'chips', 'The lights never went out. Nobody will say what is powering them.');
/* Idaho */
r('boise', 'Boise', 'Tater Tot Citadel', 'ID', 43.62, -116.2, 'sagebrush', 3, 170, 130, 'potato', 'potatoes', 'Boy-see. Not boy-zee. Guards will check.');
r('twinfalls', 'Twin Falls', 'Jump Site', 'ID', 42.56, -114.46, 'farmland', 2, 100, 150, 'grainElevator', 'potatoes', 'Someone tried to rocket a canyon here once. Recruiting posters lean into it.');
r('idahofalls', 'Idaho Falls', 'Spud Terminus', 'ID', 43.49, -112.03, 'farmland', 2, 100, 140, 'grainElevator', 'potatoes', 'The falls are fine. Everyone is here for the potatoes.');
r('coeurdalene', "Coeur d'Alene", 'The Lake House', 'ID', 47.68, -116.6, 'forest', 2, 130, 70, 'skilodge', 'timber', 'French for "please stop moving here".');
r('lewiston', 'Lewiston', 'Inland Seaport', 'ID', 46.35, -116.9, 'plains', 1, 80, 95, 'grainElevator', 'timber', '465 miles from the ocean and extremely proud of the port.');
/* Utah */
r('saltlake', 'Salt Lake City', 'The Beehive', 'UT', 40.76, -111.89, 'desert', 4, 260, 120, 'beehive', 'salt', 'Every street is numbered. Every basement holds nine tons of wheat.');
r('provo', 'Provo', 'Happy Valley', 'UT', 40.2, -111.62, 'alpine', 3, 180, 100, 'stadium', 'jello', 'Soda shops outnumber traffic lights. Nobody here has slept in on a Sunday.');
r('stgeorge', 'St. George', 'Dixie Cup', 'UT', 37.1, -113.58, 'redrock', 2, 130, 50, undefined, 'salt', 'Golf in January, spontaneous combustion in July.');
r('moab', 'Moab', 'Jeep Mecca', 'UT', 38.57, -109.55, 'redrock', 1, 110, 25, 'arches', 'gas', 'Everyone came for the arches and stayed because the axle broke.');
/* Montana */
r('missoula', 'Missoula', 'A River Runs It', 'MT', 46.87, -113.99, 'forest', 2, 120, 75, undefined, 'timber', 'MFA program now also trains swordsmen.');
r('kalispell', 'Kalispell', 'Going-to-the-Gun', 'MT', 48.2, -114.31, 'alpine', 2, 100, 65, 'skilodge', 'timber', 'Glacier National Park. Glacier not included.');
r('butte', 'Butte', 'The Pit', 'MT', 45.95, -112.55, 'plains', 2, 120, 50, 'openpit', 'copper', 'Yes, it is pronounced that way. Yes, we have heard it.');
r('greatfalls', 'Great Falls', 'Silo Country', 'MT', 47.5, -111.3, 'plains', 2, 100, 110, 'grainElevator', 'cattle', 'Some of the silos hold grain.');
r('bozeman', 'Bozeman', 'Boz Angeles', 'MT', 45.68, -111.04, 'alpine', 3, 190, 80, 'observatory', 'snow', 'Average home price: one kidney, inspection waived.');
r('billings', 'Billings', 'The Magic City', 'MT', 45.78, -108.5, 'plains', 3, 160, 110, 'bison', 'gas', 'Named the Magic City. Has not explained the trick.');
r('milescity', 'Miles City', 'Bucking Horse Sale', 'MT', 46.4, -105.84, 'plains', 1, 70, 110, 'waterTower', 'cattle', 'Population of horses: undisclosed.');
/* Wyoming (alleged) */
r('jackson', 'Jackson', 'Billionaire Bunker', 'WY', 43.48, -110.76, 'alpine', 2, 220, 40, 'geyser', 'snow', 'Fur coats, elk antlers, eleven-car garages. Defenses: a doorman.');
r('casper', 'Casper', 'Unconfirmed Settlement', 'WY', 42.85, -106.32, 'plains', 2, 110, 80, 'windfarm', 'gas', 'Satellite imagery is inconclusive.');
r('cheyenne', 'Cheyenne', 'Allegedly Wyoming', 'WY', 41.14, -104.82, 'plains', 3, 130, 100, 'waterTower', 'cattle', 'A capital city, according to people who have been wrong before.');
/* Colorado */
r('denver', 'Denver', 'Mile High Command', 'CO', 39.74, -104.99, 'plains', 4, 260, 80, 'stadium', 'weed', 'The blue horse at the airport is awake now.');
r('coloradosprings', 'Colorado Springs', 'Under the Mountain', 'CO', 38.83, -104.82, 'alpine', 3, 180, 65, 'observatory', 'uranium', 'There is a twenty-five ton door in the mountain. Something inside is knocking.');
r('aspen', 'Aspen', 'Après Everything', 'CO', 39.25, -106.75, 'alpine', 2, 230, 20, 'skilodge', 'snow', 'The last place on Earth with a functioning fondue district.');
r('grandjunction', 'Grand Junction', 'Neither Grand', 'CO', 39.06, -108.55, 'redrock', 2, 110, 90, undefined, 'wine', 'It is a junction, though. We will give them that.');
r('durango', 'Durango', 'Narrow Gauge', 'CO', 37.27, -107.88, 'alpine', 1, 110, 55, 'waterTower', 'copper', 'The steam train still runs. It has guns on it now.');

export const REGIONS = R;
export const REGION: Record<string, RegionDef> = Object.fromEntries(R.map(x => [x.id, x]));
export const REGION_INDEX: Record<string, number> = Object.fromEntries(R.map((x, i) => [x.id, i]));
export const RESOURCE_INFO: Record<ResourceId, { name: string; icon: string }> = {
  coffee: { name: 'Coffee', icon: '☕' }, potatoes: { name: 'Potatoes', icon: '🥔' }, timber: { name: 'Timber', icon: '🪵' }, chips: { name: 'Chips (all kinds)', icon: '🎰' }, cattle: { name: 'Cattle', icon: '🐄' }, weed: { name: 'Herbs', icon: '🌿' },
  salt: { name: 'Salt', icon: '🧂' }, fish: { name: 'Salmon', icon: '🐟' }, copper: { name: 'Copper', icon: '🪙' }, wine: { name: 'Pinot', icon: '🍷' }, uranium: { name: 'Spicy Rocks', icon: '☢️' }, jello: { name: 'Jell-O', icon: '🟩' }, snow: { name: 'Fresh Pow', icon: '❄️' }, gas: { name: 'Gas (Regular)', icon: '⛽' }, scrap: { name: 'Scrap', icon: '🔩' },
};
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
