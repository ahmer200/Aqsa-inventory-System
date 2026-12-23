export interface ZodiacProfile {
  id: string;
  englishName: string;
  romanUrduName: string;
  urduName: string;
  symbol: string;
  dateRange: string;
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
  birthstoneEn: string;
  birthstoneRoman: string;
  birthstoneUr: string;
  stonePrimaryColor: string;
  stoneHighlightColor: string;
  stoneShadowColor: string;
  luckyNumber: string;
  luckyColor: string;
  luckyDay: string;
  stoneBenefit: string;
  wearDay: string;
  wearFinger: string;
  naturePoints: string[];
  pastChallenges: string;
  monthlyPrediction: {
    paisa: string;
    sehat: string;
    kaam: string;
    mohabbat: string;
  };
  yearlyPrediction: string;
  adviceLine: string;
}

export interface ZaichaInput {
  fullName: string;
  dobIso: string; // YYYY-MM-DD
  gender?: 'Male' | 'Female' | '';
  birthTime?: string;
}

export interface ZaichaResult {
  fullName: string;
  dobDisplay: string; // DD/MM/YYYY
  dobIso: string;
  age: number;
  gender?: 'Male' | 'Female' | '';
  birthTime?: string;
  zodiac: ZodiacProfile;
  disclaimer: string;
}

export const ZAICHA_DISCLAIMER = 'Ye sirf tafreeh aur general maloomat ke liye hai.';

