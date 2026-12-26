import { LEGEND_IDS, type LegendId, isLegend, legendKey } from './legends.ts'

/** Wish baubles and stall colors. */
export const CLOTH_COLORS = ['#e5383b', '#ff8f3d', '#ffd166', '#1f7a5c', '#2f6fed', '#7b4bd6', '#f2f5f7', '#1d2530'] as const

export const SKINS = ['#ffe9dc', '#ffdcc4', '#f6c8a4', '#e3ab80', '#c98b5f', '#a86b43', '#7f4c2e', '#573220'] as const
export const HAIR_COLORS = ['#15131a', '#33211a', '#5f3a22', '#96602f', '#d9a441', '#f1dfb4', '#c9ccd6', '#8f2d33', '#f08bb0', '#7a6fd6', '#4d8fe0', '#2f9e83'] as const
export const EYE_COLORS = ['#2a1c17', '#6b3f1f', '#b07a2c', '#3d7a4b', '#3f86c9', '#7fb4d8', '#8b62c4', '#c24d5a'] as const
export const LIP_COLORS = ['#d98a7e', '#c9655f', '#e27a92', '#c8313f', '#8e2740', '#a8593f', '#b48ad8', '#3a2430'] as const
export const TINTS = [
  '#1b1c20', '#45474e', '#9a9da5', '#f4f2ec', '#e8d9bd', '#b98e62', '#6b4330', '#3a2620',
  '#1f2d4d', '#4a6a94', '#8fb4d9', '#26463a', '#6d7544', '#5d2440', '#c83313', '#e2564f',
  '#f3a0b5', '#b79ae0', '#f2bf2f', '#f07f2e',
] as const
export const METALS = ['#d5dae2', '#e6b84f', '#33353c', '#f3ece2', '#e79aa8', '#8fd6ff'] as const

/** One thing to wear. No price means it is free. `tag` is a line for the shop. */
export interface Piece { name: string; price?: number; tag?: string }
const P = <T extends Record<string, Piece>>(p: T) => p

/**
 * Everything an avatar is put together from. The order inside a slot is part of how looks are sent
 * and saved (see packLook), so add new pieces at the end.
 */
