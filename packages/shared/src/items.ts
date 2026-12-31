import { LEGENDS, legendOf } from './legends.ts'
import { pieceOf } from './avatar.ts'
import { isFlower } from './flowers.ts'
import { PETS, type PetKind, petOf } from './pets.ts'

export const ITEMS = {
  glowstick: { name: 'Glow stick', use: 'Wave', hint: 'Wave it at the stage.' },
  snowball: { name: 'Snowball', use: 'Throw', hint: 'Throw it where you are facing.' },
  cocoa: { name: 'Hot cocoa', use: 'Sip', hint: 'Warm hands, warm heart.' },
  sparkler: { name: 'Sparkler', use: 'Wave', hint: 'Found by the pit.' },
  foamHand: { name: 'Foam hand', use: 'Cheer', hint: 'Found by the pit.' },
  candyCane: { name: 'Candy cane', use: 'Wave', hint: 'Found in the Christmas zone.' },
  gift: { name: 'Gift box', use: 'Show', hint: 'Found under the tree.' },
  guitar: { name: 'Toy guitar', use: 'Play', hint: 'Found in the arcade.' },
  gelPistol: { name: 'Pocket pistol', use: 'Shoot', hint: 'Free sidearm. Quick to swing, light hits.' },
  gelBlaster: { name: 'Gel rifle', use: 'Shoot', hint: 'Free rifle. Steady fire where you look.' },
  gelLongshot: { name: 'Longshot', use: 'Shoot', hint: 'Free sniper. Slow and heavy, no scope.' },
  gelViper: { name: 'Viper pistol', use: 'Shoot', hint: 'Red dot sight, tight aim and harder hits.' },
  gelRepeater: { name: 'Aurora rifle', use: 'Shoot', hint: 'Fast and accurate, with a 3x scope.' },
  gelFrost: { name: 'Frostbite sniper', use: 'Shoot', hint: '8x scope. Half a player in one shot.' },
  gelScatter: { name: 'Snowburst', use: 'Shoot', hint: 'Five balls at once. Best up close.' },
  gelComet: { name: 'Comet launcher', use: 'Shoot', hint: 'One slow, huge splat.' },
  skateboard: { name: 'Skateboard', use: 'Ride', hint: 'The fastest way around.' },
  scooter: { name: 'Mini scooter', use: 'Ride', hint: 'Quick, and easy to steer.' },
  miniCar: { name: 'Mini car', use: 'Drive', hint: 'A compact four seater for the mountain road.' },
  car: { name: 'Touring car', use: 'Drive', hint: 'A roomy four seater for the mountain road.' },
  sedan: { name: 'Hill sedan', use: 'Drive', hint: 'A comfortable four seater for the mountain road.' },
  convertible: { name: 'Open top', use: 'Drive', hint: 'A two seater with the hills all around you.' },
  suv: { name: 'Hill SUV', use: 'Drive', hint: 'A six seater built for the mountain road.' },
  cityBike: { name: 'City bike', use: 'Ride', hint: 'A two seat motorbike for the mountain road.' },
  // Only for riders who signed up at Hnaruak. A yellow helmet comes with it (Rin, 2026-12-23)
  bike: { name: 'Work scooter', use: 'Ride', hint: 'For riders at work. The yellow helmet goes on by itself.' },
  balloon: { name: 'Heart balloon', use: 'Wave', hint: 'Won at the carnival.' },
  plush: { name: 'Teddy bear', use: 'Hug', hint: 'Won at the carnival.' },
  cottonCandy: { name: 'Cotton candy', use: 'Eat', hint: 'Won at the carnival.' },
  popcorn: { name: 'Popcorn', use: 'Eat', hint: 'Free at the store.' },
  pinwheel: { name: 'Pinwheel', use: 'Blow', hint: 'Won at the carnival.' },
  skates: { name: 'Roller skates', use: 'Skate', hint: 'Glide on eight glowing wheels.' },
  hoverboard: { name: 'Hoverboard', use: 'Ride', hint: 'Floats over the snow on a cushion of light.' },
  knife: { name: 'Foam knife', use: 'Swing', hint: 'Free melee. Quick little jabs up close.' },
  bat: { name: 'Snow bat', use: 'Swing', hint: 'Slower swings that land hard.' },
  sword: { name: 'Frost sword', use: 'Swing', hint: 'Long reach and a heavy slash.' },
  zopaChem: { name: 'Zopa Chem', use: 'Swing', hint: 'The Mizo machete: a blade that widens to a broad, squared tip, so every chop lands heavy.' },
  firework: { name: 'Firework', use: 'Launch', hint: 'Aim at the sky and light it. Each one goes once.' },
  fountain: { name: 'Fountain cracker', use: 'Plant', hint: 'Set it down, step back: a tall fountain of sparks.' },
  bomb: { name: 'Snow bomb', use: 'Plant', hint: 'Set it down and run. A big bang and a cloud of glitter.' },
  // Camping on Sakawrhmuituai Tlang, see camp.ts (Rin, 2026-12-26)
  tent: { name: '1 sleeper tent', use: 'Set up', hint: 'Small and snug, for you alone.' },
  tent2: { name: '2 sleeper tent', use: 'Set up', hint: 'Room for you and a friend, side by side.' },
  tent4: { name: '4 sleeper tent', use: 'Set up', hint: 'A big tent with upright walls, for the whole gang.' },
  fireStarter: { name: 'Bonfire starter', use: 'Light', hint: 'Lights one bonfire in front of a tent, yours or a friend\'s.' },
  rawChicken: { name: 'Raw whole chicken', use: 'Roast', hint: 'Roast it over a bonfire on the hill, then eat it hot.' },
  campChair: { name: 'Camping chair', use: 'Set down', hint: 'Put it by the fire or at the sunset, and sit down. Friends can sit on it too.' },
  lantern: { name: 'Camping lantern', use: 'Set down', hint: 'Carry it to light your way up the hill, or stand it on the ground.' },
  kettle: { name: 'Camping kettle', use: 'Boil', hint: 'Put it on a bonfire and make tea for up to four, or on a coffee table to make coffee.' },
  teaLeaves: { name: 'Packet of tea leaves', use: 'Brew', hint: 'Makes four cups of tea in a kettle.' },
  mug: { name: 'Camping mug', use: 'Fill', hint: 'Fill it with tea at a bonfire, coffee at a coffee table, or rice beer from a Zupui. It is yours again once you drank up.' },
  paperCup: { name: 'Disposable cup', use: 'Fill', hint: 'For one cup of tea, coffee or Zupui. Handy for friends without a mug.' },
  // Coffee made by hand, see coffee.ts (Rin, 2026-12-28)
  coffeeTable: { name: 'Coffee table', use: 'Set down', hint: 'A folding table with a little gas stove. Set it down beside your tent and put your coffee gear on it.' },
  grinder: { name: 'Coffee grinder', use: 'Set out', hint: 'A hand grinder with a crank. Every coffee starts with it.' },
  pourOver: { name: 'Pour over set', use: 'Set out', hint: 'A dripper with paper filters on a glass jug. For a clear, light coffee.' },
  frenchPress: { name: 'French press', use: 'Set out', hint: 'A glass pot with a plunger. For a strong, full coffee.' },
  mokaPot: { name: 'Moka pot', use: 'Set out', hint: 'A little steel pot that makes its coffee right on the stove. For a short, bold one. No kettle needed.' },
  coffeeBeans: { name: 'Bag of coffee beans', use: 'Make coffee', hint: 'Makes four cups of coffee at your coffee table.' },
  // Rice beer by the pot, see zupui.ts (Rin, 2026-12-27)
  zupui5: { name: '5 litre Zupui', use: 'Set down', hint: 'A clay pot of rice beer, 20 cups. Set it down beside your tent.' },
  zupui10: { name: '10 litre Zupui', use: 'Set down', hint: 'A big clay pot of rice beer, 40 cups. Set it down beside your tent.' },
  // To make a tent cosy (Rin, 2026-12-27)
  sleepingBag: { name: 'Sleeping bag', use: 'Lay out', hint: 'Warm and soft. Lay one out on every mat in your tent.' },
  fairyLights: { name: 'Fairy lights', use: 'Hang up', hint: 'Warm little lights along your tent.' },
  bunting: { name: 'Bunting', use: 'Hang up', hint: 'Colourful flags over the door of your tent.' },
  tentStar: { name: 'Star lantern', use: 'Hang up', hint: 'A glowing Christmas star for the top of your tent.' },
  puanThrow: { name: 'Puan throw', use: 'Lay over', hint: 'A woven Mizo cloth over the roof of your tent.' },
  doorRug: { name: 'Door rug', use: 'Lay out', hint: 'A soft rug before the door of your tent.' },
  flowerPots: { name: 'Flower pots', use: 'Put up', hint: 'Two pots of flowers beside the door of your tent.' },
  // For the riverside, see fishing.ts and crafts.ts (Rin, 2026-12-27)
  rod: { name: 'Bamboo rod', use: 'Cast', hint: 'A simple rod to begin with. Fish take their time, and some get away.' },
  rod2: { name: 'River rod', use: 'Cast', hint: 'Bites come sooner, fewer get away, and rarer fish show up.' },
  rod3: { name: 'Master rod', use: 'Cast', hint: 'Quick bites, a firm hook and the best luck with rare fish.' },
  scoopNet: { name: 'Net scoop', use: 'Scoop', hint: 'For small fish, shrimps and crabs in the shallow water. Wade in at the Riverside and scoop.' },
  bigBucket: { name: 'Big fish bucket', use: 'Set down', hint: 'Keeps up to 30 fish, on top of what your other buckets hold. Set it down by the river, and everybody sees what you caught.' },
  bucket: { name: 'Fish bucket', use: 'Set down', hint: 'Keeps up to 10 fish. Set it down by the river, and everybody sees what you caught.' },
  lifeJacket: { name: 'Life jacket', use: 'Swim', hint: 'Having it is enough: walk into the river and swim.' },
  kayak: { name: 'Single kayak', use: 'Put in', hint: 'Your own kayak for one. Put it in at the river as often as you like.' },
  kayak2: { name: 'Couple kayak', use: 'Put in', hint: 'Two seats: you steer, and a friend gets in at the front.' },
  // To lie on and let the river carry you, see floaty.ts (Rin, 2026-12-28)
  floaty: { name: 'Single floaty', use: 'Put in', hint: 'Lie down and let the river carry you. A place for your speaker, and 2 slots for drinks and other things.' },
  floaty2: { name: 'Double floaty', use: 'Put in', hint: 'Room for two, side by side. A place for a speaker, and 4 slots for drinks and other things.' },
  floaty4: { name: 'Quad floaty', use: 'Put in', hint: 'A floating island for four. A place for a speaker, and 6 slots for drinks and other things.' },
  snorkel: { name: 'Snorkel', use: 'Dive', hint: 'A mask and a snorkel: stay under water for a minute instead of 30 seconds.' },
  divingGear: { name: 'Diving gear', use: 'Dive', hint: 'Mask, fins and a gas tank: up to three minutes under water, and you swim faster.' },
  gasTank: { name: 'Gas tank', use: 'Dive', hint: 'Three minutes of air for your diving gear. Once it is used up you need a new one.' },
  sticks: { name: 'Firewood', use: 'Add', hint: 'Twigs and branches from the hill. They keep a bonfire burning.' },
  // For a shelter built by hand, see shelter.ts (Rin, 2026-12-27)
  bamboo: { name: 'Bamboo', use: 'Build', hint: 'Cut on the hill and by the river. For the frame of a shelter.' },
  leaves: { name: 'Broad leaves', use: 'Build', hint: 'Cut on the hill and by the river. For the roof of a shelter.' },
  vine: { name: 'Vines', use: 'Build', hint: 'From the trees where people camp. They tie a shelter together.' },
  // Thingpui Dawr, the Mizo cafe (Rin, 2026-12-20). Each one is eaten or drunk once, or handed to a friend.
  chhangban: { name: 'Chhangban', use: 'Eat', hint: 'Sticky rice cake steamed in a banana leaf.' },
  thingpui: { name: 'Thingpui', use: 'Sip', hint: 'A hot cup of Mizo tea.' },
  aluPapawr: { name: 'Alu papawr', use: 'Eat', hint: 'Crispy fried potato, a street favourite.' },
  vaipaMix: { name: 'Vaipa mix', use: 'Eat', hint: 'A crunchy, spicy snack mix.' },
  paratha: { name: 'Paratha', use: 'Eat', hint: 'Flaky flatbread, hot off the pan.' },
  pulau: { name: 'Pulau', use: 'Eat', hint: 'Fragrant rice cooked with spices.' },
  chowSaTuiLeih: { name: 'Chow sa tui leih', use: 'Eat', hint: 'Noodles with meat in a hot soup.' },
  riceBeer: { name: 'Rice beer', use: 'Sip', hint: 'Home-brewed from rice, the old way.' },
  zozial: { name: 'Zozial', use: 'Smoke', hint: 'A Mizo hand-rolled cigarette. Not in the pit, please.' },
  kuhva: { name: 'Kuhva', use: 'Chew', hint: 'Betel nut wrapped in a leaf, chewed after a meal.' },
  chawKan: { name: 'Chaw kan', use: 'Eat', hint: 'Fried rice.' },
  vawksaRep: { name: 'Vawksa rep', use: 'Eat', hint: 'Smoked pork, dark and smoky.' },
  bawngsaRep: { name: 'Bawngsa rep', use: 'Eat', hint: 'Smoked beef, slow dried over the fire.' },
  antam: { name: 'Antam', use: 'Eat', hint: 'Mustard greens.' },
  bai: { name: 'Bai', use: 'Eat', hint: 'The everyday Mizo vegetable stew.' },
  rawt: { name: 'Rawt', use: 'Eat', hint: 'A pounded side dish with a kick.' },
  bawl: { name: 'Bawl', use: 'Eat', hint: 'A mixed side dish, made the Mizo way.' },
  chaw: { name: 'Chaw', use: 'Eat', hint: 'A bowl of steamed rice.' },
  // Chicken and barbecue (Rin, 2026-12-24), also from the Thingpui Dawr grill in Ramhlun North
  arsaKan: { name: 'Arsa kan', use: 'Eat', hint: 'Crispy fried chicken.' },
  arPumHem: { name: 'Ar pum hem', use: 'Eat', hint: 'A whole chicken roasted golden. Share it round.' },
  roastFish: { name: 'Roast fish', use: 'Eat', hint: 'Caught at the Riverside and roasted over a bonfire.' },
  arKeBbq: { name: 'Ar ke BBQ', use: 'Eat', hint: 'A chicken leg grilled over charcoal.' },
  arsaBbq: { name: 'Arsa BBQ', use: 'Eat', hint: 'Chicken on a stick, smoky off the grill.' },
  tandoori: { name: 'Tandoori chicken', use: 'Eat', hint: 'Red-spiced chicken from the clay oven.' },
  // Tea from a kettle over a bonfire, see camp.ts
  mugTea: { name: 'Mug of bonfire tea', use: 'Sip', hint: 'Hot tea with a little smoke in it.' },
  cupTea: { name: 'Cup of bonfire tea', use: 'Sip', hint: 'Hot tea with a little smoke in it.' },
  // Made by hand at a coffee table, see coffee.ts
  mugCoffee: { name: 'Mug of coffee', use: 'Sip', hint: 'Freshly ground and made by hand.' },
  cupCoffee: { name: 'Cup of coffee', use: 'Sip', hint: 'Freshly ground and made by hand.' },
  // Out of a pot, see zupui.ts
  mugZupui: { name: 'Mug of Zupui', use: 'Sip', hint: 'Rice beer fresh from the pot.' },
  cupZupui: { name: 'Cup of Zupui', use: 'Sip', hint: 'Rice beer fresh from the pot.' },
  // Sold by Api at the entrance only, see API in biz.ts
  apiIce: { name: 'Api Sipisial Ice Cream', use: 'Eat', hint: 'Two scoops in a cone, made by Api herself.' },
  // For Dawhthlak Zan, see thleng.ts
  thleng: { name: 'Thleng', use: 'Show', hint: 'Your plate for Dawhthlak Zan. Put it on the table by the stage.' },
  // Taken at the counters of Krismas Ruai, see ruai.ts. What is on it is PlayerInfo.plate
  ruai: { name: 'Ruai plate', use: 'Eat', hint: 'Your plate from Krismas Ruai. Go back for more as often as you like.' },
  proCamera: { name: 'Professional camera', use: 'Take photos', hint: 'A telephoto lens for your camera: zoom in up to 10x.' },
  // Planted on the ground, then run from the Speaker app, see speaker.ts
  speaker: { name: 'Bluetooth speaker', use: 'Plant', hint: 'Plant it in the park, the carnival, the kawnchei or on the hill, and play music, podcasts and movies from YouTube for everyone around.' },
  projector: { name: 'Projector', use: 'Plant', hint: 'Plant it where a speaker may stand, and show movies and music videos from YouTube in the air like a hologram. The sound needs a Bluetooth speaker beside it.' },
  // Flowers from the Store, see flowers.ts
  daisy: { name: 'Daisy', use: 'Hold out', hint: 'Small, white and cheerful.' },
  carnation: { name: 'Carnation', use: 'Hold out', hint: 'Soft pink ruffles on a long stem.' },
  tulip: { name: 'Tulip', use: 'Hold out', hint: 'A neat purple cup from the first days of spring.' },
  sunflower: { name: 'Sunflower', use: 'Hold out', hint: 'A big yellow face that looks for the sun.' },
  rose: { name: 'Red rose', use: 'Hold out', hint: 'For somebody you like very much.' },
  lily: { name: 'Lily', use: 'Hold out', hint: 'A white star with golden tips.' },
  senhri: { name: 'Senhri orchid', use: 'Hold out', hint: 'Red Vanda, the state flower of Mizoram.' },
  posy: { name: 'Little posy', use: 'Hold out', hint: 'A handful of daisies and carnations, tied with a ribbon.' },
  tulipBunch: { name: 'Bouquet of tulips', use: 'Hold out', hint: 'Seven tulips in many colors.' },
  sunflowerBunch: { name: 'Bouquet of sunflowers', use: 'Hold out', hint: 'Five sunflowers, bright as a summer day.' },
  mixedBouquet: { name: 'Mixed bouquet', use: 'Hold out', hint: 'Some of everything, wrapped in paper.' },
  lilyBouquet: { name: 'Bouquet of lilies', use: 'Hold out', hint: 'White and pink lilies, for a big day.' },
  roseBouquet: { name: 'Bouquet of red roses', use: 'Hold out', hint: 'A dozen red roses. No words needed.' },
  // See kite.ts
  kite: { name: 'Kite', use: 'Fly', hint: 'Fly it on the peak of Sakawrhmuituai Tlang, and take a selfie from up there. No two look the same.' },
} as const
export type ItemId = keyof typeof ITEMS
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[]
export const STARTER_ITEMS: ItemId[] = ['glowstick', 'snowball', 'cocoa']

