import type { PartyRecord } from '../types/abms';

export const NA_GEMS_PARTIES_SYNC_KEY = 'abms_na_gems_31_parties_20261228_v1';

/**
 * Official 31 customer parties strictly for N.A Gems (`na_gems` Owner workspace).
 * NEVER added to any other company/workspace.
 * Mohammadi Nagina House (#18 Singhar Center & #19 Tariq Bhai) are kept strictly separate.
 */
export const NA_GEMS_31_PARTIES: readonly PartyRecord[] = [
  {
    id: 'party_na_01_si_gems',
    type: 'customer',
    name: 'S.I Gems',
    billingAddress:
      'Shop # 8, Al-Jaleel Jeweller Center, Near New Jeweller Center, Raja Gazanfar Ali Road, Saddar, Karachi',
    city: 'Karachi',
    phone: '021-35215700, 0322-2807680',
    openingBalance: 0,
  },
  {
    id: 'party_na_02_new_karachi_gem',
    type: 'customer',
    name: 'New Karachi Gem',
    billingAddress: 'Gali # 6, Corner Block # 3, Sarafa Bazaar, Sargodha',
    city: 'Sargodha',
    phone: '048-3728916, 0321-2865998',
    openingBalance: 0,
  },
  {
    id: 'party_na_03_mr_sajid_diamond_nagina_house',
    type: 'customer',
    name: 'Mr. Sajid, Diamond Nagina House',
    billingAddress: 'Machli Bazaar, Bahawalpur',
    city: 'Bahawalpur',
    phone: '0621-881148, 0300-6807557',
    openingBalance: 0,
  },
  {
    id: 'party_na_04_mr_bashir_chelai_jarai_maker',
    type: 'customer',
    name: 'Mr. Bashir Chelai Jarai Maker',
    billingAddress: 'Sarafa Bazaar, Mukheya Wali Gali, Front of Shabir Water Filter, Bahawalpur',
    city: 'Bahawalpur',
    phone: '0321-6818336, 0323-6877337',
    openingBalance: 0,
  },
  {
    id: 'party_na_05_faheem_ahmed_nagina_house',
    type: 'customer',
    name: 'Faheem Ahmed Nagina House',
    billingAddress: 'Taj Market, Main Sarafa Bazaar, Multan',
    city: 'Multan',
    phone: '061-4511946, 0300-6373107',
    openingBalance: 0,
  },
  {
    id: 'party_na_06_irfan_jawaid_nagina_house',
    type: 'customer',
    name: 'Irfan Jawaid Nagina House',
    billingAddress: 'Shop # 1681, Sarafa Bazaar, Androon Pak Gate, Multan',
    city: 'Multan',
    phone: '061-4513448',
    openingBalance: 0,
  },
  {
    id: 'party_na_07_geo_nagina_house',
    type: 'customer',
    name: 'Geo Nagina House',
    billingAddress: 'Galee Pungran Wale, Near Saleem Kanday Wala, Sarafa Bazaar, Multan',
    city: 'Multan',
    phone: '061-8123577, 0300-7338847',
    openingBalance: 0,
  },
  {
    id: 'party_na_08_khuram_shafique_kundan_nagina_house',
    type: 'customer',
    name: 'Khuram Shafique Kundan Nagina House',
    billingAddress: 'Gali Banjaraan Wali, Sarafa Bazaar, Androon Pak Gate, Multan',
    city: 'Multan',
    phone: '0321-6344381',
    openingBalance: 0,
  },
  {
    id: 'party_na_09_fancy_nagina_house',
    type: 'customer',
    name: 'Fancy Nagina House',
    billingAddress: 'Sarafa Bazaar, Androon Pak Gate, Multan',
    city: 'Multan',
    phone: '061-4580466, 0300-7380277',
    openingBalance: 0,
  },
  {
    id: 'party_na_10_shahzad_kundan_nagina_house',
    type: 'customer',
    name: 'Shahzad Kundan Nagina House',
    billingAddress: 'Shop # 4, Hakeem Siddique Market, Androon Pak Gate, Multan',
    city: 'Multan',
    phone: '0321-6368596',
    openingBalance: 0,
  },
  {
    id: 'party_na_11_farhan_jawaid_nagina_moti_house',
    type: 'customer',
    name: 'Farhan Jawaid Nagina Moti House',
    billingAddress: 'Shop # 41, Main Sarafa Bazaar, Multan',
    city: 'Multan',
    phone: '061-4580754, 0300-6309754',
    openingBalance: 0,
  },
  {
    id: 'party_na_12_vip_nagina_house',
    type: 'customer',
    name: 'VIP Nagina House',
    billingAddress: 'Sarafa Bazaar, Androon Pak Gate, Multan',
    city: 'Multan',
    phone: '061-4581406, 0321-7317971',
    openingBalance: 0,
  },
  {
    id: 'party_na_13_pakistan_nagina_house',
    type: 'customer',
    name: 'Pakistan Nagina House',
    billingAddress: 'Sarafa Bazaar, Androon Pak Gate, Multan',
    city: 'Multan',
    phone: '061-4510928',
    openingBalance: 0,
  },
  {
    id: 'party_na_14_mr_azeem_ali',
    type: 'customer',
    name: 'Mr. Azeem Ali',
    billingAddress: 'H # 1385/13, Shah Sultan Colony, Railway Road, Multan',
    city: 'Multan',
    phone: '0335-6207994',
    openingBalance: 0,
  },
  {
    id: 'party_na_15_azeem_nagina_house',
    type: 'customer',
    name: 'Azeem Nagina House',
    billingAddress:
      'Faisal Abbas Plaza, Ground Floor, Near Jama Masjid Mola Bux, Sarafa Bazar, Gujar Gali, Rangmehal, Lahore',
    city: 'Lahore',
    phone: '0324-4944415',
    openingBalance: 0,
  },
  {
    id: 'party_na_16_unique_jewelers',
    type: 'customer',
    name: 'Unique Jewelers',
    billingAddress: 'Shop # 69G, Liberty Plaza, Liberty Market, Lahore',
    city: 'Lahore',
    phone: '0321-4758598, 042-35771474',
    openingBalance: 0,
  },
  {
    id: 'party_na_17_tanweer_ahmed_nagina_house',
    type: 'customer',
    name: 'Tanweer Ahmed Nagina House',
    billingAddress: 'Shop # 5, Gujjar Gali, Chand Building, Soha Bazaar, Lahore',
    city: 'Lahore',
    phone: '042-37667892',
    openingBalance: 0,
  },
  {
    id: 'party_na_18_mohammadi_nagina_house_singhar',
    type: 'customer',
    name: 'Mohammadi Nagina House (Singhar Center)',
    billingAddress: 'Shop # 16-17, 1st Floor, Singhar Center, Maclagon Road, Lahore',
    city: 'Lahore',
    phone: '042-37221421, 042-37238703',
    openingBalance: 0,
  },
  {
    id: 'party_na_19_mohammadi_nagina_house_tariq',
    type: 'customer',
    name: 'Mohammadi Nagina House (Tariq Bhai)',
    billingAddress: 'Johri Market, Near Pani Wala Talab, Rang Mehal, Lahore',
    city: 'Lahore',
    phone: '042-37221421, 042-37238703',
    openingBalance: 0,
  },
  {
    id: 'party_na_20_mashahallaha_gems',
    type: 'customer',
    name: 'Mashahallaha Gems',
    billingAddress: 'Shop # G-8, Al-Rehman Center, Dhobi Mandi, Old Anarkali, Lahore',
    city: 'Lahore',
    phone: '042-37231415, 042-37231416',
    openingBalance: 0,
  },
  {
    id: 'party_na_21_ali_imran_gold',
    type: 'customer',
    name: 'Ali Imran Gold',
    billingAddress: '25 Commercial Zone, Liberty Market, Gulberg 3, Lahore',
    city: 'Lahore',
    phone: '042-35750396, 042-35870122',
    openingBalance: 0,
  },
  {
    id: 'party_na_22_naeem_shakir',
    type: 'customer',
    name: 'Naeem Shakir',
    billingAddress:
      'Office # 102/A, 1st Floor, Latif Center, Jewelry Market, Main Ferozepur Road, Ichra, Lahore',
    city: 'Lahore',
    phone: '0301-4645545, 0321-4948076',
    openingBalance: 0,
  },
  {
    id: 'party_na_23_mr_azeem_souvenirs',
    type: 'customer',
    name: 'Mr. Azeem, Souvenirs',
    billingAddress: '18-G, Gulberg Center, Main Boulevard, Gulberg, Lahore',
    city: 'Lahore',
    phone: '0300-8455740',
    openingBalance: 0,
  },
  {
    id: 'party_na_24_moazzam_nagina_house',
    type: 'customer',
    name: 'Moazzam Nagina House',
    billingAddress: 'Sarafa Bazar, Gujranwala',
    city: 'Gujranwala',
    phone: '0554-228024, 0321-6438565, 0300-6402720',
    openingBalance: 0,
  },
  {
    id: 'party_na_25_yousuf_asif',
    type: 'customer',
    name: 'Yousuf Asif',
    billingAddress: '2nd Floor, Super Gold Market, Sarafa Bazar, Gujranwala',
    city: 'Gujranwala',
    phone: '0321-5681418, 0300-9453741',
    openingBalance: 0,
  },
  {
    id: 'party_na_26_shahzada_nagina_house',
    type: 'customer',
    name: 'Shahzada Nagina House',
    billingAddress: 'Usman Plaza, Rail Bazar, Faisalabad',
    city: 'Faisalabad',
    phone: '041-2636629',
    openingBalance: 0,
  },
  {
    id: 'party_na_27_iqbal_nagina_house',
    type: 'customer',
    name: 'Iqbal Nagina House',
    billingAddress: 'Shop # 632-D, Rehman Market, Sarafa Bazar, Rawalpindi',
    city: 'Rawalpindi',
    phone: '051-5771913, 0333-35124201',
    openingBalance: 0,
  },
  {
    id: 'party_na_28_mr_riaz',
    type: 'customer',
    name: 'Mr. Riaz',
    billingAddress: 'Shop # D651-B, New Sarafa Bazar, Rawalpindi',
    city: 'Rawalpindi',
    phone: '0314-5071730, 0300-5328472',
    openingBalance: 0,
  },
  {
    id: 'party_na_29_naveed_gems_center',
    type: 'customer',
    name: 'Naveed Gems Center',
    billingAddress: 'Shop # D-274, Mairaj Market, New Sarafa Bazaar, Rawalpindi',
    city: 'Rawalpindi',
    phone: '0323-5224858, 051-5775102',
    openingBalance: 0,
  },
  {
    id: 'party_na_30_khaleel_usmani_amir_laker_house',
    type: 'customer',
    name: 'Khaleel Usmani, Amir Laker House',
    billingAddress: 'Shop # 11, Block B, Murad Market, Sarafa Bazar, Androon Sheher, Peshawar',
    city: 'Peshawar',
    phone: '091-2550368, 0333-9154926',
    openingBalance: 0,
  },
  {
    id: 'party_na_31_tayyab_brothers',
    type: 'customer',
    name: 'Tayyab Brothers',
    billingAddress: 'Motti Wala, Muslim Bazaar, Dera Ismail Khan',
    city: 'Dera Ismail Khan',
    phone: '0300-9090895, 096-3810925',
    openingBalance: 0,
  },
];