export const WARDROBE = {
  face: P({ plain: { name: 'Clear' }, blush: { name: 'Rosy cheeks' }, freckles: { name: 'Freckles' }, mole: { name: 'Beauty mark' }, cold: { name: 'Cold nose' }, stars: { name: 'Star stickers' }, frost: { name: 'Frost glitter', price: 175, tag: 'Ice crystals under both eyes' } }),
  brows: P({ soft: { name: 'Soft' }, straight: { name: 'Straight' }, bold: { name: 'Bold' }, arched: { name: 'Arched' }, thin: { name: 'Thin' } }),
  eyes: P({ round: { name: 'Round' }, almond: { name: 'Almond' }, sleepy: { name: 'Sleepy' }, lashes: { name: 'Long lashes' }, cat: { name: 'Cat eye' }, smile: { name: 'Smiling' }, wink: { name: 'Wink' }, sparkle: { name: 'Starlight', price: 225, tag: 'A star in each pupil' }, hooded: { name: 'Hooded' }, narrow: { name: 'Narrow' }, deep: { name: 'Deep set' }, sharp: { name: 'Sharp' }, kind: { name: 'Kind' } }),
  lips: P({ smile: { name: 'Smile' }, calm: { name: 'Calm' }, grin: { name: 'Grin' }, pout: { name: 'Pout' }, sing: { name: 'Singing' }, smirk: { name: 'Smirk' }, tongue: { name: 'Cheeky' }, line: { name: 'Straight' }, thin: { name: 'Thin' }, laugh: { name: 'Laughing' }, full: { name: 'Full' }, half: { name: 'Half smile' } }),
  hair: P({
    none: { name: 'Shaved' }, buzz: { name: 'Buzz cut' }, part: { name: 'Side part' }, curtain: { name: 'Curtains' }, messy: { name: 'Messy layers' }, wolf: { name: 'Wolf cut' }, curls: { name: 'Curly top' }, afro: { name: 'Afro' },
    bob: { name: 'Bob' }, straight: { name: 'Long straight' }, waves: { name: 'Long waves' }, pony: { name: 'Ponytail' }, bun: { name: 'Top knot' }, braids: { name: 'Braids' },
    buns: { name: 'Space buns', price: 300, tag: 'Two high buns with loose ends' }, ribbon: { name: 'Ribbon lengths', price: 475, tag: 'Waist-long hair with a satin bow' },
    crew: { name: 'Crew cut' }, fade: { name: 'Taper fade' }, quiff: { name: 'Quiff' }, undercut: { name: 'Undercut' }, slick: { name: 'Slicked back' }, spiky: { name: 'Spiky' }, twists: { name: 'Short twists' }, manbun: { name: 'Man bun' },
    mohawk: { name: 'Mohawk', price: 325, tag: 'Tall, proud and a little bit punk' }, twintails: { name: 'Twin tails' }, hero: { name: 'Hero spikes', price: 300, tag: 'Big, swept and always in the wind' }, princess: { name: 'Princess cut' }, sidebraid: { name: 'Side braid' }, longbraid: { name: 'Hip-length braid' }, fadebob: { name: 'Sunset bob', price: 375, tag: 'Longer on one side, and it fades to gold' },
  }),
  beard: P({ none: { name: 'None' }, stubble: { name: 'Stubble' }, mustache: { name: 'Mustache' }, goatee: { name: 'Goatee' }, strap: { name: 'Chin strap' }, full: { name: 'Full beard' }, frost: { name: 'Frosted beard', price: 400, tag: 'Full, with ice in it' } }),
  top: P({
    tank: { name: 'Crop tank' }, tee: { name: 'T-shirt' }, long: { name: 'Long sleeve' }, turtle: { name: 'Turtleneck' }, sweat: { name: 'Sweatshirt' }, hoodie: { name: 'Hoodie' }, knit: { name: 'Chunky knit' }, shirt: { name: 'Shirt and tie' },
    polo: { name: 'Knit polo' }, shoulder: { name: 'Off-shoulder knit' }, stripe: { name: 'Striped knit' }, dots: { name: 'Polka blouse', price: 225, tag: 'With a black ribbon at the neck' }, sequin: { name: 'Sequin top', price: 575, tag: 'Glitters in the dark' },
    flannel: { name: 'Flannel shirt' }, henley: { name: 'Henley' }, jersey: { name: 'Basketball jersey' }, rugby: { name: 'Rugby shirt' }, graphic: { name: 'Graphic tee' },
    letterman: { name: 'Team jersey', price: 350, tag: 'Number 25, the year it all began' },
    satin: { name: 'Satin shirt' }, cropcard: { name: 'Cropped cardigan' }, argyle: { name: 'Argyle knit' }, fairisle: { name: 'Fair Isle sweater', price: 325, tag: 'Snowflake bands, knitted for the season' },
    halter: { name: 'Halter top' }, ruffle: { name: 'Ruffle blouse' }, sweatervest: { name: 'Sweater vest' }, layered: { name: 'Layered tee' }, tiedye: { name: 'Tie-dye tee' }, holiday: { name: 'Flower shirt' }, cowl: { name: 'Cowl neck knit' }, block: { name: 'Color block sweatshirt' }, corset: { name: 'Corset top', price: 300, tag: 'Laced up the front, tied with a bow' }, xmas: { name: 'Tree sweater', price: 375, tag: 'A knitted tree with lights that are really on' }, kawrchei: { name: 'Kawrchei', price: 450, tag: 'The festive Mizo blouse, in red, green and black bands' }, uniform: { name: 'School blouse' }, stormplate: { name: 'Storm armor', price: 400, tag: 'Layered shoulders and a lit chest plate' }, waistcoat: { name: 'Captain\'s waistcoat' }, cometdress: { name: 'Comet bodice', price: 400, tag: 'Puff sleeves and a star that shines' }, peaktunic: { name: 'Mountain tunic', price: 350, tag: 'One sleeve, cord knots and a peak on the back' }, soundtop: { name: 'Soundwave top', price: 325, tag: 'A lit wave across the chest' },
  }),
  outer: P({
    none: { name: 'None' }, zip: { name: 'Zip hoodie' }, bomber: { name: 'Bomber' }, leather: { name: 'Leather jacket' }, denim: { name: 'Trucker jacket' }, vest: { name: 'Puffer vest' }, puffer: { name: 'Puffer jacket' }, pea: { name: 'Pea coat' },
    coat: { name: 'Long coat' }, blazer: { name: 'Blazer' }, cardigan: { name: 'Cardigan' }, varsity: { name: 'Varsity jacket', price: 525, tag: 'Cream sleeves and a Winter Fest patch' }, cocoon: { name: 'Cocoon coat', price: 725, tag: 'Huge round sleeves in soft wool' },
    fur: { name: 'Plush long coat', price: 1150, tag: 'Floor-length, with a glowing sunset collar' }, aurora: { name: 'Aurora puffer', price: 1450, tag: 'Lit from inside by the northern lights' },
    parka: { name: 'Parka' }, overshirt: { name: 'Overshirt' }, windbreaker: { name: 'Windbreaker' }, suit: { name: 'Suit jacket' },
    racer: { name: 'Racing jacket', price: 625, tag: 'Stripes on the sleeves and a winter fest crest' },
    trench: { name: 'Trench coat' }, shearling: { name: 'Shearling jacket', price: 775, tag: 'Suede with a cream fleece collar' }, cropPuffer: { name: 'Cropped puffer' }, faux: { name: 'Faux fur jacket', price: 950, tag: 'Big, soft and impossible to miss' },
    track: { name: 'Track jacket' }, poncho: { name: 'Poncho' }, capelet: { name: 'Capelet' }, fleece: { name: 'Teddy fleece' }, raincoat: { name: 'Raincoat' }, robe: { name: 'Wrap robe', price: 650, tag: 'Folded over, with a wide sash and bell sleeves' }, tailcoat: { name: 'Showmaster tailcoat', price: 750, tag: 'Gold cord, epaulettes and two long tails' }, patchwork: { name: 'Patchwork coat', price: 800, tag: 'No two squares next to each other match' }, starcoat: { name: 'Starlight coat', price: 1250, tag: 'A night sky down to the knees, with stars that glow' }, gakuran: { name: 'School jacket' }, haori: { name: 'Cloud haori', price: 450, tag: 'Clouds with a gold edge along the hem' }, wanderer: { name: 'Wanderer\'s cloak', price: 500, tag: 'Clasped with a star, down to the shins' }, captain: { name: 'Sky captain coat', price: 650, tag: 'Brass buttons, epaulettes and a swinging hem' }, templerobe: { name: 'Temple robe', price: 500, tag: 'White, with wide sleeves and a cord of gold' }, mechachest: { name: 'Mecha chest', price: 800, tag: 'Plates, big shoulders and a glowing core' }, foxrobe: { name: 'Fox robe', price: 600, tag: 'Fades to cream, with blue flames at the hem' }, stagecoat: { name: 'Hologram jacket', price: 475, tag: 'Sleeves that shine from coral to gold' },
  }),
  bottom: P({
    wide: { name: 'Wide jeans' }, baggy: { name: 'Baggy trousers' }, pleat: { name: 'Pleated trousers' }, sweats: { name: 'Sweatpants' }, cargo: { name: 'Cargo trousers' }, slim: { name: 'Slim trousers' }, shorts: { name: 'Shorts' }, mini: { name: 'Pleated mini' },
    maxi: { name: 'Long skirt' }, tartan: { name: 'Tartan skirt', price: 275, tag: 'Two-tone pleats and a silver chain' }, neon: { name: 'Neon track pants', price: 550, tag: 'Light stripes down both sides' },
    chinos: { name: 'Chinos' }, joggers: { name: 'Joggers' }, ripped: { name: 'Ripped jeans' }, cargoShorts: { name: 'Cargo shorts' }, suitPants: { name: 'Suit trousers' },
    flare: { name: 'Flared jeans' }, satinSkirt: { name: 'Satin midi skirt' }, leather: { name: 'Leather trousers', price: 450, tag: 'Slim, with a soft shine' }, wideSuit: { name: 'Wide-leg trousers' },
    dungaree: { name: 'Dungarees' }, polka: { name: 'Polka trousers' }, twotone: { name: 'Two-tone trousers' }, check: { name: 'Checked trousers' }, bike: { name: 'Bike shorts' }, parachute: { name: 'Parachute pants' }, tiered: { name: 'Tiered skirt' }, tutu: { name: 'Snow tutu', price: 375, tag: 'Five layers of tulle and a little sparkle' }, puanchei: { name: 'Puanchei', price: 500, tag: 'The festive Mizo puan, with diamonds woven into the red' }, galaxy: { name: 'Galaxy flares', price: 525, tag: 'Stars from the hip to the hem' }, hakama: { name: 'Hakama' }, ninjapants: { name: 'Wrapped trousers' }, templeskirt: { name: 'Temple skirt' }, petals: { name: 'Petal skirt', price: 375, tag: 'Eight long petals edged in gold' }, mechalegs: { name: 'Mecha legs', price: 400, tag: 'A dark suit with plates over the thighs' }, peakpants: { name: 'Training trousers' }, soundbars: { name: 'Equalizer skirt', price: 450, tag: 'Twenty-six bars of light' },
  }),
  legs: P({ none: { name: 'None' }, socks: { name: 'Socks' }, knee: { name: 'Knee socks' }, tights: { name: 'Tights' }, warmers: { name: 'Leg warmers' }, plush: { name: 'Plush warmers', price: 325, tag: 'Big fluffy cuffs' }, striped: { name: 'Striped socks' }, thigh: { name: 'Thigh highs' }, fishnet: { name: 'Fishnets' }, dots: { name: 'Dotted tights' }, glow: { name: 'Glow socks', price: 200, tag: 'Four rings of light on each leg' } }),
  shoes: P({
    sneaker: { name: 'Sneakers' }, chunky: { name: 'Chunky trainers' }, high: { name: 'High tops' }, loafer: { name: 'Loafers' }, ankle: { name: 'Ankle boots' }, knee: { name: 'Knee boots' }, heel: { name: 'Heeled boots' }, snow: { name: 'Snow boots' },
    platform: { name: 'Platform boots', price: 350, tag: 'A little taller than everyone' }, glow: { name: 'Light-up trainers', price: 675, tag: 'Soles that glow at night' },
    work: { name: 'Work boots' }, runner: { name: 'Running shoes' }, skate: { name: 'Skate shoes' }, derby: { name: 'Derby shoes' }, slides: { name: 'Slides and socks' },
    jordans: { name: 'Court classics', price: 575, tag: 'High tops in team colors' },
    mary: { name: 'Mary Janes' }, clog: { name: 'Fleece clogs' }, western: { name: 'Cowboy boots' }, ballet: { name: 'Ballet flats' }, combat: { name: 'Combat boots' }, bunny: { name: 'Bunny slippers', price: 300, tag: 'Two soft friends for tired feet' }, iceskate: { name: 'Ice skates', price: 425, tag: 'White laces, warm cuffs and a bright blade' }, comet: { name: 'Comet trainers', price: 725, tag: 'They leave flames at your heels' }, starboots: { name: 'Star boots', price: 350, tag: 'Gold cuffs, and a star on each' }, mechaboots: { name: 'Mecha boots', price: 400, tag: 'Heavy, with a light on each shin' }, geta: { name: 'Wooden sandals' }, stageboots: { name: 'Stage boots', price: 325, tag: 'A soft glow under every step' },
  }),
  hat: P({
    none: { name: 'None' }, cap: { name: 'Cap' }, beanie: { name: 'Beanie' }, pom: { name: 'Pompom beanie' }, bucket: { name: 'Bucket hat' }, wide: { name: 'Wide brim' }, phones: { name: 'Headphones' }, muffs: { name: 'Ear muffs' }, santa: { name: 'Santa hat' },
    antlers: { name: 'Antlers' }, bow: { name: 'Bow headband', price: 250, tag: 'Dotted band with a satin bow' }, ears: { name: 'Neon cat ears', price: 600, tag: 'Two bright outlines, seen from the back row' }, crown: { name: 'Ice crown', price: 1350, tag: 'Glowing shards for the royalty of the pit' },
    back: { name: 'Backwards cap' }, flat: { name: 'Flat cap' }, trapper: { name: 'Trapper hat' }, fedora: { name: 'Fedora' }, band: { name: 'Sweatband' },
    beret: { name: 'Beret' }, flowers: { name: 'Flower crown' }, bunny: { name: 'Bunny ears' }, cowboy: { name: 'Cowboy hat' }, clips: { name: 'Star clips' }, tiara: { name: 'Crystal tiara', price: 900, tag: 'Lit crystals, front and centre' }, halo: { name: 'Halo', price: 1050, tag: 'A soft gold ring that glows above you' }, knitband: { name: 'Knit headband' },
    visor: { name: 'Sun visor' }, boater: { name: 'Straw boater' }, party: { name: 'Party hat' }, khumbeu: { name: 'Khumbeu' }, headscarf: { name: 'Headscarf' }, bandana: { name: 'Head bandana' }, chullo: { name: 'Earflap knit' }, catbeanie: { name: 'Cat beanie' }, frog: { name: 'Frog hat' }, bowclips: { name: 'Bow clips' }, elf: { name: 'Elf hat' }, propeller: { name: 'Propeller cap', price: 225, tag: 'Six colors and a tiny propeller' }, horns: { name: 'Little horns', price: 325, tag: 'They glow a bit when it gets dark' }, tophat: { name: 'Top hat', price: 375, tag: 'For the one who runs the show' }, snowpal: { name: 'Snow pal', price: 400, tag: 'A small snowman who rides on your head' }, unicorn: { name: 'Unicorn band', price: 475, tag: 'A golden spiral and four flowers' }, vakiria: { name: 'Vakiria', price: 700, tag: 'The Cheraw dancer\'s crown of cane, feathers and beetle wings' }, stars: { name: 'Ring of stars', price: 1100, tag: 'Nine stars that circle your head' }, foxears: { name: 'Fox ears' }, foxmask: { name: 'Fox mask', price: 300, tag: 'From a summer festival, worn on the side' }, stormhood: { name: 'Storm hood', price: 350, tag: 'A hood, a steel brow and a mask' }, tricorn: { name: 'Sky captain hat', price: 425, tag: 'Three corners and one big plume' }, comettiara: { name: 'Comet tiara', price: 375, tag: 'Three stars that never go out' }, mechahelm: { name: 'Mecha helmet', price: 600, tag: 'A lit visor, a fin and two antennas' }, headset: { name: 'Stage headset', price: 300, tag: 'Lit ear cups and a tiny microphone' },
  }),
  glasses: P({ none: { name: 'None' }, round: { name: 'Round' }, square: { name: 'Square' }, shades: { name: 'Shades' }, visor: { name: 'Shield' }, cat: { name: 'Cat eye', price: 200, tag: 'Oversized and pointed' }, star: { name: 'Star glasses', price: 325, tag: 'Two stars, zero subtlety' }, led: { name: 'Light visor', price: 775, tag: 'A bar of light across the eyes' }, aviator: { name: 'Aviators' }, sport: { name: 'Sport shades' }, heart: { name: 'Heart glasses', price: 275, tag: 'Two hearts, rose tinted' }, tinted: { name: 'Tinted rounds' }, goggles: { name: 'Ski goggles' }, slim: { name: 'Slim ovals' }, half: { name: 'Half moons' }, oversize: { name: 'Oversized squares' }, flower: { name: 'Daisy glasses' }, mono: { name: 'Monocle' }, patch: { name: 'Eye patch' }, pixel: { name: 'Pixel shades', price: 300, tag: 'Deal with it' }, snow: { name: 'Snowflake glasses', price: 350, tag: 'Two glowing flakes' }, mask: { name: 'Masquerade mask', price: 400, tag: 'Gold trim, feathers and a secret' } }),
  neck: P({ none: { name: 'None' }, scarf: { name: 'Scarf' }, choker: { name: 'Choker' }, chain: { name: 'Chain' }, pearls: { name: 'Pearls' }, tied: { name: 'Tied sweater' }, ice: { name: 'Ice chain', price: 625, tag: 'Choker, chain and a glowing pendant' }, tags: { name: 'Dog tags' }, bandana: { name: 'Bandana' }, cuban: { name: 'Thick chain' }, bowtie: { name: 'Bow tie' }, locket: { name: 'Heart locket' }, layered: { name: 'Layered chains' }, ribbon: { name: 'Ribbon choker' }, stole: { name: 'Fur stole', price: 575, tag: 'Wraps your shoulders in soft fur' }, snood: { name: 'Chunky snood' }, garland: { name: 'Flower garland' }, medal: { name: 'Medal' }, bell: { name: 'Bell collar' }, amber: { name: 'Amber beads' }, tie: { name: 'Loose tie' }, spikes: { name: 'Spiked choker', price: 225, tag: 'Twelve points, keep your distance' }, lights: { name: 'String of lights', price: 300, tag: 'Fifteen little bulbs, all on' }, aurora: { name: 'Aurora scarf', price: 700, tag: 'The northern lights, knitted' }, herocarf: { name: 'Hero scarf', price: 325, tag: 'Two long ends that fly behind you' }, charms: { name: 'Ring of charms', price: 475, tag: 'Nine paper charms that circle your waist' }, stonebeads: { name: 'Stone beads' }, lightrings: { name: 'Light rings', price: 425, tag: 'Two rings of light around you' } }),
  ears: P({ none: { name: 'None' }, studs: { name: 'Studs' }, hoops: { name: 'Hoops' }, drops: { name: 'Drops' }, flakes: { name: 'Glow flakes', price: 250, tag: 'Tiny lit snowflakes' }, pearls: { name: 'Pearl drops' }, cuff: { name: 'Ear cuffs' }, hearts: { name: 'Heart charms' }, stars: { name: 'Star studs', price: 200, tag: 'Tiny stars that glow' }, chains: { name: 'Chain drops' }, cross: { name: 'Cross drops' }, tags: { name: 'Tag drops' }, big: { name: 'Big hoops' }, feathers: { name: 'Feathers' }, canes: { name: 'Candy canes' }, bulbs: { name: 'Party bulbs', price: 225, tag: 'One red, one green, both lit' }, moons: { name: 'Moon and star', price: 225, tag: 'A moon on one side, a star on the other' } }),
  bag: P({ none: { name: 'None' }, tote: { name: 'Tote' }, shoulder: { name: 'Shoulder bag' }, cross: { name: 'Crossbody' }, pack: { name: 'Backpack' }, bear: { name: 'Bear backpack', price: 500, tag: 'A plush friend who faces backwards' }, sling: { name: 'Sling bag' }, duffel: { name: 'Gym duffel' }, purse: { name: 'Mini handbag' }, quilted: { name: 'Quilted chain bag', price: 400, tag: 'Gold chain and a soft quilt' }, camera: { name: 'Film camera' }, heart: { name: 'Heart bag', price: 325, tag: 'A little heart on a long strap' }, guitar: { name: 'Acoustic guitar', price: 725, tag: 'For the songs after the show' }, basket: { name: 'Cane basket' }, satchel: { name: 'Satchel' }, beltbag: { name: 'Belt bag' }, market: { name: 'Market bag' }, penguin: { name: 'Penguin backpack', price: 525, tag: 'He holds on tight' }, batpack: { name: 'Bat backpack', price: 550, tag: 'Small wings, red eyes, good manners' }, boombox: { name: 'Boombox', price: 600, tag: 'Bright bars and two glowing speakers' }, spyglass: { name: 'Belt and spyglass' }, hiking: { name: 'Hiking bag', price: 350, tag: 'Room for twice as many things in your bag, 30 sticks of firewood, and more chairs and lanterns' } }),
  back: P({ none: { name: 'None' }, wings: { name: 'Paper wings' }, cape: { name: 'Starry cape', price: 850, tag: 'A night sky that follows you' }, lantern: { name: 'Lantern buddy', price: 1200, tag: 'Floats beside you and lights the way' }, aurora: { name: 'Aurora wings', price: 1800, tag: 'They move, and the whole pit sees them' }, angel: { name: 'Angel wings', price: 1350, tag: 'Soft feathers, made for the photo wall' }, board: { name: 'Snowboard' }, balloon: { name: 'Heart balloon', price: 350, tag: 'Floats above you all night' }, bigbow: { name: 'Giant bow' }, fairy: { name: 'Fairy wings', price: 1050, tag: 'See-through wings with a soft glow' }, shortcape: { name: 'Short cape' }, sled: { name: 'Wooden sled' }, flag: { name: 'Fest flag' }, cattail: { name: 'Cat tail' }, foxtail: { name: 'Fox tail', price: 450, tag: 'Big, soft and tipped in white' }, batwings: { name: 'Bat wings', price: 900, tag: 'Wide, dark and a little dramatic' }, jetpack: { name: 'Jetpack', price: 950, tag: 'Two flames that never go out' }, butterfly: { name: 'Butterfly wings', price: 1100, tag: 'Painted wings with glowing spots' }, crystal: { name: 'Crystal wings', price: 1600, tag: 'Eighteen shards of glowing ice' }, woodsword: { name: 'Training sword' }, foxtails: { name: 'Five fox tails', price: 1200, tag: 'Tipped with blue fire' }, polelantern: { name: 'Pole lantern', price: 650, tag: 'A paper lantern over your shoulder' }, cometstaff: { name: 'Comet staff', price: 750, tag: 'A star as big as your hand, and three ribbons' }, thrusters: { name: 'Thrusters', price: 950, tag: 'Two flames, ready for take-off' } }),
  // Slots from here on travel at the end of a packed look, see LATER
  hands: P({ none: { name: 'None' }, mittens: { name: 'Mittens' }, gloves: { name: 'Gloves' }, fingerless: { name: 'Fingerless gloves' }, opera: { name: 'Long gloves' }, warmers: { name: 'Arm warmers' }, bands: { name: 'Friendship bands' }, watch: { name: 'Watch' }, bangles: { name: 'Bangles' }, pearls: { name: 'Pearl bracelets' }, cuffs: { name: 'Studded cuffs' }, sweat: { name: 'Sweatbands' }, scrunchie: { name: 'Wrist scrunchie' }, glow: { name: 'Glow bands', price: 200, tag: 'Three rings of light on each wrist' }, paws: { name: 'Paw mittens', price: 425, tag: 'Big soft paws with pink pads' }, frost: { name: 'Frost gauntlets', price: 775, tag: 'Ice that grows from your wrists' }, wraps: { name: 'Hand wraps' }, bracers: { name: 'Storm bracers', price: 300, tag: 'Two rings of light on each arm' }, stargloves: { name: 'Star gloves' }, fists: { name: 'Glowing fists', price: 325, tag: 'Red wraps with light at the knuckles' } }),
} as const
export type Slot = keyof typeof WARDROBE
export type PieceId<S extends Slot = Slot> = Extract<keyof (typeof WARDROBE)[S], string>
export const SLOTS = Object.keys(WARDROBE) as Slot[]
export const piecesOf = (s: Slot) => WARDROBE[s] as Record<string, Piece>

