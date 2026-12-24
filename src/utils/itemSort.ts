export interface SortableItemFields {
  sku?: string;
  name?: string;
  category?: string;
  subCategory?: string;
  shape?: string;
  size?: string;
  colour?: string;
  stockQty?: number;
  last30DaysSaleQty?: number;
}

export type ItemSortMode =
  | 'category'
  | 'code'
  | 'name_asc'
  | 'name_desc'
  | 'stock_desc'
  | 'stock_asc'
  | 'sale_desc';

export type SortDirection = 'asc' | 'desc';

export const ITEM_SORT_OPTIONS: { value: ItemSortMode; labelEn: string; labelUr: string }[] = [
  { value: 'category', labelEn: 'Category Wise (Default)', labelUr: 'کیٹیگری کے مطابق (ڈیفالٹ)' },
  { value: 'code', labelEn: 'Code Wise (001 to 999)', labelUr: 'کوڈ کے مطابق (001 سے 999)' },
  { value: 'name_asc', labelEn: 'Name Wise (A to Z)', labelUr: 'نام کے مطابق (A سے Z)' },
  { value: 'name_desc', labelEn: 'Name Wise (Z to A)', labelUr: 'نام کے مطابق (Z سے A)' },
  { value: 'stock_desc', labelEn: 'Stock (High to Low)', labelUr: 'اسٹاک (زیادہ سے کم)' },
  { value: 'stock_asc', labelEn: 'Stock (Low to High)', labelUr: 'اسٹاک (کم سے زیادہ)' },
  { value: 'sale_desc', labelEn: 'Sale (High to Low)', labelUr: 'فروخت (زیادہ سے کم)' },
];

export interface ParsedSize {
  isEmpty: boolean;
  isNumeric: boolean;
  primary: number;
  secondary: number;
  raw: string;
}

/**
 * Parses size strings numerically so 1.50mm < 2.00mm < 3.00mm < 5.00mm < 10x14.
 * Empty values sort LAST inside their group.
 */
export function parseSizeForSort(raw?: string): ParsedSize {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { isEmpty: true, isNumeric: false, primary: Number.POSITIVE_INFINITY, secondary: Number.POSITIVE_INFINITY, raw: '' };
  }

  // Matches "10x14", "10 x 14 mm", "1.50mm to 5.00mm", "2.00 mm", etc.
  const numbers = trimmed.match(/\d+(?:\.\d+)?/g);
  if (numbers && numbers.length > 0 && /^\d/.test(trimmed)) {
    return {
      isEmpty: false,
      isNumeric: true,
      primary: Number(numbers[0]),
      secondary: numbers.length > 1 ? Number(numbers[1]) : 0,
      raw: trimmed.toLowerCase(),
    };
  }

  return {
    isEmpty: false,
    isNumeric: false,
    primary: Number.POSITIVE_INFINITY,
    secondary: Number.POSITIVE_INFINITY,
    raw: trimmed.toLowerCase(),
  };
}

/**
 * Extracts numeric sequence from SKU / Invoice / Purchase codes like ABMS-001, ABMS-010, NA-1215.
 * Ensures 001 < 002 < 010 < 011 numerically.
 */
export function parseCodeForSort(raw?: string): { prefix: string; num: number; hasNum: boolean; raw: string } {
  const trimmed = (raw || '').trim();
  const match = /^([A-Za-z_-]*?)(\d+)(.*)$/.exec(trimmed);
  if (match) {
    return {
      prefix: match[1].toUpperCase(),
      num: Number(match[2]),
      hasNum: true,
      raw: trimmed.toUpperCase(),
    };
  }
  return {
    prefix: trimmed.toUpperCase(),
    num: Number.POSITIVE_INFINITY,
    hasNum: false,
    raw: trimmed.toUpperCase(),
  };
}

function compareTextEmptyLast(a?: string, b?: string): number {
  const ca = (a || '').trim().toLowerCase();
  const cb = (b || '').trim().toLowerCase();
  if (!ca && !cb) return 0;
  if (!ca) return 1; // empty goes last
  if (!cb) return -1;
  return ca.localeCompare(cb, undefined, { numeric: true, sensitivity: 'base' });
}

export function compareSizeEmptyLast(a?: string, b?: string): number {
  const pa = parseSizeForSort(a);
  const pb = parseSizeForSort(b);
  if (pa.isEmpty && pb.isEmpty) return 0;
  if (pa.isEmpty) return 1; // empty goes last
  if (pb.isEmpty) return -1;
  if (pa.isNumeric && pb.isNumeric) {
    if (pa.primary !== pb.primary) return pa.primary - pb.primary;
    if (pa.secondary !== pb.secondary) return pa.secondary - pb.secondary;
    return pa.raw.localeCompare(pb.raw, undefined, { numeric: true, sensitivity: 'base' });
  }
  if (pa.isNumeric && !pb.isNumeric) return -1;
  if (!pa.isNumeric && pb.isNumeric) return 1;
  return pa.raw.localeCompare(pb.raw, undefined, { numeric: true, sensitivity: 'base' });
}

