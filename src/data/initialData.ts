import {
  Announcement,
  AppState,
  CoverSceneInfo,
  DailyProgress,
  DeedRedemption,
  KindnessCard,
  LostFoundItem,
  Member,
  OutingTrip,
  SecretPoll,
  ShopItem,
  SupplyRequest,
  TrashDutyDayEntry,
} from '../types/barnhem';
import { buildBarnhemDesignedCommandsPreset } from '../utils/loginCommandsPreset';
import { createInitialAllowanceState } from '../utils/piggyBank';

export const DEFAULT_SYNC_URL =
  'https://drive.google.com/drive/folders/1YtRAuT8Be-i48-aI-42QaIonW8wA94L0?usp=drive_link';

export const RETURN_HOME_DRIVE_URL =
  'https://drive.google.com/drive/u/3/folders/1FmPlVjpRc9AdEf301cFOLuw2WIg_vr-s';

export const COVER_SCENES: CoverSceneInfo[] = [
  {
    stage: 1,
    titleTh: 'ฉากที่ 1: ห้องนอนแสนอบอุ่น',
    titleEn: 'Stage 1: Cozy Barnhem Room',
    minStarsHint: 0,
    requiredPrevItems: 0,
    bgGradient: 'linear-gradient(135deg, #FFF5BA 0%, #FADADD 55%, #FDE2D2 100%)',
    accentHex: '#F3B7C0',
    badgeEmoji: '🛏️',
    descriptionTh: 'สะสมไอเทมประจำห้องให้ครบ 7 ชิ้น เพื่อเปิดประตูสู่สวนดอกไม้!',
    descriptionEn: 'Collect 7 room items to unlock the Sunny Garden!',
  },
  {
    stage: 2,
    titleTh: 'ฉากที่ 2: สวนดอกไม้ยามเช้า',
    titleEn: 'Stage 2: Sunny Pastel Garden',
    minStarsHint: 200,
    requiredPrevItems: 7,
    bgGradient: 'linear-gradient(135deg, #D4F0F0 0%, #E7F7D4 55%, #FFF5BA 100%)',
    accentHex: '#7CC6B8',
    badgeEmoji: '🌷',
    descriptionTh: 'สวนดอกไม้แสนสดใส สะสมให้ครบ 7 ชิ้นเพื่อปลดล็อกห้องสมุด!',
    descriptionEn: 'Collect 7 garden items to unlock the Dreamy Library!',
  },
  {
    stage: 3,
    titleTh: 'ฉากที่ 3: ห้องสมุดแห่งความฝัน',
    titleEn: 'Stage 3: Dreamy Study Library',
    minStarsHint: 1000,
    requiredPrevItems: 7,
    bgGradient: 'linear-gradient(135deg, #DCEEF8 0%, #EAE4F2 55%, #FFFDF9 100%)',
    accentHex: '#8FAEE0',
    badgeEmoji: '📚',
    descriptionTh: 'มุมอ่านหนังสือสุดสงบ สะสม 7 ชิ้นเพื่อไปคาเฟ่ขนมหวาน!',
    descriptionEn: 'Collect 7 study items to unlock the Pastel Bakery!',
  },
  {
    stage: 4,
    titleTh: 'ฉากที่ 4: คาเฟ่ขนมหวาน',
    titleEn: 'Stage 4: Pastel Bakery Café',
    minStarsHint: 3000,
    requiredPrevItems: 7,
    bgGradient: 'linear-gradient(135deg, #FDE2D2 0%, #FADADD 55%, #EBD8C3 100%)',
    accentHex: '#E79A85',
    badgeEmoji: '🧁',
    descriptionTh: 'คาเฟ่อบอุ่นหอมกรุ่น สะสม 7 ชิ้นเพื่อมุ่งหน้าสู่ชายหาด!',
    descriptionEn: 'Collect 7 café items to unlock the Rainbow Seaside!',
  },
  {
    stage: 5,
    titleTh: 'ฉากที่ 5: ชายหาดสายรุ้ง',
    titleEn: 'Stage 5: Rainbow Seaside Breeze',
    minStarsHint: 7000,
    requiredPrevItems: 7,
    bgGradient: 'linear-gradient(135deg, #DCEEF8 0%, #D4F0F0 55%, #FFF5BA 100%)',
    accentHex: '#6DB6D9',
    badgeEmoji: '🏖️',
    descriptionTh: 'ลมทะเลพาสเทลสดชื่น สะสม 7 ชิ้นเพื่อไปแคมป์ปิ้งใต้ดาว!',
    descriptionEn: 'Collect 7 beach items to unlock the Starlight Camp!',
  },
  {
    stage: 6,
    titleTh: 'ฉากที่ 6: แคมป์ปิ้งใต้แสงดาว',
    titleEn: 'Stage 6: Starlight Meadow Camp',
    minStarsHint: 12000,
    requiredPrevItems: 7,
    bgGradient: 'linear-gradient(135deg, #EAE4F2 0%, #DCEEF8 55%, #FADADD 100%)',
    accentHex: '#A799CF',
    badgeEmoji: '⛺',
    descriptionTh: 'ค่ำคืนแห่งความฝัน สะสม 7 ชิ้นเพื่อขึ้นสู่ปราสาทสูงสุด!',
    descriptionEn: 'Collect 7 camp items to unlock the Sky Castle!',
  },
  {
    stage: 7,
    titleTh: 'ฉากที่ 7: ปราสาทสายรุ้งบาร์นเฮม (20,000+ ⭐)',
    titleEn: 'Stage 7: Barnhem Sky Castle (20,000+ ⭐)',
    minStarsHint: 20000,
    requiredPrevItems: 7,
    bgGradient: 'linear-gradient(135deg, #FFF5BA 0%, #FADADD 35%, #EAE4F2 70%, #D4F0F0 100%)',
    accentHex: '#D896B4',
    badgeEmoji: '🏰',
    descriptionTh: 'ฉากสูงสุดในตำนาน! สะสมสมบัติครบ 7 ชิ้นเพื่อเกียรติยศสูงสุด',
    descriptionEn: 'The legendary final stage! Collect all 7 castle treasures.',
  },
];