/** Which colors a slot comes in. Slots that are not here have none. */
export const COLORS: Partial<Record<Slot, readonly string[]>> = {
  eyes: EYE_COLORS, lips: LIP_COLORS, hair: HAIR_COLORS, beard: HAIR_COLORS, top: TINTS, outer: TINTS, bottom: TINTS, legs: TINTS, shoes: TINTS, hat: TINTS, glasses: TINTS, neck: [...METALS, ...TINTS], ears: METALS, bag: TINTS, back: TINTS, hands: [...TINTS, ...METALS],
}
export const HEADS = ['oval', 'round', 'square'] as const
export type HeadShape = (typeof HEADS)[number]
/** Body sliders go from 0 to this, with the middle as the usual size. */
export const BODY_STEPS = 20
/** How big the whole figure is: from very short (0.66) to very tall (1.34). */
export const sizeOf = (tall: number | undefined) => 0.66 + (tall ?? 10) * 0.034
/** Extra width on top of what the clothes are cut for: very thin (0.74) to very round (1.5). */
export const bulkOf = (wide: number | undefined) => { const w = wide ?? 10; return w < 10 ? 1 - (10 - w) * 0.026 : 1 + (w - 10) * 0.05 }
/** Head from small (0.8) to big (1.25). */
export const headScale = (h: number | undefined) => 0.8 + (h ?? 10) * 0.0225
/** Shoes from small (0.75) to huge (1.45). */
export const feetOf = (f: number | undefined) => { const v = f ?? 10; return v < 10 ? 1 - (10 - v) * 0.025 : 1 + (v - 10) * 0.045 }
export type Wear = { [S in Slot]: PieceId<S> }
export interface AvatarLook extends Wear {
  skin: string
  head: HeadShape
  /** 0 to BODY_STEPS, with BODY_STEPS / 2 as the usual size. */
  tall: number
  wide: number
  headSize: number
  feet: number
  /** By slot, for the slots that have colors. */
  colors: Partial<Record<Slot, string>>
  /** A legend skin worn over all of this, see legends.ts. Draw worn(look), not the look itself. */
  legend?: LegendId
}

