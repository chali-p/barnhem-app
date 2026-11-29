import { FestivalId } from '../types/barnhem';

export interface FestivalHomeTheme {
  id: FestivalId;
  pageBgGradient: string;
  headerBg: string;
  headerBorder: string;
  frameBg: string;
  frameBorder: string;
  softBg: string;
  softBorder: string;
  btnBg: string;
  btnBorder: string;
  accentText: string;
  bannerBg: string;
  bannerText: string;
  bannerAccent: string;
  greetingTh: string;
  greetingEn: string;
  sublineTh: string;
  sublineEn: string;
}

export const FESTIVAL_HOME_THEMES: Record<FestivalId, FestivalHomeTheme> = {
  loy_krathong: {
    id: 'loy_krathong',
    pageBgGradient:
      'radial-gradient(circle at 12% 8%, #FFF2BF 0%, transparent 44%), radial-gradient(circle at 88% 12%, #E7DCF7 0%, transparent 42%), #FAF6FF',
    headerBg: 'rgba(255, 252, 244, 0.88)',
    headerBorder: '#DCC8F0',
    frameBg: '#F3ECFA',
    frameBorder: '#C7AFE3',
    softBg: '#FFFBF0',
    softBorder: '#ECD390',
    btnBg: '#FCEBA8',
    btnBorder: '#DEC168',
    accentText: '#5E4008',
    bannerBg: '#2F254A',
    bannerText: '#FFFDF6',
    bannerAccent: '#F8D870',
    greetingTh: 'สุขสันต์เทศกาลลอยกระทง',
    greetingEn: 'Happy Loy Krathong Festival',
    sublineTh: 'คืนเพ็ญแสงประทีป · แต่งชุดไทย & ลอยกระทงด้วยกันนะคะ',
    sublineEn: 'Full moon lantern glow · Traditional Thai outfits unlocked',
  },
  christmas: {
    id: 'christmas',
    pageBgGradient:
      'radial-gradient(circle at 10% 8%, #FFE4E9 0%, transparent 44%), radial-gradient(circle at 90% 14%, #DBF2E6 0%, transparent 44%), #FCFDFB',
    headerBg: 'rgba(255, 253, 252, 0.88)',
    headerBorder: '#B7DFC8',
    frameBg: '#E6F4EC',
    frameBorder: '#94CCA9',
    softBg: '#FFF6F7',
    softBorder: '#EEB7C0',
    btnBg: '#FAD5DC',
    btnBorder: '#DF9CA9',
    accentText: '#7E1D33',
    bannerBg: '#1E4D3B',
    bannerText: '#FFFFFF',
    bannerAccent: '#FDE68A',
    greetingTh: 'Merry Christmas! คริสต์มาสอบอุ่น',
    greetingEn: 'Merry Christmas at Barnhem',
    sublineTh: 'เทศกาลแห่งความสุขและการแบ่งปัน · ใส่ชุดซานต้าพาสเทลรับความสดใส',
    sublineEn: 'Season of warmth & sharing · Pastel Santa outfits unlocked',
  },
  new_year: {
    id: 'new_year',
    pageBgGradient:
      'radial-gradient(circle at 14% 10%, #FFF2B8 0%, transparent 44%), radial-gradient(circle at 88% 12%, #DCECFB 0%, transparent 44%), #FCFBFF',
    headerBg: 'rgba(252, 252, 255, 0.88)',
    headerBorder: '#C7D3F0',
    frameBg: '#EEF3FC',
    frameBorder: '#A6BCE6',
    softBg: '#FFFDF0',
    softBorder: '#EAD384',
    btnBg: '#FCECA8',
    btnBorder: '#DFC467',
    accentText: '#5A4004',
    bannerBg: '#252D59',
    bannerText: '#FFFFFF',
    bannerAccent: '#FDE047',
    greetingTh: 'สวัสดีปีใหม่! เริ่มต้นปีแสนสดใส',
    greetingEn: 'Happy New Year Celebration',
    sublineTh: 'ส่งท้ายปีเก่าต้อนรับปีใหม่ · ขอให้น้องๆ และทุกคนมีรอยยิ้มทุกวันค่ะ',
    sublineEn: 'Wishing everyone joy, growth & bright mornings ahead',
  },
  childrens_day: {
    id: 'childrens_day',
    pageBgGradient:
      'radial-gradient(circle at 12% 10%, #D4F3EE 0%, transparent 45%), radial-gradient(circle at 88% 12%, #FFE8D4 0%, transparent 44%), #F7FCFB',
    headerBg: 'rgba(248, 254, 252, 0.88)',
    headerBorder: '#B4E3DA',
    frameBg: '#E2F6F2',
    frameBorder: '#8FD6C9',
    softBg: '#FFF9F0',
    softBorder: '#F2C89B',
    btnBg: '#FFE1C2',
    btnBorder: '#E6B07B',
    accentText: '#6E370D',
    bannerBg: '#13544B',
    bannerText: '#FFFFFF',
    bannerAccent: '#FFE484',
    greetingTh: 'สุขสันต์วันเด็กแห่งชาติ',
    greetingEn: "Happy National Children's Day",
    sublineTh: 'สัปดาห์แห่งพลังความฝัน · แต่งชุดนักสำรวจ & สะสมความภูมิใจ',
    sublineEn: 'Week of curiosity & dreams · Explorer outfits unlocked',
  },
  chinese_new_year: {
    id: 'chinese_new_year',
    pageBgGradient:
      'radial-gradient(circle at 12% 10%, #FFE0E3 0%, transparent 45%), radial-gradient(circle at 88% 12%, #FFF0BA 0%, transparent 42%), #FFF9F8',
    headerBg: 'rgba(255, 250, 248, 0.88)',
    headerBorder: '#EEBDC3',
    frameBg: '#FCE8EA',
    frameBorder: '#E59CA5',
    softBg: '#FFFBEF',
    softBorder: '#ECCB73',
    btnBg: '#FCE69D',
    btnBorder: '#DFBD5A',
    accentText: '#781822',
    bannerBg: '#8C1826',
    bannerText: '#FFFDF7',
    bannerAccent: '#FDE047',
    greetingTh: 'ซินเจียยู่อี่ ซินนี้ฮวดไช้! ตรุษจีนมงคล',
    greetingEn: 'Happy Chinese New Year',
    sublineTh: 'ต้อนรับเทศกาลตรุษจีนแดงทอง · แต่งชุดกี่เพ้า & เสื้อจีนมงคล',
    sublineEn: 'Prosperity & warm wishes · Lucky Red & Gold outfits unlocked',
  },
  valentine: {
    id: 'valentine',
    pageBgGradient:
      'radial-gradient(circle at 12% 10%, #FFE0EB 0%, transparent 45%), radial-gradient(circle at 88% 12%, #FFEADE 0%, transparent 42%), #FFF9FB',
    headerBg: 'rgba(255, 250, 252, 0.88)',
    headerBorder: '#F1C5D4',
    frameBg: '#FCEAF0',
    frameBorder: '#ECACC0',
    softBg: '#FFF6F9',
    softBorder: '#F2C9D6',
    btnBg: '#FAD2DF',
    btnBorder: '#E59BB4',
    accentText: '#7D1E40',
    bannerBg: '#8F2248',
    bannerText: '#FFFFFF',
    bannerAccent: '#FBCFE8',
    greetingTh: 'สัปดาห์แห่งความรัก & ความห่วงใย',
    greetingEn: "Valentine's Kindness Week",
    sublineTh: 'ส่งการ์ดขอบคุณความดีให้กัน · แต่งชุดสเวตเตอร์หัวใจอบอุ่น',
    sublineEn: 'Share kindness cards & heartfelt smiles with friends and staff',
  },
  songkran: {
    id: 'songkran',
    pageBgGradient:
      'radial-gradient(circle at 12% 10%, #D6EFFC 0%, transparent 46%), radial-gradient(circle at 88% 12%, #DFF6F0 0%, transparent 42%), #F6FBFF',
    headerBg: 'rgba(247, 252, 255, 0.88)',
    headerBorder: '#B7DCF2',
    frameBg: '#E3F3FC',
    frameBorder: '#92C9EA',
    softBg: '#F4FCFA',
    softBorder: '#AEE0D6',
    btnBg: '#CBEAFC',
    btnBorder: '#89C1E8',
    accentText: '#12486B',
    bannerBg: '#14537A',
    bannerText: '#FFFFFF',
    bannerAccent: '#BAE6FD',
    greetingTh: 'สวัสดีวันสงกรานต์ & ปีใหม่ไทย',
    greetingEn: 'Happy Songkran Thai New Year',
    sublineTh: 'เย็นชุ่มฉ่ำใจรับปีใหม่ไทย · ใส่เสื้อลายดอกสดใสกันค่ะ',
    sublineEn: 'Refreshing Thai New Year · Tropical floral shirts unlocked',
  },
  mothers_day: {
    id: 'mothers_day',
    pageBgGradient:
      'radial-gradient(circle at 12% 10%, #D9EEFC 0%, transparent 46%), radial-gradient(circle at 88% 12%, #EEF7FF 0%, transparent 44%), #F7FBFF',
    headerBg: 'rgba(248, 252, 255, 0.88)',
    headerBorder: '#BCD9F3',
    frameBg: '#E6F2FC',
    frameBorder: '#99C5EC',
    softBg: '#F6FAFF',
    softBorder: '#C3DDF4',
    btnBg: '#D4EAFC',
    btnBorder: '#92C1EB',
    accentText: '#164673',
    bannerBg: '#1A4B7C',
    bannerText: '#FFFFFF',
    bannerAccent: '#E0F2FE',
    greetingTh: 'สัปดาห์วันแม่แห่งชาติ (12 สิงหาคม)',
    greetingEn: "National Mother's Day Week",
    sublineTh: 'ร้อยมาลัยมะลิสีขาว & ส่งต่อความรักความกตัญญู',
    sublineEn: 'Honoring love & gratitude · Sky blue festive outfits unlocked',
  },
  halloween: {
    id: 'halloween',
    pageBgGradient:
      'radial-gradient(circle at 12% 10%, #FFE4C8 0%, transparent 45%), radial-gradient(circle at 88% 12%, #E8DFF5 0%, transparent 42%), #FCF9FF',
    headerBg: 'rgba(253, 250, 255, 0.88)',
    headerBorder: '#D5C3EC',
    frameBg: '#F1E9FA',
    frameBorder: '#C1ABDD',
    softBg: '#FFF6EC',
    softBorder: '#EFC295',
    btnBg: '#FCDAB6',
    btnBorder: '#E7AE76',
    accentText: '#6D320B',
    bannerBg: '#3E2A5C',
    bannerText: '#FFFDF8',
    bannerAccent: '#FDBA74',
    greetingTh: 'Happy Halloween! ปาร์ตี้แฟนซีพาสเทล',
    greetingEn: 'Happy Pastel Halloween',
    sublineTh: 'คืนฟักทองแสนสนุก · เปลี่ยนชุดแฟนซีฮาโลวีน & หมวกแม่มดจิ๋ว',
    sublineEn: 'Spooky cute fun · Pastel Halloween costumes unlocked',
  },
  fathers_day: {
    id: 'fathers_day',
    pageBgGradient:
      'radial-gradient(circle at 12% 10%, #FFF2BA 0%, transparent 46%), radial-gradient(circle at 88% 12%, #FCE8D5 0%, transparent 42%), #FFFDF6',
    headerBg: 'rgba(255, 253, 246, 0.88)',
    headerBorder: '#EAD595',
    frameBg: '#FDF3D1',
    frameBorder: '#E6C76E',
    softBg: '#FFFBF0',
    softBorder: '#EFE0AC',
    btnBg: '#FCE79A',
    btnBorder: '#DFC05C',
    accentText: '#634405',
    bannerBg: '#6B4C08',
    bannerText: '#FFFDF6',
    bannerAccent: '#FDE68A',
    greetingTh: 'สัปดาห์วันพ่อแห่งชาติ (5 ธันวาคม)',
    greetingEn: "National Father's Day Week",
    sublineTh: 'ดอกพุทธรักษาสีเหลืองอบอุ่น · ร่วมทำความดีจิตอาสาดูแลบ้าน',
    sublineEn: 'Warm golden kindness · Father’s Day yellow outfits unlocked',
  },
};

export function getFestivalHomeTheme(id: FestivalId): FestivalHomeTheme {
  return FESTIVAL_HOME_THEMES[id];
}
