import { ZAICHA_DISCLAIMER } from './birthstoneData';

export interface UrduStoneVisual {
  gemstone: string;
  urduStoneName: string;
  primaryColor: string;
  highlightColor: string;
  shadowColor: string;
  benefit: string;
  wearDay: string;
  wearFinger: string;
}

export interface UrduHurufProfile {
  huruf: string; // e.g., 'ش'
  romanName: string; // e.g., 'Sheen'
  gemstone: string; // exact mapping from user prompt
  urduStoneName: string;
  primaryColor: string;
  highlightColor: string;
  shadowColor: string;
  benefit: string;
  wearDay: string;
  wearFinger: string;
  luckyNumber: string;
  luckyColor: string;
  personalityPoints: string[];
  futureMashwara: string;
}

export interface UrduHurufResult {
  fullName: string;
  convertedHint: string;
  profile: UrduHurufProfile;
  source: 'urdu_script' | 'name_dictionary' | 'roman_digraph' | 'roman_phonetic';
  disclaimer: string;
}

const STONE_VISUALS: Record<string, UrduStoneVisual> = {
  'Yaqoot / Ruby': {
    gemstone: 'Yaqoot / Ruby',
    urduStoneName: 'یاقوت',
    primaryColor: '#e11d48',
    highlightColor: '#fda4af',
    shadowColor: '#881337',
    benefit:
      'Yaqoot (Ruby) ko himmat, izzat aur dil ke jazbe ka patthar mana jata hai. Ye aap ke andar khud-aetmadi aur musbat energy jagata hai. Kaam aur maasharti zindagi me waqar aur kamyabi ki raahein kholne me madadgar samjha jata hai.',
    wearDay: 'Itwar (Sunday) ya Mangal (Tuesday) subah',
    wearFinger: 'Seedhe hath ki ring finger (Anamika)',
  },
  'Neelam / Blue Sapphire': {
    gemstone: 'Neelam / Blue Sapphire',
    urduStoneName: 'نیلم',
    primaryColor: '#2563eb',
    highlightColor: '#93c5fd',
    shadowColor: '#1e3a8a',
    benefit:
      'Neelam (Blue Sapphire) ko gehri soch, focus aur sabr ki nishani samjha jata hai. Ye zehan ko saaf aur mansoobabandi ko mazboot banata hai. Karobar aur taleem me barkat aur mustaqil taraqqi ke liye pasand kiya jata hai.',
    wearDay: 'Hafta (Saturday) subah',
    wearFinger: 'Seedhe hath ki darmiyani ungli (Middle finger)',
  },
  'Pukhraj / Yellow Sapphire': {
    gemstone: 'Pukhraj / Yellow Sapphire',
    urduStoneName: 'پکھراج',
    primaryColor: '#eab308',
    highlightColor: '#fef08a',
    shadowColor: '#854d0e',
    benefit:
      'Pukhraj (Yellow Sapphire) ko ilm, barkat aur khushhali ka patthar mana jata hai. Ye faisla karne ki quwwat aur zehni itminan ko badhata hai. Maali istihkam, izzat aur rishton me sukoon lane ke liye bohat pasand kiya jata hai.',
    wearDay: 'Jumerat (Thursday) subah',
    wearFinger: 'Seedhe hath ki shahadat wali ungli (Index finger)',
  },
  Topaz: {
    gemstone: 'Topaz',
    urduStoneName: 'ٹوپاز',
    primaryColor: '#f59e0b',
    highlightColor: '#fde68a',
    shadowColor: '#92400e',
    benefit:
      'Topaz ko roshni, umeed aur khush-naseebi ka patthar kaha jata hai. Ye dil me musbat soch, hausla aur zehni tazgi badhata hai. Naye kaam aur apni pehchan mazboot karne me isay mufeed aur pur-asar mana jata hai.',
    wearDay: 'Jumerat (Thursday) ya Itwar (Sunday) subah',
    wearFinger: 'Seedhe hath ki shahadat wali ungli (Index finger)',
  },
  'Feroza / Turquoise': {
    gemstone: 'Feroza / Turquoise',
    urduStoneName: 'فیروزہ',
    primaryColor: '#06b6d4',
    highlightColor: '#a5f3fc',
    shadowColor: '#155e75',
    benefit:
      'Feroza (Turquoise) ko aman, safar me khair aur khush-bakhti ka patthar mana jata hai. Ye dil ko sukoon aur guftagu me narmi aur aetmad deta hai. Dosti, rishton aur rohani itminan me musbat asar ke liye rivayati tor par pasand kiya jata hai.',
    wearDay: 'Jumerat (Thursday) ya Jummah (Friday) subah',
    wearFinger: 'Seedhe hath ki darmiyani ya ring finger',
  },
  'Zamurd / Emerald': {
    gemstone: 'Zamurd / Emerald',
    urduStoneName: 'زمرد',
    primaryColor: '#10b981',
    highlightColor: '#a7f3d0',
    shadowColor: '#065f46',
    benefit:
      'Zamurd (Emerald) ko zehni sukoon, barkat aur khushhali ka patthar samjha jata hai. Ye baat-cheet me khoobsoorti aur kaam me tawajjo (focus) badhata hai. Tijarat, taleem aur ghar me khushi aur ham-ahangi ke liye pasand kiya jata hai.',
    wearDay: 'Budh (Wednesday) ya Jummah (Friday) subah',
    wearFinger: 'Seedhe hath ki sab se chhoti ungli (Little finger)',
  },
  'Aqeeq / Agate': {
    gemstone: 'Aqeeq / Agate',
    urduStoneName: 'عقیق',
    primaryColor: '#c2410c',
    highlightColor: '#fdba74',
    shadowColor: '#7c2d12',
    benefit:
      'Aqeeq (Agate) ko dil ke sukoon, hifazat aur mustaqil-mizaji ka patthar mana jata hai. Ye ghabrahat kam kar ke zindagi me tawazun aur sabr lata hai. Rivayati tor par barkat, aetmad aur naik iradon me kamyabi ke liye pehna jata hai.',
    wearDay: 'Jummah (Friday) ya Mangal (Tuesday) subah',
    wearFinger: 'Seedhe hath ki ring finger ya chhoti ungli',
  },
  'Marjan / Coral': {
    gemstone: 'Marjan / Coral',
    urduStoneName: 'مرجان',
    primaryColor: '#f97316',
    highlightColor: '#fed7aa',
    shadowColor: '#9a3412',
    benefit:
      'Marjan (Coral) ko jurrat, energy aur musbat jazbe ka patthar kaha jata hai. Ye susti door kar ke aage badhne ka hosla aur aetmad badhata hai. Kaam aur karobar me himmat ke sath faisle lene me madadgar samjha jata hai.',
    wearDay: 'Mangal (Tuesday) subah',
    wearFinger: 'Seedhe hath ki ring finger (Anamika)',
  },
  'Heera / Diamond': {
    gemstone: 'Heera / Diamond',
    urduStoneName: 'ہیرا',
    primaryColor: '#dbeafe',
    highlightColor: '#ffffff',
    shadowColor: '#60a5fa',
    benefit:
      'Heera (Diamond) ko saaf soch, shaan aur kamyabi ki alamat mana jata hai. Ye aap ki shakhsiyat me chamak, aetmad aur irade me pukhtagi lata hai. Rishton me bharosa aur zindagi me khush-gawar tabdeeliyon ke liye pasand kiya jata hai.',
    wearDay: 'Jummah (Friday) subah',
    wearFinger: 'Seedhe hath ki darmiyani ya ring finger',
  },
  'Zabarjad / Peridot': {
    gemstone: 'Zabarjad / Peridot',
    urduStoneName: 'زبرجد',
    primaryColor: '#84cc16',
    highlightColor: '#ecfccb',
    shadowColor: '#3f6212',
    benefit:
      'Zabarjad (Peridot) ko roshni, khushhali aur zehni tazgi ka patthar kaha jata hai. Ye dil me umeed, sukoon aur musbat energy badhata hai. Khush-mizaaji aur karobari barkat ke liye isay khaas pasand kiya jata hai.',
    wearDay: 'Budh (Wednesday) ya Itwar (Sunday) subah',
    wearFinger: 'Seedhe hath ki chhoti ungli ya ring finger',
  },
  Peridot: {
    gemstone: 'Peridot',
    urduStoneName: 'پیریڈوٹ / زبرجد',
    primaryColor: '#84cc16',
    highlightColor: '#ecfccb',
    shadowColor: '#3f6212',
    benefit:
      'Peridot (Zabarjad) ko musbat energy, khushi aur tazgi ka patthar mana jata hai. Ye dil ke bojhalpan ko halka kar ke naye jazbe aur sukoon ka ehsaas deta hai. Zindagi me aetmad, barkat aur ache rishton ke liye pasand kiya jata hai.',
    wearDay: 'Budh (Wednesday) ya Jumerat (Thursday) subah',
    wearFinger: 'Seedhe hath ki chhoti ungli ya ring finger',
  },
  Opal: {
    gemstone: 'Opal',
    urduStoneName: 'اوپل',
    primaryColor: '#f5d0fe',
    highlightColor: '#ffffff',
    shadowColor: '#a855f7',
    benefit:
      'Opal ko khoobsoorati, creativity aur dil ke sukoon ka patthar samjha jata hai. Ye soch me naye rang, khushi aur apnaiyat badhata hai. Rishton me mithas aur zindagi me khush-naseebi lane ke liye pasand kiya jata hai.',
    wearDay: 'Jummah (Friday) subah',
    wearFinger: 'Seedhe hath ki ring finger ya darmiyani ungli',
  },
  'Motti / Pearl': {
    gemstone: 'Motti / Pearl',
    urduStoneName: 'موتی',
    primaryColor: '#f8fafc',
    highlightColor: '#ffffff',
    shadowColor: '#94a3b8',
    benefit:
      'Motti (Pearl) ko narmi, tahammul aur dil ke sukoon ka patthar mana jata hai. Ye mizaj me thehrao lata hai aur bechaini ko kam kar ke itminan deta hai. Apnon ke sath mohabbat aur izzat badhane me isay bohat umda samjha jata hai.',
    wearDay: 'Peer (Monday) subah',
    wearFinger: 'Seedhe hath ki sab se chhoti ungli (Little finger)',
  },
};