export const DEFAULT_LOOK: AvatarLook = {
  skin: SKINS[1], head: 'oval', tall: 10, wide: 10, headSize: 10, feet: 10,
  face: 'blush', brows: 'soft', eyes: 'round', lips: 'smile', hair: 'messy', beard: 'none', top: 'tank', outer: 'zip', bottom: 'baggy', legs: 'none', shoes: 'chunky', hat: 'none', glasses: 'none', neck: 'chain', ears: 'hoops', bag: 'none', back: 'none', hands: 'none',
  colors: { eyes: EYE_COLORS[0], lips: LIP_COLORS[0], hair: HAIR_COLORS[0], beard: HAIR_COLORS[0], top: TINTS[0], outer: TINTS[18], bottom: TINTS[0], legs: TINTS[3], shoes: TINTS[3], hat: TINTS[0], glasses: TINTS[0], neck: METALS[0], ears: METALS[0], bag: TINTS[6], back: TINTS[3], hands: TINTS[0] },
}
export const GENDERS = ['female', 'male'] as const
export type Gender = (typeof GENDERS)[number]
/** Where a first-timer who picked male starts. */
export const MALE_LOOK: AvatarLook = {
  skin: SKINS[2], head: 'square', tall: 12, wide: 11, headSize: 10, feet: 11,
  face: 'plain', brows: 'straight', eyes: 'hooded', lips: 'line', hair: 'quiff', beard: 'stubble', top: 'hoodie', outer: 'bomber', bottom: 'cargo', legs: 'none', shoes: 'sneaker', hat: 'none', glasses: 'none', neck: 'none', ears: 'none', bag: 'none', back: 'none', hands: 'none',
  colors: { ...DEFAULT_LOOK.colors, hair: HAIR_COLORS[0], beard: HAIR_COLORS[0], top: TINTS[2], outer: TINTS[11], bottom: TINTS[1], shoes: TINTS[3] },
}
export const defaultLook = (g: Gender): AvatarLook => (g === 'male' ? MALE_LOOK : DEFAULT_LOOK)

