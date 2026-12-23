// Trimmed from Fruit_Market_A4_3mm_Bleed_Gutter.pdf, 24 duplex sheets, 63 × 88 mm.
// Repeated pieces share the same WebP. Use engine IDs, never a player-supplied URL.
// Only a public face or a legally peeked face may be passed to printCard('customer', ...).
const prints = {
  customer: {
    John: 'c01', Robert: 'c02', Daniel: 'c03', 'Rara Jenab': 'c04', Aisyah: 'c05', Ravi: 'c06',
    'Mei Ling': 'c07', Farid: 'c08', Siti: 'c09', Kumar: 'c10', Grace: 'c11', Hafiz: 'c12', 'Wei Jie': 'c13',
    Nurul: 'c14', Priya: 'c15', Ahmad: 'c16', Sarah: 'c17', Tan: 'c18', Lina: 'c19', Zul: 'c20', Anna: 'c21',
    Vijay: 'c22', 'Hui Min': 'c23', Osman: 'c24', 'Jia Wen': 'c25', Rizal: 'c26', Devi: 'c27', Marcus: 'c28',
    Fatimah: 'c29', Ben: 'c30', Yuki: 'c31', Hadi: 'c32', Lakshmi: 'c33', Kenji: 'c34', Mira: 'c35',
    'Hock Seng': 'c36', Aiman: 'c37', Bala: 'c38', Chong: 'c39', Dayang: 'c40', Esther: 'c41', Faizal: 'c42',
    Gopal: 'c43', Hana: 'c44', Ismail: 'c45', Joyce: 'c46', Kamal: 'c47', Leela: 'c48', 'Gym Club': 'g01',
    Influencer: 'g02', 'Hotel Chef': 'g03', 'Wedding Caterer': 'g04', Bakery: 'g05', 'Juice Stall': 'g06',
    'Pie Stall': 'g07', 'Pastry Chef': 'g08', 'Resort Chef': 'g09', Restaurant: 'g10',
  },
  clue: {
    'apple-watermelon': 'clue-apple-watermelon', 'grape-mango': 'clue-grape-mango',
    'apple-mango': 'clue-apple-mango', watermelon: 'clue-watermelon',
    'grape-watermelon': 'clue-grape-watermelon', apple: 'clue-apple',
    'mango-watermelon': 'clue-mango-watermelon', grape: 'clue-grape', 'apple-grape': 'clue-apple-grape',
    mango: 'clue-mango',
  },
  guestBack: {
    'Gym Club': 'back-g01', Influencer: 'back-g02', 'Hotel Chef': 'back-g03', 'Wedding Caterer': 'back-g04',
    Bakery: 'back-g05', 'Juice Stall': 'back-g06', 'Pie Stall': 'back-g07', 'Pastry Chef': 'back-g08',
    'Resort Chef': 'back-g09', Restaurant: 'back-g10',
  },
  event: {
    calm: 'e00', festival: 'e01', superfood: 'e02', mangoCraze: 'e03', hotel: 'e04', heatwave: 'e05',
    blight: 'e06', glut: 'e07', goodHarvest: 'e08', badHarvest: 'e09', priceHike: 'e10', priceControls: 'e11',
    inspector: 'e12', strike: 'e13', touristBus: 'e14', monsoon: 'e15', durian: 'e16', kenduri: 'e17',
    mangoWindfall: 'e18', pasarMalam: 'e19', bakeOff: 'e20', juiceStall: 'e21', grapeSale: 'e22',
    grapeShortage: 'e23', grapeSupermarket: 'e24', melonClearance: 'e25', picnicCancelled: 'e26',
    poorMelonHarvest: 'e27', melonFreight: 'e28', pieStall: 'e29', appleSale: 'e30', appleImports: 'e31',
    appleFreight: 'e32', hotelDessert: 'e33', mangoSale: 'e34', mangoSlump: 'e35', mangoExport: 'e36',
    quietMarket: 'e37', wholesaleSale: 'e38', resortPlatter: 'e39', restaurantOrder: 'e40',
  },
  back: {
    event: 'back-event', lorry: 'back-lorry', shopkeeper: 'back-shopkeeper', favour: 'back-favour',
    upgrade: 'back-upgrade', order: 'back-order', reference: 'back-reference',
  },
  lorry: {
    'Watermelon Lorry': 'l01', 'Grape Lorry': 'l02', 'Apple Lorry': 'l03', 'Highland Apples': 'l04',
    'Mango Lorry': 'l05', 'Mango Growers': 'l06', 'Mango Season': 'l07', 'Grapes and Melons': 'l08',
    'Grapes and Mangoes': 'l09', 'Melons and Apples': 'l10', 'Apples and Mangoes': 'l11', 'Mixed Basket': 'l12',
    'Even Load': 'l13', 'Farmer\'s Choice': 'l14', 'Kampung Lorry': 'l15', 'Small Load': 'l16',
    'Short Load': 'l17', Convoy: 'l18', Overstock: 'l19', 'Seconds Lorry': 'l20',
  },
  shopkeeper: {
    Rosa: 's01', '🦊': 's01', 'Uncle Benny': 's02', '🐻': 's02', 'Ah Chen': 's03', '🐼': 's03', Saleh: 's04', // emoji-ok: existing engine avatar keys
    '🐸': 's04', Raj: 's05', '🦝': 's05', Kiki: 's06', '🐷': 's06', 'Pak Din': 's07', '🐢': 's07', Farah: 's08', // emoji-ok: existing engine avatar keys
    '🦜': 's08', // emoji-ok: existing engine avatar keys
  },
  favour: {
    gossip: 'f01', freeFruit: 'f02', priority: 'f03', fridge: 'f04', taste: 'f05', ripe: 'f06',
  },
  upgrade: {
    coldroom: 'u01', premium: 'u02', barrow: 'u03', juicebar: 'u04', ripening: 'u05', specialty: 'u06',
  },
  order: {
    'School Canteen': 'o01', 'The School Canteen': 'o01', 'Smoothie Stand': 'o02', 'The Smoothie Stand': 'o02',
    'Beach Resort': 'o03', 'The Beach Resort': 'o03', 'Company Picnic': 'o04', 'The Company Picnic': 'o04',
    'Pie Factory': 'o05', 'The Pie Factory': 'o05', 'Cider Press': 'o06', 'The Cider Press': 'o06',
    'Airline Caterer': 'o07', 'The Airline Caterer': 'o07', 'Royal Banquet': 'o08', 'The Royal Banquet': 'o08',
  },
  reference: {
    daily: 'reference',
  },
};

export type PrintDeck = keyof typeof prints;

export function printCard(deck: PrintDeck, key: string): string {
  if (deck === 'favour') {
    const base = (import.meta.env?.BASE_URL ?? './') + 'art-ticket/';
    if (key === 'freshen' || key === 'peek') return base + 'favours/' + (key === 'peek' ? 'gossip' : 'fridge') + '.webp';
    if (key === 'handcart' || key === 'juice') return base + 'upgrades/' + (key === 'handcart' ? 'handcart' : 'juice-bar') + '.webp';
  }
  const entries: Readonly<Record<string, string>> = prints[deck];
  if (!Object.prototype.hasOwnProperty.call(entries, key)) return '';
  return `${import.meta.env?.BASE_URL ?? './'}tabletop/cards/${entries[key]}.webp`;
}

/** A face-down card has only its fruit types. The asset path is independent of its customer, amounts and order. */
export function printBack(fruits: readonly string[]): string {
  return printCard('clue', [...new Set(fruits)].sort().join('-'));
}