/** How each blaster shoots. `mag` is the shots in a full magazine and `reload` how long a fresh one takes, in ms. `every` is in ms, `loose` is how far shots wander, `size` how big the gel
 * lands, `power` what one ball takes in Gel Blaster War (10 is a player) and `cost` what it uses of the
 * gel tank, which refills at 9 a second. `scope` is the most zoom through the sight, 0 for none.
 * Free guns have no scope, wander more and hit softer. Paid ones each have their own edge, but none
 * of them wins on its own: aim and cover still matter more. */
export type GunClass = 'pistol' | 'rifle' | 'sniper' | 'shotgun' | 'launcher'
export interface Blaster { kind: GunClass; mag: number; reload: number; every: number; balls: number; speed: number; loose: number; size: number; power: number; cost: number; scope: number; colors: string[] }
export const BLASTERS: Partial<Record<ItemId, Blaster>> = {
  gelPistol: { kind: 'pistol', mag: 12, reload: 1100, every: 260, balls: 1, speed: 28, loose: 1.5, size: 0.8, power: 0.8, cost: 0.8, scope: 0, colors: ['#ffd166', '#ff9f43'] },
  gelBlaster: { kind: 'rifle', mag: 30, reload: 1800, every: 140, balls: 1, speed: 30, loose: 1, size: 1, power: 0.7, cost: 0.7, scope: 0, colors: ['#5ff0b0', '#38a3ff', '#ff5dc8'] },
  gelLongshot: { kind: 'sniper', mag: 5, reload: 2400, every: 1100, balls: 1, speed: 170, loose: 0.6, size: 1.3, power: 3, cost: 3, scope: 0, colors: ['#f4fbff', '#9fdcff'] },
  gelViper: { kind: 'pistol', mag: 15, reload: 1000, every: 220, balls: 1, speed: 34, loose: 0.45, size: 0.9, power: 1.1, cost: 0.9, scope: 2, colors: ['#ff5d5d', '#ffb3b3'] },
  gelRepeater: { kind: 'rifle', mag: 36, reload: 1700, every: 90, balls: 1, speed: 36, loose: 0.45, size: 0.9, power: 0.75, cost: 0.6, scope: 3, colors: ['#5ff0b0', '#4fd8e8', '#8a7bff', '#d06bff'] },
  gelFrost: { kind: 'sniper', mag: 4, reload: 2600, every: 1250, balls: 1, speed: 260, loose: 0.04, size: 1.6, power: 5, cost: 4, scope: 8, colors: ['#bfefff', '#5fc8ff'] },
  gelScatter: { kind: 'shotgun', mag: 6, reload: 2200, every: 620, balls: 5, speed: 26, loose: 3.4, size: 1.1, power: 0.7, cost: 2.5, scope: 0, colors: ['#f4fbff', '#9fdcff', '#7fb8ff'] },
  gelComet: { kind: 'launcher', mag: 3, reload: 2800, every: 900, balls: 1, speed: 24, loose: 0.1, size: 3, power: 5, cost: 5, scope: 2, colors: ['#ffb84d', '#ff7a3d'] },
}
/** Free guns everybody is handed for a match. */
export const FREE_GUNS: ItemId[] = ['gelPistol', 'gelBlaster', 'gelLongshot']
export const isBlaster = (i: ItemId | null): boolean => i !== null && i in BLASTERS
/** Only for coins. They stay with the wallet that bought them, so they cannot be given away. The speaker is ₹250 (Rin, 2026-12-26), the projector 4,000 coins (Rin, 2026-12-27). */
export const ITEM_PRICE: Partial<Record<ItemId, number>> = { scooter: 1250, cityBike: 1600, miniCar: 2150, car: 3400, sedan: 4300, convertible: 6150, suv: 4500, gelViper: 525, gelScatter: 600, gelRepeater: 900, gelComet: 1350, gelFrost: 1650, proCamera: 500, speaker: 2500, projector: 4000, skates: 375, hoverboard: 1150, bat: 450, sword: 975, zopaChem: 1150, thleng: 10 }
/** Temporarily disabled items: kept in `ITEM_PRICE` so DB ownership stays intact, hidden from the Store/orders/gifts and blocked from buying or use. */
export const DISABLED_ITEMS: readonly ItemId[] = ['miniCar', 'car', 'sedan', 'convertible', 'suv', 'cityBike']
export const isDisabledItem = (x: unknown): boolean => typeof x === 'string' && (DISABLED_ITEMS as readonly string[]).includes(x)
/** The plate for Dawhthlak Zan. One for each player, and only sold on 24 December, see thleng.ts. */
export const THLENG = 'thleng' satisfies ItemId
/** Everyone gets their own at the counter, so it is never given away or kept for another visit. */
export const RUAI_PLATE = 'ruai' satisfies ItemId
/** Whoever owns it zooms their phone camera much further, see lens.ts on the page. */
export const PRO_CAMERA = 'proCamera' satisfies ItemId
/** The store hands these out for nothing, once each. */
export const FREE_ITEMS: ItemId[] = ['glowstick', 'cocoa', 'popcorn', 'skateboard', 'sparkler', 'foamHand']
/** What the carnival games and the wheel can give, besides pets. */
export const PRIZE_ITEMS: ItemId[] = ['balloon', 'plush', 'cottonCandy', 'pinwheel']