export function normalizePartyMatchKey(name: string): string {
  return (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export interface UpsertNaGemsPartiesResult {
  parties: PartyRecord[];
  addedParties: PartyRecord[];
  updatedParties: PartyRecord[];
  addedCount: number;
  updatedCount: number;
  unchangedCount: number;
  changed: boolean;
}

/**
 * Adds or updates the 31 official N.A Gems parties strictly inside the N.A Gems Owner workspace.
 * - Non-owner workspaces are returned completely untouched.
 * - Matches existing customer parties by deterministic id OR normalized exact name
 *   (NEVER by phone number, so Mohammadi Nagina House Singhar Center & Tariq Bhai stay separate).
 * - When a party already exists, updates ONLY its address, city, and phone without creating a duplicate.
 * - Never deletes or modifies unrelated existing parties.
 */
export function upsertNaGemsParties(
  existingParties: PartyRecord[],
  isOwnerWorkspace: boolean,
): UpsertNaGemsPartiesResult {
  if (!isOwnerWorkspace) {
    return {
      parties: existingParties,
      addedParties: [],
      updatedParties: [],
      addedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      changed: false,
    };
  }

  const nextParties: PartyRecord[] = existingParties.map((p) => ({ ...p }));
  const addedParties: PartyRecord[] = [];
  const updatedParties: PartyRecord[] = [];
  let unchangedCount = 0;

  for (const target of NA_GEMS_31_PARTIES) {
    const targetKey = normalizePartyMatchKey(target.name);
    const matchIdx = nextParties.findIndex(
      (p) =>
        p.id === target.id ||
        (p.type === 'customer' && normalizePartyMatchKey(p.name) === targetKey),
    );

    if (matchIdx >= 0) {
      const existing = nextParties[matchIdx];
      const nextPhone = target.phone;
      const nextAddress = target.billingAddress || '';
      const nextCity = target.city;
      const needsUpdate =
        (existing.phone || '') !== nextPhone ||
        (existing.billingAddress || '') !== nextAddress ||
        (existing.city || '') !== nextCity;

      if (needsUpdate) {
        const updated: PartyRecord = {
          ...existing,
          phone: nextPhone,
          billingAddress: nextAddress,
          city: nextCity,
        };
        nextParties[matchIdx] = updated;
        updatedParties.push(updated);
      } else {
        unchangedCount += 1;
      }
    } else {
      const created: PartyRecord = { ...target };
      nextParties.push(created);
      addedParties.push(created);
    }
  }

  return {
    parties: nextParties,
    addedParties,
    updatedParties,
    addedCount: addedParties.length,
    updatedCount: updatedParties.length,
    unchangedCount,
    changed: addedParties.length > 0 || updatedParties.length > 0,
  };
}