export const INITIAL_SHOP_ITEMS: ShopItem[] = [
  // มินิมาร์ทมูลนิธิ (Foundation Minimart — แลกด้วยดาวเท่านั้น ไม่ใช้เงิน)
  {
    id: 'minimart_shampoo',
    nameTh: 'แชมพูสระผม',
    nameEn: 'Gentle Hair Shampoo',
    priceStars: 10,
    category: 'snack',
    emoji: '🧴',
    imageBase64: '/src/assets/images/minimart_shampoo_1795006762592.jpg',
    descriptionTh: 'มินิมาร์ทมูลนิธิ · แลกด้วยดาว (ไม่ใช้เงิน)',
    descriptionEn: 'Foundation Minimart · Star exchange only (No cash)',
  },
  {
    id: 'minimart_toothpaste',
    nameTh: 'ยาสีฟัน',
    nameEn: 'Fresh Mint Toothpaste',
    priceStars: 10,
    category: 'snack',
    emoji: '🪥',
    imageBase64: '/src/assets/images/minimart_toothpaste_1795006762240.jpg',
    descriptionTh: 'มินิมาร์ทมูลนิธิ · แลกด้วยดาว (ไม่ใช้เงิน)',
    descriptionEn: 'Foundation Minimart · Star exchange only (No cash)',
  },
  {
    id: 'minimart_bodywash',
    nameTh: 'ครีมอาบน้ำ',
    nameEn: 'Moisturizing Body Wash',
    priceStars: 10,
    category: 'snack',
    emoji: '🧼',
    imageBase64: '/src/assets/images/minimart_bodywash_1795006762589.jpg',
    descriptionTh: 'มินิมาร์ทมูลนิธิ · แลกด้วยดาว (ไม่ใช้เงิน)',
    descriptionEn: 'Foundation Minimart · Star exchange only (No cash)',
  },
  {
    id: 'minimart_toothbrush',
    nameTh: 'แปรงสีฟัน',
    nameEn: 'Soft-Bristle Toothbrush',
    priceStars: 10,
    category: 'snack',
    emoji: '🪥',
    imageBase64: '/src/assets/images/minimart_toothbrush_1795006763274.jpg',
    descriptionTh: 'มินิมาร์ทมูลนิธิ · แลกด้วยดาว (ไม่ใช้เงิน)',
    descriptionEn: 'Foundation Minimart · Star exchange only (No cash)',
  },
  {
    id: 'minimart_snack',
    nameTh: 'ขนมมินิมาร์ท',
    nameEn: 'Minimart Snacks Pack',
    priceStars: 10,
    category: 'snack',
    emoji: '🍪',
    imageBase64: '/src/assets/images/minimart_snacks_1795006763903.jpg',
    descriptionTh: 'มินิมาร์ทมูลนิธิ · แลกด้วยดาว (ไม่ใช้เงิน)',
    descriptionEn: 'Foundation Minimart · Star exchange only (No cash)',
  },

  // ขนมกองกลาง (Shared Snacks)
  {
    id: 'snack_milk',
    nameTh: 'นมช็อกโกแลต / นมจืดกล่อง',
    nameEn: 'Chocolate / Fresh Milk Box',
    priceStars: 15,
    category: 'snack',
    emoji: '🥛',
    descriptionTh: 'แลกเครื่องดื่มนมเย็นชื่นใจ 1 กล่อง',
    descriptionEn: 'Redeem 1 chilled milk carton',
  },
  {
    id: 'snack_cookie',
    nameTh: 'คุกกี้เนยสดโฮมเมด',
    nameEn: 'Homemade Butter Cookies',
    priceStars: 25,
    category: 'snack',
    emoji: '🍪',
    descriptionTh: 'ขนมกรอบอร่อยรอบบ่าย 1 ซอง',
    descriptionEn: '1 pack of crispy butter cookies',
  },
  {
    id: 'snack_icecream',
    nameTh: 'ไอศกรีมแท่งรสผลไม้',
    nameEn: 'Fruity Popsicle',
    priceStars: 40,
    category: 'snack',
    emoji: '🍦',
    descriptionTh: 'ไอศกรีมหวานเย็นคลายร้อน 1 แท่ง',
    descriptionEn: '1 refreshing fruit popsicle',
  },
  {
    id: 'snack_boba',
    nameTh: 'ชาไทย / โกโก้เย็นแก้วพิเศษ',
    nameEn: 'Special Iced Cocoa / Thai Tea',
    priceStars: 60,
    category: 'snack',
    emoji: '🧋',
    descriptionTh: 'เครื่องดื่มแก้วโปรดรอบวันหยุด',
    descriptionEn: 'Weekend special iced drink cup',
  },

  // ชุดอนิเมะ & ชุดใส่เที่ยวหลากหลายสไตล์ (Anime Casual Outfits)
  {
    id: 'wardrobe_casual_pastel',
    nameTh: 'ชุดฮู้ดหูแมวชมพูพาสเทล (อนิเมะ)',
    nameEn: 'Pastel Neko Hoodie Set',
    priceStars: 50,
    category: 'cover_item',
    subType: 'casual_outfit',
    colorHex: '#FADADD',
    secondaryColorHex: '#F29BB2',
    outfitVariant: 'hoodie',
    emoji: '🐱',
    descriptionTh: 'ฮู้ดอนิเมะสุดน่ารัก ใส่ได้หลัง 18:30 น. และวันหยุด',
    descriptionEn: 'Cute anime hoodie for after 18:30 and holidays',
  },
  {
    id: 'wardrobe_casual_mint',
    nameTh: 'ชุดเอี๊ยมสตรีทสีมิ้นท์ละมุน',
    nameEn: 'Mint Overall Street Set',
    priceStars: 70,
    category: 'cover_item',
    subType: 'casual_outfit',
    colorHex: '#A7DCD8',
    secondaryColorHex: '#FFF5BA',
    outfitVariant: 'overalls',
    emoji: '🧥',
    descriptionTh: 'เอี๊ยมพาสเทลสดใสสไตล์การ์ตูนญี่ปุ่น',
    descriptionEn: 'Fresh pastel overalls anime style',
  },
  {
    id: 'wardrobe_casual_sailor',
    nameTh: 'ชุดกะลาสีสไตล์อนิเมะฟ้าขาว',
    nameEn: 'Anime Sky Sailor Set',
    priceStars: 85,
    category: 'cover_item',
    subType: 'casual_outfit',
    colorHex: '#B6DCF5',
    secondaryColorHex: '#42699E',
    outfitVariant: 'preppy',
    emoji: '⚓',
    descriptionTh: 'ชุดกะลาสีคอปกโบว์สไตล์อนิเมะสุดคิวท์',
    descriptionEn: 'Anime sky sailor collar & ribbon set',
  },
  {
    id: 'wardrobe_casual_strawberry',
    nameTh: 'ชุดคาร์ดิแกนสตรอว์เบอร์รี',
    nameEn: 'Strawberry Cardigan Outfit',
    priceStars: 95,
    category: 'cover_item',
    subType: 'casual_outfit',
    colorHex: '#FCD5CE',
    secondaryColorHex: '#E86F87',
    outfitVariant: 'dress',
    emoji: '🍓',
    descriptionTh: 'ชุดคาร์ดิแกนน่ารักลายสตรอว์เบอร์รีสำหรับวันหยุด',
    descriptionEn: 'Sweet strawberry cardigan for weekends',
  },
  {
    id: 'wardrobe_casual_lavender',
    nameTh: 'ชุดปาร์ตี้ลาเวนเดอร์สายรุ้ง',
    nameEn: 'Lavender Celebration Dress',
    priceStars: 120,
    category: 'cover_item',
    subType: 'casual_outfit',
    colorHex: '#C5B8E8',
    secondaryColorHex: '#FFF5BA',
    outfitVariant: 'dress',
    emoji: '👗',
    descriptionTh: 'ชุดสวยสุดพิเศษสำหรับวันหยุดนักขัตฤกษ์และเย็นวันศุกร์',
    descriptionEn: 'Special outfit for holidays and Friday evenings',
  },
  {
    id: 'wardrobe_casual_sporty',
    nameTh: 'ชุดวอร์มสปอร์ตตี้เท่ๆ (อนิเมะ)',
    nameEn: 'Anime Sporty Tracksuit',
    priceStars: 75,
    category: 'cover_item',
    subType: 'casual_outfit',
    colorHex: '#DCEEF8',
    secondaryColorHex: '#3D5A80',
    outfitVariant: 'hoodie',
    emoji: '⚡',
    descriptionTh: 'ชุดสปอร์ตเท่คล่องแคล่ว ใส่หลัง 18:30 น. และเสาร์-อาทิตย์',
    descriptionEn: 'Cool athletic anime set for after 18:30 & weekends',
  },
  {
    id: 'wardrobe_casual_sunny',
    nameTh: 'ชุดเอี๊ยมเหลืองทานตะวัน',
    nameEn: 'Sunflower Pastel Overalls',
    priceStars: 80,
    category: 'cover_item',
    subType: 'casual_outfit',
    colorHex: '#FFF1A8',
    secondaryColorHex: '#E09F3E',
    outfitVariant: 'overalls',
    emoji: '🌻',
    descriptionTh: 'ชุดเอี๊ยมสีเหลืองสดใสรับแสงแดดยามเช้า',
    descriptionEn: 'Bright sunflower overalls for sunny days',
  },

  // กระเป๋านักเรียนหลายแบบ (School Bags)
  {
    id: 'wardrobe_bag_blue',
    nameTh: 'กระเป๋านักเรียนเป้ฟ้าพาสเทล',
    nameEn: 'Pastel Blue School Backpack',
    priceStars: 35,
    category: 'cover_item',
    subType: 'school_bag',
    colorHex: '#8EC5E8',
    emoji: '🎒',
    descriptionTh: 'กระเป๋านักเรียนใบใหม่คู่ใจไปโรงเรียนทุกเช้า',
    descriptionEn: 'Cute backpack for school mornings',
  },
  {
    id: 'wardrobe_bag_pink',
    nameTh: 'กระเป๋านักเรียนสะพายชมพูโบว์',
    nameEn: 'Pink Ribbon School Bag',
    priceStars: 45,
    category: 'cover_item',
    subType: 'school_bag',
    colorHex: '#F3A6B8',
    emoji: '👜',
    descriptionTh: 'กระเป๋าน่ารักใส่สมุดและอุปกรณ์การเรียน',
    descriptionEn: 'Sweet school satchel for notebooks',
  },
  {
    id: 'wardrobe_bag_bunny',
    nameTh: 'เป้กระต่ายน้อยสีครีม (อนิเมะ)',
    nameEn: 'Cream Bunny School Backpack',
    priceStars: 55,
    category: 'cover_item',
    subType: 'school_bag',
    colorHex: '#F9DEC9',
    emoji: '🐰',
    descriptionTh: 'กระเป๋าเป้หูกระต่ายสุดคิวท์ ใส่ไปเรียนได้ทุกวัน',
    descriptionEn: 'Adorable bunny-ear school backpack',
  },
  {
    id: 'wardrobe_bag_navy',
    nameTh: 'กระเป๋าสะพายญี่ปุ่น Randoseru',
    nameEn: 'Japanese Randoseru Bag',
    priceStars: 65,
    category: 'cover_item',
    subType: 'school_bag',
    colorHex: '#5C6F91',
    emoji: '💼',
    descriptionTh: 'กระเป๋านักเรียนญี่ปุ่นสุดเท่สไตล์อนิเมะ',
    descriptionEn: 'Classic anime Japanese Randoseru school bag',
  },
  {
    id: 'wardrobe_bag_mint_star',
    nameTh: 'กระเป๋านักเรียนมิ้นท์ลายดาว',
    nameEn: 'Mint Starlight School Tote',
    priceStars: 50,
    category: 'cover_item',
    subType: 'school_bag',
    colorHex: '#98D8D0',
    emoji: '🌟',
    descriptionTh: 'กระเป๋านักเรียนสีมิ้นท์สดใส',
    descriptionEn: 'Mint star school backpack',
  },

  // หมวก แว่นตา เครื่องสำอาง
  {
    id: 'wardrobe_hat_cap',
    nameTh: 'หมวกแก๊ปหมีน้อยกันแดด',
    nameEn: 'Cute Bear Sun Cap',
    priceStars: 30,
    category: 'cover_item',
    subType: 'hat',
    colorHex: '#F5C97B',
    emoji: '🧢',
    descriptionTh: 'หมวกกันแดดน่ารักๆ ใส่คู่ชุดอะไรก็เข้ากัน',
    descriptionEn: 'Adorable cap that matches every outfit',
  },
  {
    id: 'wardrobe_hat_beret',
    nameTh: 'หมวกเบเร่ต์ศิลปินอนิเมะ',
    nameEn: 'Artist Pastel Beret',
    priceStars: 45,
    category: 'cover_item',
    subType: 'hat',
    colorHex: '#D896B4',
    emoji: '👒',
    descriptionTh: 'หมวกเบเร่ต์เสริมลุคสดใสน่ารัก',
    descriptionEn: 'Stylish pastel beret hat',
  },
  {
    id: 'wardrobe_hat_bunny',
    nameTh: 'ที่คาดผมหูกระต่ายพาสเทล',
    nameEn: 'Pastel Bunny Headband',
    priceStars: 50,
    category: 'cover_item',
    subType: 'hat',
    colorHex: '#FADADD',
    emoji: '🎀',
    descriptionTh: 'ที่คาดผมน่ารักสไตล์อนิเมะ',
    descriptionEn: 'Anime pastel ribbon headband',
  },
  {
    id: 'wardrobe_glasses_round',
    nameTh: 'แว่นตากลมเด็กเรียนสุดคิวท์',
    nameEn: 'Cute Round Glasses',
    priceStars: 25,
    category: 'cover_item',
    subType: 'glasses',
    colorHex: '#5C4B43',
    emoji: '👓',
    descriptionTh: 'แว่นตาใสกรอบบาง เพิ่มความตั้งใจเรียน',
    descriptionEn: 'Smart round glasses for study mood',
  },
  {
    id: 'wardrobe_glasses_sun',
    nameTh: 'แว่นกันแดดหัวใจสีชมพู',
    nameEn: 'Pink Heart Sunglasses',
    priceStars: 45,
    category: 'cover_item',
    subType: 'glasses',
    colorHex: '#E87494',
    emoji: '🕶️',
    descriptionTh: 'แว่นกันแดดแฟชั่นสำหรับวันหยุด',
    descriptionEn: 'Sunny weekend heart sunglasses',
  },
  {
    id: 'wardrobe_cosmetic_blush',
    nameTh: 'ชุดแต่งหน้าแก้มใส & วิ้งอนิเมะ',
    nameEn: 'Anime Blush & Sparkle Kit',
    priceStars: 35,
    category: 'cover_item',
    subType: 'cosmetic',
    colorHex: '#F79BB4',
    emoji: '💄',
    descriptionTh: 'เพิ่มแก้มชมพูระเรื่อและประกายวิบวับในดวงตาอนิเมะ',
    descriptionEn: 'Adds cute rosy cheeks and anime eye sparkles',
  },

  // ไอเทมช่วงเทศกาล (Festival Outfits & Seasonal Items)
  {
    id: 'fest_outfit_loy_krathong',
    nameTh: 'ชุดไทยประยุกต์ลอยกระทง',
    nameEn: 'Thai Loy Krathong Festive Set',
    priceStars: 40,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'loy_krathong',
    colorHex: '#F6D6E3',
    secondaryColorHex: '#D49A45',
    outfitVariant: 'thai_festive',
    emoji: '🪷',
    descriptionTh: 'ชุดไทยสไบ/ราชปะแตนประยุกต์ ใส่ฟรีตลอดช่วงเทศกาลลอยกระทง!',
    descriptionEn: 'Traditional Thai festive outfit — free to wear during Loy Krathong!',
  },
  {
    id: 'fest_prop_krathong',
    nameTh: 'กระทงใบตองประทีปทอง',
    nameEn: 'Golden Lotus Krathong',
    priceStars: 25,
    category: 'cover_item',
    subType: 'festival_prop',
    festivalId: 'loy_krathong',
    colorHex: '#A7D7A9',
    secondaryColorHex: '#FFE27A',
    emoji: '🪷',
    descriptionTh: 'กระทงใบตองแสนสวยประดับเทียนทอง ถือคู่ตัวละครช่วงลอยกระทง',
    descriptionEn: 'Glowing lotus krathong held beside your character',
  },
  {
    id: 'fest_hat_krathong_flower',
    nameTh: 'ปิ่นดอกไม้ & มงกุฎลอยกระทง',
    nameEn: 'Loy Krathong Floral Crown',
    priceStars: 30,
    category: 'cover_item',
    subType: 'hat',
    festivalId: 'loy_krathong',
    colorHex: '#F3A6B8',
    emoji: '🌺',
    descriptionTh: 'ที่ประดับผมดอกไม้เทศกาลลอยกระทง ใส่คู่ชุดนักเรียนหรือชุดไทยได้',
    descriptionEn: 'Floral headpiece for Loy Krathong — pairs with uniform or festive wear',
  },
  {
    id: 'fest_outfit_christmas',
    nameTh: 'ชุดซานต้าพาสเทลคริสต์มาส',
    nameEn: 'Pastel Santa Festive Set',
    priceStars: 45,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'christmas',
    colorHex: '#E56B7A',
    secondaryColorHex: '#FFFDF9',
    outfitVariant: 'santa',
    emoji: '🎄',
    descriptionTh: 'ชุดซานต้าแสนอบอุ่น ใส่ฟรีตลอดช่วงเทศกาลคริสต์มาส!',
    descriptionEn: 'Cozy Santa festive outfit — free during Christmas!',
  },
  {
    id: 'fest_hat_santa',
    nameTh: 'หมวกซานต้าพาสเทลปอมปอม',
    nameEn: 'Pastel Santa Hat',
    priceStars: 25,
    category: 'cover_item',
    subType: 'hat',
    festivalId: 'christmas',
    colorHex: '#E56B7A',
    emoji: '🎅',
    descriptionTh: 'หมวกซานต้านุ่มฟู ใส่ได้ทุกชุดในช่วงเทศกาลคริสต์มาส',
    descriptionEn: 'Fluffy Santa hat for the Christmas season',
  },
  {
    id: 'fest_prop_christmas_gift',
    nameTh: 'กล่องของขวัญคริสต์มาส',
    nameEn: 'Christmas Gift Box Prop',
    priceStars: 25,
    category: 'cover_item',
    subType: 'festival_prop',
    festivalId: 'christmas',
    colorHex: '#E56B7A',
    secondaryColorHex: '#7CC6B8',
    emoji: '🎁',
    descriptionTh: 'กล่องของขวัญผูกโบว์สุดน่ารักวางข้างตัวละคร',
    descriptionEn: 'Wrapped holiday gift prop next to your avatar',
  },
  {
    id: 'fest_outfit_new_year',
    nameTh: 'ชุดปาร์ตี้ปีใหม่สายรุ้ง',
    nameEn: 'Rainbow New Year Party Set',
    priceStars: 45,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'new_year',
    colorHex: '#FFF1A8',
    secondaryColorHex: '#9C89D9',
    outfitVariant: 'party',
    emoji: '🎉',
    descriptionTh: 'ชุดฉลองขึ้นปีใหม่สีสันสดใส ใส่ฟรีตลอดช่วงปีใหม่!',
    descriptionEn: 'Sparkling New Year outfit — free during New Year!',
  },
  {
    id: 'fest_hat_new_year_crown',
    nameTh: 'มงกุฎปาร์ตี้ Happy New Year',
    nameEn: 'New Year Celebration Crown',
    priceStars: 25,
    category: 'cover_item',
    subType: 'hat',
    festivalId: 'new_year',
    colorHex: '#FFD166',
    emoji: '🥳',
    descriptionTh: 'มงกุฎดาววิบวับฉลองต้อนรับปีใหม่',
    descriptionEn: 'Sparkling star crown for New Year celebrations',
  },
  {
    id: 'fest_outfit_childrens_day',
    nameTh: 'ชุดนักสำรวจวันเด็กสุดคิวท์',
    nameEn: "Children's Day Explorer Set",
    priceStars: 40,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'childrens_day',
    colorHex: '#A7E3DC',
    secondaryColorHex: '#F39C6B',
    outfitVariant: 'overalls',
    emoji: '🎈',
    descriptionTh: 'ชุดกิจกรรมวันเด็กแห่งชาติ ใส่ฟรีตลอดสัปดาห์วันเด็ก!',
    descriptionEn: "Adventure outfit — free during Children's Day week!",
  },
  {
    id: 'fest_prop_balloon',
    nameTh: 'ลูกโป่งสีพาสเทลวันเด็ก',
    nameEn: 'Pastel Party Balloons',
    priceStars: 20,
    category: 'cover_item',
    subType: 'festival_prop',
    festivalId: 'childrens_day',
    colorHex: '#F79BB4',
    secondaryColorHex: '#8EC5E8',
    emoji: '🎈',
    descriptionTh: 'ช่อลูกโป่งพาสเทลลอยน่ารักข้างตัวละคร',
    descriptionEn: 'Floating pastel balloons beside your character',
  },
  {
    id: 'fest_outfit_cny',
    nameTh: 'ชุดกี่เพ้า / เสื้อจีนมงคลแดงทอง',
    nameEn: 'Lucky Red & Gold CNY Set',
    priceStars: 45,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'chinese_new_year',
    colorHex: '#D94E5C',
    secondaryColorHex: '#F5C97B',
    outfitVariant: 'cny',
    emoji: '🧧',
    descriptionTh: 'ชุดมงคลสีแดงทอง ใส่ฟรีตลอดช่วงเทศกาลตรุษจีน!',
    descriptionEn: 'Festive red & gold Chinese New Year outfit',
  },
  {
    id: 'fest_hat_cny',
    nameTh: 'โคมมงคล & ที่ประดับผมตรุษจีน',
    nameEn: 'CNY Lucky Lantern Headpiece',
    priceStars: 25,
    category: 'cover_item',
    subType: 'hat',
    festivalId: 'chinese_new_year',
    colorHex: '#D94E5C',
    emoji: '🏮',
    descriptionTh: 'เครื่องประดับศีรษะเสริมเฮงวันตรุษจีน',
    descriptionEn: 'Lucky Chinese New Year headpiece',
  },
  {
    id: 'fest_outfit_valentine',
    nameTh: 'ชุดสเวตเตอร์หัวใจวาเลนไทน์',
    nameEn: 'Sweet Heart Valentine Knit',
    priceStars: 40,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'valentine',
    colorHex: '#FADADD',
    secondaryColorHex: '#E86F87',
    outfitVariant: 'hoodie',
    emoji: '💝',
    descriptionTh: 'ชุดชมพูหัวใจแสนอบอุ่น ใส่ฟรีตลอดสัปดาห์วาเลนไทน์!',
    descriptionEn: 'Warm heart-knit outfit — free during Valentine week!',
  },
  {
    id: 'fest_outfit_songkran',
    nameTh: 'เสื้อลายดอกสงกรานต์สดใส',
    nameEn: 'Songkran Tropical Floral Set',
    priceStars: 40,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'songkran',
    colorHex: '#7CC6E8',
    secondaryColorHex: '#F59E7A',
    outfitVariant: 'floral',
    emoji: '💦',
    descriptionTh: 'เสื้อลายดอกสีสันสดใส ใส่ฟรีตลอดเทศกาลสงกรานต์!',
    descriptionEn: 'Bright floral shirt — free during Songkran!',
  },
  {
    id: 'fest_glasses_songkran',
    nameTh: 'แว่นกันน้ำสงกรานต์สีฟ้าใส',
    nameEn: 'Songkran Water Goggles',
    priceStars: 25,
    category: 'cover_item',
    subType: 'glasses',
    festivalId: 'songkran',
    colorHex: '#4FA8D6',
    emoji: '🥽',
    descriptionTh: 'แว่นกันน้ำสุดเท่ต้อนรับเทศกาลสงกรานต์',
    descriptionEn: 'Cool water goggles for Songkran festival',
  },
  {
    id: 'fest_prop_water_bowl',
    nameTh: 'ขันน้ำดอกมะลิสงกรานต์',
    nameEn: 'Songkran Silver Water Bowl',
    priceStars: 25,
    category: 'cover_item',
    subType: 'festival_prop',
    festivalId: 'songkran',
    colorHex: '#DCEEF8',
    secondaryColorHex: '#7CC6B8',
    emoji: '💧',
    descriptionTh: 'ขันน้ำเย็นชื่นใจพร้อมดอกมะลิสวัสดีปีใหม่ไทย',
    descriptionEn: 'Traditional Songkran silver bowl with jasmine blossoms',
  },
  {
    id: 'fest_outfit_mothers_day',
    nameTh: 'ชุดผ้าไทยสีฟ้าวันแม่',
    nameEn: "Sky Blue Mother's Day Set",
    priceStars: 40,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'mothers_day',
    colorHex: '#9ED2F6',
    secondaryColorHex: '#FFFFFF',
    outfitVariant: 'thai_festive',
    emoji: '💙',
    descriptionTh: 'ชุดสุภาพสีฟ้าวันแม่ ใส่ฟรีตลอดสัปดาห์วันแม่แห่งชาติ!',
    descriptionEn: "Graceful sky-blue outfit — free during Mother's Day week!",
  },
  {
    id: 'fest_outfit_halloween',
    nameTh: 'ชุดแฟนซีฮาโลวีนพาสเทล',
    nameEn: 'Cute Pastel Halloween Set',
    priceStars: 45,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'halloween',
    colorHex: '#F59E56',
    secondaryColorHex: '#6D597A',
    outfitVariant: 'halloween',
    emoji: '🎃',
    descriptionTh: 'ชุดแฟนซีฟักทองสุดคิวท์ ใส่ฟรีตลอดช่วงฮาโลวีน!',
    descriptionEn: 'Cute pumpkin costume — free during Halloween!',
  },
  {
    id: 'fest_hat_witch',
    nameTh: 'หมวกแม่มดจิ๋วฮาโลวีน',
    nameEn: 'Mini Witch Halloween Hat',
    priceStars: 30,
    category: 'cover_item',
    subType: 'hat',
    festivalId: 'halloween',
    colorHex: '#6D597A',
    emoji: '🧙‍♀️',
    descriptionTh: 'หมวกแม่มดน่ารักๆ ไม่น่ากลัว ใส่คู่กับทุกชุด',
    descriptionEn: 'Adorable mini witch hat for Halloween',
  },
  {
    id: 'fest_outfit_fathers_day',
    nameTh: 'เสื้อเหลืองวันพ่อแสนอบอุ่น',
    nameEn: "Warm Yellow Father's Day Polo",
    priceStars: 40,
    category: 'cover_item',
    subType: 'festival_outfit',
    festivalId: 'fathers_day',
    colorHex: '#FFE47A',
    secondaryColorHex: '#5C4B43',
    outfitVariant: 'preppy',
    emoji: '💛',
    descriptionTh: 'เสื้อเหลืองสุภาพวันพ่อ ใส่ฟรีตลอดสัปดาห์วันพ่อแห่งชาติ!',
    descriptionEn: "Warm yellow polo — free during Father's Day week!",
  },

  // สิ่งของตกแต่งสถานที่ 7 สถานที่ x 7 ไอเทม
  { id: 's1_i1', nameTh: 'โคมไฟพระจันทร์', nameEn: 'Moon Lamp', priceStars: 15, category: 'cover_item', subType: 'scene_item', sceneStage: 1, emoji: '🌙', descriptionTh: 'ของตกแต่งฉากที่ 1 (1/7)', descriptionEn: 'Stage 1 item (1/7)' },
  { id: 's1_i2', nameTh: 'ตุ๊กตาหมีกอดอุ่น', nameEn: 'Cuddle Bear', priceStars: 15, category: 'cover_item', subType: 'scene_item', sceneStage: 1, emoji: '🧸', descriptionTh: 'ของตกแต่งฉากที่ 1 (2/7)', descriptionEn: 'Stage 1 item (2/7)' },
  { id: 's1_i3', nameTh: 'ต้นกระบองเพชรจิ๋ว', nameEn: 'Mini Cactus', priceStars: 15, category: 'cover_item', subType: 'scene_item', sceneStage: 1, emoji: '🌵', descriptionTh: 'ของตกแต่งฉากที่ 1 (3/7)', descriptionEn: 'Stage 1 item (3/7)' },
  { id: 's1_i4', nameTh: 'นาฬิกาปลุกพาสเทล', nameEn: 'Pastel Alarm', priceStars: 20, category: 'cover_item', subType: 'scene_item', sceneStage: 1, emoji: '⏰', descriptionTh: 'ของตกแต่งฉากที่ 1 (4/7)', descriptionEn: 'Stage 1 item (4/7)' },
  { id: 's1_i5', nameTh: 'หมอนเมฆนุ่มนิ่ม', nameEn: 'Cloud Pillow', priceStars: 20, category: 'cover_item', subType: 'scene_item', sceneStage: 1, emoji: '☁️', descriptionTh: 'ของตกแต่งฉากที่ 1 (5/7)', descriptionEn: 'Stage 1 item (5/7)' },
  { id: 's1_i6', nameTh: 'สมุดไดอารี่สีชมพู', nameEn: 'Pink Diary', priceStars: 20, category: 'cover_item', subType: 'scene_item', sceneStage: 1, emoji: '📔', descriptionTh: 'ของตกแต่งฉากที่ 1 (6/7)', descriptionEn: 'Stage 1 item (6/7)' },
  { id: 's1_i7', nameTh: 'ธงราวสายรุ้ง', nameEn: 'Rainbow Bunting', priceStars: 25, category: 'cover_item', subType: 'scene_item', sceneStage: 1, emoji: '🎏', descriptionTh: 'ของตกแต่งฉากที่ 1 (7/7)', descriptionEn: 'Stage 1 item (7/7)' },

  { id: 's2_i1', nameTh: 'ดอกทิวลิปสีชมพู', nameEn: 'Pink Tulip', priceStars: 25, category: 'cover_item', subType: 'scene_item', sceneStage: 2, emoji: '🌷', descriptionTh: 'ของตกแต่งฉากที่ 2 (1/7)', descriptionEn: 'Stage 2 item (1/7)' },
  { id: 's2_i2', nameTh: 'บัวรดน้ำทองเหลือง', nameEn: 'Watering Can', priceStars: 25, category: 'cover_item', subType: 'scene_item', sceneStage: 2, emoji: '🪴', descriptionTh: 'ของตกแต่งฉากที่ 2 (2/7)', descriptionEn: 'Stage 2 item (2/7)' },
  { id: 's2_i3', nameTh: 'ผีเสื้อสีฟ้า', nameEn: 'Blue Butterfly', priceStars: 30, category: 'cover_item', subType: 'scene_item', sceneStage: 2, emoji: '🦋', descriptionTh: 'ของตกแต่งฉากที่ 2 (3/7)', descriptionEn: 'Stage 2 item (3/7)' },
  { id: 's2_i4', nameTh: 'ม้านั่งไม้สีขาว', nameEn: 'Garden Bench', priceStars: 30, category: 'cover_item', subType: 'scene_item', sceneStage: 2, emoji: '🪑', descriptionTh: 'ของตกแต่งฉากที่ 2 (4/7)', descriptionEn: 'Stage 2 item (4/7)' },
  { id: 's2_i5', nameTh: 'ตะกร้าปิกนิก', nameEn: 'Picnic Basket', priceStars: 35, category: 'cover_item', subType: 'scene_item', sceneStage: 2, emoji: '🧺', descriptionTh: 'ของตกแต่งฉากที่ 2 (5/7)', descriptionEn: 'Stage 2 item (5/7)' },
  { id: 's2_i6', nameTh: 'ลูกเจี๊ยบในสวน', nameEn: 'Garden Chick', priceStars: 35, category: 'cover_item', subType: 'scene_item', sceneStage: 2, emoji: '🐤', descriptionTh: 'ของตกแต่งฉากที่ 2 (6/7)', descriptionEn: 'Stage 2 item (6/7)' },
  { id: 's2_i7', nameTh: 'ซุ้มดอกไม้สายรุ้ง', nameEn: 'Flower Arch', priceStars: 40, category: 'cover_item', subType: 'scene_item', sceneStage: 2, emoji: '🌸', descriptionTh: 'ของตกแต่งฉากที่ 2 (7/7)', descriptionEn: 'Stage 2 item (7/7)' },

  { id: 's3_i1', nameTh: 'ชั้นหนังสือไม้โอ๊ค', nameEn: 'Oak Bookshelf', priceStars: 40, category: 'cover_item', subType: 'scene_item', sceneStage: 3, emoji: '📚', descriptionTh: 'ของตกแต่งฉากที่ 3 (1/7)', descriptionEn: 'Stage 3 item (1/7)' },
  { id: 's3_i2', nameTh: 'ลูกโลกจำลอง', nameEn: 'World Globe', priceStars: 40, category: 'cover_item', subType: 'scene_item', sceneStage: 3, emoji: '🌍', descriptionTh: 'ของตกแต่งฉากที่ 3 (2/7)', descriptionEn: 'Stage 3 item (2/7)' },
  { id: 's3_i3', nameTh: 'โคมไฟตั้งโต๊ะอ่านหนังสือ', nameEn: 'Study Desk Lamp', priceStars: 45, category: 'cover_item', subType: 'scene_item', sceneStage: 3, emoji: '💡', descriptionTh: 'ของตกแต่งฉากที่ 3 (3/7)', descriptionEn: 'Stage 3 item (3/7)' },
  { id: 's3_i4', nameTh: 'นกฮูกน้อยผู้รอบรู้', nameEn: 'Wise Little Owl', priceStars: 45, category: 'cover_item', subType: 'scene_item', sceneStage: 3, emoji: '🦉', descriptionTh: 'ของตกแต่งฉากที่ 3 (4/7)', descriptionEn: 'Stage 3 item (4/7)' },
  { id: 's3_i5', nameTh: 'ชุดสีน้ำและพู่กัน', nameEn: 'Watercolor Palette', priceStars: 50, category: 'cover_item', subType: 'scene_item', sceneStage: 3, emoji: '🎨', descriptionTh: 'ของตกแต่งฉากที่ 3 (5/7)', descriptionEn: 'Stage 3 item (5/7)' },
  { id: 's3_i6', nameTh: 'แก้วโกโก้อุ่นๆ', nameEn: 'Warm Cocoa Mug', priceStars: 50, category: 'cover_item', subType: 'scene_item', sceneStage: 3, emoji: '☕', descriptionTh: 'ของตกแต่งฉากที่ 3 (6/7)', descriptionEn: 'Stage 3 item (6/7)' },
  { id: 's3_i7', nameTh: 'กล้องส่องทางไกลความรู้', nameEn: 'Discovery Telescope', priceStars: 60, category: 'cover_item', subType: 'scene_item', sceneStage: 3, emoji: '🔭', descriptionTh: 'ของตกแต่งฉากที่ 3 (7/7)', descriptionEn: 'Stage 3 item (7/7)' },

  { id: 's4_i1', nameTh: 'คัพเค้กสตรอว์เบอร์รี', nameEn: 'Strawberry Cupcake', priceStars: 60, category: 'cover_item', subType: 'scene_item', sceneStage: 4, emoji: '🧁', descriptionTh: 'ของตกแต่งฉากที่ 4 (1/7)', descriptionEn: 'Stage 4 item (1/7)' },
  { id: 's4_i2', nameTh: 'เค้กปอนด์วันเกิด', nameEn: 'Celebration Cake', priceStars: 60, category: 'cover_item', subType: 'scene_item', sceneStage: 4, emoji: '🎂', descriptionTh: 'ของตกแต่งฉากที่ 4 (2/7)', descriptionEn: 'Stage 4 item (2/7)' },
  { id: 's4_i3', nameTh: 'ครัวซองต์อบใหม่', nameEn: 'Fresh Croissant', priceStars: 65, category: 'cover_item', subType: 'scene_item', sceneStage: 4, emoji: '🥐', descriptionTh: 'ของตกแต่งฉากที่ 4 (3/7)', descriptionEn: 'Stage 4 item (3/7)' },
  { id: 's4_i4', nameTh: 'โดนัทเคลือบชมพู', nameEn: 'Pink Glaze Donut', priceStars: 65, category: 'cover_item', subType: 'scene_item', sceneStage: 4, emoji: '🍩', descriptionTh: 'ของตกแต่งฉากที่ 4 (4/7)', descriptionEn: 'Stage 4 item (4/7)' },
  { id: 's4_i5', nameTh: 'เครื่องชงกาแฟพาสเทล', nameEn: 'Pastel Espresso Bar', priceStars: 70, category: 'cover_item', subType: 'scene_item', sceneStage: 4, emoji: '🫖', descriptionTh: 'ของตกแต่งฉากที่ 4 (5/7)', descriptionEn: 'Stage 4 item (5/7)' },
  { id: 's4_i6', nameTh: 'แมวกวักร้านขนม', nameEn: 'Bakery Lucky Cat', priceStars: 75, category: 'cover_item', subType: 'scene_item', sceneStage: 4, emoji: '🐱', descriptionTh: 'ของตกแต่งฉากที่ 4 (6/7)', descriptionEn: 'Stage 4 item (6/7)' },
  { id: 's4_i7', nameTh: 'ป้ายไฟ Neon Barnhem Café', nameEn: 'Barnhem Café Sign', priceStars: 80, category: 'cover_item', subType: 'scene_item', sceneStage: 4, emoji: '🪧', descriptionTh: 'ของตกแต่งฉากที่ 4 (7/7)', descriptionEn: 'Stage 4 item (7/7)' },

  { id: 's5_i1', nameTh: 'ร่มชายหาดลายทาง', nameEn: 'Beach Umbrella', priceStars: 80, category: 'cover_item', subType: 'scene_item', sceneStage: 5, emoji: '⛱️', descriptionTh: 'ของตกแต่งฉากที่ 5 (1/7)', descriptionEn: 'Stage 5 item (1/7)' },
  { id: 's5_i2', nameTh: 'ปราสาททราย', nameEn: 'Sand Castle', priceStars: 85, category: 'cover_item', subType: 'scene_item', sceneStage: 5, emoji: '🏝️', descriptionTh: 'ของตกแต่งฉากที่ 5 (2/7)', descriptionEn: 'Stage 5 item (2/7)' },
  { id: 's5_i3', nameTh: 'ห่วงยางฟลามิงโก้', nameEn: 'Flamingo Float', priceStars: 90, category: 'cover_item', subType: 'scene_item', sceneStage: 5, emoji: '🦩', descriptionTh: 'ของตกแต่งฉากที่ 5 (3/7)', descriptionEn: 'Stage 5 item (3/7)' },
  { id: 's5_i4', nameTh: 'เปลือกหอยไข่มุก', nameEn: 'Pearl Seashell', priceStars: 95, category: 'cover_item', subType: 'scene_item', sceneStage: 5, emoji: '🐚', descriptionTh: 'ของตกแต่งฉากที่ 5 (4/7)', descriptionEn: 'Stage 5 item (4/7)' },
  { id: 's5_i5', nameTh: 'เซิร์ฟบอร์ดสีฟ้า', nameEn: 'Pastel Surfboard', priceStars: 100, category: 'cover_item', subType: 'scene_item', sceneStage: 5, emoji: '🏄', descriptionTh: 'ของตกแต่งฉากที่ 5 (5/7)', descriptionEn: 'Stage 5 item (5/7)' },
  { id: 's5_i6', nameTh: 'ลูกโลมาเพื่อนรัก', nameEn: 'Friendly Dolphin', priceStars: 110, category: 'cover_item', subType: 'scene_item', sceneStage: 5, emoji: '🐬', descriptionTh: 'ของตกแต่งฉากที่ 5 (6/7)', descriptionEn: 'Stage 5 item (6/7)' },
  { id: 's5_i7', nameTh: 'สายรุ้งริมทะเล', nameEn: 'Seaside Rainbow', priceStars: 120, category: 'cover_item', subType: 'scene_item', sceneStage: 5, emoji: '🌈', descriptionTh: 'ของตกแต่งฉากที่ 5 (7/7)', descriptionEn: 'Stage 5 item (7/7)' },

  { id: 's6_i1', nameTh: 'เต็นท์กระโจมพาสเทล', nameEn: 'Pastel Teepee Tent', priceStars: 120, category: 'cover_item', subType: 'scene_item', sceneStage: 6, emoji: '⛺', descriptionTh: 'ของตกแต่งฉากที่ 6 (1/7)', descriptionEn: 'Stage 6 item (1/7)' },
  { id: 's6_i2', nameTh: 'กองไฟแคมป์อบอุ่น', nameEn: 'Cozy Campfire', priceStars: 130, category: 'cover_item', subType: 'scene_item', sceneStage: 6, emoji: '🔥', descriptionTh: 'ของตกแต่งฉากที่ 6 (2/7)', descriptionEn: 'Stage 6 item (2/7)' },
  { id: 's6_i3', nameTh: 'กีตาร์อะคูสติก', nameEn: 'Acoustic Guitar', priceStars: 140, category: 'cover_item', subType: 'scene_item', sceneStage: 6, emoji: '🎸', descriptionTh: 'ของตกแต่งฉากที่ 6 (3/7)', descriptionEn: 'Stage 6 item (3/7)' },
  { id: 's6_i4', nameTh: 'หิ่งห้อยเรืองแสง', nameEn: 'Glowing Fireflies', priceStars: 150, category: 'cover_item', subType: 'scene_item', sceneStage: 6, emoji: '✨', descriptionTh: 'ของตกแต่งฉากที่ 6 (4/7)', descriptionEn: 'Stage 6 item (4/7)' },
  { id: 's6_i5', nameTh: 'มาร์ชเมลโลปิ้ง', nameEn: 'Toasted Marshmallow', priceStars: 150, category: 'cover_item', subType: 'scene_item', sceneStage: 6, emoji: '🍡', descriptionTh: 'ของตกแต่งฉากที่ 6 (5/7)', descriptionEn: 'Stage 6 item (5/7)' },
  { id: 's6_i6', nameTh: 'กวางน้อยแห่งป่า', nameEn: 'Forest Fawn', priceStars: 160, category: 'cover_item', subType: 'scene_item', sceneStage: 6, emoji: '🦌', descriptionTh: 'ของตกแต่งฉากที่ 6 (6/7)', descriptionEn: 'Stage 6 item (6/7)' },
  { id: 's6_i7', nameTh: 'ดาวตกอธิษฐาน', nameEn: 'Wishing Shooting Star', priceStars: 180, category: 'cover_item', subType: 'scene_item', sceneStage: 6, emoji: '🌠', descriptionTh: 'ของตกแต่งฉากที่ 6 (7/7)', descriptionEn: 'Stage 6 item (7/7)' },

  { id: 's7_i1', nameTh: 'มงกุฎแห่งความดี', nameEn: 'Crown of Kindness', priceStars: 200, category: 'cover_item', subType: 'scene_item', sceneStage: 7, emoji: '👑', descriptionTh: 'ของตกแต่งฉากที่ 7 (1/7)', descriptionEn: 'Stage 7 item (1/7)' },
  { id: 's7_i2', nameTh: 'ยูนิคอร์นสายรุ้ง', nameEn: 'Rainbow Unicorn', priceStars: 220, category: 'cover_item', subType: 'scene_item', sceneStage: 7, emoji: '🦄', descriptionTh: 'ของตกแต่งฉากที่ 7 (2/7)', descriptionEn: 'Stage 7 item (2/7)' },
  { id: 's7_i3', nameTh: 'น้ำพุคริสตัล', nameEn: 'Crystal Fountain', priceStars: 240, category: 'cover_item', subType: 'scene_item', sceneStage: 7, emoji: '⛲', descriptionTh: 'ของตกแต่งฉากที่ 7 (3/7)', descriptionEn: 'Stage 7 item (3/7)' },
  { id: 's7_i4', nameTh: 'บอลลูนสวรรค์', nameEn: 'Sky Hot Air Balloon', priceStars: 250, category: 'cover_item', subType: 'scene_item', sceneStage: 7, emoji: '🎈', descriptionTh: 'ของตกแต่งฉากที่ 7 (4/7)', descriptionEn: 'Stage 7 item (4/7)' },
  { id: 's7_i5', nameTh: 'คทาดาววิเศษ', nameEn: 'Magic Star Wand', priceStars: 260, category: 'cover_item', subType: 'scene_item', sceneStage: 7, emoji: '🪄', descriptionTh: 'ของตกแต่งฉากที่ 7 (5/7)', descriptionEn: 'Stage 7 item (5/7)' },
  { id: 's7_i6', nameTh: 'ถ้วยรางวัลBarnhem', nameEn: 'Barnhem Champion Trophy', priceStars: 280, category: 'cover_item', subType: 'scene_item', sceneStage: 7, emoji: '🏆', descriptionTh: 'ของตกแต่งฉากที่ 7 (6/7)', descriptionEn: 'Stage 7 item (6/7)' },
  { id: 's7_i7', nameTh: 'เพชรแห่งหัวใจบาร์นเฮม', nameEn: 'Heart of Barnhem Gem', priceStars: 300, category: 'cover_item', subType: 'scene_item', sceneStage: 7, emoji: '💎', descriptionTh: 'ของตกแต่งฉากที่ 7 (7/7)', descriptionEn: 'Stage 7 item (7/7)' },
];