/** Top speed in metres per second for things you ride. Running is 8.5. */
export const RIDES: Partial<Record<ItemId, number>> = { skateboard: 13, scooter: 11, skates: 11.5, hoverboard: 15, bike: 12, cityBike: 12, miniCar: 16, car: 17, sedan: 18, convertible: 19, suv: 15 }
/** Comes with a job and goes with it, so it is never found, given or bought. */
export const WORK_ITEM: ItemId = 'bike'
/** You never run out of these: giving one away hands over a copy. */
export const keepsCopy = (i: ItemId) => STARTER_ITEMS.includes(i)
/**
 * The bag is what you carry, and the inventory is everything you have (Rin, 2026-12-26). So many different things fit
 * in it, and more with a hiking bag. Weapons have slots of their own.
 */
export const BAG = { slots: 10, hiking: 20 } as const
/** The hiking bag, a piece to wear. Owning it is enough. */
export const HIKE_BAG = 'bag.hiking'
export const isItem = (x: unknown): x is ItemId => typeof x === 'string' && Object.hasOwn(ITEMS, x)

/** Emotes sold in the store, kept in `owned` as emote.id. */
export const PAID_EMOTES = {
  otb: { name: 'OTB dance', price: 525, hint: 'The boy band OTB\'s own routine, with their track for everyone near you.' },
  floss: { name: 'Floss', price: 300, hint: 'Swing both arms side to side, hips the other way.' },
  pony: { name: 'Pony ride', price: 375, hint: 'Hold the reins and gallop on the spot.' },
  airGuitar: { name: 'Air guitar', price: 300, hint: 'Shred a guitar that is not there, head banging included.' },
} as const
export type PaidEmote = keyof typeof PAID_EMOTES
export const emoteKey = (id: PaidEmote) => `emote.${id}`
const emoteOf = (key: string): PaidEmote | undefined => (key.startsWith('emote.') && Object.hasOwn(PAID_EMOTES, key.slice(6)) ? (key.slice(6) as PaidEmote) : undefined)
/** What a toy or a piece to wear costs. Undefined for free and unknown things. */
export const priceOf = (key: string): number | undefined => {
  if (isItem(key)) return ITEM_PRICE[key]
  const att = attachmentOf(key)
  if (att) return ATTACHMENTS[att].price
  const em = emoteOf(key)
  if (em) return PAID_EMOTES[em].price
  const legend = legendOf(key)
  if (legend) return LEGENDS[legend].price
  const pet = petOf(key)
  if (pet) return (PETS[pet] as PetKind).price
  return pieceOf(key)?.piece.price
}
export const nameOf = (key: string): string => {
  if (isItem(key)) return ITEMS[key].name
  const att = attachmentOf(key)
  if (att) return ATTACHMENTS[att].name
  const em = emoteOf(key)
  if (em) return PAID_EMOTES[em].name
  const legend = legendOf(key)
  if (legend) return LEGENDS[legend].name
  const pet = petOf(key)
  return pet ? PETS[pet].name : (pieceOf(key)?.piece.name ?? '')
}
/** Its name in the middle of a sentence. Skins are named after somebody, so they keep their capital. */
export const saidOf = (key: string): string => (legendOf(key) ? `${nameOf(key)} skin` : nameOf(key).toLowerCase())