function makeHuruf(
  huruf: string,
  romanName: string,
  gemstone: string,
  luckyNumber: string,
  luckyColor: string,
  personalityPoints: string[],
  futureMashwara: string,
): UrduHurufProfile {
  const vis = STONE_VISUALS[gemstone];
  return {
    huruf,
    romanName,
    gemstone: vis.gemstone,
    urduStoneName: vis.urduStoneName,
    primaryColor: vis.primaryColor,
    highlightColor: vis.highlightColor,
    shadowColor: vis.shadowColor,
    benefit: vis.benefit,
    wearDay: vis.wearDay,
    wearFinger: vis.wearFinger,
    luckyNumber,
    luckyColor,
    personalityPoints,
    futureMashwara,
  };
}

// EXACT 37-letter Urdu Huruf -> Gemstone Mapping
export const URDU_HURUF_MAP: Record<string, UrduHurufProfile> = {
  ا: makeHuruf(
    'ا',
    'Alif',
    'Yaqoot / Ruby',
    '1',
    'Surkh / Red & Gold',
    [
      'Aap saaf dil, pur-aetmad aur qudrati leadership rakhne wale hain.',
      'Jo kaam shuru karein usay himmat aur lagan se poora karte hain.',
      'Apni izzat-e-nafs aur seedhi baat ko hamesha tarjeeh dete hain.',
      'Ghar walon aur doston ke liye bohat wafadar aur madadgar rehte hain.',
      'Naye ideas aur aage badhne ke mauqon ko khushi se qabool karte hain.',
    ],
    'Aane wale waqt me aap ki mehnat aur khud-aetmadi aap ko bari kamyabi dilayegi. Sabr aur narmi ke sath faisle karein to har raasta aasan hoga.',
  ),
  ب: makeHuruf(
    'ب',
    'Bay',
    'Neelam / Blue Sapphire',
    '2',
    'Neela / Blue & White',
    [
      'Aap pur-sukoon, samajhdar aur gehri soch ke malik hain.',
      'Rishton ki qadar karte hain aur apnon ka bharosa hamesha jeet lete hain.',
      'Har maamle ko aqalmandi aur saleeqe se suljhane ki koshish karte hain.',
      'Aap ka dil narm aur khidmat ka jazba bohat mazboot hota hai.',
      'Zimmedariyon ko khamoshi aur imandari se nibhate hain.',
    ],
    'Aane wale din istihkam, sukoon aur karobari behtari ke asaar la rahe hain. Apni mehnat par bharosa rakhein aur musbat logon se jude rahein.',
  ),
  پ: makeHuruf(
    'پ',
    'Pay',
    'Pukhraj / Yellow Sapphire',
    '3',
    'Peela / Yellow & Gold',
    [
      'Aap khush-mizaaj, mehnati aur dil se nek soch rakhne wale hain.',
      'Log aap ki mehman-nawazi aur muskurahat ki wajah se pasand karte hain.',
      'Nayi cheezein seekhne aur apne hunar ko nikharne ka shauq rakhte hain.',
      'Har mushkil me umeed aur musbat pehlu dhoondh lete hain.',
      'Apne kaam me imandari aur wafadari ko awwal rakhte hain.',
    ],
    'Mustaqbil me ilm, karobar aur izzat me izafe ke shandar mauqe milenge. Apni mansoobabandi ko waqt par amal me laayein.',
  ),
  ت: makeHuruf(
    'ت',
    'Tay',
    'Topaz',
    '4',
    'Sunehri / Amber & Cream',
    [
      'Aap nazm-o-zabt (discipline) aur waqt ki pabandi pasand karte hain.',
      'Zimmedar aur qabil-e-bharosa shakhsiyat aap ki pehchan hai.',
      'Soch samajh kar bolte hain aur har baat me tawazun rakhte hain.',
      'Mehnat se kabhi peeche nahi hat-te aur sabr se natije ka intezar karte hain.',
      'Apnon ke liye mazboot sahara sabit hote hain.',
    ],
    'Aane wala daur aap ki sabit-qadmi ka meetha phal dega. Chhoti chhoti kamyabiyon par shukar ada karein, barkat aur badhegi.',
  ),
  ٹ: makeHuruf(
    'ٹ',
    'Tay',
    'Topaz',
    '4',
    'Sunehri / Gold & Orange',
    [
      'Aap mazboot irade aur alag pehchan rakhne wale insan hain.',
      'Mushkil halaat me himmat nahi haarte aur dat kar kaam karte hain.',
      'Saadgi aur haqeeqat-pasandi aap ko pasand hai.',
      'Apne doston ke sath dil se khul kar pesh aate hain.',
      'Waqt ke sath nayi zimmedariyan bakhubi sambhal lete hain.',
    ],
    'Aane wale waqt me aap ki mehnat aur hosla naye darwaze kholega. Apni energy musbat kaamon aur achi planning me lagayein.',
  ),
  ث: makeHuruf(
    'ث',
    'Say',
    'Feroza / Turquoise',
    '5',
    'Ferozi / Turquoise',
    [
      'Aap narm-dil, khush-ikhlaq aur pur-aman mizaj rakhte hain.',
      'Jhagde ke bajaye mohabbat aur samajh-boojh se maslay hal karte hain.',
      'Aap ki baat me asar aur guftagu me khoobsoorati hoti hai.',
      'Ghar aur khandan me khushi aur barkat lane wale hote hain.',
      'Har rishte me izzat aur sachai ki buniyad rakhte hain.',
    ],
    'Future me sukoon, barkat aur ache rishton me mazeed mazbooti aayegi. Apne iradon ko saaf aur dil ko pur-umeed rakhein.',
  ),
  ج: makeHuruf(
    'ج',
    'Jeem',
    'Zamurd / Emerald',
    '3',
    'Sabz / Green',
    [
      'Aap tez zehan, joshile aur khush-bayan shakhsiyat ke malik hain.',
      'Doston ki mehfil me jaan dal dete hain aur sab se ache se milte hain.',
      'Mushkil kaam ke liye foran naya aur asaan hal soch lete hain.',
      'Khubsoorati, safai aur naye trend ki achi samajh rakhte hain.',
      'Aage badhne aur kuch bara karne ka jazba hamesha zinda rehta hai.',
    ],
    'Aane wale mahine naye rabton aur karobari taraqqi ke liye bohat ache hain. Ek maqsad par focus rakhne se shandar kamyabi milegi.',
  ),
  چ: makeHuruf(
    'چ',
    'Chay',
    'Zamurd / Emerald',
    '5',
    'Sabz / Emerald Green',
    [
      'Aap dilkash, hansmukh aur har mahaul me ghul-mil jane wale hain.',
      'Aap ki soch taazgi bhari aur creativity se labraiz hoti hai.',
      'Apnon ki khushi me shamil hona aur madad karna aap ko acha lagta hai.',
      'Chhoti cheezon me bhi khushi aur khoobsoorti mehsoos kar lete hain.',
      'Dil ke saaf aur mohabbat bharay lehje ke malik hote hain.',
    ],
    'Mustaqbil me aap ki khush-mizaaji aur hunar naye shandar mauqe layegi. Apne khwabon ko practical planning ke sath aage badhayein.',
  ),
  ح: makeHuruf(
    'ح',
    'Hay',
    'Aqeeq / Agate',
    '8',
    'Gehra Surkh / Earthy Red',
    [
      'Aap sabir, ba-waqar aur gehri samajh-boojh rakhne wale hain.',
      'Bina shor machaye imandari aur khamoshi se dusron ki madad karte hain.',
      'Zindagi ke mushkil lamhon me thehrao aur aqalmandi se faisla karte hain.',
      'Imandari, izzat aur naik niyat aap ki sab se bari khoobi hai.',
      'Log aap se mashwara lena aur bharosa karna pasand karte hain.',
    ],
    'Aane wale din rohani sukoon, barkat aur mehnat ke ache sile wale honge. Apne sabr aur yaqeen ko qayam rakhein, waqt behtar hoga.',
  ),
  خ: makeHuruf(
    'خ',
    'Khay',
    'Marjan / Coral',
    '9',
    'Narangi / Coral & Red',
    [
      'Aap khule dil, sakhi aur bohat bahadur mizaj ke malik hain.',
      'Dil me chhupa kar kuch nahi rakhte, saaf aur sach bolna pasand karte hain.',
      'Mushkil waqt me apnon ke liye sab se pehle khade hote hain.',
      'Aap me khidmat aur izzat nibhane ka jazba nihayat gehra hota hai.',
      'Apne kaam me josh aur lagan ke sath aage badhte hain.',
    ],
    'Future me himmat aur musbat faislon se maali aur karobari taraqqi ke bright imkaan hain. Gusse par narmi se qaboo rakhein to sab behtar hoga.',
  ),
  د: makeHuruf(
    'د',
    'Daal',
    'Heera / Diamond',
    '4',
    'Safed / White & Silver',
    [
      'Aap pur-aetmad, qabil aur mustaqil-mizaj insan hain.',
      'Har kaam ki buniyad mazboot aur imandari se rakhte hain.',
      'Dosti aur wada nibhane me lajawab aur bharosemand hote hain.',
      'Aap ki soch gehri aur faisle aqalmandi se bhare hote hain.',
      'Ghar walon ke liye sakoon aur hifazat ka sabab bante hain.',
    ],
    'Aane wala waqt aap ki pehchan aur kamyabi ko aur roshan karega. Apni saaf soch aur mehnat ka silsila jari rakhein.',
  ),
  ڈ: makeHuruf(
    'ڈ',
    'Daal',
    'Heera / Diamond',
    '4',
    'Asmani / Silver Blue',
    [
      'Aap diler, mehnat-kash aur apni baat par pakke rehne wale hain.',
      'Mushkil kaam se ghabrate nahi aur usay anjam tak pohanchate hain.',
      'Haqeeqat-pasand aur zimmedari lene me aage rehte hain.',
      'Doston ke liye dil ke narm aur wafadar hote hain.',
      'Apni kamyabi khud apne bal-boote par banate hain.',
    ],
    'Mustaqbil me aap ki koshishein mazboot aur derpa natije dengi. Apne qadmon ko thande dimagh aur musbat soch ke sath badhayein.',
  ),
  ذ: makeHuruf(
    'ذ',
    'Zaal',
    'Zabarjad / Peridot',
    '7',
    'Halka Sabz / Lime Green',
    [
      'Aap zehni tor par tez, khush-aqlaq aur barik-been hain.',
      'Ilm, tehqeeq aur naye ideas ko bohat jald samajh lete hain.',
      'Narm lehje aur izzat ke sath sab se guftagu karte hain.',
      'Chhoti tafseelat par tawajjo dena aap ki khoobi hai.',
      'Mahaul ko pur-sukoon aur musbat banaye rakhte hain.',
    ],
    'Aane wale dinon me seekhne, taraqqi aur khushhali ke naye raaste khulenge. Apni salahiyaton par bharosa rakh kar aage badhein.',
  ),
  ر: makeHuruf(
    'ر',
    'Ray',
    'Yaqoot / Ruby',
    '2',
    'Surkh / Ruby & Pink',
    [
      'Aap muhabbat bharay dil, meherban aur khush-mizaaj insan hain.',
      'Logon ki madad kar ke aur muskurahat baant kar khush hote hain.',
      'Aap me fanni (creative) zauq aur rishton ki gehri samajh hai.',
      'Ghar walon ke sath gehra lagao aur khayal rakhte hain.',
      'Mehnat aur himmat se apni manzil hasil kar lete hain.',
    ],
    'Future me rishton me mithas aur kaam me izzat o barkat ke ache asaar hain. Apne jazbe aur musbat soch ko hamesha buland rakhein.',
  ),
  ڑ: makeHuruf(
    'ڑ',
    'Ray',
    'Yaqoot / Ruby',
    '2',
    'Gulabi / Rose Red',
    [
      'Aap mazboot irade aur sacche jazbaat rakhne wale hain.',
      'Har challenge ko himmat aur sabr ke sath qabool karte hain.',
      'Apnon ke sath khul kar aur wafadari se pesh aate hain.',
      'Kaam ko waqt par aur poori lagan se mukammal karte hain.',
      'Dil ke andar gehri hamdardi aur acchai rakhte hain.',
    ],
    'Aane wale waqt me mehnat ka meetha phal aur dil ko sukoon milne ki umeed hai. Naye mauqon ka musbat dil se istaqbal karein.',
  ),
  ز: makeHuruf(
    'ز',
    'Zay',
    'Zabarjad / Peridot',
    '7',
    'Sabz / Pistachio Green',
    [
      'Aap shandar shakhsiyat, khubsoorati-pasand aur pur-umeed hain.',
      'Har jagah apna waqar aur musbat asar chhorte hain.',
      'Doston aur ghar walon ki zindagi me khushiyan bhar dete hain.',
      'Naye tajurbaat aur achi zindagi ka shauq rakhte hain.',
      'Zehni chusti aur hazir-jawabi aap ki khoobi hai.',
    ],
    'Mustaqbil me khushhali, barkat aur naye shandar mauqe aap ka intezar kar rahe hain. Shukar aur musbat soch ko apna sathi banayein.',
  ),
  ژ: makeHuruf(
    'ژ',
    'Jeh',
    'Opal',
    '6',
    'Jamni / Pearl Lavender',
    [
      'Aap munfarid soch, fanni zauq aur narm dil ke malik hain.',
      'Saadgi me khoobsoorti aur gehri baat samajhne ka hunar rakhte hain.',
      'Har insaan se izzat aur pyar se pesh aate hain.',
      'Aap ki imagination aur creativity bohat achi hoti hai.',
      'Sakoon aur aman wale mahaul me behtareen kaam karte hain.',
    ],
    'Aane wale waqt me aap ki creative salahiyatein aur achai aap ko khushiyan degi. Apne dil ki aawaz ko samajhdari ke sath suniye.',
  ),
  س: makeHuruf(
    'س',
    'Seen',
    'Aqeeq / Agate',
    '3',
    'Naranja / Warm Amber',
    [
      'Aap pur-sukoon, saleeqa-mand aur samajhdar shakhsiyat ke malik hain.',
      'Har qadam soch samajh kar aur tajurbe ki buniyad par uthate hain.',
      'Imandari, wafadari aur sabr aap ki sab se bari taaqat hain.',
      'Mushkil waqt me bhi ghabrate nahi aur behtar hal nikal lete hain.',
      'Log aap ki narmi aur sachai ki wajah se dil se izzat karte hain.',
    ],
    'Future me karobar aur zindagi me istihkam aur khush-gawar tabdeeliyan aayengi. Apni sabit-qadmi aur musbat soch ko banaye rakhein.',
  ),
  ش: makeHuruf(
    'ش',
    'Sheen',
    'Pukhraj / Yellow Sapphire',
    '3',
    'Sunehri / Golden Yellow',
    [
      'Aap shandar shakhsiyat, khule dil aur pur-waqar mizaj ke malik hain.',
      'Har kaam me khoobsoorti, izzat aur bulandi ko pasand karte hain.',
      'Aap me qudrati roshni aur logon ko mutasir karne ki salahiyat hai.',
      'Apnon ke liye muhabbat, sakhawat aur wafa ka jazba rakhte hain.',
      'Himmat aur lagan se mushkil raaston ko bhi asaan bana lete hain.',
    ],
    'Aane wala waqt aap ke liye naam, izzat aur khushhali ke naye darwaze kholega. Apni soch ko roshan aur faislon me narmi rakhein.',
  ),
  ص: makeHuruf(
    'ص',
    'Suaad',
    'Neelam / Blue Sapphire',
    '6',
    'Gehra Neela / Royal Blue',
    [
      'Aap sabit-qadam, saaf-dil aur gehre irade ke malik hain.',
      'Sabr aur tahammul ke sath bare se bare maqsad tak pohanchte hain.',
      'Fuzool behas ke bajaye kaam aur amal ko tarjeeh dete hain.',
      'Logon ki bhalai aur aman ki khwahish rakhte hain.',
      'Waqar aur imandari aap ki pehchan ban jati hai.',
    ],
    'Mustaqbil me aap ki mustaqil-mizaji aur sabr bare nateejon ki shakal me samne aayega. Focus banaye rakhein, kamyabi qareeb hai.',
  ),
  ض: makeHuruf(
    'ض',
    'Zuaad',
    'Peridot',
    '7',
    'Sabz / Fresh Green',
    [
      'Aap roshan-khayal, zimmedar aur gehri aqalmandi rakhne wale hain.',
      'Har cheez me tawazun aur insaf qayam rakhna pasand karte hain.',
      'Dil ke narm aur zarooratmand logon ke madadgar hote hain.',
      'Mushkil maamlat ko pur-sukoon tareeqe se suljha lete hain.',
      'Apni mehnat par yaqeen rakhte hain aur khush-umeed rehte hain.',
    ],
    'Aane wale din zehni sukoon, barkat aur musbat taraqqi ke paigham la rahe hain. Naye mauqon ko aetmad ke sath apnayein.',
  ),
  ط: makeHuruf(
    'ط',
    'Toay',
    'Topaz',
    '9',
    'Sunehri / Honey Gold',
    [
      'Aap paak-niyat, mehnat-kash aur behtareen akhlaq ke malik hain.',
      'Apne kaam me safai, sachai aur tawazun ko ahmiyat dete hain.',
      'Naye ideas aur taraqqi ke safar me hamesha aage rehte hain.',
      'Ghar aur doston ke liye roshni aur sukoon ka zariya bante hain.',
      'Mushkil halaat me bhi ummid ka daman nahi chhorte.',
    ],
    'Future me izzat, ilm aur maali khushhali me izafe ke bright asaar hain. Musbat amal aur shukr-guzari se har din behtar hoga.',
  ),
  ظ: makeHuruf(
    'ظ',
    'Zoay',
    'Feroza / Turquoise',
    '5',
    'Ferozi / Sky Blue',
    [
      'Aap pur-waqar, seedhi soch aur saaf dil rakhne wale hain.',
      'Sach bolne aur imandari se zindagi guzarne ko pasand karte hain.',
      'Aap ki salahiyat aur tajurba logon ke liye rehnumai banta hai.',
      'Rishton me aetmad aur muhabbat ki gehri qadar karte hain.',
      'Har kaam ko waqt par aur poori tawajjo se karte hain.',
    ],
    'Aane wale waqt me rohani itminan, khush-naseebi aur ache rabton se faida hoga. Sabr aur aetmad ke sath aage badhte rahein.',
  ),
  ع: makeHuruf(
    'ع',
    'Ain',
    'Aqeeq / Agate',
    '7',
    'Aqeeq / Burnt Orange & Brown',
    [
      'Aap gehre ilm, aali-hausla aur ba-waqar shakhsiyat ke malik hain.',
      'Izzat-e-nafs, sachai aur imandari aap ko bheed se alag banati hai.',
      'Aap me dusron ko samajhne aur sahi mashwara dene ki khoobi hai.',
      'Mushkil waqt me bhi himmat aur sukoon ke sath khade rehte hain.',
      'Apnon ke liye muhabbat aur wafadari ki misal ban jate hain.',
    ],
    'Mustaqbil me aap ki aqalmandi aur mehnat aap ko aala maqam dilayegi. Apne iradon ko musbat rakhein, barkat zaroor aayegi.',
  ),
  غ: makeHuruf(
    'غ',
    'Ghain',
    'Yaqoot / Ruby',
    '1',
    'Gehra Surkh / Crimson',
    [
      'Aap pur-josh, khule dil aur shandar iradon ke malik hain.',
      'Har kaam ko bari himmat aur khuloos ke sath anjam dete hain.',
      'Ghar walon aur doston se nihayat wafadari rakhte hain.',
      'Aap ki shakhsiyat me kashish aur qudrati aetmad hota hai.',
      'Naye challenge ko kamyabi me badalne ka hunar rakhte hain.',
    ],
    'Aane wale dinon me himmat aur musbat mansoobon se bari kamyabi ke imkaan hain. Apni energy ko sahi simt aur narmi ke sath lagayein.',
  ),
  ف: makeHuruf(
    'ف',
    'Fay',
    'Feroza / Turquoise',
    '6',
    'Ferozi / Aqua Blue',
    [
      'Aap narm-go, khush-mizaaj aur dilkash tabiyat ke malik hain.',
      'Apni baat aur akhlaq se har kisi ka dil jeet lete hain.',
      'Khubsoorati, saadgi aur aman wale mahaul ko pasand karte hain.',
      'Doston aur khandan ki khushiyon ka khas khayal rakhte hain.',
      'Nayi cheezein seekhne aur kamyab hone ka jazba rakhte hain.',
    ],
    'Future me khushhali, ache safar aur dil ke sukoon ke ache asaar hain. Apne shandar akhlaq aur umeed ko yun hi barqarar rakhein.',
  ),
  ق: makeHuruf(
    'ق',
    'Qaaf',
    'Aqeeq / Agate',
    '8',
    'Surkh / Terracotta & Gold',
    [
      'Aap mazboot shakhsiyat, pakke irade aur gehri soch wale hain.',
      'Jo faisla karein us par himmat aur sabit-qadmi se qayam rehte hain.',
      'Haqeeqat aur insaf ki baat ko bina jhijhak kehte hain.',
      'Apnon ki hifazat aur madad karna aap ka farz samajhte hain.',
      'Mushkil kaamon me aqalmandi se rasta nikal lete hain.',
    ],
    'Aane wala waqt aap ke liye istihkam, izzat aur mehnat ke sile ka hoga. Narmi aur mashware ke sath faisle karne se mazeed barkat hogi.',
  ),
  ک: makeHuruf(
    'ک',
    'Kaaf',
    'Zabarjad / Peridot',
    '5',
    'Sabz / Olive & Lime Green',
    [
      'Aap mehnati, aqalmand aur dil ke bohat saaf insan hain.',
      'Har kaam me tareeqa, nazm aur khuloos nazar aata hai.',
      'Doston aur ghar walon se gehri mohabbat aur wafa rakhte hain.',
      'Apni salahiyaton ko musalsal behtar banane ki koshish karte hain.',
      'Musbat soch aur sabr aap ko har maamle me aage rakhta hai.',
    ],
    'Mustaqbil me aap ki mehnat aur hunar se maali behtari aur khushiyan milengi. Apni muskurahat aur aetmad ko hamesha zinda rakhein.',
  ),
  گ: makeHuruf(
    'گ',
    'Gaaf',
    'Peridot',
    '5',
    'Halka Sabz / Spring Green',
    [
      'Aap khush-dil, meherban aur khuli soch rakhne wale hain.',
      'Mahaul ko halka-phulka aur khushgawar rakhna aap ki khoobi hai.',
      'Apne rishton me sachai aur apnaiyat ko hamesha zinda rakhte hain.',
      'Nayi cheezon ka shauq aur seekhne ki lagan rakhte hain.',
      'Dusron ki khushi dekh kar dil se khush hote hain.',
    ],
    'Aane wale dinon me tazgi, naye mauqe aur khush-gawar tabdeeliyan aa sakti hain. Chhote qadmon se bare khwab poore karne ki koshish karein.',
  ),
  ل: makeHuruf(
    'ل',
    'Laam',
    'Marjan / Coral',
    '3',
    'Narangi / Coral Peach',
    [
      'Aap pur-josh, narm-dil aur khush-ikhlaq insan hain.',
      'Mohabbat aur dosti me poora dil lagate hain.',
      'Naye ideas, safar aur creativity me bohat aage hote hain.',
      'Mushkil lamhon me bhi himmat aur umeed ko nahi chhorte.',
      'Aap ki baat me mithas aur kashish hoti hai.',
    ],
    'Future me karobar aur niji zindagi dono me tazgi aur kamyabi ke asaar hain. Apni energy ko musbat maqasid aur achi planning me lagayein.',
  ),
  م: makeHuruf(
    'م',
    'Meem',
    'Motti / Pearl',
    '2',
    'Safed / Pearl White & Silver',
    [
      'Aap nihayat narm-dil, hamdard aur khayal rakhne wale hain.',
      'Ghar, khandan aur izzat ko sab se aage rakhte hain.',
      'Aap ki soch gehri aur irade paak aur mazboot hote hain.',
      'Sabr aur muhabbat se rishton ko khoobsoorati se sambhalte hain.',
      'Log aap ki majlis me sukoon aur bharosa mehsoos karte hain.',
    ],
    'Aane wala waqt aap ke ghar aur dil dono me sukoon aur barkat layega. Apni narm-dili ke sath khud par bhi bharosa banaye rakhein.',
  ),
  ن: makeHuruf(
    'ن',
    'Noon',
    'Neelam / Blue Sapphire',
    '7',
    'Neela / Deep Blue',
    [
      'Aap zehni tor par tez, pur-sukoon aur bharosemand hain.',
      'Chhoti tafseelat par ghor karna aur sahi faisla karna aap ki khoobi hai.',
      'Wafadari aur saaf-niyati aap ko har jagah izzat dilati hai.',
      'Naye ideas aur taraqqi ki taraf lagan se badhte hain.',
      'Aap ka mizaj meherban aur madadgar hota hai.',
    ],
    'Mustaqbil me aap ki mehnat aur gehri soch shandar kamyabi layegi. Apne focus aur sabr ko qayam rakhein, waqt aap ke haq me hai.',
  ),
  و: makeHuruf(
    'و',
    'Wao',
    'Opal',
    '6',
    'Asmani / Opal White & Violet',
    [
      'Aap wafadar, khush-bayan aur pur-tawazun shakhsiyat ke malik hain.',
      'Rishton ko dil se nibhate hain aur sab ka khayal rakhte hain.',
      'Khubsoorati, saadgi aur aman ki qadar karte hain.',
      'Mushkil maamlat ko narmi aur aqalmandi se hal kar lete hain.',
      'Apne kaam me imandari aur lagan rakhte hain.',
    ],
    'Aane wale dinon me rishton me mithas aur zindagi me khush-gawar tabdeeli aayegi. Apne dil ki sun kar musbat qadam uthayein.',
  ),
  ہ: makeHuruf(
    'ہ',
    'Hay',
    'Feroza / Turquoise',
    '5',
    'Ferozi / Sea Blue',
    [
      'Aap halka-phulka mizaj, khush-ikhlaq aur meherban insan hain.',
      'Logon ko hasana aur un ka dil halka karna aap ko acha lagta hai.',
      'Har mahaul me aasani se ghul-mil jate hain.',
      'Aap me creativity aur musbat soch ka khoobsoorat imtizaj hai.',
      'Aman, mohabbat aur dosti ko hamesha tarjeeh dete hain.',
    ],
    'Future me sukoon, ache dost aur naye khushgawar mauqe milne ke imkaan hain. Apni khush-mizaaji aur umeed ko hamesha qayam rakhein.',
  ),
  ء: makeHuruf(
    'ء',
    'Hamza',
    'Yaqoot / Ruby',
    '1',
    'Surkh / Soft Ruby',
    [
      'Aap saaf dil, pur-khuloos aur naye jazbe se bhare hain.',
      'Chhoti shuruat se bade kaam karne ki salahiyat rakhte hain.',
      'Apnon ke sath mohabbat aur izzat se pesh aate hain.',
      'Mushkil waqt me bhi hausla nahi haarte.',
      'Har rishte me sachai aur aetmad ko ahmiyat dete hain.',
    ],
    'Aane wale waqt me naye aaghaz aur musbat taraqqi ke bright asaar hain. Aetmad aur muskurahat ke sath har mauqe ko apnayein.',
  ),
  ی: makeHuruf(
    'ی',
    'Yay',
    'Yaqoot / Ruby',
    '1',
    'Surkh / Ruby Red',
    [
      'Aap dil ke bade, bahadur aur musbat soch ke malik hain.',
      'Yaqeen aur lagan ke sath apni manzil ki taraf badhte hain.',
      'Doston aur ghar walon ke liye hamesha dhaal ban kar khade rehte hain.',
      'Sachai aur izzat-e-nafs aap ke liye sab se upar hai.',
      'Log aap ki himmat aur jazbe se mutasir hote hain.',
    ],
    'Mustaqbil me aap ki koshishein aur himmat bari izzat aur kamyabi layegi. Apne iradon ko mazboot aur lehje ko narm rakhein.',
  ),
  ے: makeHuruf(
    'ے',
    'Bay',
    'Motti / Pearl',
    '2',
    'Safed / Ivory Pearl',
    [
      'Aap narm-dil, pur-sukoon aur khush-aklaq shakhsiyat ke malik hain.',
      'Apnon ki khushi aur ghar ke aman ka bohat khayal rakhte hain.',
      'Aap ki soch saaf, seedhi aur muhabbat se bhari hoti hai.',
      'Sabr aur samajhdari se har masle ka behtar hal nikal lete hain.',
      'Dusron ke liye sukoon aur bharose ka sabab bante hain.',
    ],
    'Aane wale dinon me dil ko sukoon, ghar me khushhali aur barkat ke asaar hain. Apni achai aur musbat umeed ko yun hi barqarar rakhein.',
  ),
};