function pruneTrashDutyByDate(
  dateKey: string,
  prevDaily?: Partial<DailyProgress> | null
): Record<string, TrashDutyDayEntry> {
  const result: Record<string, TrashDutyDayEntry> = {};
  const source = prevDaily?.trashDutyByDate ?? {};
  const cutoffDate = new Date(`${dateKey}T00:00:00`);
  if (!Number.isNaN(cutoffDate.getTime())) {
    cutoffDate.setDate(cutoffDate.getDate() - 21);
  }
  const cutoffMs = Number.isNaN(cutoffDate.getTime()) ? 0 : cutoffDate.getTime();

  for (const [k, entry] of Object.entries(source)) {
    if (!entry || !entry.done) continue;
    const t = new Date(`${k}T00:00:00`).getTime();
    if (!cutoffMs || Number.isNaN(t) || t >= cutoffMs) {
      result[k] = {
        done: true,
        doneAt: entry.doneAt ?? null,
        confirmedBy: entry.confirmedBy ?? null,
      };
    }
  }

  if (prevDaily?.dateKey && prevDaily.trashDutyDone && !result[prevDaily.dateKey]) {
    const t = new Date(`${prevDaily.dateKey}T00:00:00`).getTime();
    if (!cutoffMs || Number.isNaN(t) || t >= cutoffMs) {
      result[prevDaily.dateKey] = {
        done: true,
        doneAt: prevDaily.trashDutyDoneAt ?? null,
        confirmedBy: prevDaily.trashDutyConfirmedBy ?? null,
      };
    }
  }

  return result;
}