/** Close-up weapons, the secondary slot. `range` in metres, `power` as for blasters, `every` in ms between swings. */
export interface Melee { every: number; range: number; power: number }
export const MELEE: Partial<Record<ItemId, Melee>> = {
  knife: { every: 380, range: 2, power: 2.5 },
  bat: { every: 650, range: 2.4, power: 3.6 },
  sword: { every: 540, range: 2.8, power: 4 },
  zopaChem: { every: 600, range: 2.6, power: 4.6 },
}
export const isMelee = (i: ItemId | null): boolean => i !== null && i in MELEE
/** Anything that goes in the weapon slots rather than the bag. */
export const isWeapon = (i: ItemId | null): boolean => isBlaster(i) || isMelee(i)
export const FREE_MELEE: ItemId[] = ['knife']

/** Add-ons for the primary gun, bought once and switched on or off in the Weapons app. Magazines go up a level at a time. */
export const ATTACHMENTS = {
  laser: { name: 'Laser sight', price: 450, hint: 'A red beam shows where you point. Hip fire wanders 40% less.' },
  suppressor: { name: 'Suppressor', price: 375, hint: 'Quieter shots and a smaller flash, so you are harder to find.' },
  mag1: { name: 'Extended mag I', price: 225, hint: '25% more shots before a reload.' },
  mag2: { name: 'Extended mag II', price: 450, hint: '50% more shots before a reload.' },
  mag3: { name: 'Drum mag III', price: 825, hint: 'Double the shots before a reload.' },
} as const
export type AttachmentId = keyof typeof ATTACHMENTS
export const MAG_BOOST = [1, 1.25, 1.5, 2] as const
export const attachmentKey = (id: AttachmentId) => `att.${id}`
export const attachmentOf = (key: string): AttachmentId | undefined => (key.startsWith('att.') && Object.hasOwn(ATTACHMENTS, key.slice(4)) ? (key.slice(4) as AttachmentId) : undefined)
/** What you go into a fight with. `kit` is what others can see on your gun: KIT.laser and KIT.suppressor. */
export interface Loadout { primary: ItemId; secondary: ItemId; laser: boolean; suppressor: boolean; mag: number }
export const KIT = { laser: 1, suppressor: 2 } as const
export const DEFAULT_LOADOUT: Loadout = { primary: 'gelBlaster', secondary: 'knife', laser: false, suppressor: false, mag: 0 }
/** Only what this wallet really has: anything else falls back to the free choice. */
export function cleanLoadout(l: Partial<Loadout> | null | undefined, owned: string[]): Loadout {
  const has = (i: ItemId) => !ITEM_PRICE[i] || owned.includes(i)
  const primary = l?.primary && isBlaster(l.primary) && has(l.primary) ? l.primary : DEFAULT_LOADOUT.primary
  const secondary = l?.secondary && isMelee(l.secondary) && has(l.secondary) ? l.secondary : DEFAULT_LOADOUT.secondary
  let mag = Number.isInteger(l?.mag) ? Math.max(0, Math.min(3, l!.mag!)) : 0
  while (mag > 0 && !owned.includes(`att.mag${mag}`)) mag--
  return { primary, secondary, laser: !!l?.laser && owned.includes('att.laser'), suppressor: !!l?.suppressor && owned.includes('att.suppressor'), mag }
}
export const kitOf = (l: Loadout) => (l.laser ? KIT.laser : 0) | (l.suppressor ? KIT.suppressor : 0)
export const magOf = (gun: Blaster, mag = 0) => Math.max(1, Math.round(gun.mag * MAG_BOOST[mag]))
/** Fireworks: bought one at a time, or picked up where they lie around the fest. On the New Year hour they lie all over the map instead: up to `nyeSpawns`, one about every `nyeEveryMs` (see newyear.ts). */
/** Rice beer: more than `max` glasses, each within `rowMs` of the last, and you pass out for `outMs` unless someone saves you. */
export const BEER = { max: 5, rowMs: 60_000, outMs: 60_000, reach: 4 } as const
export const FIREWORK = { price: 40, most: 99, range: 22, speed: 26, spawns: 6, everyMs: 90_000, nyeSpawns: 28, nyeEveryMs: 1200 } as const
/** One-time things kept as a count on the server: bought, or picked up around the fest. `fuse` is how long a planted one waits, in ms. */
export const STOCK = {
  firework: { price: 40, fuse: 0, burn: 0, odds: 0.4 },
  fountain: { price: 75, fuse: 2500, burn: 7000, odds: 0.2 },
  bomb: { price: 40, fuse: 3000, burn: 0, odds: 0.2 },
  tent: { price: 150, fuse: 0, burn: 0, odds: 0 },
  tent2: { price: 250, fuse: 0, burn: 0, odds: 0 },
  tent4: { price: 400, fuse: 0, burn: 0, odds: 0 },
  fireStarter: { price: 20, fuse: 0, burn: 0, odds: 0 },
  rawChicken: { price: 30, fuse: 0, burn: 0, odds: 0 },
  campChair: { price: 60, fuse: 0, burn: 0, odds: 0 },
  lantern: { price: 80, fuse: 0, burn: 0, odds: 0 },
  kettle: { price: 90, fuse: 0, burn: 0, odds: 0 },
  teaLeaves: { price: 15, fuse: 0, burn: 0, odds: 0 },
  mug: { price: 30, fuse: 0, burn: 0, odds: 0 },
  paperCup: { price: 3, fuse: 0, burn: 0, odds: 0 },
  coffeeTable: { price: 100, fuse: 0, burn: 0, odds: 0 },
  grinder: { price: 40, fuse: 0, burn: 0, odds: 0 },
  pourOver: { price: 70, fuse: 0, burn: 0, odds: 0 },
  frenchPress: { price: 80, fuse: 0, burn: 0, odds: 0 },
  mokaPot: { price: 75, fuse: 0, burn: 0, odds: 0 },
  coffeeBeans: { price: 20, fuse: 0, burn: 0, odds: 0 },
  // As Rin asked, 2026-12-27
  zupui5: { price: 200, fuse: 0, burn: 0, odds: 0 },
  zupui10: { price: 340, fuse: 0, burn: 0, odds: 0 },
  sleepingBag: { price: 120, fuse: 0, burn: 0, odds: 0 },
  fairyLights: { price: 80, fuse: 0, burn: 0, odds: 0 },
  bunting: { price: 50, fuse: 0, burn: 0, odds: 0 },
  tentStar: { price: 70, fuse: 0, burn: 0, odds: 0 },
  puanThrow: { price: 90, fuse: 0, burn: 0, odds: 0 },
  doorRug: { price: 40, fuse: 0, burn: 0, odds: 0 },
  flowerPots: { price: 40, fuse: 0, burn: 0, odds: 0 },
  // For the riverside. What Rin asked was that they go by the camping gear's prices
  rod: { price: 60, fuse: 0, burn: 0, odds: 0 },
  rod2: { price: 150, fuse: 0, burn: 0, odds: 0 },
  rod3: { price: 350, fuse: 0, burn: 0, odds: 0 },
  scoopNet: { price: 45, fuse: 0, burn: 0, odds: 0 },
  bucket: { price: 40, fuse: 0, burn: 0, odds: 0 },
  bigBucket: { price: 100, fuse: 0, burn: 0, odds: 0 },
  lifeJacket: { price: 80, fuse: 0, burn: 0, odds: 0 },
  kayak: { price: 250, fuse: 0, burn: 0, odds: 0 },
  kayak2: { price: 400, fuse: 0, burn: 0, odds: 0 },
  floaty: { price: 120, fuse: 0, burn: 0, odds: 0 },
  floaty2: { price: 200, fuse: 0, burn: 0, odds: 0 },
  floaty4: { price: 350, fuse: 0, burn: 0, odds: 0 },
  // For diving, see dive.ts. The gear comes with its first tank
  snorkel: { price: 120, fuse: 0, burn: 0, odds: 0 },
  divingGear: { price: 450, fuse: 0, burn: 0, odds: 0 },
  gasTank: { price: 60, fuse: 0, burn: 0, odds: 0 },
  // Only picked up, never sold
  sticks: { price: 0, fuse: 0, burn: 0, odds: 0 },
  bamboo: { price: 0, fuse: 0, burn: 0, odds: 0 },
  leaves: { price: 0, fuse: 0, burn: 0, odds: 0 },
  vine: { price: 0, fuse: 0, burn: 0, odds: 0 },
  chhangban: { price: 10, fuse: 0, burn: 0, odds: 0 },
  thingpui: { price: 5, fuse: 0, burn: 0, odds: 0 },
  aluPapawr: { price: 10, fuse: 0, burn: 0, odds: 0 },
  vaipaMix: { price: 10, fuse: 0, burn: 0, odds: 0 },
  paratha: { price: 10, fuse: 0, burn: 0, odds: 0 },
  pulau: { price: 15, fuse: 0, burn: 0, odds: 0 },
  chowSaTuiLeih: { price: 15, fuse: 0, burn: 0, odds: 0 },
  riceBeer: { price: 15, fuse: 0, burn: 0, odds: 0.2 },
  zozial: { price: 10, fuse: 0, burn: 0, odds: 0 },
  kuhva: { price: 5, fuse: 0, burn: 0, odds: 0 },
  chawKan: { price: 15, fuse: 0, burn: 0, odds: 0 },
  vawksaRep: { price: 20, fuse: 0, burn: 0, odds: 0 },
  bawngsaRep: { price: 20, fuse: 0, burn: 0, odds: 0 },
  antam: { price: 5, fuse: 0, burn: 0, odds: 0 },
  bai: { price: 5, fuse: 0, burn: 0, odds: 0 },
  rawt: { price: 5, fuse: 0, burn: 0, odds: 0 },
  bawl: { price: 5, fuse: 0, burn: 0, odds: 0 },
  chaw: { price: 5, fuse: 0, burn: 0, odds: 0 },
  arsaKan: { price: 25, fuse: 0, burn: 0, odds: 0 },
  arPumHem: { price: 60, fuse: 0, burn: 0, odds: 0 },
  arKeBbq: { price: 25, fuse: 0, burn: 0, odds: 0 },
  arsaBbq: { price: 20, fuse: 0, burn: 0, odds: 0 },
  tandoori: { price: 35, fuse: 0, burn: 0, odds: 0 },
  // Only made at a bonfire
  roastFish: { price: 0, fuse: 0, burn: 0, odds: 0 },
  mugTea: { price: 0, fuse: 0, burn: 0, odds: 0 },
  cupTea: { price: 0, fuse: 0, burn: 0, odds: 0 },
  mugCoffee: { price: 0, fuse: 0, burn: 0, odds: 0 },
  cupCoffee: { price: 0, fuse: 0, burn: 0, odds: 0 },
  // Only filled from a pot
  mugZupui: { price: 0, fuse: 0, burn: 0, odds: 0 },
  cupZupui: { price: 0, fuse: 0, burn: 0, odds: 0 },
  apiIce: { price: 500, fuse: 0, burn: 0, odds: 0 },
  // A string can snap, so it is good to have a spare (Rin, 2026-12-27), see kite.ts
  kite: { price: 10, fuse: 0, burn: 0, odds: 0 },
  // They wilt after a week, see flowers.ts. Between 5 and 100 coins (Rin, 2026-12-27)
  daisy: { price: 5, fuse: 0, burn: 0, odds: 0 },
  carnation: { price: 6, fuse: 0, burn: 0, odds: 0 },
  tulip: { price: 8, fuse: 0, burn: 0, odds: 0 },
  sunflower: { price: 8, fuse: 0, burn: 0, odds: 0 },
  rose: { price: 10, fuse: 0, burn: 0, odds: 0 },
  lily: { price: 12, fuse: 0, burn: 0, odds: 0 },
  senhri: { price: 15, fuse: 0, burn: 0, odds: 0 },
  posy: { price: 25, fuse: 0, burn: 0, odds: 0 },
  tulipBunch: { price: 45, fuse: 0, burn: 0, odds: 0 },
  sunflowerBunch: { price: 50, fuse: 0, burn: 0, odds: 0 },
  mixedBouquet: { price: 60, fuse: 0, burn: 0, odds: 0 },
  lilyBouquet: { price: 75, fuse: 0, burn: 0, odds: 0 },
  roseBouquet: { price: 100, fuse: 0, burn: 0, odds: 0 },
} as const
export type StockItem = keyof typeof STOCK
export const STOCK_ITEMS = Object.keys(STOCK) as StockItem[]
export const isStock = (x: unknown): x is StockItem => typeof x === 'string' && Object.hasOwn(STOCK, x)
/** For camping: what the Store sells, and the firewood. Counts on the server like food, and as good to hand to a friend. */
export const CAMP_ITEMS = ['tent', 'tent2', 'tent4', 'fireStarter', 'rawChicken', 'campChair', 'lantern', 'kettle', 'teaLeaves', 'mug', 'paperCup', 'coffeeTable', 'grinder', 'pourOver', 'frenchPress', 'mokaPot', 'coffeeBeans', 'zupui5', 'zupui10', 'sleepingBag', 'fairyLights', 'bunting', 'tentStar', 'puanThrow', 'doorRug', 'flowerPots'] as const satisfies readonly StockItem[]
/** What one picks up or cuts while camping. Never sold, and it takes no room in the bag. */
export const FOUND = ['sticks', 'bamboo', 'leaves', 'vine'] as const satisfies readonly StockItem[]
export const isFound = (x: unknown): x is (typeof FOUND)[number] => (FOUND as readonly unknown[]).includes(x)
export const isCampItem = (x: unknown): x is (typeof CAMP_ITEMS)[number] | (typeof FOUND)[number] => isFound(x) || (CAMP_ITEMS as readonly unknown[]).includes(x)
/** For the riverside: rods, the bucket, the life jacket, what one dives with, kayaks and floaties. Only gas tanks are used up. */
export const RIVER_ITEMS = ['rod', 'rod2', 'rod3', 'scoopNet', 'bucket', 'bigBucket', 'lifeJacket', 'snorkel', 'divingGear', 'gasTank', 'kayak', 'kayak2', 'floaty', 'floaty2', 'floaty4'] as const satisfies readonly StockItem[]
export const isRiverItem = (x: unknown): x is (typeof RIVER_ITEMS)[number] => (RIVER_ITEMS as readonly unknown[]).includes(x)
/** Set down on the ground rather than thrown or aimed. */
export const PLANTED: StockItem[] = ['fountain', 'bomb']