export const URDU_HURUF_ORDER = Object.keys(URDU_HURUF_MAP);

// Common Pakistani/Urdu names dictionary where Roman spelling hides the real Urdu first letter
const ROMAN_NAME_TO_HURUF: Record<string, string> = {
  // Alif (ا) explicitly matching prompt examples + standard names
  aqsa: 'ا',
  ahmed: 'ا',
  ahmad: 'ا',
  asad: 'ا',
  amna: 'ا',
  amina: 'ا',
  aneesa: 'ا',
  anila: 'ا',
  anam: 'ا',
  anum: 'ا',
  anwar: 'ا',
  akbar: 'ا',
  akram: 'ا',
  amjad: 'ا',
  afzal: 'ا',
  ahsan: 'ا',
  aslam: 'ا',
  asif: 'ا',
  arshad: 'ا',
  arsalan: 'ا',
  areeba: 'ا',
  alisha: 'ا',
  aliza: 'ا',
  amber: 'ا',
  asma: 'ا',
  awais: 'ا',
  ayaz: 'ا',
  ebrahim: 'ا',
  ibrahim: 'ا',
  iftikhar: 'ا',
  ikram: 'ا',
  ilyas: 'ا',
  inam: 'ا',
  iqbal: 'ا',
  iqra: 'ا',
  iram: 'ا',
  irshad: 'ا',
  ishaq: 'ا',
  islam: 'ا',
  ismail: 'ا',
  izhar: 'ا',
  ujala: 'ا',
  umer: 'ع',

  // Ain (ع)
  ali: 'ع',
  alia: 'ع',
  aliya: 'ع',
  alima: 'ع',
  abdul: 'ع',
  abdullah: 'ع',
  abdur: 'ع',
  abid: 'ع',
  abida: 'ع',
  adil: 'ع',
  adnan: 'ع',
  affan: 'ع',
  aisha: 'ع',
  ayesha: 'ع',
  amir: 'ع',
  ameer: 'ع',
  ammar: 'ع',
  ammara: 'ع',
  aqib: 'ع',
  aqeel: 'ع',
  arif: 'ع',
  arifa: 'ع',
  arooj: 'ع',
  arsh: 'ع',
  asim: 'ع',
  ateeq: 'ع',
  atif: 'ع',
  ayman: 'ع',
  aiman: 'ع',
  azam: 'ع',
  azeem: 'ع',
  azhar: 'ع',
  aziz: 'ع',
  azra: 'ع',
  ebad: 'ع',
  ibad: 'ع',
  imran: 'ع',
  inayat: 'ع',
  irfan: 'ع',
  isa: 'ع',
  ishrat: 'ع',
  ismat: 'ع',
  izzat: 'ع',
  omar: 'ع',
  umar: 'ع',
  umair: 'ع',
  usman: 'ع',
  uzma: 'ع',
  uzair: 'ع',
  urwa: 'ع',
  ubaid: 'ع',

  // Hay (ح)
  hafiz: 'ح',
  hafsa: 'ح',
  haider: 'ح',
  hajra: 'ح',
  halima: 'ح',
  hamid: 'ح',
  hamna: 'ح',
  hamza: 'ح',
  hania: 'ح',
  hanif: 'ح',
  hannan: 'ح',
  haris: 'ح',
  hasan: 'ح',
  hassan: 'ح',
  haseeb: 'ح',
  hashim: 'ح',
  hayat: 'ح',
  hina: 'ح',
  heena: 'ح',
  hira: 'ح',
  humaira: 'ح',
  husnain: 'ح',
  hussain: 'ح',
  habib: 'ح',
  hadi: 'ح',
  hakim: 'ح',

  // Hay (ہ)
  haroon: 'ہ',
  huma: 'ہ',
  humayun: 'ہ',
  huda: 'ہ',
  hadia: 'ہ',

  // Say (ث)
  sana: 'ث',
  sanaullah: 'ث',
  samina: 'ث',
  sania: 'ث',
  saqib: 'ث',
  sobia: 'ث',
  samar: 'ث',
  sabit: 'ث',
  surayya: 'ث',
  thaqib: 'ث',

  // Suaad (ص)
  saba: 'ص',
  sabah: 'ص',
  sabiha: 'ص',
  sabir: 'ص',
  saboor: 'ص',
  sadiq: 'ص',
  safa: 'ص',
  safdar: 'ص',
  sagheer: 'ص',
  sahib: 'ص',
  salahuddin: 'ص',
  samad: 'ص',
  sayyam: 'ص',
  siddiq: 'ص',
  siddiqa: 'ص',
  sufi: 'ص',
  sughra: 'ص',

  // Toay (ط)
  taha: 'ط',
  tahir: 'ط',
  tahira: 'ط',
  talha: 'ط',
  tariq: 'ط',
  tayyab: 'ط',
  tayyaba: 'ط',
  tooba: 'ط',
  tuba: 'ط',

  // Zoay (ظ)
  zafar: 'ظ',
  zaheer: 'ظ',
  zahoor: 'ظ',
  zameer: 'ظ',
  zareef: 'ظ',

  // Zaal (ذ)
  zakir: 'ذ',
  zaki: 'ذ',
  zeeshan: 'ذ',
  zeshan: 'ذ',
  zikra: 'ذ',
  zulfiqar: 'ذ',

  // Zuaad (ض)
  zia: 'ض',
  zoha: 'ض',

  // Explicit prompt examples & tricky digraph names
  shazia: 'ش',
  khadija: 'خ',
  chandni: 'چ',
  ghazala: 'غ',
  zhala: 'ژ',
};