export function createEmptyDaily(
  dateKey: string,
  prevDaily?: Partial<DailyProgress> | null
): DailyProgress {
  const carriedTrash = pruneTrashDutyByDate(dateKey, prevDaily);
  const todayEntry = carriedTrash[dateKey];
  return {
    dateKey,
    morningPhonePickupChecked: false,
    breakfastChecked: false,
    vanOrMorningChecked: false,
    morningDressedConfirmed: false,
    returnedHomeChecked: false,
    speedyNinjaStartMs: null,
    extraStudyChecked: false,
    choresChecked: false,
    bossStageUnlocked: false,
    eveningChecklist: [false, false, false, false] as [boolean, boolean, boolean, boolean],
    eveningPhoneUnlocked: false,
    homeworkRegisteredSubject: null,
    phoneReturnedChecked: false,
    kitchenEveningDone: false,
    kitchenSatDone: false,
    kitchenSunDone: false,
    houseChoreDone: false,
    trashDutyDone: Boolean(todayEntry?.done),
    trashDutyDoneAt: todayEntry?.doneAt ?? null,
    trashDutyConfirmedBy: todayEntry?.confirmedBy ?? null,
    trashDutyByDate: carriedTrash,
    computerHomeworkChecked: false,
    computerHomeworkAt: null,
  };
}