/**
 * Thingpui Dawr serves these, cheap (Rin, 2026-12-20). They are kept as a count like fireworks: eating or
 * drinking one uses it up, and one can be handed to a friend. `kind` is the dish it comes in, `c` the food
 * and `d` the dish, for the hand model and the icon.
 */
export type FoodKind = 'cup' | 'paper' | 'glass' | 'bowl' | 'plate' | 'leaf' | 'smoke' | 'chew' | 'cone' | 'roast' | 'leg' | 'skewer' | 'fish'
export const FOODS = {
  chhangban: { kind: 'leaf', c: '#f4efe0', d: '#4f8f3a' },
  thingpui: { kind: 'cup', c: '#b5703a', d: '#f4f2ec' },
  aluPapawr: { kind: 'plate', c: '#e8b44a', d: '#f4f2ec' },
  vaipaMix: { kind: 'bowl', c: '#d9862f', d: '#c83313' },
  paratha: { kind: 'plate', c: '#e2b36a', d: '#d8d2c4' },
  pulau: { kind: 'plate', c: '#f2d27a', d: '#f4f2ec' },
  chowSaTuiLeih: { kind: 'bowl', c: '#e9c46a', d: '#2c6fa8' },
  riceBeer: { kind: 'glass', c: '#efe6c8', d: '#a8743a' },
  zozial: { kind: 'smoke', c: '#f2ead8', d: '#ff7a2a' },
  kuhva: { kind: 'chew', c: '#b5562a', d: '#3f8a2e' },
  chawKan: { kind: 'plate', c: '#e9c46a', d: '#f4f2ec' },
  vawksaRep: { kind: 'plate', c: '#5a2c1a', d: '#d8d2c4' },
  bawngsaRep: { kind: 'plate', c: '#4a2418', d: '#f4f2ec' },
  antam: { kind: 'bowl', c: '#4f9a3a', d: '#f4f2ec' },
  bai: { kind: 'bowl', c: '#7fae5a', d: '#d8d2c4' },
  rawt: { kind: 'bowl', c: '#c8321e', d: '#f4f2ec' },
  bawl: { kind: 'bowl', c: '#a5c45a', d: '#e8e0cc' },
  chaw: { kind: 'bowl', c: '#fbfaf5', d: '#2c6fa8' },
  arsaKan: { kind: 'plate', c: '#c8862f', d: '#f4f2ec' },
  arPumHem: { kind: 'roast', c: '#c9822e', d: '#f4f2ec' },
  roastFish: { kind: 'fish', c: '#b9762c', d: '#d9b77a' },
  arKeBbq: { kind: 'leg', c: '#8a3f1a', d: '#f4efe0' },
  arsaBbq: { kind: 'skewer', c: '#9c4a1f', d: '#d9b77a' },
  tandoori: { kind: 'leg', c: '#c8401e', d: '#f4efe0' },
  mugTea: { kind: 'cup', c: '#a9602c', d: '#2f7f86' },
  cupTea: { kind: 'paper', c: '#a9602c', d: '#f4efe4' },
  mugCoffee: { kind: 'cup', c: '#4a2a18', d: '#2f7f86' },
  cupCoffee: { kind: 'paper', c: '#4a2a18', d: '#f4efe4' },
  mugZupui: { kind: 'cup', c: '#efe6c8', d: '#2f7f86' },
  cupZupui: { kind: 'paper', c: '#efe6c8', d: '#f4efe4' },
  apiIce: { kind: 'cone', c: '#fff3f6', d: '#8ed12f' },
} as const satisfies Record<string, { kind: FoodKind; c: string; d: string }>
export type FoodItem = keyof typeof FOODS
export const FOOD_ITEMS = Object.keys(FOODS) as FoodItem[]
/** What Thingpui Dawr itself sells: everything but Api's ice cream, what is made at a bonfire or a coffee table and what comes out of a pot. */
export const CAFE_ITEMS = FOOD_ITEMS.filter((f) => f !== 'apiIce' && STOCK[f].price > 0)
/** Smoked, so not allowed in the stage pit. */
export const SMOKES: readonly FoodItem[] = ['zozial']
export const isFood = (x: unknown): x is FoodItem => typeof x === 'string' && Object.hasOwn(FOODS, x)
/** Things whose count the server keeps, so that giving one away moves one of them over. */
export const isCounted = (x: unknown): x is StockItem => isFood(x) || isCampItem(x) || isRiverItem(x) || isFlower(x) || x === 'kite'
/** What the Store sells by the piece, as many as you like: fireworks, kites, flowers, camping things and what one needs at the river. */
export const STORE_STOCK = STOCK_ITEMS.filter((i) => STOCK[i].price > 0 && !isFood(i))
