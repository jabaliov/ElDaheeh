export const CATEGORIES = [
  { id: 'history', name: 'تاريخ وحضارات', color: '#B4532A' },
  { id: 'people', name: 'سير وشخصيات', color: '#7A3E8E' },
  { id: 'war', name: 'حروب وسياسة', color: '#8E2F3C' },
  { id: 'science', name: 'فيزياء وفضاء ورياضيات', color: '#2B4FA8' },
  { id: 'body', name: 'الجسم والطب', color: '#C23B5E' },
  { id: 'mind', name: 'النفس والسلوك', color: '#5B4BB5' },
  { id: 'money', name: 'اقتصاد وأعمال', color: '#1F7A5C' },
  { id: 'tech', name: 'تقنية وهندسة', color: '#24717F' },
  { id: 'art', name: 'فن وأدب وسينما', color: '#A8416F' },
  { id: 'nature', name: 'أحياء وطبيعة', color: '#4B7A2B' },
  { id: 'society', name: 'مجتمع وفلسفة ولغة', color: '#8A6414' },
  { id: 'sport', name: 'رياضة', color: '#2F6FB3' },
  { id: 'food', name: 'أكل وحياة يومية', color: '#A85E16' },
  { id: 'crime', name: 'جريمة وغموض', color: '#4A4F63' },
  { id: 'misc', name: 'منوعات', color: '#5F6B66' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

/** تخمين أولي لتصنيف الحلقات الجديدة من العنوان. المستخدم يقدر يغيّره. */
const RULES: [CategoryId, RegExp][] = [
  ['sport', /كره القدم|الدوري|منتخب|نادي|لاعب|ملاكم|مونديال|اولمبي|رياض[هي]|الكوره/],
  ['war', /حرب|معرك|احتلال|ثوره|استقلال|عسكري|جيش|نازي|سياس|انتخابات|رئيس|رؤساء/],
  ['crime', /جريمه|قاتل|سفاح|مافيا|جاسوس|لغز|اختفاء|سرقه/],
  ['body', /مرض|سرطان|دواء|طبيب|الطب|فيروس|مناع|جراح|هرمون|فيتامين|صحه/],
  ['science', /فيزياء|كون\b|الكون|فضاء|نجم|نجوم|كوكب|رياضيات|ذره|نووي|كيمياء|زمن|ابعاد/],
  ['tech', /ذكاء اصطناعي|خوارزمي|روبوت|كمبيوتر|انترنت|هاتف|تقني|تكنولوجيا|فيسبوك/],
  ['money', /اقتصاد|فلوس|اموال|شركه|بورصه|دولار|تجاره|استثمار|ضرائب|بنك/],
  ['mind', /نفسي|عقلك|دماغ|المخ|مشاعر|خوف|سعاده|ادمان|ذاكره/],
  ['art', /فيلم|فنان|لوحه|موسيقى|روايه|سينما|مسلسل|ادب\b|شاعر|مخرج/],
  ['nature', /حيوان|حوت|طيور|نبات|غابه|بحر|حشر|كلاب|ديناصور/],
  ['food', /اكل|طعام|طبخ|قهوه|خبز|سكر/],
  ['history', /تاريخ|حضار|فرعون|فراعنه|ملك|امبراطوري|مماليك|قديم|عرش|سلطان/],
  ['society', /فلسف|لغه|مجتمع|عنصري|اخلاق|ثقاف/],
];

export function normalizeArabic(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function guessCategory(title: string): CategoryId {
  const t = normalizeArabic(title);
  for (const [id, re] of RULES) if (re.test(t)) return id;
  return 'misc';
}