export const INITIAL_KID_BIRTHDAYS: Record<
  string,
  { birthDay: number; birthMonth: number; birthYear?: number }
> = {
  s1: { birthDay: 12, birthMonth: 10, birthYear: 2006 }, // เสือ: 12 ตุลาคม 2549
  s2: { birthDay: 31, birthMonth: 3, birthYear: 2008 }, // โบว์: 31 มีนาคม 2551
  s3: { birthDay: 31, birthMonth: 7, birthYear: 2008 }, // กวาง: 31 กรกฎาคม 2551
  s4: { birthDay: 25, birthMonth: 8, birthYear: 2009 }, // แบงค์: 25 สิงหาคม 2552
  s5: { birthDay: 20, birthMonth: 5, birthYear: 2011 }, // ใบเตย: 20 พฤษภาคม 2554
  s6: { birthDay: 24, birthMonth: 11, birthYear: 2011 }, // ยิ้ม: 24 พฤศจิกายน 2554
  s7: { birthDay: 25, birthMonth: 6, birthYear: 2012 }, // ฟ้า: 25 มิถุนายน 2555
  s8: { birthDay: 27, birthMonth: 3, birthYear: 2013 }, // แตงโม: 27 มีนาคม 2556
  s9: { birthDay: 28, birthMonth: 5, birthYear: 2013 }, // แน็ก: 28 พฤษภาคม 2556
  s10: { birthDay: 3, birthMonth: 11, birthYear: 2013 }, // ฟา: 3 พฤศจิกายน 2556
  j1: { birthDay: 14, birthMonth: 4, birthYear: 2014 }, // เก้า: 14 เมษายน 2557
  j2: { birthDay: 13, birthMonth: 7, birthYear: 2014 }, // บาส: 13 กรกฎาคม 2557
  j3: { birthDay: 23, birthMonth: 12, birthYear: 2015 }, // ลีโอ: 23 ธันวาคม 2558
  j4: { birthDay: 8, birthMonth: 8, birthYear: 2020 }, // เพชร: 8 สิงหาคม 2563
  j5: { birthDay: 12, birthMonth: 12 }, // หยก: 12 ธันวาคม (ไม่มีข้อมูลปีเกิด)
};