export function compareCodeNumeric(a?: string, b?: string): number {
  const ca = parseCodeForSort(a);
  const cb = parseCodeForSort(b);
  if (ca.hasNum && cb.hasNum) {
    if (ca.prefix !== cb.prefix) return ca.prefix.localeCompare(cb.prefix);
    if (ca.num !== cb.num) return ca.num - cb.num;
  }
  return ca.raw.localeCompare(cb.raw, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Exact 6-level default sequence:
 * 1. Category A-Z (empty last)
 * 2. Sub-Category A-Z (empty last)
 * 3. Shape A-Z (empty last)
 * 4. Size small to large NUMERIC (empty last)
 * 5. Colour A-Z (empty last)
 * 6. Code / SKU numeric (ABMS-001, ABMS-002, ... ABMS-010)
 */
export function compareItemsDefault(a: SortableItemFields, b: SortableItemFields): number {
  let cmp = compareTextEmptyLast(a.category, b.category);
  if (cmp !== 0) return cmp;
  cmp = compareTextEmptyLast(a.subCategory, b.subCategory);
  if (cmp !== 0) return cmp;
  cmp = compareTextEmptyLast(a.shape, b.shape);
  if (cmp !== 0) return cmp;
  cmp = compareSizeEmptyLast(a.size, b.size);
  if (cmp !== 0) return cmp;
  cmp = compareTextEmptyLast(a.colour, b.colour);
  if (cmp !== 0) return cmp;
  return compareCodeNumeric(a.sku, b.sku);
}

export type ColumnSortKey =
  | 'sku'
  | 'category'
  | 'subCategory'
  | 'shape'
  | 'size'
  | 'colour'
  | 'name'
  | 'stock'
  | 'sale'
  | 'status';

export function sortItemList<T>(
  items: T[],
  getFields: (item: T) => SortableItemFields,
  mode: ItemSortMode = 'category',
  columnSort?: { key: ColumnSortKey; dir: SortDirection } | null,
): T[] {
  const copy = [...items];
  copy.sort((a, b) => {
    const fa = getFields(a);
    const fb = getFields(b);

    if (columnSort) {
      let cmp = 0;
      switch (columnSort.key) {
        case 'sku':
          cmp = compareCodeNumeric(fa.sku, fb.sku);
          break;
        case 'category':
          cmp = compareItemsDefault(fa, fb);
          break;
        case 'subCategory':
          cmp = compareTextEmptyLast(fa.subCategory, fb.subCategory);
          break;
        case 'shape':
          cmp = compareTextEmptyLast(fa.shape, fb.shape);
          break;
        case 'size':
          cmp = compareSizeEmptyLast(fa.size, fb.size);
          break;
        case 'colour':
          cmp = compareTextEmptyLast(fa.colour, fb.colour);
          break;
        case 'name':
          cmp = compareTextEmptyLast(fa.name, fb.name);
          break;
        case 'stock':
          cmp = (fa.stockQty ?? 0) - (fb.stockQty ?? 0);
          break;
        case 'sale':
          cmp = (fa.last30DaysSaleQty ?? 0) - (fb.last30DaysSaleQty ?? 0);
          break;
        case 'status':
          cmp = compareTextEmptyLast(fa.name, fb.name);
          break;
      }
      if (cmp === 0) cmp = compareItemsDefault(fa, fb);
      return columnSort.dir === 'desc' ? -cmp : cmp;
    }

    switch (mode) {
      case 'code':
        return compareCodeNumeric(fa.sku, fb.sku);
      case 'name_asc': {
        const c = compareTextEmptyLast(fa.name, fb.name);
        return c !== 0 ? c : compareItemsDefault(fa, fb);
      }
      case 'name_desc': {
        const c = compareTextEmptyLast(fb.name, fa.name);
        return c !== 0 ? c : compareItemsDefault(fa, fb);
      }
      case 'stock_desc': {
        const c = (fb.stockQty ?? 0) - (fa.stockQty ?? 0);
        return c !== 0 ? c : compareItemsDefault(fa, fb);
      }
      case 'stock_asc': {
        const c = (fa.stockQty ?? 0) - (fb.stockQty ?? 0);
        return c !== 0 ? c : compareItemsDefault(fa, fb);
      }
      case 'sale_desc': {
        const c = (fb.last30DaysSaleQty ?? 0) - (fa.last30DaysSaleQty ?? 0);
        return c !== 0 ? c : compareItemsDefault(fa, fb);
      }
      case 'category':
      default:
        return compareItemsDefault(fa, fb);
    }
  });
  return copy;
}

export interface CategoryGroup<T> {
  key: string;
  label: string;
  items: T[];
}

export function groupItemsByCategory<T>(
  items: T[],
  getCategory: (item: T) => string | undefined,
): CategoryGroup<T>[] {
  const groups: CategoryGroup<T>[] = [];
  const map = new Map<string, CategoryGroup<T>>();

  for (const item of items) {
    const rawCat = (getCategory(item) || '').trim();
    const key = rawCat ? rawCat.toLowerCase() : '__UNCATEGORIZED__';
    const label = rawCat || 'Uncategorized';
    let grp = map.get(key);
    if (!grp) {
      grp = { key, label, items: [] };
      map.set(key, grp);
      groups.push(grp);
    }
    grp.items.push(item);
  }
  return groups;
}

export function sortPartiesAZ<T extends { name: string }>(parties: T[]): T[] {
  return [...parties].sort((a, b) => compareTextEmptyLast(a.name, b.name));
}

export function sortRecordsByNumber<T>(
  records: T[],
  getCode: (rec: T) => string | undefined,
): T[] {
  return [...records].sort((a, b) => compareCodeNumeric(getCode(a), getCode(b)));
}