/** For a paid piece that is not owned: what goes on in its place. */
const bare = (s: Slot): string => ('none' in WARDROBE[s] && s !== 'hair' ? 'none' : DEFAULT_LOOK[s])

/** Bought pieces are written as slot.piece, next to the plain ids of bought toys. */
export const pieceKey = (s: Slot, id: string) => `${s}.${id}`
export function pieceOf(key: string): { slot: Slot; id: string; piece: Piece } | undefined {
  const [slot, id] = key.split('.') as [Slot, string]
  if (!Object.hasOwn(WARDROBE, slot) || !id || !Object.hasOwn(WARDROBE[slot], id)) return
  return { slot, id, piece: piecesOf(slot)[id] }
}
/** Paid pieces in this look that are not in `owned`. */
export const unpaid = (look: AvatarLook, owned: readonly string[]): string[] => [
  ...(look.legend && !owned.includes(legendKey(look.legend)) ? [legendKey(look.legend)] : []),
  ...SLOTS.filter((s) => piecesOf(s)[look[s]].price && !owned.includes(pieceKey(s, look[s]))).map((s) => pieceKey(s, look[s])),
]
/** The look without anything that was not paid for. */
export function wearable(look: AvatarLook, owned: readonly string[]): AvatarLook {
  const off = unpaid(look, owned)
  if (!off.length) return look
  const { legend, ...own } = look
  const kept = legend && owned.includes(legendKey(legend)) ? { legend } : {}
  return { ...own, ...kept, ...Object.fromEntries(off.flatMap((k) => pieceOf(k)?.slot ?? []).map((s) => [s, bare(s)])) } as AvatarLook
}

/** What each legend changes about the body and face underneath. Its clothes are made in the web app's scene/legends.ts. */
const LEGEND_BODY: Record<LegendId, Partial<Omit<AvatarLook, 'colors'>> & { c?: Partial<Record<Slot, string>> }> = {
  vanapa: { c: { top: '#f1ead8', bottom: '#f1ead8', hat: '#c4281f' } },
  lal: { beard: 'goatee', c: { top: '#17273d', bottom: '#17273d', hat: '#f3f0e8' } },
  khuavang: { skin: '#f3fff9', head: 'round', tall: -7, wide: 7, headSize: 13, feet: 8, face: 'frost', brows: 'soft', eyes: 'sparkle', lips: 'smile', beard: 'none', c: { eyes: '#35b89a', lips: '#7fb8c9', hair: '#e9fbff', top: '#9fe6d2', bottom: '#dff8f0' } },
  phung: { skin: '#1a171d', head: 'square', tall: 26, wide: 15, headSize: 11, feet: 15, face: 'plain', brows: 'bold', eyes: 'sharp', lips: 'line', beard: 'none', c: { eyes: '#ff5a1f', lips: '#3a2430', hair: '#0c0a0e', top: '#1a171d', bottom: '#4a3a28' } },
  lalruanga: { c: { top: '#f4efe2', bottom: '#17161c', hat: '#f4efe2' } },
}
const dressedAs = new WeakMap<AvatarLook, AvatarLook>()
/** The figure as everyone sees it: the look itself, or the legend skin over it. The same look gives the same object. */
export function worn(look: AvatarLook): AvatarLook {
  if (!look.legend) return look
  let out = dressedAs.get(look)
  if (!out) {
    const { c, ...body } = LEGEND_BODY[look.legend]
    // `bare` is on no list: nothing from the wardrobe is made for it
    const nothing = Object.fromEntries(['hair', 'top', 'bottom', 'shoes'].map((s) => [s, 'bare']).concat(['outer', 'legs', 'hat', 'glasses', 'neck', 'ears', 'bag', 'back', 'hands'].map((s) => [s, 'none'])))
    out = { ...look, ...nothing, ...body, colors: { ...look.colors, ...c } } as AvatarLook
    dressedAs.set(look, out)
    dressedAs.set(out, out)
  }
  return out
}
/** How tall they stand, for sizeOf: a legend has a height of its own, which can be outside what the sliders allow. */
export const tallOf = (look: AvatarLook | undefined) => (look ? worn(look).tall : undefined)

