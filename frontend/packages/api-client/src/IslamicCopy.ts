const copy = {
  en: {
    title: 'Islamic Life', prayerTimes: 'Prayer times', yourPrayers: 'Private prayer record',
    previousDay: 'Previous day', nextDay: 'Next day', today: 'Today', chooseDate: 'Choose date',
    fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha',
    egyptian: 'Egyptian General Authority of Survey', muslimWorldLeague: 'Muslim World League',
    northAmerica: 'Islamic Society of North America', karachi: 'University of Islamic Sciences, Karachi',
    ummAlQura: 'Umm al-Qura, Makkah', standard: 'Standard', hanafi: 'Hanafi',
    location: 'Location', city: 'City name', preset: 'Choose a city', manual: 'Enter coordinates',
    latitude: 'Latitude', longitude: 'Longitude', timeZone: 'IANA time zone', method: 'Calculation convention',
    asrSchool: 'Asr method', offsets: 'Minute adjustments', hijriAdjustment: 'Hijri day adjustment',
    preferences: 'Prayer settings', reminders: 'Prayer reminders',
    remindersNote: 'Delivery follows your notification and Islamic reminder preferences in Settings.',
    validSettings: 'Enter valid coordinates, an IANA time zone, and adjustments within the limits.',
    preview: 'Preview', previewReady: 'Showing a preview. Save to use these settings on your other devices.',
    offline: 'Prayer times and Qibla calculate on this device. Saving private records requires a connection.',
    localTimes: 'Times are shown in the selected city’s time zone.',
    unavailableTimes: 'Some solar events are unavailable for this latitude and date.',
    hijri: 'Hijri date', hijriCivil: 'Tabular Islamic civil calendar. Adjust the date to match local moon sightings.',
    qibla: 'Qibla', trueNorth: 'clockwise from true north', qiblaHint: 'A magnetic compass can differ from true north.',
    unavailable: 'Unavailable', quran: 'Quran goals', newGoal: 'New Quran goal', goalTitle: 'Goal title',
    goalType: 'Goal type', reading: 'Reading', memorization: 'Memorization', unit: 'Unit',
    pages: 'Pages', verses: 'Verses', minutes: 'Minutes', target: 'Daily target', amount: 'Amount recorded',
    passage: 'Surah and verse reference (optional)', archive: 'Archive goal', restore: 'Restore goal',
    archived: 'Show archived goals', saveGoal: 'Save goal', addGoal: 'Add goal', editGoal: 'Edit goal',
    progress: 'Daily progress', saveLog: 'Save progress', removeLog: 'Remove progress',
    noGoals: 'Add a reading or memorization goal to log your progress.',
    noArchived: 'There are no archived Quran goals.',
    settingsSaved: 'Prayer settings saved.', ramadanSaved: 'Ramadan settings saved.',
    ramadan: 'Ramadan mode', enabled: 'Enable Ramadan mode', start: 'Start date', end: 'End date',
    ramadanDates: 'Leave both dates blank to use the adjusted Hijri calendar, or enter a local date range.',
    suhoor: 'Suhoor ends', iftar: 'Iftar', suhoorReminder: 'Suhoor reminder', iftarReminder: 'Iftar reminder',
    suhoorMinutes: 'Suhoor reminder minutes before Fajr', ramadanInvalid: 'Enter both dates in YYYY-MM-DD format, up to 31 days, or leave both blank.',
    adhkar: 'Morning and evening adhkar', times100: '100 times each morning and evening',
    times3: '3 times each morning and evening', sahih: 'Sahih', alAlbani: 'Sahih (Al-Albani)',
    notes: 'Islamic notes', resources: 'Islamic resources', habits: 'Religious habits',
    methodology: 'Calculation sources', save: 'Save', cancel: 'Cancel', loading: 'Loading…',
    muharram: 'Muharram', safar: 'Safar', rabiFirst: 'Rabiʿ I', rabiSecond: 'Rabiʿ II', jumadaFirst: 'Jumada I',
    jumadaSecond: 'Jumada II', rajab: 'Rajab', shaban: 'Shaʿban', ramadanMonth: 'Ramadan',
    shawwal: 'Shawwal', dhuQadah: 'Dhu al-Qaʿdah', dhuHijjah: 'Dhu al-Hijjah', ah: 'AH'
  },
  ar: {
    title: 'الحياة الإسلامية', prayerTimes: 'مواقيت الصلاة', yourPrayers: 'سجل الصلاة الخاص',
    previousDay: 'اليوم السابق', nextDay: 'اليوم التالي', today: 'اليوم', chooseDate: 'اختيار التاريخ',
    fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء',
    egyptian: 'الهيئة المصرية العامة للمساحة', muslimWorldLeague: 'رابطة العالم الإسلامي',
    northAmerica: 'الجمعية الإسلامية لأمريكا الشمالية', karachi: 'جامعة العلوم الإسلامية بكراتشي',
    ummAlQura: 'أم القرى، مكة المكرمة', standard: 'المعيار المعتاد', hanafi: 'حنفي',
    location: 'الموقع', city: 'اسم المدينة', preset: 'اختيار مدينة', manual: 'إدخال الإحداثيات',
    latitude: 'خط العرض', longitude: 'خط الطول', timeZone: 'المنطقة الزمنية (IANA)', method: 'طريقة الحساب',
    asrSchool: 'طريقة حساب العصر', offsets: 'التعديلات بالدقائق', hijriAdjustment: 'تعديل التاريخ الهجري بالأيام',
    preferences: 'إعدادات الصلاة', reminders: 'تذكيرات الصلاة',
    remindersNote: 'يخضع إرسال التذكيرات لتفضيلات الإشعارات والتذكيرات الإسلامية في الإعدادات.',
    validSettings: 'أدخل إحداثيات صحيحة ومنطقة زمنية من IANA وتعديلات ضمن الحدود.',
    preview: 'معاينة', previewReady: 'تظهر المعاينة الآن. احفظ لاستخدام الإعدادات على أجهزتك الأخرى.',
    offline: 'تُحسب المواقيت والقبلة على جهازك. يتطلب حفظ السجلات الخاصة اتصالًا بالإنترنت.',
    localTimes: 'المواقيت بتوقيت المدينة المختارة.',
    unavailableTimes: 'بعض أوقات الشروق والغروب غير متاحة لهذا الموقع والتاريخ.',
    hijri: 'التاريخ الهجري', hijriCivil: 'التقويم الهجري المدني الجدولي. عدّل التاريخ ليتوافق مع رؤية الهلال محليًا.',
    qibla: 'القبلة', trueNorth: 'مع اتجاه عقارب الساعة من الشمال الجغرافي', qiblaHint: 'قد يختلف الشمال المغناطيسي في البوصلة عن الشمال الجغرافي.',
    unavailable: 'غير متاح', quran: 'أهداف القرآن', newGoal: 'هدف قرآني جديد', goalTitle: 'اسم الهدف',
    goalType: 'نوع الهدف', reading: 'قراءة', memorization: 'حفظ', unit: 'الوحدة',
    pages: 'صفحات', verses: 'آيات', minutes: 'دقائق', target: 'الهدف اليومي', amount: 'الكمية المسجلة',
    passage: 'مرجع السورة والآية (اختياري)', archive: 'أرشفة الهدف', restore: 'استعادة الهدف',
    archived: 'عرض الأهداف المؤرشفة', saveGoal: 'حفظ الهدف', addGoal: 'إضافة هدف', editGoal: 'تعديل الهدف',
    progress: 'التقدّم اليومي', saveLog: 'حفظ التقدّم', removeLog: 'حذف تسجيل التقدّم',
    noGoals: 'أضف هدف قراءة أو حفظ لتسجيل تقدّمك.', noArchived: 'لا توجد أهداف قرآنية مؤرشفة.',
    settingsSaved: 'اتحفظت إعدادات الصلاة.', ramadanSaved: 'اتحفظت إعدادات رمضان.',
    ramadan: 'وضع رمضان', enabled: 'تفعيل وضع رمضان', start: 'بداية الفترة', end: 'نهاية الفترة',
    ramadanDates: 'اترك التاريخين فارغين لاستخدام التقويم الهجري المعدّل، أو اختر فترة محلية.',
    suhoor: 'نهاية السحور', iftar: 'الإفطار', suhoorReminder: 'تذكير السحور', iftarReminder: 'تذكير الإفطار',
    suhoorMinutes: 'دقائق تذكير السحور قبل الفجر', ramadanInvalid: 'أدخل التاريخين بصيغة YYYY-MM-DD لفترة تصل إلى ٣١ يومًا أو اتركهما فارغين.',
    adhkar: 'أذكار الصباح والمساء', times100: '١٠٠ مرة كل صباح ومساء',
    times3: '٣ مرات كل صباح ومساء', sahih: 'صحيح', alAlbani: 'صحيح (الألباني)',
    notes: 'الملاحظات الإسلامية', resources: 'المصادر الإسلامية', habits: 'العادات الدينية',
    methodology: 'مصادر الحساب', save: 'حفظ', cancel: 'إلغاء', loading: 'جاري التحميل…',
    muharram: 'محرّم', safar: 'صفر', rabiFirst: 'ربيع الأول', rabiSecond: 'ربيع الآخر', jumadaFirst: 'جمادى الأولى',
    jumadaSecond: 'جمادى الآخرة', rajab: 'رجب', shaban: 'شعبان', ramadanMonth: 'رمضان',
    shawwal: 'شوّال', dhuQadah: 'ذو القعدة', dhuHijjah: 'ذو الحجة', ah: 'هـ'
  }
} as const