export const ZODIAC_SIGNS: ZodiacProfile[] = [
  {
    id: 'aries',
    englishName: 'Aries',
    romanUrduName: 'Hamal',
    urduName: 'حمل',
    symbol: '♈',
    dateRange: '21 March – 19 April',
    startMonth: 3,
    startDay: 21,
    endMonth: 4,
    endDay: 19,
    birthstoneEn: 'Diamond',
    birthstoneRoman: 'Heera',
    birthstoneUr: 'ہیرا',
    stonePrimaryColor: '#dbeafe',
    stoneHighlightColor: '#ffffff',
    stoneShadowColor: '#60a5fa',
    luckyNumber: '9',
    luckyColor: 'Surkh / Red',
    luckyDay: 'Mangal / Tuesday',
    stoneBenefit:
      'Heera (Diamond) ko aetmad (confidence), saaf soch aur kamyabi ki nishani mana jata hai. Ye aap ki himmat aur quwwat-e-iradi ko mazboot banata hai aur zindagi me roshni aur musbat soch lata hai. Is se rishton me bharosa aur faislon me pukhtagi badhti hai.',
    wearDay: 'Jummah (Friday) ya Mangal (Tuesday) subah',
    wearFinger: 'Seedhe hath ki darmiyani ya chhoti ungli ke sath wali ungli (Ring finger)',
    naturePoints: [
      'Aap me qudrati leadership hai aur har kaam aage badh kar karte hain.',
      'Gussa thoda jaldi aa jata hai, lekin dil ke bohat saaf aur narm hain.',
      'Doston aur ghar walon ke liye wafadar aur madadgar rehte hain.',
      'Naye ideas aur challenge ko himmat se qabool karte hain.',
      'Jo than lein usay poora karne ki lagan aur jazba rakhte hain.',
    ],
    pastChallenges:
      'Pichle waqt me aksar aap ko sabr ki kami ya jaldbazi ke faislon ki wajah se thodi rukawat mehsoos hui hogi. Kuch logon par zyada bharosa karne se dil ko thori takleef bhi mili hogi, magar har tajurbe ne aap ko pehle se zyada mazboot aur samajhdar banaya hai.',
    monthlyPrediction: {
      paisa:
        'Aamdani ke naye raaste khulne ke ache imkaan hain. Fuzool kharchi par halka control rakhein to bachat behtar hogi.',
      sehat:
        'Energy level acha rahega aur tazgi mehsoos hogi. Waqt par neend aur halka walk aap ko aur tar-o-taza rakhega.',
      kaam:
        'Kaam aur karobar me aap ki mehnat ko saraha jayega. Naya project ya order milne ka acha waqt hai.',
      mohabbat:
        'Ghar walon aur azizon ke sath waqt guzarne se khushi badhegi. Narmi se baat karne se rishte aur gehre honge.',
    },
    yearlyPrediction:
      'Ye saal aap ke liye taraqqi, naye tajarbaat aur khush-gawar tabdeeliyon ka paigham le kar aaya hai. Kaam aur karobar me pichli mehnat ka meetha phal milne ka waqt hai. Naye log aur ache dost aap ki zindagi me musbat rang bhar sakte hain. Agar aap sabr aur mansoobabandi se qadam badhayein to is saal apne kai bare khwab poore hote dekhenge.',
    adviceLine:
      'Mashwara: Jaldbazi ke bajaye soch samajh kar qadam uthayein — aap ki mehnat zaroor rang layegi.',
  },
  {
    id: 'taurus',
    englishName: 'Taurus',
    romanUrduName: 'Saur',
    urduName: 'ثور',
    symbol: '♉',
    dateRange: '20 April – 20 May',
    startMonth: 4,
    startDay: 20,
    endMonth: 5,
    endDay: 20,
    birthstoneEn: 'Emerald',
    birthstoneRoman: 'Zamurd',
    birthstoneUr: 'زمرد',
    stonePrimaryColor: '#10b981',
    stoneHighlightColor: '#a7f3d0',
    stoneShadowColor: '#065f46',
    luckyNumber: '6',
    luckyColor: 'Sabz / Green',
    luckyDay: 'Jummah / Friday',
    stoneBenefit:
      'Zamurd (Emerald) ko zehni sukoon, barkat aur khushhali ka patthar samjha jata hai. Ye guftagu me narmi aur kaam me tawajjo (focus) badhata hai. Karobar aur taleem me isay musbat aur pur-asar mana jata hai.',
    wearDay: 'Jummah (Friday) ya Budh (Wednesday) subah',
    wearFinger: 'Seedhe hath ki sab se chhoti ungli (Little finger) ya ring finger',
    naturePoints: [
      'Aap pur-sukoon, samajhdar aur zimmedar mizaj ke malik hain.',
      'Mehnat aur sabit-qadmi se har manzil tak pohanchne ki koshish karte hain.',
      'Ghar walon se bohat mohabbat aur un ke aaram ka khayal rakhte hain.',
      'Aasani se bharosa nahi karte, magar jab karein to sacha nibhata hain.',
      'Khubsoorati, saadgi aur achay khane peene ka shauq rakhte hain.',
    ],
    pastChallenges:
      'Guzre waqt me aap ne zimmedariyon ka bojh khamoshi se uthaya hoga. Kai dafa aap ki mehnat ka credit der se mila hoga ya tabdeeliyon ko qabool karne me waqt laga hoga, lekin aap ki mustaqil-mizaji ne har mushkil ko aasani me badal diya.',
    monthlyPrediction: {
      paisa:
        'Maali maamlaat me is mahine istihkam aur behtari ke asaar hain. Purane bache hue kaamon se fayda mil sakta hai.',
      sehat:
        'Tabiyat khush-gawar rahegi aur pur-sukoon neend hasil hogi. Paani zyada peena aur waqt par khana mufeed rahega.',
      kaam:
        'Karobar aur mulazmat me tarteeb aur taraqqi nazar aayegi. Seniors ya gahakon ka bharosa aap par badhega.',
      mohabbat:
        'Rishton me sukoon, samajh-boojh aur apnaiyat badhegi. Chhote se pyar bhare lafz mahaul ko aur khush-gawar banayenge.',
    },
    yearlyPrediction:
      'Ye saal maali istihkam, ghar me khushiyon aur karobari wusat ke liye bohat acha sabit ho sakta hai. Aap ne pichle arsay me jo sabr aur mehnat ki hai us ka acha sila milne ki umeed hai. Ghar ya karobar me koi behtari aur naya saman aane ka imkaan hai. Apne dil ki baat izzat aur narmi se kehne se har rishta mazboot hoga.',
    adviceLine:
      'Mashwara: Nayi tabdeeliyon se na ghabrayein, baaz auqat naya raasta hi behtar manzil tak le jata hai.',
  },
  {
    id: 'gemini',
    englishName: 'Gemini',
    romanUrduName: 'Jauza',
    urduName: 'جوزا',
    symbol: '♊',
    dateRange: '21 May – 20 June',
    startMonth: 5,
    startDay: 21,
    endMonth: 6,
    endDay: 20,
    birthstoneEn: 'Pearl',
    birthstoneRoman: 'Moti',
    birthstoneUr: 'موتی',
    stonePrimaryColor: '#f8fafc',
    stoneHighlightColor: '#ffffff',
    stoneShadowColor: '#94a3b8',
    luckyNumber: '5',
    luckyColor: 'Peela / Yellow & Halka Sabz',
    luckyDay: 'Budh / Wednesday',
    stoneBenefit:
      'Moti (Pearl) ko dil ke sukoon, narmi aur saaf zehan ka patthar mana jata hai. Ye mizaj me thehrao lata hai aur ghabrahat ya bechaini ko kam karne me madadgar samjha jata hai. Rishton me ham-ahangi aur izzat badhata hai.',
    wearDay: 'Peer (Monday) subah',
    wearFinger: 'Seedhe hath ki chhoti ungli (Little finger)',
    naturePoints: [
      'Aap tez zehan, khush-ikhlaq aur guftagu me mahir hain.',
      'Har mahaul me jaldi adjust ho jate hain aur logon ka dil jeet lete hain.',
      'Nayi maloomat seekhne aur tajurba karne ka shauq rakhte hain.',
      'Ek hi waqt me kai kaamon par nazar rakh sakte hain.',
      'Dil ke narm aur dostana mizaj ke hote hain.',
    ],
    pastChallenges:
      'Pichle waqt me zyada sochne (overthinking) ya do options ke darmiyan faisla karne me uljhan rahi hogi. Kabhi kabhi logon ne aap ki narmi ko galat samjha hoga, magar aap ki aqalmandi ne aap ko har baar sahi simt dikhai hai.',
    monthlyPrediction: {
      paisa:
        'Karobari baat-cheet aur naye rabton se aamdani me izafa ho sakta hai. Chhoti bachat par tawajjo dein.',
      sehat:
        'Zehan taza aur jism chust rahega. Rozana thodi der khuli hawa me ghoomna aur aaram karna acha rahega.',
      kaam:
        'Meeting, deal ya kisi naye kaam ke aaghaz ke liye ye mahina acha hai. Aap ke ideas pasand kiye jayenge.',
      mohabbat:
        'Azizon se rabte aur mulaqatein barhein gi. Khush-gawar baat-cheet se dil halka aur khush rahega.',
    },
    yearlyPrediction:
      'Is saal aap ki soch me aur pukhtagi aayegi aur kayi naye darwaze khulenge. Taleem, safar, tijarat ya digital kaam se jude logon ko khaas kamyabi mil sakti hai. Apni salahiyaton ko sahi waqt par istemal karne se aap bada maqam hasil kar sakte hain. Purane doston aur khandan ki duayein aap ke sath rahengi.',
    adviceLine:
      'Mashwara: Ek waqt me ek ahem kaam par poora focus rakhein, kamyabi aap ke qadam choomegi.',
  },
  {
    id: 'cancer',
    englishName: 'Cancer',
    romanUrduName: 'Sartan',
    urduName: 'سرطان',
    symbol: '♋',
    dateRange: '21 June – 22 July',
    startMonth: 6,
    startDay: 21,
    endMonth: 7,
    endDay: 22,
    birthstoneEn: 'Ruby',
    birthstoneRoman: 'Yaqoot',
    birthstoneUr: 'یاقوت',
    stonePrimaryColor: '#e11d48',
    stoneHighlightColor: '#fda4af',
    stoneShadowColor: '#881337',
    luckyNumber: '2',
    luckyColor: 'Safed / White & Silver',
    luckyDay: 'Peer / Monday',
    stoneBenefit:
      'Yaqoot (Ruby) ko muhabbat, hausle aur izzat ki nishani mana jata hai. Ye dil me musbat jazbaat aur khud-aetmadi ko jagata hai. Zindagi ke muqablon me himmat aur jazba qayem rakhne ke liye pasand kiya jata hai.',
    wearDay: 'Itwar (Sunday) ya Peer (Monday) subah',
    wearFinger: 'Seedhe hath ki ring finger (Anamika)',
    naturePoints: [
      'Aap nihayat hamdard, khayal rakhne wale aur wafadar insan hain.',
      'Ghar aur khandan aap ki zindagi ki sab se badi taaqat hote hain.',
      'Aap ki intuition (dil ki aawaz) aksar sach sabit hoti hai.',
      'Bina bataye logon ki zaroorat aur ehsaas samajh lete hain.',
      'Purani achhi yaadon aur rishton ki qadar karte hain.',
    ],
    pastChallenges:
      'Pichle daur me jazbati hasasiyat (sensitivity) ki wajah se chhoti si baat bhi dil par lag gayi hogi. Aap ne aksar dusron ki khushi ko apni khushi se pehle rakha, jisse kabhi thakawat mehsoos hui — lekin aap ka acha kirdar hamesha aap ki pehchan raha.',
    monthlyPrediction: {
      paisa:
        'Aamdani aur kharch me khoob-soorat tawazun rahega. Ghar ke liye kisi ahem khareedari ka mauqa ban sakta hai.',
      sehat:
        'Dil ko sukoon milega aur tabiyat behtar rahegi. Ghar ka saaf khana aur sukoon bhari neend aap ke liye best hai.',
      kaam:
        'Kaam ki jagah par aap ki imandari aur lagan ki tareef hogi. Purane rukey kaam aage badh sakte hain.',
      mohabbat:
        'Khandan aur qareebi rishton me pyar aur samajh badhegi. Ghar ka mahaul pur-aman aur khushgawar rahega.',
    },
    yearlyPrediction:
      'Ye saal aap ke ghar aur dil dono me sukoon aur barkat lane wala hoga. Jo arman aap ne pichle arsay se dil me rakhe thay un ke poore hone ke ache asaar hain. Kaam me istihkam aur apnon ka bharpoor sath milega. Apne jazbaat ko musbat simt me lagayein to ye saal yaadgar ban sakta hai.',
    adviceLine:
      'Mashwara: Dusron ki fikr ke sath sath apni khushi aur sukoon ka bhi poora khayal rakhein.',
  },
  {
    id: 'leo',
    englishName: 'Leo',
    romanUrduName: 'Asad',
    urduName: 'اسد',
    symbol: '♌',
    dateRange: '23 July – 22 August',
    startMonth: 7,
    startDay: 23,
    endMonth: 8,
    endDay: 22,
    birthstoneEn: 'Peridot',
    birthstoneRoman: 'Zabarjad',
    birthstoneUr: 'زبرجد',
    stonePrimaryColor: '#84cc16',
    stoneHighlightColor: '#ecfccb',
    stoneShadowColor: '#3f6212',
    luckyNumber: '1',
    luckyColor: 'Sunehri / Gold & Orange',
    luckyDay: 'Itwar / Sunday',
    stoneBenefit:
      'Zabarjad (Peridot) ko roshni, khushhali aur aetmad ka patthar kaha jata hai. Ye dil me umeed, sukoon aur musbat energy badhata hai. Aap ke mizaj me tawazun aur shaan-o-shaukat ko khubsoorati se sanwarta hai.',
    wearDay: 'Itwar (Sunday) ya Jumerat (Thursday) subah',
    wearFinger: 'Seedhe hath ki ring finger ya chhoti ungli',
    naturePoints: [
      'Aap badon jaisa dil, shandar shakhsiyat aur qudrati waqar rakhte hain.',
      'Himmat aur aetmad ke sath har kaam ki qiyadat karte hain.',
      'Sakhawat (dene ka jazba) aur apnon ka sath dena aap ki khoobi hai.',
      'Izzat-e-nafs aap ko bohat aziz hai aur jhoot pasand nahi.',
      'Gussa aane par bhi jaldi maaf kar dete hain aur dil me ranjish nahi rakhte.',
    ],
    pastChallenges:
      'Guzre waqt me aap ne kai dafa akele hi badi zimmedariyan sambhali hongi. Kabhi kabhi umeed ke mutabiq taarif ya sath na milne par halka sa malaal hua hoga, magar aap ki bahaduri aur khud-aetmadi ne har baar aap ko aage badhaya.',
    monthlyPrediction: {
      paisa:
        'Aamdani me behtari aur barkat ke bright imkaan hain. Kisi achi deal ya naye mauqe se fayda mil sakta hai.',
      sehat:
        'Jism me chusti aur zehan me tazgi rahegi. Subah ki dhoop aur halka warzish aap ko aur active rakhegi.',
      kaam:
        'Aap ki mehnat aur leadership sab ki nazar me aayegi. Naam, izzat aur taraqqi ke liye behtareen mahina hai.',
      mohabbat:
        'Apnon ki mohabbat aur tawajjo hasil hogi. Khush-mizaaji aur tareef se rishton me nayi roshni aayegi.',
    },
    yearlyPrediction:
      'Ye saal aap ke liye chamakne aur apni pehchan mazboot karne ka saal hai. Kaam aur karobar me badi kamyabiyan aur izzat milne ke ache asaar hain. Jo mehnat aap ne khamoshi se ki hai, ab us ka nateeja samne aa sakta hai. Musbat soch aur naye mansoobon ke sath aage badhein, waqt aap ka sath dega.',
    adviceLine:
      'Mashwara: Apni taaqat ke sath narmi aur inkisari ko jod lein — log hamesha aap ki izzat karenge.',
  },
  {
    id: 'virgo',
    englishName: 'Virgo',
    romanUrduName: 'Sunbula',
    urduName: 'سنبلہ',
    symbol: '♍',
    dateRange: '23 August – 22 September',
    startMonth: 8,
    startDay: 23,
    endMonth: 9,
    endDay: 22,
    birthstoneEn: 'Sapphire',
    birthstoneRoman: 'Neelam',
    birthstoneUr: 'نیلم',
    stonePrimaryColor: '#2563eb',
    stoneHighlightColor: '#93c5fd',
    stoneShadowColor: '#1e3a8a',
    luckyNumber: '5',
    luckyColor: 'Gehra Neela / Navy Blue',
    luckyDay: 'Budh / Wednesday',
    stoneBenefit:
      'Neelam (Sapphire) ko aqalmandi, focus aur sabr ki alamat mana jata hai. Ye soch ko saaf aur mansoobabandi ko mazboot karta hai. Kaam me barkat aur qismat me musbat behtari ke liye mashhoor hai.',
    wearDay: 'Hafta (Saturday) ya Budh (Wednesday) subah',
    wearFinger: 'Seedhe hath ki darmiyani ungli (Middle finger)',
    naturePoints: [
      'Aap safai-pasand, nazm-o-zabt (discipline) aur bareek-been hain.',
      'Har kaam ko saleeqe aur imandari se poora karne ki koshish karte hain.',
      'Aap ka zehan tezi se hal dhoondh leta hai aur mashwara qeemti hota hai.',
      'Bina shor machaye khamoshi se dusron ki madad karte hain.',
      'Fuzool dikhawe ke bajaye saadgi aur haqeeqat ko pasand karte hain.',
    ],
    pastChallenges:
      'Pichle waqt me perfection ke chakkar me aap ne khud par zaroorat se zyada zimmedari le li hogi. Chhoti galtiyon ko lekar khud se sakht hona bhi thakawat ka sabab bana hoga, lekin aap ke saleeqe aur tajurbe ne aap ko hamesha kamyab rakha.',
    monthlyPrediction: {
      paisa:
        'Hisaab-kitab aur bachat me acha tawazun rahega. Soch samajh kar kiye gaye faisle fayda denge.',
      sehat:
        'Routine behtar rakhne se tazgi aur sukoon milega. Halki neend aur waqt par khane ki aadat mufeed hai.',
      kaam:
        'Mushkil aur bareek kaam is mahine aasani se mukammal honge. Karobar ya office me aap par aetmad badhega.',
      mohabbat:
        'Khandan aur doston ke sath sakoon bhara waqt milega. Khamosh muhabbat aur khidmat aap ko aziz banayegi.',
    },
    yearlyPrediction:
      'Ye saal aap ke mansoobon ke rang lane aur taraqqi ke naye raaste khulne ka saal hai. Aap ki bareek-beeni aur imandari aap ko bheed se alag muqam dilayegi. Maali halat me gradual aur pakki behtari ke asaar hain. Thoda waqt apne shauq aur aaram ko bhi dein to zindagi aur khoob-soorat ho jayegi.',
    adviceLine:
      'Mashwara: Har cheez ke perfect hone ka intezar na karein, chhote qadam se aaghaz karna hi asli kamyabi hai.',
  },
  {
    id: 'libra',
    englishName: 'Libra',
    romanUrduName: 'Meezan',
    urduName: 'میزان',
    symbol: '♎',
    dateRange: '23 September – 22 October',
    startMonth: 9,
    startDay: 23,
    endMonth: 10,
    endDay: 22,
    birthstoneEn: 'Opal',
    birthstoneRoman: 'Opal / Dudhiya',
    birthstoneUr: 'اوپل',
    stonePrimaryColor: '#f5d0fe',
    stoneHighlightColor: '#ffffff',
    stoneShadowColor: '#a855f7',
    luckyNumber: '6',
    luckyColor: 'Gulabi / Pink & Asmani',
    luckyDay: 'Jummah / Friday',
    stoneBenefit:
      'Opal ko khoobsoorati, khush-naseebi aur tawazun ka patthar samjha jata hai. Ye dil me khushi, creativity aur rishton me mithas badhata hai. Zindagi me musbat soch aur sukoon lane ke liye pasand kiya jata hai.',
    wearDay: 'Jummah (Friday) subah',
    wearFinger: 'Seedhe hath ki ring finger ya darmiyani ungli',
    naturePoints: [
      'Aap insaf-pasand, narm-go aur sab ka khayal rakhne wale hain.',
      'Jhagde ke bajaye sulah aur muhabbat se maslay hal karte hain.',
      'Aap ka zauq (taste) aur khubsoorati ki samajh bohat achi hai.',
      'Log aap ki majlis me aaram aur khushi mehsoos karte hain.',
      'Har pehlu ko dekh kar tawazun ke sath faisla karte hain.',
    ],
    pastChallenges:
      'Pichle daur me sab ko khush rakhne ki koshish me aap ne apni pasand ko peeche chhor diya hoga. Kabhi do raaston me se ek chunna mushkil laga hoga, magar aap ki narmi aur khoob-soorat mizaj ne hamesha ache rishte banaye rakhe.',
    monthlyPrediction: {
      paisa:
        'Aamdani me behtari aur naye shaan-dar mauqe mil sakte hain. Zaroorat aur shauq me balance rakhein.',
      sehat:
        'Mahaul khush-gawar rahega aur zehan halka mehsoos hoga. Relaxing music aur sukoon bhari neend behtar rahegi.',
      kaam:
        'Teamwork aur partnership ke kaamon me khaas kamyabi ke imkaan hain. Naye gahak ya dost jud sakte hain.',
      mohabbat:
        'Rishton me mithas, izzat aur mohabbat badhegi. Khush-gawar mulaqaton se dil bagh-bagh hoga.',
    },
    yearlyPrediction:
      'Ye saal rishton, sharakat (partnership) aur zindagi me naye rang bharne ke liye bohat acha hai. Aap ke ache akhlaq ki wajah se kayi mushkil kaam aasani se ban jayenge. Karobar aur ghar dono me khoob-soorat tawazun qayem hoga. Khud par bharosa rakh kar waqt par faisla karna aap ko badi kamyabi dilayega.',
    adviceLine:
      'Mashwara: Sab ka khayal zaroor rakhein, magar apni haan aur na ko waqt par izzat ke sath kehna seekhein.',
  },
  {
    id: 'scorpio',
    englishName: 'Scorpio',
    romanUrduName: 'Aqrab',
    urduName: 'عقرب',
    symbol: '♏',
    dateRange: '23 October – 21 November',
    startMonth: 10,
    startDay: 23,
    endMonth: 11,
    endDay: 21,
    birthstoneEn: 'Topaz',
    birthstoneRoman: 'Pukhraj',
    birthstoneUr: 'پکھراج',
    stonePrimaryColor: '#f59e0b',
    stoneHighlightColor: '#fef08a',
    stoneShadowColor: '#92400e',
    luckyNumber: '9',
    luckyColor: 'Gehra Surkh / Maroon',
    luckyDay: 'Mangal / Tuesday',
    stoneBenefit:
      'Pukhraj (Topaz) ko quwwat, izzat aur kamyabi ka patthar mana jata hai. Ye gussa aur bechaini ko narmi me badalne aur zehni taaqat badhane me madadgar samjha jata hai. Barkat aur maali taraqqi ke liye bhi pasand kiya jata hai.',
    wearDay: 'Jumerat (Thursday) ya Mangal (Tuesday) subah',
    wearFinger: 'Seedhe hath ki shahadat wali ungli (Index finger)',
    naturePoints: [
      'Aap nihayat gehre, pur-azm aur mazboot irade wale insan hain.',
      'Jo kaam shuru karein us ki teh tak pohanch kar poora karte hain.',
      'Dil ke bohat wafadar aur apnon ki hifazat karne wale hain.',
      'Logon ki niyat aur haqeeqat ko jaldi bhaanp lete hain.',
      'Mushkil waqt me ghabrate nahi, khamoshi se muqabla karte hain.',
    ],
    pastChallenges:
      'Guzre arsay me aap ne bohat si baatein apne dil me hi rakhi hongi aur kisi ko apni pareshani nahi dikhai hogi. Kabhi bharose me thodi mayusi bhi aayi hogi, lekin har imtihan ne aap ko aur gehra, tajurbekar aur kamyab insan banaya.',
    monthlyPrediction: {
      paisa:
        'Aap ki lagan aur samajhdari se maali halat behtar hogi. Ruke hue paise ya purane kaam se umeed jaag sakti hai.',
      sehat:
        'Andarooni himmat aur energy achi rahegi. Thoda waqt sukoon aur gehri saans ki mashq ko dein.',
      kaam:
        'Deep planning aur research wale kaamon me shandar natije milenge. Muqable me aap aage rahenge.',
      mohabbat:
        'Sache aur qareebi rishton me gehrai aur aetmad badhega. Dil ki baat khul kar kehne se galat-fehmiyan door hongi.',
    },
    yearlyPrediction:
      'Ye saal aap ke liye musbat tabdeeli, naye aaghaz aur mazboot kamyabiyon ka paigham lata hai. Purani rukawatein ahista ahista khatam hongi aur aap ka waqar aur badhega. Maali aur karobari satah par smart faislon se bada fayda ho sakta hai. Apnon par thoda aur bharosa karein, zindagi aur haseen lagegi.',
    adviceLine:
      'Mashwara: Purani baaton ko dil se azaad kar dein, aane wala kal aap ke liye behtareen mauqe la raha hai.',
  },
  {
    id: 'sagittarius',
    englishName: 'Sagittarius',
    romanUrduName: 'Qaus',
    urduName: 'قوس',
    symbol: '♐',
    dateRange: '22 November – 21 December',
    startMonth: 11,
    startDay: 22,
    endMonth: 12,
    endDay: 21,
    birthstoneEn: 'Turquoise',
    birthstoneRoman: 'Feroza',
    birthstoneUr: 'فیروزہ',
    stonePrimaryColor: '#06b6d4',
    stoneHighlightColor: '#a5f3fc',
    stoneShadowColor: '#155e75',
    luckyNumber: '3',
    luckyColor: 'Jamni / Purple & Blue',
    luckyDay: 'Jumerat / Thursday',
    stoneBenefit:
      'Feroza (Turquoise) ko safar me khair, khush-naseebi aur dosti ka patthar mana jata hai. Ye dil me itminan, himmat aur rohani sukoon badhata hai. Nazar aur buri soch se bachao ke liye bhi rivayati tor par pasand kiya jata hai.',
    wearDay: 'Jumerat (Thursday) ya Jummah (Friday) subah',
    wearFinger: 'Seedhe hath ki darmiyani ya index finger',
    naturePoints: [
      'Aap azaad-khayal, pur-umeed aur hamesha muskurane wale hain.',
      'Sach bolne aur imandari se jeene ko tarjeeh dete hain.',
      'Nayi jaghein ghoomne aur naya ilm seekhne ka shauq rakhte hain.',
      'Mushkil mahol me bhi achai aur umeed dhoondh lete hain.',
      'Mehman-nawaz aur khule dil ke malik hote hain.',
    ],
    pastChallenges:
      'Pichle waqt me pabandiyon ya sust raftaar haalat ne aap ko thoda bechain kiya hoga. Kabhi kabhi seedhi baat kehne se kuch log naraz bhi hue honge, magar aap ki saaf-niyati hamesha aap ke kaam aayi hai.',
    monthlyPrediction: {
      paisa:
        'Aamdani ke ache asaar hain aur safar ya naye rabte se fayda ho sakta hai. Investment soch samajh kar karein.',
      sehat:
        'Josh aur jazba buland rahega. Outdoor activity aur halki walk aap ko behtareen energy degi.',
      kaam:
        'Naye project, taleem ya karobari expansion ke liye shandar mahina hai. Qismat aap ka sath degi.',
      mohabbat:
        'Dosti aur pyar me tazgi aur hasi-mazaaq badhega. Ek acha safar ya mulaqat yaadgar ban sakti hai.',
    },
    yearlyPrediction:
      'Ye saal safar, seekhne, naye tajurbaat aur barkat se bhara rahega. Aap ka pur-umeed jazba kayi mushkil darwazon ko khol dega. Karobar aur ilm dono me aage badhne ke sunehri mauqe milenge. Apni mehnat aur duayon ka silsila jari rakhein, nateeja bohat khush-gawar hoga.',
    adviceLine:
      'Mashwara: Bare khwab zaroor dekhein aur unhein chhote rozana ke qadmon se haqeeqat banayein.',
  },
  {
    id: 'capricorn',
    englishName: 'Capricorn',
    romanUrduName: 'Jadi',
    urduName: 'جدی',
    symbol: '♑',
    dateRange: '22 December – 19 January',
    startMonth: 12,
    startDay: 22,
    endMonth: 1,
    endDay: 19,
    birthstoneEn: 'Garnet',
    birthstoneRoman: 'Garnet / Tamra',
    birthstoneUr: 'گارنیٹ',
    stonePrimaryColor: '#9f1239',
    stoneHighlightColor: '#fb7185',
    stoneShadowColor: '#4c0519',
    luckyNumber: '8',
    luckyColor: 'Bhura / Brown & Black',
    luckyDay: 'Hafta / Saturday',
    stoneBenefit:
      'Garnet ko mustaqil-mizaji, tahammul aur kamyabi ka patthar kaha jata hai. Ye mehnat me lagan aur thakawat ke bawajood himmat banaye rakhne me madadgar samjha jata hai. Zindagi me aetmad aur istihkam lata hai.',
    wearDay: 'Hafta (Saturday) subah',
    wearFinger: 'Seedhe hath ki darmiyani ya ring finger',
    naturePoints: [
      'Aap nihayat mehnati, sabir aur zimmedari nibhane wale insan hain.',
      'Chhoti baat ke bajaye lamba maqsad aur pakki buniyad dekhte hain.',
      'Waqt aur waday ki pabandi aap ki shandar pehchan hai.',
      'Aap ke faisle haqeeqat par mabni aur samajhdari bhare hote hain.',
      'Upar se sanjeeda magar andar se apnon ke liye bohat narm hain.',
    ],
    pastChallenges:
      'Guzre waqt me aap ne badi zimmedariyan utha kar sakht mehnat ki hogi aur kai dafa aaram ko bhi qurban kiya hoga. Taraqqi thodi ahista zaroor lagi hogi, magar aap ki pakki buniyad ki wajah se ab kamyabi mazboot hai.',
    monthlyPrediction: {
      paisa:
        'Sangeen aur samajhdari bhari planning se bachat aur aamdani dono me behtari aayegi.',
      sehat:
        'Halki thakawat door karne ke liye waqt par aaram aur sukoon bhari neend bohat faida degi.',
      kaam:
        'Zimmedariyon ke sath izzat aur maqam bhi badhega. Aap ke tajurbe se log faida uthayenge.',
      mohabbat:
        'Rishton me pakkapan aur bharosa mazboot hoga. Apnon ko thoda izafi waqt dena mahaul ko khushgawar banayega.',
    },
    yearlyPrediction:
      'Ye saal pichli kayi saalon ki mehnat ka phal sametne ka saal hai. Karobar, jaidad ya career me badi aur mustaqil taraqqi ke asaar hain. Aap ka sabr aur discipline aap ko unchayiyon par le jayega. Kaam ke sath sath ghar aur apni muskurahat ko bhi ahmiyat dein.',
    adviceLine:
      'Mashwara: Apni kamyabiyon ka jashn manana na bhoolein, aap ne waqai bohat mehnat ki hai.',
  },
  {
    id: 'aquarius',
    englishName: 'Aquarius',
    romanUrduName: 'Dalv',
    urduName: 'دلو',
    symbol: '♒',
    dateRange: '20 January – 18 February',
    startMonth: 1,
    startDay: 20,
    endMonth: 2,
    endDay: 18,
    birthstoneEn: 'Amethyst',
    birthstoneRoman: 'Jamunia',
    birthstoneUr: 'جامنیا',
    stonePrimaryColor: '#9333ea',
    stoneHighlightColor: '#e9d5ff',
    stoneShadowColor: '#581c87',
    luckyNumber: '4',
    luckyColor: 'Asmani / Electric Blue',
    luckyDay: 'Hafta / Saturday',
    stoneBenefit:
      'Jamunia (Amethyst) ko zehni sukoon, rohaniat aur gehri soch ka patthar mana jata hai. Ye fikar aur bechaini ko kam kar ke dil ko itminan deta hai. Naye ideas aur behtar faisla-sazi me isay khaas pasand kiya jata hai.',
    wearDay: 'Hafta (Saturday) ya Jumerat (Thursday) subah',
    wearFinger: 'Seedhe hath ki darmiyani ungli (Middle finger)',
    naturePoints: [
      'Aap alag soch, naye khayalaat aur jadeed ideas ke malik hain.',
      'Insaniyat aur bhalai ka jazba aap ke dil me gehra hai.',
      'Sab ke sath ache se pesh aate hain aur bhed-bhav pasand nahi karte.',
      'Apni azaadi aur izzat-e-nafs ko bohat ahmiyat dete hain.',
      'Dosti nibhane me lajawab aur achay mashwara dene wale hain.',
    ],
    pastChallenges:
      'Pichle waqt me aksar aap ki soch waqt se aage hone ki wajah se kuch logon ne aap ko der se samjha hoga. Aap ne kai dafa akele hi apna raasta banaya hai, magar aap ki munfarid (unique) pehchan hamesha aap ki sab se badi taaqat rahi.',
    monthlyPrediction: {
      paisa:
        'Naye ideas, technology ya creative kaam se aamdani ke ache imkaan hain. Purani planning kaam aayegi.',
      sehat:
        'Zehan taza aur pur-sukoon rahega. Screen time thoda kam rakh kar achi neend lena mufeed hai.',
      kaam:
        'Naye doston aur team ke sath mil kar bare maqasid poore honge. Aap ke ideas ki qadar hogi.',
      mohabbat:
        'Dosti aur apnaiyat me khushi badhegi. Naye logon se achi mulaqat aur musbat rabte banenge.',
    },
    yearlyPrediction:
      'Ye saal naye tajurbaat, jadeed taraqqi aur khush-gawar tabdeeliyon se bhara hua hai. Aap ke naye khayalaat aur mehnat mil kar shandar natije dikhayegi. Samaji aur karobari daire me aap ka naam aur pehchan aur barhegi. Apne dil aur dimagh dono ki sun kar aage badhein.',
    adviceLine:
      'Mashwara: Apni munfarid soch par bharosa rakhein, duniya ko naye ideas ki zaroorat hoti hai.',
  },
  {
    id: 'pisces',
    englishName: 'Pisces',
    romanUrduName: 'Hoot',
    urduName: 'حوت',
    symbol: '♓',
    dateRange: '19 February – 20 March',
    startMonth: 2,
    startDay: 19,
    endMonth: 3,
    endDay: 20,
    birthstoneEn: 'Aquamarine',
    birthstoneRoman: 'Aquamarine / Beroj',
    birthstoneUr: 'آکوامیرین',
    stonePrimaryColor: '#2dd4bf',
    stoneHighlightColor: '#ccfbf1',
    stoneShadowColor: '#115e59',
    luckyNumber: '7',
    luckyColor: 'Halka Sabz / Sea Green',
    luckyDay: 'Jumerat / Thursday',
    stoneBenefit:
      'Aquamarine ko samandar jese sukoon, saaf dil aur rohani itminan ka patthar mana jata hai. Ye khauf aur uljhan ko kam kar ke dil me tazgi aur aetmad jagata hai. Guftagu me shistaagi aur rishton me mohabbat badhata hai.',
    wearDay: 'Jumerat (Thursday) ya Peer (Monday) subah',
    wearFinger: 'Seedhe hath ki ring finger ya chhoti ungli',
    naturePoints: [
      'Aap bohat narm-dil, reham-dil aur khush-ikhlaq insan hain.',
      'Aap me fanni (artistic) zauq aur gehri samajh-boojh hoti hai.',
      'Dusron ka dard jaldi mehsoos kar ke madad ko aage badhte hain.',
      'Aap ka dil saaf aur muhabbat bhara hai, jhagde se door rehte hain.',
      'Khwabon aur umeedon se bhari khoob-soorat soch rakhte hain.',
    ],
    pastChallenges:
      'Pichle daur me apni acchai aur sachaai ki wajah se kai dafa aap ne dusron ko bohat zyada mauqe diye honge. Jazbati bojh kabhi thakawat ka sabab bana hoga, magar aap ki duayein aur narm dil hamesha aap ko aman me rakhta hai.',
    monthlyPrediction: {
      paisa:
        'Aamdani me barkat aur sukoon rahega. Kisi meherban shakhs ya purane kaam se madad mil sakti hai.',
      sehat:
        'Dil ko sukoon milega aur tabiyat behtar rahegi. Subah ki taza hawa aur paani aap ko freshness dega.',
      kaam:
        'Creative aur soch samajh kar kiye gaye kaam me shandar izzat milegi. Duaon se kaam asaan honge.',
      mohabbat:
        'Rishton me muhabbat, hamdardi aur mithas barhegi. Apnon ki dua aur sath aap ko khush rakhega.',
    },
    yearlyPrediction:
      'Ye saal rohani sukoon, dil ke arman poore hone aur nayi kamyabiyon ka saal hai. Jo narm-dili aur acchai aap ne baanti hai, ab us ka meetha sila milne ka waqt hai. Karobar aur ghar dono me barkat aur aman ke asaar hain. Apne khwabon ke sath thodi practical planning jod dein to har manzil qareeb aa jayegi.',
    adviceLine:
      'Mashwara: Apni narm-dili ko kabhi kamzori na samjhein — yahi aap ki sab se badi khubsoorti aur taaqat hai.',
  },
];