/** A whole outfit that goes together, then a few changes. Only free pieces. */
const OUTFITS: (Partial<Wear> & { c: Partial<Record<Slot, number>> })[] = [
  { top: 'tank', outer: 'zip', bottom: 'baggy', shoes: 'chunky', neck: 'chain', c: { top: 0, outer: 18, bottom: 0, shoes: 3 } },
  { top: 'hoodie', outer: 'coat', bottom: 'sweats', shoes: 'sneaker', hat: 'cap', c: { top: 2, outer: 8, bottom: 2, shoes: 3, hat: 8 } },
  { top: 'tee', outer: 'leather', bottom: 'wide', shoes: 'sneaker', bag: 'tote', c: { top: 3, outer: 7, bottom: 9, shoes: 3, bag: 0 } },
  { top: 'shoulder', outer: 'none', bottom: 'mini', legs: 'warmers', shoes: 'heel', bag: 'shoulder', c: { top: 0, bottom: 2, legs: 4, shoes: 0, bag: 7 } },
  { top: 'polo', outer: 'none', bottom: 'pleat', shoes: 'loafer', glasses: 'round', bag: 'tote', c: { top: 6, bottom: 7, shoes: 0, glasses: 0, bag: 6 } },
  { top: 'hoodie', outer: 'vest', bottom: 'sweats', shoes: 'chunky', c: { top: 2, outer: 0, bottom: 2, shoes: 3 } },
  { top: 'turtle', outer: 'pea', bottom: 'mini', legs: 'tights', shoes: 'knee', c: { top: 0, outer: 8, bottom: 1, legs: 0, shoes: 0 } },
  { top: 'knit', outer: 'none', bottom: 'pleat', shoes: 'loafer', neck: 'tied', c: { top: 6, bottom: 3, shoes: 7, neck: 10 } },
  { top: 'turtle', outer: 'bomber', bottom: 'baggy', shoes: 'ankle', c: { top: 0, outer: 5, bottom: 0, shoes: 0 } },
  { top: 'sweat', outer: 'none', bottom: 'shorts', legs: 'socks', shoes: 'chunky', hat: 'pom', neck: 'choker', c: { top: 2, bottom: 1, legs: 3, shoes: 3, hat: 0, neck: 2 } },
  { top: 'tank', outer: 'blazer', bottom: 'baggy', shoes: 'high', glasses: 'shades', neck: 'choker', c: { top: 0, outer: 0, bottom: 0, shoes: 0, glasses: 0, neck: 2 } },
  { top: 'knit', outer: 'puffer', bottom: 'cargo', shoes: 'snow', hat: 'beanie', neck: 'scarf', c: { top: 4, outer: 14, bottom: 12, shoes: 5, hat: 4, neck: 10 } },
  { top: 'stripe', outer: 'denim', bottom: 'maxi', shoes: 'ankle', hat: 'bucket', c: { top: 14, outer: 9, bottom: 4, shoes: 6, hat: 4 } },
  { top: 'long', outer: 'cardigan', bottom: 'wide', shoes: 'sneaker', hat: 'wide', c: { top: 3, outer: 16, bottom: 10, shoes: 3, hat: 3 } },
  { top: 'halter', outer: 'track', bottom: 'bike', legs: 'socks', shoes: 'sneaker', c: { top: 0, outer: 16, bottom: 1, legs: 17, shoes: 3 } },
  { top: 'ruffle', outer: 'none', bottom: 'polka', shoes: 'mary', hat: 'bowclips', c: { top: 3, bottom: 1, shoes: 0, hat: 0 } },
  { top: 'cowl', outer: 'none', bottom: 'tiered', legs: 'dots', shoes: 'combat', hands: 'fingerless', c: { top: 13, bottom: 0, legs: 1, shoes: 0, hands: 0 } },
  { top: 'layered', outer: 'none', bottom: 'dungaree', shoes: 'clog', hat: 'bandana', c: { top: 15, bottom: 9, shoes: 6, hat: 14 } },
  { top: 'turtle', outer: 'poncho', bottom: 'slim', shoes: 'western', hat: 'boater', c: { top: 3, outer: 19, bottom: 7, shoes: 6, hat: 14 } },
]
/** Cut for men, with short hair and now and then a beard. */
const MEN: (Partial<Wear> & { c: Partial<Record<Slot, number>> })[] = [
  { top: 'flannel', outer: 'none', bottom: 'ripped', shoes: 'work', hat: 'back', c: { top: 14, bottom: 9, shoes: 5, hat: 0 } },
  { top: 'graphic', outer: 'parka', bottom: 'joggers', shoes: 'runner', hat: 'trapper', c: { top: 0, outer: 12, bottom: 1, shoes: 3, hat: 6 } },
  { top: 'henley', outer: 'overshirt', bottom: 'chinos', shoes: 'derby', glasses: 'aviator', c: { top: 3, outer: 12, bottom: 4, shoes: 6, glasses: 2 } },
  { top: 'jersey', outer: 'windbreaker', bottom: 'cargoShorts', legs: 'socks', shoes: 'skate', neck: 'tags', c: { top: 8, outer: 18, bottom: 12, legs: 3, shoes: 0, neck: 0 } },
  { top: 'turtle', outer: 'suit', bottom: 'suitPants', shoes: 'derby', neck: 'cuban', c: { top: 0, outer: 8, bottom: 8, shoes: 0, neck: 1 } },
  { top: 'rugby', outer: 'none', bottom: 'chinos', shoes: 'sneaker', hat: 'flat', c: { top: 11, bottom: 4, shoes: 3, hat: 1 } },
  { top: 'hoodie', outer: 'none', bottom: 'joggers', shoes: 'slides', legs: 'socks', hat: 'band', c: { top: 0, bottom: 0, shoes: 0, legs: 3, hat: 3 } },
  { top: 'sweat', outer: 'bomber', bottom: 'cargo', shoes: 'chunky', c: { top: 2, outer: 11, bottom: 1, shoes: 3 } },
  { top: 'tee', outer: 'denim', bottom: 'slim', shoes: 'high', hat: 'beanie', c: { top: 3, outer: 9, bottom: 0, shoes: 0, hat: 14 } },
  { top: 'sweatervest', outer: 'none', bottom: 'check', shoes: 'loafer', neck: 'tie', hands: 'watch', c: { top: 11, bottom: 2, shoes: 7, neck: 19, hands: 6 } },
  { top: 'holiday', outer: 'none', bottom: 'shorts', shoes: 'slides', glasses: 'oversize', c: { top: 9, bottom: 4, shoes: 0, glasses: 0 } },
  { top: 'block', outer: 'none', bottom: 'parachute', shoes: 'chunky', bag: 'beltbag', c: { top: 9, bottom: 1, shoes: 3, bag: 0 } },
  { top: 'tee', outer: 'fleece', bottom: 'joggers', shoes: 'combat', hat: 'chullo', hands: 'mittens', c: { top: 3, outer: 4, bottom: 12, shoes: 7, hat: 14, hands: 14 } },
]
const SHORT_HAIR = ['buzz', 'part', 'crew', 'fade', 'quiff', 'undercut', 'slick', 'spiky', 'twists', 'manbun', 'curls', 'messy']
export function randomLook(rnd: () => number = Math.random, gender?: Gender): AvatarLook {
  const pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]
  const free = (s: Slot) => Object.entries(piecesOf(s)).filter(([, p]) => !p.price).map(([id]) => id)
  const coin = rnd() < 0.5
  const male = gender ? gender === 'male' : coin
  const { c, ...wear } = pick(male ? MEN : OUTFITS)
  const colors: Record<string, string> = {}
  for (const s of SLOTS) if (COLORS[s]) colors[s] = c[s] !== undefined ? COLORS[s][c[s]] : pick(COLORS[s])
  // Outfits are only a start: one piece in three comes in another color
  for (const s of ['top', 'outer', 'bottom', 'shoes', 'hat'] as const) if (rnd() < 0.33) colors[s] = pick(TINTS)
  // Most hair is a color hair has
  colors.hair = HAIR_COLORS[Math.floor(rnd() * (rnd() < 0.75 ? 5 : HAIR_COLORS.length))]
  colors.beard = colors.hair
  return sanitizeLook({
    ...wear, skin: pick(SKINS), head: pick(HEADS), tall: Math.round(4 + rnd() * 12), wide: Math.round(4 + rnd() * 12), headSize: Math.round(8 + rnd() * 4), feet: Math.round(8 + rnd() * 4), colors,
    ...Object.fromEntries((['face', 'brows', 'eyes', 'lips', 'hair', 'ears'] as const).map((s) => [s, pick(free(s))])),
    beard: 'none',
    ...(male && { hair: pick(SHORT_HAIR), beard: rnd() < 0.45 ? pick(free('beard')) : 'none', ears: rnd() < 0.7 ? 'none' : 'studs', face: pick(['plain', 'freckles', 'cold', 'mole']), lips: pick(['smile', 'calm', 'grin', 'smirk', 'line', 'thin', 'laugh', 'half']), eyes: pick(['round', 'almond', 'sleepy', 'smile', 'hooded', 'narrow', 'deep', 'sharp', 'kind']) }),
  })
}

/** Storage and the network are both untrusted: anything not on a list falls back to the default. A color can be any #rrggbb. */
export function sanitizeLook(input: unknown): AvatarLook {
  const v = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const colors = (v.colors && typeof v.colors === 'object' ? v.colors : {}) as Record<string, unknown>
  const one = <T extends string>(list: readonly T[], x: unknown, d: T): T => (list.includes(x as T) ? (x as T) : d)
  const color = (x: unknown, d: string) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : d)
  const step = (x: unknown, old: unknown, map: Record<string, number>) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(BODY_STEPS, Math.round(x))) : (map[old as string] ?? BODY_STEPS / 2))
  // Older looks had three sizes in place of the sliders
  const out = {
    skin: color(v.skin, DEFAULT_LOOK.skin), head: one(HEADS, v.head, 'oval'), tall: step(v.tall, v.height, { short: 4, tall: 16 }), wide: step(v.wide, v.build, { slim: 5, sturdy: 16 }), headSize: step(v.headSize, 0, {}), feet: step(v.feet, 0, {}), colors: {},
  } as Record<string, unknown>
  for (const s of SLOTS) {
    // An outfit that leaves a slot out has nothing there
    out[s] = typeof v[s] === 'string' && Object.hasOwn(WARDROBE[s], v[s]) ? v[s] : Object.keys(v).length ? bare(s) : DEFAULT_LOOK[s]
    if (COLORS[s]) (out.colors as Record<string, string>)[s] = color(colors[s], DEFAULT_LOOK.colors[s]!)
  }
  if (isLegend(v.legend)) out.legend = v.legend
  return out as unknown as AvatarLook
}