function normalizeUrduChar(ch: string): string | null {
  if (ch === 'آ' || ch === 'أ' || ch === 'إ' || ch === 'ٱ') return 'ا';
  if (ch === 'ي' || ch === 'ئ' || ch === 'ى' || ch === 'ې') return 'ی';
  if (ch === 'ك') return 'ک';
  if (ch === 'ه' || ch === 'ھ' || ch === 'ۃ' || ch === 'ة') return 'ہ';
  if (ch === 'ؤ') return 'و';
  if (URDU_HURUF_MAP[ch]) return ch;
  return null;
}

export function resolveFirstUrduHuruf(rawName: string): {
  huruf: string;
  source: UrduHurufResult['source'];
  convertedHint: string;
} {
  // Strip diacritics (tashkeel), tatweel, bidi marks, quotes, spaces
  const cleaned = (rawName || '')
    .replace(/[\u064B-\u065F\u0670\u0640\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim();

  if (!cleaned) {
    throw new Error('Name khaali hai.');
  }

  // 1) Check direct Urdu / Arabic script first
  for (const ch of cleaned) {
    const mapped = normalizeUrduChar(ch);
    if (mapped) {
      return {
        huruf: mapped,
        source: 'urdu_script',
        convertedHint: `${cleaned} → ${URDU_HURUF_MAP[mapped].romanName} (${mapped})`,
      };
    }
  }

  // 2) Roman Urdu name analysis (never raw English A/B/C stone lookup!)
  const firstToken = cleaned
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, '')
    .trim()
    .split(/\s+/)[0];

  if (!firstToken) {
    throw new Error('Baraye meherbani sahi naam likhein.');
  }

  // Dictionary exact match for names whose Urdu first letter differs from naive spelling
  if (ROMAN_NAME_TO_HURUF[firstToken]) {
    const huruf = ROMAN_NAME_TO_HURUF[firstToken];
    return {
      huruf,
      source: 'name_dictionary',
      convertedHint: `${cleaned} → ${URDU_HURUF_MAP[huruf].romanName} (${huruf})`,
    };
  }

  // Digraph rules (longest match first)
  if (firstToken.startsWith('sh')) {
    return { huruf: 'ش', source: 'roman_digraph', convertedHint: `${cleaned} → Sheen (ش)` };
  }
  if (firstToken.startsWith('kh')) {
    return { huruf: 'خ', source: 'roman_digraph', convertedHint: `${cleaned} → Khay (خ)` };
  }
  if (firstToken.startsWith('ch')) {
    return { huruf: 'چ', source: 'roman_digraph', convertedHint: `${cleaned} → Chay (چ)` };
  }
  if (firstToken.startsWith('gh')) {
    return { huruf: 'غ', source: 'roman_digraph', convertedHint: `${cleaned} → Ghain (غ)` };
  }
  if (firstToken.startsWith('zh')) {
    return { huruf: 'ژ', source: 'roman_digraph', convertedHint: `${cleaned} → Jeh (ژ)` };
  }
  if (firstToken.startsWith('ph')) {
    return { huruf: 'پ', source: 'roman_digraph', convertedHint: `${cleaned} → Pay (پ)` };
  }
  if (firstToken.startsWith('th')) {
    return { huruf: 'ت', source: 'roman_digraph', convertedHint: `${cleaned} → Tay (ت)` };
  }
  if (firstToken.startsWith('dh')) {
    return { huruf: 'د', source: 'roman_digraph', convertedHint: `${cleaned} → Daal (د)` };
  }
  if (firstToken.startsWith('bh')) {
    return { huruf: 'ب', source: 'roman_digraph', convertedHint: `${cleaned} → Bay (ب)` };
  }
  if (firstToken.startsWith('jh')) {
    return { huruf: 'ج', source: 'roman_digraph', convertedHint: `${cleaned} → Jeem (ج)` };
  }
  if (firstToken.startsWith('rh')) {
    return { huruf: 'ر', source: 'roman_digraph', convertedHint: `${cleaned} → Ray (ر)` };
  }

  // Single phonetic Urdu mapping (not English A/B/C gemstone mapping)
  const phoneticMap: Record<string, string> = {
    a: 'ا',
    e: 'ا',
    i: 'ا',
    o: 'ا',
    u: 'ا',
    b: 'ب',
    p: 'پ',
    t: 'ت',
    j: 'ج',
    c: 'ک',
    k: 'ک',
    d: 'د',
    r: 'ر',
    z: 'ز',
    s: 'س',
    g: 'گ',
    f: 'ف',
    q: 'ق',
    l: 'ل',
    m: 'م',
    n: 'ن',
    w: 'و',
    v: 'و',
    h: 'ہ',
    y: 'ی',
  };

  const firstChar = firstToken[0];
  const huruf = phoneticMap[firstChar] || 'ا';
  return {
    huruf,
    source: 'roman_phonetic',
    convertedHint: `${cleaned} → ${URDU_HURUF_MAP[huruf].romanName} (${huruf})`,
  };
}

export function generateUrduHurufResult(
  fullName: string,
  overrideHuruf?: string,
): UrduHurufResult {
  const cleanName = fullName.trim();
  if (!cleanName) {
    throw new Error('Baraye meherbani apna Full Name likhein.');
  }

  if (overrideHuruf && URDU_HURUF_MAP[overrideHuruf]) {
    const profile = URDU_HURUF_MAP[overrideHuruf];
    return {
      fullName: cleanName,
      convertedHint: `${cleanName} → ${profile.romanName} (${profile.huruf})`,
      profile,
      source: 'urdu_script',
      disclaimer: ZAICHA_DISCLAIMER,
    };
  }

  const resolved = resolveFirstUrduHuruf(cleanName);
  const profile = URDU_HURUF_MAP[resolved.huruf];
  return {
    fullName: cleanName,
    convertedHint: resolved.convertedHint,
    profile,
    source: resolved.source,
    disclaimer: ZAICHA_DISCLAIMER,
  };
}

export function buildUrduHurufWhatsAppText(result: UrduHurufResult): string {
  const p = result.profile;
  const lines = [
    '✨ *Naam Ke Urdu Huruf Se Gemstone* ✨',
    `Naam: ${result.fullName}`,
    `Pehla Urdu Huruf: ${p.romanName} (${p.huruf})`,
    `Gemstone: ${p.gemstone} (${p.urduStoneName})`,
    `Lucky Number: ${p.luckyNumber} | Lucky Color: ${p.luckyColor}`,
    '',
    `💎 *Is Stone Ka Faida:*`,
    p.benefit,
    '',
    `Pehnne Ka Din: ${p.wearDay}`,
    `Ungli: ${p.wearFinger}`,
    '',
    `🌟 *Personality:*`,
    ...p.personalityPoints.map((pt, i) => `${i + 1}. ${pt}`),
    '',
    `💡 *Future Ke Liye Mashwara:*`,
    p.futureMashwara,
    '',
    `(${result.disclaimer})`,
  ];
  return lines.join('\n');
}

export function buildUrduHurufWhatsAppUrl(result: UrduHurufResult): string {
  return `https://wa.me/?text=${encodeURIComponent(buildUrduHurufWhatsAppText(result))}`;
}