export function getZodiacFromDOB(month: number, day: number): ZodiacProfile {
  const md = month * 100 + day;
  if (md >= 321 && md <= 419) return ZODIAC_SIGNS[0]; // Aries
  if (md >= 420 && md <= 520) return ZODIAC_SIGNS[1]; // Taurus
  if (md >= 521 && md <= 620) return ZODIAC_SIGNS[2]; // Gemini
  if (md >= 621 && md <= 722) return ZODIAC_SIGNS[3]; // Cancer
  if (md >= 723 && md <= 822) return ZODIAC_SIGNS[4]; // Leo
  if (md >= 823 && md <= 922) return ZODIAC_SIGNS[5]; // Virgo
  if (md >= 923 && md <= 1022) return ZODIAC_SIGNS[6]; // Libra
  if (md >= 1023 && md <= 1121) return ZODIAC_SIGNS[7]; // Scorpio
  if (md >= 1122 && md <= 1221) return ZODIAC_SIGNS[8]; // Sagittarius
  if (md >= 1222 || md <= 119) return ZODIAC_SIGNS[9]; // Capricorn
  if (md >= 120 && md <= 218) return ZODIAC_SIGNS[10]; // Aquarius
  return ZODIAC_SIGNS[11]; // Pisces
}

export function calculateAgeFromIso(dobIso: string, refDate: Date = new Date()): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dobIso || '').trim());
  if (!match) return 0;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  let age = refDate.getFullYear() - year;
  const refMonth = refDate.getMonth() + 1;
  const refDay = refDate.getDate();
  if (refMonth < month || (refMonth === month && refDay < day)) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function formatIsoToDDMMYYYYSlash(dobIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dobIso || '').trim());
  if (!match) return dobIso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function generateZaichaResult(
  input: ZaichaInput,
  refDate: Date = new Date(),
): ZaichaResult {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((input.dobIso || '').trim());
  if (!match) {
    throw new Error('Invalid Date of Birth format. Expected YYYY-MM-DD.');
  }
  const month = Number(match[2]);
  const day = Number(match[3]);
  const zodiac = getZodiacFromDOB(month, day);
  return {
    fullName: input.fullName.trim(),
    dobDisplay: formatIsoToDDMMYYYYSlash(input.dobIso),
    dobIso: input.dobIso.trim(),
    age: calculateAgeFromIso(input.dobIso, refDate),
    gender: input.gender || '',
    birthTime: (input.birthTime || '').trim(),
    zodiac,
    disclaimer: ZAICHA_DISCLAIMER,
  };
}