function makeMember(
  partial: Pick<Member, 'id' | 'role' | 'nickname' | 'fullName' | 'gender' | 'pin' | 'emoji'> & {
    group?: 1 | 2 | 3;
    stars?: number;
    birthDay?: number;
    birthMonth?: number;
    birthYear?: number;
  }
): Member {
  const todayKey = new Date().toISOString().slice(0, 10);
  const presetBirthday = INITIAL_KID_BIRTHDAYS[partial.id];
  const birthDay = partial.birthDay ?? presetBirthday?.birthDay;
  const birthMonth = partial.birthMonth ?? presetBirthday?.birthMonth;
  const birthYear = partial.birthYear ?? presetBirthday?.birthYear;
  return {
    id: partial.id,
    role: partial.role,
    group: partial.group,
    nickname: partial.nickname,
    fullName: partial.fullName,
    gender: partial.gender,
    pin: partial.pin,
    emoji: partial.emoji,
    stars: partial.stars ?? 0,
    personalDriveUrl: `https://drive.google.com/drive/folders/1YtRAuT8Be-i48-aI-42QaIonW8wA94L0?usp=drive_link`,
    restrictedDocsUrl: `https://drive.google.com/drive/folders/1YtRAuT8Be-i48-aI-42QaIonW8wA94L0?usp=drive_link`,
    activeCoverStage: 1,
    unlockedCoverStages: [1],
    collectedSceneItems: [],
    ownedShopItemIds: [],
    avatar: {
      skinTone: 'warm',
      bodyType: 'regular',
      faceMood: 'happy',
      hairStyle: partial.gender === 'F' ? 'tied_ponytail' : 'neat_short',
      hairColor: '#2E231D',
      outfitMode: 'lounge',
      customOutfit: {
        style: 'hoodie',
        primaryColor: '#FADADD',
        secondaryColor: '#FFF5BA',
        pattern: 'stars',
        emblem: '🌸',
      },
    },
    mySpace: {
      favoriteColor: 'สีพาสเทลสดใส',
      favoriteFood: 'ข้าวผัดไข่ดาว',
      favoritePet: 'ลูกแมว',
      futureDream: 'เติบโตอย่างมีความสุขและช่วยเหลือผู้อื่น',
    },
    healthProfile: {
      bloodType: 'ไม่ระบุ',
      foodAllergies: 'ไม่มี',
      drugAllergies: 'ไม่มี',
      chronicConditions: 'ไม่มี',
      regularMeds: 'ไม่มี',
      emergencyNote: 'สุขภาพแข็งแรงปกติ',
    },
    streak: {
      currentMorningStreak: 0,
      bestMorningStreak: 0,
      lastOnTimeDateKey: null,
      streakMilestonesClaimed: 0,
    },
    customHouseChore: undefined,
    allowance:
      partial.role === 'kid'
        ? createInitialAllowanceState(new Date(), {
            dailyAllowanceThb: 70,
            schoolDaysPerWeek: 5,
          })
        : undefined,
    penalty: {
      lateFineThb: 0,
      phoneConfiscatedUntil1830Date: null,
      fridayFreeDayDeductedCount: 0,
      noEveningPhoneTomorrowDate: null,
      noEveningPhone1830To2245Date: null,
      noSevenElevenDate: null,
      cartoonPrivilegeActive: true,
      phonePrivilegeActive: true,
    },
    kitchenDuty: {
      evening1530: false,
      sat0930: false,
      sun0915: false,
    },
    daily: createEmptyDaily(todayKey),
    starHistory: [],
    ...(birthMonth ? { birthMonth } : {}),
    ...(birthDay ? { birthDay } : {}),
    ...(birthYear ? { birthYear } : {}),
  };
}