/** What counts as an outfit: clothes and accessories. Face, hair and body stay your own. */
export const OUTFIT: readonly Slot[] = ['top', 'outer', 'bottom', 'legs', 'shoes', 'hat', 'glasses', 'neck', 'ears', 'bag', 'back', 'hands']
/** Whole outfits to put on in one tap. Colors are places in the slot's list in COLORS; for necks the metals come first. */
export interface ReadyMade { name: string; wear: Partial<Wear>; c: Partial<Record<Slot, number>> }
export const READY_MADE: readonly ReadyMade[] = [
  { name: 'Cheraw dancer', wear: { top: 'kawrchei', bottom: 'puanchei', shoes: 'ballet', hat: 'vakiria', neck: 'amber', ears: 'drops', hands: 'bangles' }, c: { shoes: 0, ears: 1 } },
  { name: 'Village morning', wear: { top: 'henley', outer: 'overshirt', bottom: 'chinos', shoes: 'work', hat: 'khumbeu', bag: 'basket' }, c: { top: 3, outer: 11, bottom: 4, shoes: 6 } },
  { name: 'Fireside', wear: { top: 'cowl', outer: 'poncho', bottom: 'slim', shoes: 'western', hat: 'wide', hands: 'fingerless' }, c: { top: 3, outer: 14, bottom: 7, shoes: 6, hat: 5, hands: 7 } },
  { name: 'Track star', wear: { top: 'halter', outer: 'track', bottom: 'bike', legs: 'socks', shoes: 'sneaker', hat: 'visor', hands: 'sweat' }, c: { top: 3, outer: 16, bottom: 1, legs: 17, shoes: 3, hat: 16, hands: 16 } },
  { name: 'Rainy day', wear: { top: 'stripe', outer: 'raincoat', bottom: 'slim', shoes: 'snow', hat: 'frog', bag: 'satchel' }, c: { top: 8, outer: 18, bottom: 8, shoes: 18, hat: 12, bag: 6 } },
  { name: 'Library', wear: { top: 'sweatervest', bottom: 'check', legs: 'socks', shoes: 'loafer', glasses: 'half', neck: 'tie', bag: 'satchel', hands: 'watch' }, c: { top: 13, bottom: 5, legs: 3, shoes: 7, glasses: 7, neck: 14, bag: 6, hands: 6 } },
  { name: 'Snow day', wear: { top: 'knit', outer: 'fleece', bottom: 'sweats', shoes: 'clog', hat: 'chullo', neck: 'snood', hands: 'mittens' }, c: { top: 3, outer: 4, bottom: 2, shoes: 5, hat: 14, neck: 9, hands: 14 } },
  { name: 'Summer in December', wear: { top: 'holiday', bottom: 'shorts', shoes: 'slides', hat: 'boater', glasses: 'oversize', neck: 'garland' }, c: { top: 9, bottom: 4, shoes: 0, hat: 14, glasses: 0, neck: 21 } },
  { name: 'Garage band', wear: { top: 'layered', bottom: 'ripped', shoes: 'combat', hat: 'bandana', ears: 'cross', hands: 'cuffs' }, c: { top: 0, bottom: 1, shoes: 0, hat: 14, ears: 0, hands: 0 } },
  { name: 'Block party', wear: { top: 'block', bottom: 'parachute', shoes: 'chunky', hat: 'bucket', bag: 'beltbag', ears: 'big' }, c: { top: 9, bottom: 1, shoes: 3, hat: 18, bag: 0, ears: 1 } },
  { name: 'Garden tea', wear: { top: 'ruffle', outer: 'capelet', bottom: 'tiered', legs: 'dots', shoes: 'mary', hat: 'bowclips', hands: 'pearls' }, c: { top: 3, outer: 13, bottom: 16, legs: 3, shoes: 0, hat: 13, hands: 23 } },
  { name: 'Santa\'s helper', wear: { top: 'xmas', bottom: 'joggers', legs: 'striped', shoes: 'bunny', hat: 'elf', neck: 'lights', ears: 'canes' }, c: { top: 11, bottom: 11, legs: 14, shoes: 3, hat: 11 } },
  { name: 'Ice rink', wear: { top: 'corset', outer: 'cropPuffer', bottom: 'tutu', legs: 'tights', shoes: 'iceskate', hat: 'muffs', hands: 'gloves' }, c: { top: 10, outer: 3, bottom: 10, legs: 3, shoes: 3, hat: 3, hands: 3 } },
  { name: 'Little demon', wear: { top: 'halter', bottom: 'bike', legs: 'socks', shoes: 'combat', hat: 'horns', neck: 'spikes', ears: 'cross', bag: 'batpack', hands: 'cuffs' }, c: { top: 0, bottom: 1, legs: 3, shoes: 0, hat: 14, neck: 0, ears: 0, bag: 0, hands: 14 } },
  { name: 'Ringmaster', wear: { top: 'shirt', outer: 'tailcoat', bottom: 'slim', shoes: 'knee', hat: 'tophat', glasses: 'mono', hands: 'gloves' }, c: { top: 0, outer: 14, bottom: 3, shoes: 0, hat: 0, glasses: 0, hands: 3 } },
  { name: 'Night at the opera', wear: { top: 'satin', outer: 'robe', bottom: 'wideSuit', shoes: 'heel', glasses: 'mask', ears: 'pearls', hands: 'opera' }, c: { top: 0, outer: 14, bottom: 13, shoes: 0, glasses: 13, ears: 1, hands: 13 } },
  { name: 'Patchwork poet', wear: { top: 'turtle', outer: 'patchwork', bottom: 'twotone', shoes: 'ankle', hat: 'beret', glasses: 'tinted' }, c: { top: 3, outer: 19, bottom: 19, shoes: 6, hat: 13, glasses: 15 } },
  { name: 'School days', wear: { top: 'uniform', bottom: 'mini', legs: 'knee', shoes: 'loafer', bag: 'satchel' }, c: { top: 8, bottom: 8, legs: 0, shoes: 7, bag: 7 } },
  { name: 'Class rival', wear: { top: 'tee', outer: 'gakuran', bottom: 'suitPants', shoes: 'loafer', hands: 'wraps', back: 'woodsword' }, c: { top: 3, outer: 8, bottom: 8, shoes: 7, back: 5 } },
  { name: 'Festival night', wear: { top: 'tank', outer: 'haori', bottom: 'hakama', shoes: 'slides', hat: 'foxmask' }, c: { top: 0, outer: 8, bottom: 2, shoes: 0, hat: 14 } },
  { name: 'Lone wanderer', wear: { top: 'turtle', outer: 'wanderer', bottom: 'hakama', shoes: 'combat', hands: 'wraps', back: 'woodsword' }, c: { top: 1, outer: 12, bottom: 1, shoes: 6, back: 5 } },
  { name: 'Fox dream', wear: { top: 'ruffle', bottom: 'hakama', shoes: 'ballet', hat: 'foxears', back: 'foxtails' }, c: { top: 3, bottom: 14, shoes: 3, hat: 4, back: 4 } },
  { name: 'Storm ninja', wear: { top: 'stormplate', bottom: 'ninjapants', shoes: 'ankle', hat: 'stormhood', neck: 'herocarf', hands: 'bracers' }, c: { top: 8, bottom: 0, shoes: 0, hat: 8, neck: 15, hands: 8 } },
  { name: 'Sky captain', wear: { top: 'waistcoat', outer: 'captain', bottom: 'slim', shoes: 'knee', hat: 'tricorn', bag: 'spyglass' }, c: { top: 4, outer: 13, bottom: 4, shoes: 7, hat: 13, bag: 7 } },
  { name: 'Lantern keeper', wear: { top: 'tank', outer: 'templerobe', bottom: 'templeskirt', shoes: 'geta', neck: 'charms', back: 'polelantern' }, c: { top: 3, outer: 8, bottom: 8, shoes: 6, back: 8 } },
  { name: 'Comet guardian', wear: { top: 'cometdress', bottom: 'petals', shoes: 'starboots', hat: 'comettiara', hands: 'stargloves', back: 'cometstaff' }, c: { top: 10, bottom: 10, shoes: 3, hands: 3, back: 10 } },
  { name: 'Mecha pilot', wear: { top: 'tank', outer: 'mechachest', bottom: 'mechalegs', shoes: 'mechaboots', hat: 'mechahelm', hands: 'gloves', back: 'thrusters' }, c: { top: 0, outer: 19, bottom: 19, shoes: 19, hat: 19, hands: 0, back: 19 } },
  { name: 'Fox spirit', wear: { top: 'tank', outer: 'foxrobe', bottom: 'slim', shoes: 'geta', hat: 'foxears', back: 'foxtails' }, c: { top: 3, outer: 14, bottom: 3, shoes: 7, hat: 4, back: 4 } },
  { name: 'Peak fighter', wear: { top: 'peaktunic', bottom: 'peakpants', shoes: 'loafer', neck: 'stonebeads', hands: 'fists' }, c: { top: 11, bottom: 11, shoes: 7, hands: 14 } },
  { name: 'Hologram singer', wear: { top: 'soundtop', outer: 'stagecoat', bottom: 'soundbars', shoes: 'stageboots', hat: 'headset', neck: 'lightrings' }, c: { top: 8, outer: 3, bottom: 8, shoes: 3, hat: 8 } },
  { name: 'Stargazer', wear: { top: 'turtle', outer: 'starcoat', bottom: 'galaxy', shoes: 'glow', hat: 'stars', ears: 'moons', hands: 'glow' }, c: { top: 0, outer: 0, bottom: 0, shoes: 0 } },
]
/** The ready-made outfit on somebody's own face, hair and body. Slots it leaves out stay empty. */
export function dressIn(look: AvatarLook, { wear, c }: ReadyMade): AvatarLook {
  const colors = Object.fromEntries(OUTFIT.filter((s) => COLORS[s]).map((s) => [s, c[s] === undefined ? DEFAULT_LOOK.colors[s] : COLORS[s]![c[s]]]))
  return sanitizeLook({ ...look, ...Object.fromEntries(OUTFIT.map((s) => [s, wear[s] ?? bare(s)])), legend: undefined, colors: { ...look.colors, ...colors } })
}