export function buildZaichaWhatsAppText(result: ZaichaResult): string {
  const z = result.zodiac;
  const lines = [
    '✨ *Birthstone & Zaicha* ✨',
    `Name: ${result.fullName}`,
    `DOB: ${result.dobDisplay} (Age: ${result.age} Saal)`,
    `Star: ${z.englishName} / ${z.romanUrduName} (${z.urduName}) ${z.symbol}`,
    `Birthstone: ${z.birthstoneEn} / ${z.birthstoneRoman} (${z.birthstoneUr})`,
    `Lucky Number: ${z.luckyNumber} | Color: ${z.luckyColor} | Day: ${z.luckyDay}`,
    '',
    `💎 *Birthstone Faida:* ${z.stoneBenefit}`,
    `Pehnne Ka Din: ${z.wearDay}`,
    `Ungli: ${z.wearFinger}`,
    '',
    `🌟 *Prediction (Is Mahine):*`,
    `• Paisa: ${z.monthlyPrediction.paisa}`,
    `• Sehat: ${z.monthlyPrediction.sehat}`,
    `• Kaam: ${z.monthlyPrediction.kaam}`,
    `• Mohabbat: ${z.monthlyPrediction.mohabbat}`,
    '',
    `📅 *Is Saal Ki Prediction:* ${z.yearlyPrediction}`,
    '',
    `💡 ${z.adviceLine}`,
    '',
    `(${result.disclaimer})`,
  ];
  return lines.join('\n');
}

export function buildZaichaWhatsAppUrl(result: ZaichaResult): string {
  return `https://wa.me/?text=${encodeURIComponent(buildZaichaWhatsAppText(result))}`;
}