export const TARGET_NOV25_KID_PINS: Record<string, string> = {
  s2: '0909',
  s3: '3674',
  s4: '8042',
  s5: '2111',
  s6: '2424',
  s7: '2279',
  s8: '2703',
  s9: '2855',
  s10: '0311',
};

export const LEGACY_KID_PIN_MIGRATIONS: Record<string, { oldPin: string; newPin: string }> = {
  s1: { oldPin: '4829', newPin: '1012' },
  s2: { oldPin: '9153', newPin: '0909' },
  s5: { oldPin: '5296', newPin: '2111' },
  s6: { oldPin: '7418', newPin: '2424' },
  s7: { oldPin: '2965', newPin: '2279' },
  s8: { oldPin: '6137', newPin: '2703' },
  s9: { oldPin: '8509', newPin: '2855' },
  s10: { oldPin: '1784', newPin: '0311' },
};

export const INITIAL_MEMBERS: Member[] = [
  makeMember({ id: 'mgr_susan', role: 'manager', nickname: 'SuSan', fullName: 'SuSan (Foundation Manager)', gender: 'F', pin: '9015', emoji: '👩‍💼' }),
  makeMember({ id: 'mgr_wao', role: 'manager', nickname: 'พี่เหว่า', fullName: 'พี่เหว่า (ผู้จัดการมูลนิธิ)', gender: 'F', pin: '4382', emoji: '💐' }),
  makeMember({
    id: 'tablet_barnhem',
    role: 'creator_viewer',
    nickname: 'barnhem',
    fullName: 'barnhem (แท็บเล็ตตัวกลาง · รองผู้สร้าง ดูได้อย่างเดียว)',
    gender: 'U',
    pin: '4512',
    emoji: '📱',
  }),

  makeMember({ id: 'staff_ek', role: 'staff', nickname: 'พี่เอก', fullName: 'พี่เอก (ผู้ดูแล)', gender: 'M', pin: '9794', emoji: '🧑‍🏫' }),
  makeMember({ id: 'staff_ked', role: 'staff', nickname: 'พี่เกด', fullName: 'พี่เกด (ผู้ดูแล)', gender: 'F', pin: '2525', emoji: '👩‍🏫' }),
  makeMember({ id: 'staff_kook', role: 'staff', nickname: 'พี่กุ๊ก', fullName: 'พี่กุ๊ก (ผู้ดูแล)', gender: 'F', pin: '3693', emoji: '🌷' }),
  makeMember({ id: 'staff_kik', role: 'staff', nickname: 'พี่กิ๊ก', fullName: 'พี่กิ๊ก (ผู้ดูแล / Creator)', gender: 'F', pin: '1629', emoji: '👑' }),
  makeMember({ id: 'staff_bank', role: 'staff', nickname: 'พี่แบงค์', fullName: 'พี่แบงค์ (คนขับรถรับ-ส่ง)', gender: 'M', pin: '2222', emoji: '🚐' }),

  makeMember({ id: 'chef_meaw', role: 'chef', nickname: 'แม่ครัวเหมียว', fullName: 'เหมียว (แม่ครัวประจำห้องครัว)', gender: 'F', pin: '8239', emoji: '👩‍🍳' }),
  makeMember({ id: 'chef_porn', role: 'chef', nickname: 'แม่ครัวพร', fullName: 'พร (แม่ครัวประจำห้องครัว)', gender: 'F', pin: '4824', emoji: '🍳' }),

  makeMember({ id: 'tutor_1', role: 'tutor', nickname: 'ครูสอนพิเศษ 1', fullName: 'คุณครูสอนพิเศษ (ประจำ)', gender: 'F', pin: '5511', emoji: '👩‍🏫' }),
  makeMember({ id: 'tutor_2', role: 'tutor', nickname: 'ครูสอนพิเศษ 2', fullName: 'คุณครูสอนพิเศษ (ประจำ)', gender: 'M', pin: '5522', emoji: '🧑‍🏫' }),

  makeMember({ id: 'j1', role: 'kid', group: 1, nickname: 'เก้า', fullName: 'เกรียงศักดิ์ ชูราษฎร์', gender: 'M', pin: '9346', emoji: '🦁', stars: 0 }),
  makeMember({ id: 'j2', role: 'kid', group: 1, nickname: 'บาส', fullName: 'วุฒิชัย เศษศิลา', gender: 'M', pin: '4071', emoji: '🐯', stars: 0 }),
  makeMember({ id: 'j3', role: 'kid', group: 1, nickname: 'ลีโอ', fullName: 'ธีระวิทย์ สมัคกิจ', gender: 'M', pin: '6825', emoji: '🐻', stars: 0 }),
  makeMember({ id: 'j4', role: 'kid', group: 1, nickname: 'เพชร', fullName: 'สิริ สมคิด', gender: 'M', pin: '3590', emoji: '🐶', stars: 0 }),
  makeMember({ id: 'j5', role: 'kid', group: 1, nickname: 'หยก', fullName: 'ศศิอร สมคิด', gender: 'F', pin: '7124', emoji: '🐰', stars: 0 }),

  makeMember({ id: 's3', role: 'kid', group: 2, nickname: 'กวาง', fullName: 'พรณภา แก้วสุข', gender: 'F', pin: '3674', emoji: '🦌', stars: 0 }),
  makeMember({ id: 's4', role: 'kid', group: 2, nickname: 'แบงค์', fullName: 'นลภัทร แก้วสุข', gender: 'M', pin: '8042', emoji: '🐼', stars: 0 }),
  makeMember({ id: 's5', role: 'kid', group: 2, nickname: 'ใบเตย', fullName: 'ปัทมา ไชยวงค์ทอน', gender: 'F', pin: '2111', emoji: '🌿', stars: 0 }),
  makeMember({ id: 's6', role: 'kid', group: 2, nickname: 'ยิ้ม', fullName: 'น้ำฟ้า หงษ์ทอง', gender: 'F', pin: '2424', emoji: '🌻', stars: 0 }),
  makeMember({ id: 's7', role: 'kid', group: 2, nickname: 'ฟ้า', fullName: 'กนกพร แก้วสุข', gender: 'F', pin: '2279', emoji: '🦋', stars: 0 }),
  makeMember({ id: 's8', role: 'kid', group: 2, nickname: 'แตงโม', fullName: 'กานต์ธิดา สมัคกิจ', gender: 'F', pin: '2703', emoji: '🍉', stars: 0 }),
  makeMember({ id: 's9', role: 'kid', group: 2, nickname: 'แน็ก', fullName: 'กันตพงษ์ ชูชาติ', gender: 'M', pin: '2855', emoji: '🦊', stars: 0 }),
  makeMember({ id: 's10', role: 'kid', group: 2, nickname: 'ฟา', fullName: 'ยุพา หิรัญ', gender: 'F', pin: '0311', emoji: '🐱', stars: 0 }),

  makeMember({ id: 's1', role: 'kid', group: 3, nickname: 'เสือ', fullName: 'ฉลาม โพธิ์หล้า', gender: 'M', pin: '1012', emoji: '🦈', stars: 0 }),
  makeMember({ id: 's2', role: 'kid', group: 3, nickname: 'โบว์', fullName: 'ลภัสพร สีลาน', gender: 'F', pin: '0909', emoji: '🎀', stars: 0 }),
];