/** OTB's five member looks, shared by the stage cast and the avatar skin picker. */
const OTB_FACE = { brows: 'straight', eyes: 'hooded', lips: 'line', beard: 'none', head: 'oval', tall: 12, wide: 10 } as const
export const OTB_SKINS: { name: string; look: AvatarLook }[] = [
  { name: '.KARMA', look: sanitizeLook({ ...OTB_FACE, skin: SKINS[3], hair: 'wolf', eyes: 'narrow', top: 'tank', outer: 'bomber', bottom: 'cargo', shoes: 'chunky', neck: 'chain', ears: 'studs', colors: { hair: HAIR_COLORS[2], top: TINTS[0], outer: TINTS[11], bottom: TINTS[0], shoes: TINTS[0], neck: '#d5dae2' } }) },
  { name: '.AYEDEN', look: sanitizeLook({ ...OTB_FACE, skin: SKINS[4], hair: 'messy', top: 'tee', outer: 'bomber', bottom: 'wide', shoes: 'sneaker', colors: { hair: HAIR_COLORS[0], top: TINTS[3], outer: TINTS[12], bottom: TINTS[1], shoes: TINTS[3] } }) },
  { name: '.LEON', look: sanitizeLook({ ...OTB_FACE, skin: SKINS[2], hair: 'curtain', lips: 'calm', glasses: 'square', top: 'tee', outer: 'overshirt', bottom: 'slim', shoes: 'high', colors: { hair: HAIR_COLORS[0], top: TINTS[3], outer: TINTS[14], bottom: TINTS[0], shoes: TINTS[3], glasses: TINTS[0] } }) },
  { name: "JAY'S", look: sanitizeLook({ ...OTB_FACE, skin: SKINS[2], hair: 'part', eyes: 'kind', top: 'tee', outer: 'leather', bottom: 'baggy', shoes: 'chunky', colors: { hair: HAIR_COLORS[1], top: TINTS[3], outer: TINTS[1], bottom: TINTS[0], shoes: TINTS[0] } }) },
  { name: '.TONY', look: sanitizeLook({ ...OTB_FACE, skin: SKINS[3], hair: 'curtain', top: 'tee', outer: 'overshirt', bottom: 'cargo', shoes: 'work', ears: 'studs', colors: { hair: HAIR_COLORS[2], top: TINTS[3], outer: TINTS[11], bottom: TINTS[12], shoes: TINTS[0] } }) },
]

/** Slots newer than the packed format. They follow at the end, and only when something is worn there, so older pages still read the rest. */
const LATER: readonly Slot[] = ['hands']
const EARLY = SLOTS.filter((s) => !LATER.includes(s))
/** One character for a place in a list: 0-9, a-z, then A-Z for lists longer than 36. */
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
/** Where a slot number would be, for a skin color of your own. */
const SKIN_AT = '_'
/** And for a piece in one of the later slots: which slot, which piece, then zeros. */
const LATER_AT = '~'
/** And for a legend skin: its place in LEGEND_IDS, written as six digits like a color. */
const LEGEND_AT = '*'
/**
 * A look as about 40 characters, so a thousand players fit in one welcome. Colors somebody picked
 * themselves follow at the end, 7 characters each: which slot, then rrggbb. Older pages skip those
 * and show the first color of the list.
 */
export function packLook(l: AvatarLook): string {
  const d = (list: readonly string[], v: string | undefined) => DIGITS[Math.max(0, list.indexOf(v ?? ''))]
  const own = (at: string, list: readonly string[], v: string | undefined) => (v && !list.includes(v) ? at + v.slice(1) : '')
  return d(SKINS, l.skin) + d(HEADS, l.head) + l.tall.toString(36) + l.wide.toString(36) + EARLY.map((s) => d(Object.keys(WARDROBE[s]), l[s]) + (COLORS[s] ? d(COLORS[s], l.colors[s]) : '')).join('') + l.headSize.toString(36) + l.feet.toString(36) +
    own(SKIN_AT, SKINS, l.skin) + SLOTS.map((s, i) => (LATER.includes(s) ? '' : COLORS[s] ? own(i.toString(36), COLORS[s], l.colors[s]) : '')).join('') +
    LATER.map((s) => { const i = SLOTS.indexOf(s).toString(36); const bare = l[s] === 'none'; return (bare ? '' : `${LATER_AT}${i}${d(Object.keys(WARDROBE[s]), l[s])}0000`) + own(i, bare ? [DEFAULT_LOOK.colors[s]!] : [], l.colors[s]) }).join('') +
    (l.legend ? LEGEND_AT + String(LEGEND_IDS.indexOf(l.legend)).padStart(6, '0') : '')
}
export function unpackLook(p: string): AvatarLook {
  let at = 0
  const next = () => { const c = p[at++]; return c ? DIGITS.indexOf(c) : NaN }
  const out: Record<string, unknown> = { skin: SKINS[next()], head: HEADS[next()], tall: next(), wide: next() }
  const colors: Record<string, string | undefined> = {}
  for (const s of EARLY) {
    out[s] = Object.keys(WARDROBE[s])[next()]
    if (COLORS[s]) colors[s] = COLORS[s][next()]
  }
  // Looks packed before head and shoe size have neither
  out.headSize = next()
  out.feet = next()
  for (; at + 7 <= p.length; at += 7) {
    const c = `#${p.slice(at + 1, at + 7)}`
    if (p[at] === LEGEND_AT) out.legend = LEGEND_IDS[Number(p.slice(at + 1, at + 7))]
    else if (p[at] === SKIN_AT) out.skin = c
    else if (p[at] === LATER_AT) { const s = SLOTS[parseInt(p[at + 1], 36)]; if (s) out[s] = Object.keys(WARDROBE[s])[DIGITS.indexOf(p[at + 2])] }
    else colors[SLOTS[parseInt(p[at], 36)]] = c
  }
  return sanitizeLook({ ...out, colors })
}
