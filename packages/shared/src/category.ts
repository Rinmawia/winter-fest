/**
 * What a business sells (Rin, 2026-12-24). The owner picks one in My stall; the goods on their counter and
 * floor change with it (scene/goods.tsx draws one look per `kit`). Ids are saved in businesses.category, so
 * never rename one: add a new one instead.
 */
export type GoodsKit =
  | 'food' | 'bakery' | 'drinks' | 'sweets' | 'jars' | 'produce' | 'clothes' | 'puan' | 'shoes' | 'bags' | 'jewels' | 'beauty' | 'tech'
  | 'home' | 'tools' | 'plants' | 'books' | 'toys' | 'music' | 'art' | 'crafts' | 'sports' | 'gifts' | 'health' | 'pets' | 'services' | 'studio'
export interface Category { id: string; name: string; group: string; kit: GoodsKit; /** Other words people may search for. */ also?: string }

const G = (group: string, list: [id: string, name: string, kit: GoodsKit, also?: string][]): Category[] => list.map(([id, name, kit, also]) => ({ id, name, group, kit, also }))

export const CATEGORIES: Category[] = [
  ...G('Food and drink', [
    ['restaurant', 'Restaurant', 'food', 'meals dinner lunch thali'], ['streetfood', 'Street food', 'food', 'snacks chaat'], ['momo', 'Momo and noodles', 'food', 'chow dumplings'],
    ['fastfood', 'Burgers and fast food', 'food', 'pizza fries'], ['mizofood', 'Mizo food', 'food', 'bai sawhchiar vawksa chhangban'], ['meat', 'Meat and fish', 'food', 'pork chicken'],
    ['bakery', 'Bakery', 'bakery', 'bread buns'], ['cakes', 'Cakes and pastries', 'bakery', 'birthday cupcake'], ['cafe', 'Cafe and coffee', 'drinks', 'espresso latte'],
    ['tea', 'Tea', 'drinks', 'thingpui chai'], ['juice', 'Juice and smoothies', 'drinks', 'shake'], ['beverages', 'Drinks and beverages', 'drinks', 'soda water'],
    ['sweets', 'Sweets and candy', 'sweets', 'chocolate'], ['icecream', 'Ice cream and desserts', 'sweets', 'gelato kulfi'], ['pickles', 'Pickles and sauces', 'jars', 'chutney achar'],
    ['honey', 'Honey and jams', 'jars', 'preserves'], ['spices', 'Spices and dry goods', 'jars', 'masala chilli'], ['grocery', 'Groceries', 'produce', 'supermarket kirana'],
    ['fruitveg', 'Fruit and vegetables', 'produce', 'farm fresh'], ['organic', 'Organic and farm', 'produce', 'local'],
  ]),
  ...G('Fashion', [
    ['clothing', 'Clothing', 'clothes', 'apparel'], ['women', "Women's wear", 'clothes', 'dress tops'], ['men', "Men's wear", 'clothes', 'shirts'], ['kids', "Kids' wear", 'clothes', 'baby children'],
    ['streetwear', 'Streetwear', 'clothes', 'hoodies tees'], ['thrift', 'Thrift and secondhand', 'clothes', 'preloved vintage'], ['winter', 'Winter wear', 'clothes', 'jackets sweaters'],
    ['puan', 'Puan and Mizo wear', 'puan', 'puanchei kawrchei traditional'], ['handloom', 'Handloom and weaving', 'puan', 'textile'],
    ['shoes', 'Shoes', 'shoes', 'sneakers footwear'], ['bags', 'Bags and wallets', 'bags', 'handbag backpack'], ['accessories', 'Accessories', 'bags', 'belts caps scarves'],
    ['jewellery', 'Jewellery', 'jewels', 'rings necklace earrings'], ['watches', 'Watches', 'jewels'], ['eyewear', 'Eyewear', 'jewels', 'glasses sunglasses'],
  ]),
  ...G('Beauty and care', [
    ['cosmetics', 'Makeup and cosmetics', 'beauty', 'lipstick'], ['skincare', 'Skincare', 'beauty', 'cream serum'], ['perfume', 'Perfume', 'beauty', 'fragrance'],
    ['salon', 'Salon and hair', 'beauty', 'barber haircut'], ['nails', 'Nails', 'beauty', 'manicure'], ['spa', 'Spa and massage', 'beauty', 'wellness'],
  ]),
  ...G('Phones and tech', [
    ['phones', 'Phones', 'tech', 'mobile smartphone'], ['electronics', 'Electronics', 'tech', 'appliances'], ['computers', 'Computers and laptops', 'tech', 'pc'],
    ['gaming', 'Gaming', 'tech', 'console games'], ['gadgets', 'Gadgets and accessories', 'tech', 'chargers earphones'], ['repair', 'Repairs', 'tools', 'service fix'],
  ]),
  ...G('Home and living', [
    ['furniture', 'Furniture', 'home', 'sofa table chair'], ['decor', 'Home decor', 'home', 'interior'], ['kitchen', 'Kitchen and dining', 'home', 'utensils cookware'],
    ['lighting', 'Lights and lamps', 'home', 'led fairy'], ['bedding', 'Bedding and curtains', 'puan', 'blankets'], ['hardware', 'Hardware and tools', 'tools', 'paint'],
    ['plants', 'Plants', 'plants', 'nursery succulents'], ['flowers', 'Flowers', 'plants', 'florist bouquet'], ['garden', 'Gardening', 'plants', 'seeds'],
  ]),
  ...G('Hobbies and fun', [
    ['books', 'Books', 'books', 'novels comics'], ['stationery', 'Stationery', 'books', 'pens notebooks'], ['toys', 'Toys', 'toys', 'kids'],
    ['boardgames', 'Board games and puzzles', 'toys', 'cards'], ['music', 'Musical instruments', 'music', 'guitar drums keyboard'], ['records', 'Music and records', 'music', 'vinyl'],
    ['art', 'Art and paintings', 'art', 'prints'], ['photo', 'Photography', 'art', 'camera studio'], ['tattoo', 'Tattoo and piercing', 'art', 'ink'],
    ['crafts', 'Arts and crafts', 'crafts', 'diy handmade'], ['bamboo', 'Bamboo and cane', 'crafts', 'baskets'], ['pottery', 'Pottery', 'crafts', 'ceramics'],
    ['sports', 'Sports', 'sports', 'football'], ['fitness', 'Fitness and gym', 'sports', 'workout'], ['outdoor', 'Outdoor and camping', 'sports', 'hiking trekking'], ['bikes', 'Bikes', 'sports', 'cycle'],
  ]),
  ...G('Agency and digital', [
    ['agency', 'Agency', 'studio', 'advertising marketing pr branding'], ['creative', 'Creative studio', 'studio', 'design branding content'], ['graphicdesign', 'Graphic design', 'art', 'logo illustration poster'],
    ['uxdesign', 'UI and UX design', 'studio', 'product design figma app'], ['digital', 'Digital marketing', 'studio', 'seo ads online'], ['socialmedia', 'Social media management', 'studio', 'instagram facebook content creator influencer'],
    ['software', 'Software and apps', 'studio', 'developer it app programming saas'], ['webdesign', 'Websites and web design', 'studio', 'web hosting domain wordpress'], ['itservices', 'IT services', 'studio', 'networking support cctv computer'],
    ['ai', 'AI and automation', 'studio', 'chatbot machine learning data'], ['gamestudio', 'Game studio', 'tech', 'game development esports'], ['video', 'Video and animation', 'art', 'film editing motion youtube'],
    ['consulting', 'Consulting', 'studio', 'business strategy startup'], ['cowork', 'Coworking space', 'studio', 'office desk'],
  ]),
  ...G('Gifts and events', [
    ['gifts', 'Gifts', 'gifts', 'presents'], ['christmas', 'Christmas shop', 'gifts', 'krismas decorations'], ['party', 'Party supplies', 'gifts', 'balloons'],
    ['events', 'Events and weddings', 'gifts', 'planner catering'],
  ]),
  ...G('Health', [
    ['pharmacy', 'Pharmacy', 'health', 'medicine chemist'], ['clinic', 'Clinic and doctors', 'health', 'dental'], ['wellness', 'Wellness and supplements', 'health', 'vitamins'],
  ]),
  ...G('Pets', [['pets', 'Pet shop', 'pets', 'dog cat food'], ['petcare', 'Pet care and grooming', 'pets', 'vet']]),
  ...G('Services', [
    ['travel', 'Travel and tours', 'services', 'tickets hotel'], ['education', 'Education and coaching', 'books', 'tuition classes'], ['printing', 'Printing and design', 'books', 'print'],
    ['media', 'Media and creators', 'art', 'youtube video'], ['auto', 'Cars and bikes service', 'tools', 'garage'], ['delivery', 'Delivery and courier', 'services'],
    ['finance', 'Banking and finance', 'services', 'insurance'], ['property', 'Real estate', 'services', 'rent'], ['church', 'Church and community', 'services', 'ngo charity'],
    ['other', 'Something else', 'services'],
  ]),
]
const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]))
export const categoryOf = (id: string | null | undefined): Category | null => (id ? BY_ID.get(id) ?? null : null)
/** Categories that match what someone typed, best first: names that start with it, then the rest. */
export function findCategories(q: string): Category[] {
  const t = q.trim().toLowerCase()
  if (!t) return CATEGORIES
  const hit = CATEGORIES.filter((c) => `${c.name} ${c.group} ${c.also ?? ''}`.toLowerCase().includes(t))
  return [...hit.filter((c) => c.name.toLowerCase().startsWith(t)), ...hit.filter((c) => !c.name.toLowerCase().startsWith(t))]
}