export const INITIAL_ANNOUNCEMENTS: Announcement[] = [];

export const URGENT_FREEDAY_POLL_ID = 'poll_urgent_freeday_sunday_rules_v1';

export function createUrgentFreedayPoll(): SecretPoll {
  return {
    id: URGENT_FREEDAY_POLL_ID,
    question: '🚨 โหวตด่วน: เลือกวันฟรีเดย์ (Free Day)',
    isUrgent: true,
    agreementRules:
      '📜 บทลงโทษ & ข้อตกลงยินยอมรับผล:\n' +
      '1. ยินยอมรับผลโหวตตามเสียงส่วนใหญ่\n' +
      '2. ถ้าไม่ออกมาทำการบ้าน → ให้ยึดฟรีเดย์วันเสาร์\n' +
      '3. ทุกคนต้องตั้งนาฬิกาปลุก ตื่นด้วยตนเองในวันอาทิตย์ ไม่เกิน 08:30 น.\n' +
      '4. ใครที่มีเวรเช้า จะต้องรักษาวินัย รีบอาบน้ำแล้วไปทำเวรห้องครัว ไม่เกินเวลา 09:15 น.',
    options: [
      { id: 'opt_urgent_freeday_fri', label: 'ช่องที่ 1: ฟรีเดย์วันศุกร์', votes: 0 },
      { id: 'opt_urgent_freeday_sat', label: 'ช่องที่ 2: ฟรีเดย์วันเสาร์', votes: 0 },
    ],
    votedKidIds: [],
    closed: true,
    authorName: 'พี่กิ๊ก (Creator)',
    createdAt: '2026-11-28T06:27:00.000Z',
  };
}

export const INITIAL_POLLS: SecretPoll[] = [];

export const INITIAL_TRIPS: OutingTrip[] = [];

export const INITIAL_LOST_FOUND: LostFoundItem[] = [];

export const INITIAL_SUPPLY_REQUESTS: SupplyRequest[] = [];

export const INITIAL_KINDNESS_CARDS: KindnessCard[] = [];

export const INITIAL_DEED_REDEMPTIONS: DeedRedemption[] = [];

export const INITIAL_APP_STATE: AppState = {
  members: INITIAL_MEMBERS,
  shopItems: INITIAL_SHOP_ITEMS,
  sickReports: [],
  snackBills: [],
  kitchenLogs: [],
  returnHomePhotos: [],
  announcements: INITIAL_ANNOUNCEMENTS,
  polls: INITIAL_POLLS,
  trips: INITIAL_TRIPS,
  privateMessages: [],
  lostFoundItems: INITIAL_LOST_FOUND,
  supplyRequests: INITIAL_SUPPLY_REQUESTS,
  kindnessCards: INITIAL_KINDNESS_CARDS,
  deedRedemptions: INITIAL_DEED_REDEMPTIONS,
  friendVisits: [],
  goldenPoolLogs: [],
  staffLeaves: [],
  weeklyActivityLogs: [],
  mysteryBoards: [],
  settings: {
    syncWebhookUrl: "https://script.google.com/macros/s/AKfycbyJlezdsfcbIEFa1YJeT24F35Kuwj78-21q2zPma9IdQTrlx-N6322vwIpNOXoIfTFrBw/exec", 
    returnHomeDriveUrl: RETURN_HOME_DRIVE_URL,
    creatorPins: ['9292', '1629'],
    allowedEmails: ['barnhem.tscf@gmail.com'],
    isPublicHolidayToday: false,
    simulatedTimeIso: null,
    tutorMaxStarsPerKidPerDay: 10,
    activeFestivalOverride: 'auto',
    dailyAllowanceThb: 70,
    schoolDaysPerWeek: 5,
    early15MinBonusStars: 1,
    starToCoinStars: 30,
    starToCoinThb: 5,
    lastWeeklyClearedAt: null,
    useOwnStorageOnly: false,
    enableCoinsAndPiggyBank: false,
    showHomeAnnouncementBox: true,
    enableSelfieCheckIn0008: false,
    showMysteryBoard: false,
    ...buildBarnhemDesignedCommandsPreset(INITIAL_MEMBERS),
  },
  lastSyncedAt: null,
};