export type IslamicCopy = typeof copy.en | typeof copy.ar

export function islamicCopy(language: string): IslamicCopy {
  return language.startsWith('ar') ? copy.ar : copy.en
}

const months = ['muharram', 'safar', 'rabiFirst', 'rabiSecond', 'jumadaFirst', 'jumadaSecond',
  'rajab', 'shaban', 'ramadanMonth', 'shawwal', 'dhuQadah', 'dhuHijjah'] as const

export function hijriLabel(date: { year: number; month: number; day: number }, language: string) {
  const t = islamicCopy(language)
  const number = new Intl.NumberFormat(language, { useGrouping: false })
  return `${number.format(date.day)} ${t[months[date.month - 1]]} ${number.format(date.year)} ${t.ah}`
}

const cities: Record<string, string> = {
  Cairo: 'القاهرة', Alexandria: 'الإسكندرية', Makkah: 'مكة', Dubai: 'دبي', Istanbul: 'إسطنبول',
  London: 'لندن', 'New York': 'نيويورك', Karachi: 'كراتشي', Jakarta: 'جاكرتا'
}

export function prayerCityLabel(city: string, language: string) {
  return language.startsWith('ar') ? cities[city] ?? city : city
}

// Short excerpts of premodern Arabic hadith collections. References and grading were cross-checked;
// the English meanings are LifeFlow's own plain-language renderings.
export const adhkar = [
  {
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    meaning: 'Glory be to Allah, and praise belongs to Him.',
    reference: { en: 'Sahih Muslim 2692', ar: 'صحيح مسلم ٢٦٩٢' },
    source: 'https://sunnah.com/muslim:2692',
    count: 'times100', grade: 'sahih'
  },
  {
    arabic: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    meaning: 'In Allah’s name, with whose name nothing on earth or in heaven can cause harm. He is the All-Hearing, the All-Knowing.',
    reference: { en: 'Sunan Abi Dawud 5088', ar: 'سنن أبي داود ٥٠٨٨' },
    source: 'https://sunnah.com/abudawud:5088',
    count: 'times3', grade: 'alAlbani'
  }
] as const

export const islamicCalculationSources = [
  { label: 'NOAA', url: 'https://gml.noaa.gov/grad/solcalc/solareqns.PDF' },
  { label: 'PrayTimes', url: 'https://praytimes.org/docs/calculation' },
  { label: 'Fourmilab', url: 'https://www.fourmilab.ch/documents/calendar/' }
] as const
