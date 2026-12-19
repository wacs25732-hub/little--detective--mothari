export type MangaPanelLayout = 'cover' | 'split' | 'triple' | 'reveal' | 'climax' | 'image';

export interface MangaPanelItem {
  narrationAr?: string;
  narrationEn?: string;
  speakerAr?: string;
  speakerEn?: string;
  dialogueAr?: string;
  dialogueEn?: string;
  sfx?: string;
  characterId?: string;
  accent?: string;
}

export interface MangaPage {
  pageNumber: number;
  layout: MangaPanelLayout;
  titleAr?: string;
  titleEn?: string;
  captionAr?: string;
  captionEn?: string;
  /** Optional real image URL (used when user imports their own manga pages or cover) */
  imageUrl?: string;
  panels?: MangaPanelItem[];
  clueTagAr?: string;
  clueTagEn?: string;
}

export interface MangaChapter {
  id: string;
  volume: number;
  fileNumber: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  arcAr: string;
  arcEn: string;
  year: string;
  accentColor: string;
  coverCharacterId?: string;
  pages: MangaPage[];
  isUserUploaded?: boolean;
}

export const MANGA_PROGRESS_KEY = 'conan_manga_progress_v1';

export const CONAN_MANGA_CHAPTERS: MangaChapter[] = [
  {
    id: 'manga-file-001',
    volume: 1,
    fileNumber: 'FILE 001',
    titleAr: 'شيرلوك هولمز عصر الهيسي',
    titleEn: 'The Heisei Holmes',
    subtitleAr: 'جريمة قطار الأفعوانية وبداية أسطورة كونان',
    subtitleEn: 'The roller coaster murder & birth of Conan Edogawa',
    arcAr: 'البداية الأسطورية',
    arcEn: 'Origin Arc',
    year: '1994',
    accentColor: '#dc2626',
    coverCharacterId: 'conan',
    pages: [
      {
        pageNumber: 1,
        layout: 'cover',
        titleAr: 'الملف 001: شيرلوك هولمز عصر الهيسي',
        titleEn: 'FILE 001: The Heisei Holmes',
        captionAr: 'تروبيكال لاند — القضية التي غيّرت حياة شينتشي كودو للأبد.',
        captionEn: 'Tropical Land — the case that changed Shinichi Kudo forever.',
        clueTagAr: 'المجلد 1 · 6 صفحات',
        clueTagEn: 'Vol. 1 · 6 Pages',
      },
      {
        pageNumber: 2,
        layout: 'split',
        panels: [
          {
            narrationAr: 'طوكيو — منتزه تروبيكال لاند، أمسية مشمسة مليئة بالضحكات...',
            narrationEn: 'Tokyo — Tropical Land, a bright afternoon full of laughter...',
            speakerAr: 'شينتشي كودو',
            speakerEn: 'Shinichi Kudo',
            dialogueAr: 'الاستنتاج يشبه قطعة الأحجية؛ كل تفصيل صغير يقود للحقيقة الوحيدة!',
            dialogueEn: 'Deduction is like a puzzle; every tiny detail leads to the one truth!',
            characterId: 'conan',
          },
          {
            speakerAr: 'ران موري',
            speakerEn: 'Ran Mouri',
            dialogueAr: 'شينتشي، دعك من قضايا الشرطة اليوم وجرّب الأفعوانية معي!',
            dialogueEn: 'Shinichi, forget police cases today and ride the roller coaster with me!',
            sfx: 'ドン!',
            characterId: 'ran',
          },
        ],
      },
      {
        pageNumber: 3,
        layout: 'triple',
        clueTagAr: 'دليل حاسم: لؤلؤة مكسورة + سلك صيد',
        clueTagEn: 'Key Clue: Broken Pearl + Wire',
        panels: [
          {
            narrationAr: 'عند دخول النفق المظلم... دوّت صرخة مدوية!',
            narrationEn: 'Inside the pitch-black tunnel... a piercing scream echoed!',
            sfx: 'キャアア!!',
          },
          {
            speakerAr: 'المفتش ميغوري',
            speakerEn: 'Inspector Megure',
            dialogueAr: 'الجميع كان مقيداً بأحزمة الأمان! كيف وُجدت الجريمة بهذا الشكل المستحيل؟',
            dialogueEn: 'Everyone was buckled in! How could this impossible crime occur?',
            characterId: 'megure',
          },
          {
            speakerAr: 'شينتشي',
            speakerEn: 'Shinichi',
            dialogueAr: 'ليس مستحيلاً... هناك دمعة واحدة لم تنهمر من حزن، بل من خوف!',
            dialogueEn: 'It is not impossible... one tear fell not from sorrow, but fear!',
            characterId: 'conan',
          },
        ],
      },
      {
        pageNumber: 4,
        layout: 'reveal',
        titleAr: 'اللقاء المشؤوم مع ذوي الرداء الأسود',
        titleEn: 'Fateful Encounter with the Black Men',
        panels: [
          {
            narrationAr: 'بعد حل القضية، لمح شينتشي رجلاً يرتدي الأسود يبتسم بريبة...',
            narrationEn: 'After solving the case, Shinichi spotted a man in black smirking...',
            speakerAr: 'جين',
            speakerEn: 'Gin',
            dialogueAr: 'دعنا نختبر هذا العقار الجديد على المحقق الفضولي... APTX 4869!',
            dialogueEn: 'Let us test this new poison on the nosy detective... APTX 4869!',
            sfx: 'ゴゴゴ...',
            characterId: 'gin',
          },
        ],
      },
      {
        pageNumber: 5,
        layout: 'split',
        panels: [
          {
            narrationAr: 'استفاق شينتشي ليجد جسده قد تقلص إلى طفل في السابعة...',
            narrationEn: 'He woke up to discover his body had shrunk to a seven-year-old child...',
            speakerAr: 'البروفيسور أغاسا',
            speakerEn: 'Professor Agasa',
            dialogueAr: 'لا يجب أن يعلم أحد هويتك الحقيقية وإلا تعرض كل من تحب للخطر!',
            dialogueEn: 'No one must learn your true identity or everyone you love is in danger!',
            characterId: 'agasa',
          },
          {
            speakerAr: 'كونان إدوغاوا',
            speakerEn: 'Conan Edogawa',
            dialogueAr: 'اسمي هو... كونان إدوغاوا! والحقيقة دائماً واحدة لا تتغير!',
            dialogueEn: 'My name is... Conan Edogawa! There is always only one truth!',
            sfx: 'キラン!',
            characterId: 'conan',
          },
        ],
      },
      {
        pageNumber: 6,
        layout: 'climax',
        titleAr: 'بداية الرحلة — يتبع في الملف القادم',
        titleEn: 'The Journey Begins — To Be Continued',
        captionAr: 'أنهيت قراءة الملف 001! جرب تصفح بقية الملفات أو ارفع صفحات فصل مانجا خاص بك.',
        captionEn: 'You finished FILE 001! Try another dossier or upload your own chapter pages.',
      },
    ],
  },
  {
    id: 'manga-file-062',
    volume: 7,
    fileNumber: 'FILE 062',
    titleAr: 'سوناتا ضوء القمر',
    titleEn: 'Moonlight Sonata Murder',
    subtitleAr: 'رسالة غامضة وموسيقى بيتهوفن في جزيرة تسوكيكاجي',
    subtitleEn: 'A cryptic letter and Beethoven’s melody on Tsukikage Island',
    arcAr: 'قضية لا تُنسى',
    arcEn: 'Unforgettable Case',
    year: '1995',
    accentColor: '#3b82f6',
    coverCharacterId: 'conan',
    pages: [
      {
        pageNumber: 1,
        layout: 'cover',
        titleAr: 'الملف 062: سوناتا ضوء القمر',
        titleEn: 'FILE 062: Moonlight Sonata',
        captionAr: 'جزيرة صغيرة تحمل سراً دفيناً يعزف على أوتار البيانو...',
        captionEn: 'A quiet island hiding a buried secret played across piano keys...',
        clueTagAr: 'المجلد 7 · 5 صفحات',
        clueTagEn: 'Vol. 7 · 5 Pages',
      },
      {
        pageNumber: 2,
        layout: 'split',
        panels: [
          {
            narrationAr: 'دعوة مجهولة تصل إلى وكالة كوغورو موري بتوقيع: كيجي أسو.',
            narrationEn: 'An anonymous invitation arrives signed by Keiji Aso.',
            speakerAr: 'كوغورو موري',
            speakerEn: 'Kogoro Mouri',
            dialogueAr: 'شيك ضخم للتحقيق في قضية قديمة... حسناً لنذهب إلى الجزيرة!',
            dialogueEn: 'A huge retainer for an old mystery... alright, let us head to the island!',
            characterId: 'kogoro',
          },
          {
            narrationAr: 'لكن عند وصولهم... يكتشفون أن المرسل قد مات منذ اثني عشر عاماً!',
            narrationEn: 'Upon arriving... they learn the sender died twelve years ago!',
            sfx: 'ゾクッ!',
            characterId: 'conan',
          },
        ],
      },
      {
        pageNumber: 3,
        layout: 'triple',
        clueTagAr: 'الشفرة: نوتة موسيقية مخفية في الورقة',
        clueTagEn: 'Cipher: Hidden Musical Notes',
        panels: [
          {
            narrationAr: 'في القاعة المجتمعية... يعزف البيانو وحده مع لحن سوناتا القمر!',
            narrationEn: 'Inside the community hall... the piano echoes Moonlight Sonata!',
            sfx: '♪ポロロン...',
          },
          {
            speakerAr: 'كونان',
            speakerEn: 'Conan',
            dialogueAr: 'النوتات ليست لحناً فقط... كل حرف فيها يمثل رسالة مشفّرة من الماضي!',
            dialogueEn: 'The notes are not just music... every key spells a message from the past!',
            characterId: 'conan',
          },
          {
            speakerAr: 'ران',
            speakerEn: 'Ran',
            dialogueAr: 'ما الذي تحاول هذه الموسيقى إخبارنا به حقاً؟',
            dialogueEn: 'What is this haunting melody really trying to tell us?',
            characterId: 'ran',
          },
        ],
      },
      {
        pageNumber: 4,
        layout: 'reveal',
        titleAr: 'القسم الذي لن ينساه كونان أبداً',
        titleEn: 'The Vow Conan Never Forgot',
        panels: [
          {
            narrationAr: 'بعد كشف الحقيقة... أدرك كونان أن المحقق الذي يترك الجاني يواجه نهايته ليس أفضل من المجرم.',
            narrationEn: 'When the truth struck, Conan realized a detective who drives someone to despair is no better than a criminal.',
            speakerAr: 'كونان',
            speakerEn: 'Conan',
            dialogueAr: 'لن أسمح أبداً لمجرم آخر أن يرحل قبل أن يواجه العدالة...',
            dialogueEn: 'I will never let another culprit vanish instead of facing justice...',
            sfx: 'シーン...',
            characterId: 'conan',
          },
        ],
      },
      {
        pageNumber: 5,
        layout: 'climax',
        titleAr: 'نهاية اللحن الحزين',
        titleEn: 'End of the Haunting Melody',
        captionAr: 'واحدة من أعمق لحظات مانجا المحقق كونان على الإطلاق.',
        captionEn: 'One of the most defining emotional turning points in Detective Conan.',
      },
    ],
  },
  {
    id: 'manga-file-176',
    volume: 18,
    fileNumber: 'FILE 176',
    titleAr: 'لقاء الطالبة الجديدة — آي هايبرا',
    titleEn: 'The Girl from the Black Org',
    subtitleAr: 'ظهور شيري وكشف سر العقار APTX 4869',
    subtitleEn: 'Sherry arrives and unveils the secret behind APTX 4869',
    arcAr: 'المنظمة السوداء',
    arcEn: 'Black Organization Arc',
    year: '1997',
    accentColor: '#7c3aed',
    coverCharacterId: 'haibara',
    pages: [
      {
        pageNumber: 1,
        layout: 'cover',
        titleAr: 'الملف 176: لقاء الطالبة الجديدة',
        titleEn: 'FILE 176: A New Transfer Student',
        captionAr: 'نظرة واحدة باردة... وهوية كونان على المحك!',
        captionEn: 'One cold glance... and Conan’s secret hangs by a thread!',
        clueTagAr: 'المجلد 18 · 5 صفحات',
        clueTagEn: 'Vol. 18 · 5 Pages',
      },
      {
        pageNumber: 2,
        layout: 'split',
        panels: [
          {
            narrationAr: 'مدرسة تيتان الابتدائية — تدخل طالبة هادئة بنظرات ثاقبة...',
            narrationEn: 'Teitan Elementary — a quiet new student enters with sharp eyes...',
            speakerAr: 'آي هايبرا',
            speakerEn: 'Ai Haibara',
            dialogueAr: 'اسمي آي هايبرا... سررت بلقائك يا إدوغاوا كونان.',
            dialogueEn: 'My name is Ai Haibara... pleased to meet you, Edogawa Conan.',
            sfx: 'ジッ...',
            characterId: 'haibara',
          },
          {
            speakerAr: 'كونان',
            speakerEn: 'Conan',
            dialogueAr: 'لماذا أشعر بأنها تخفي شيئاً ثقيلاً خلف ذلك الهدوء؟',
            dialogueEn: 'Why does she feel like she is hiding something heavy behind that calm?',
            characterId: 'conan',
          },
        ],
      },
      {
        pageNumber: 3,
        layout: 'reveal',
        titleAr: 'الاعتراف الصادم تحت المطر',
        titleEn: 'Shocking Confession in the Rain',
        panels: [
          {
            speakerAr: 'شيري / هايبرا',
            speakerEn: 'Sherry / Haibara',
            dialogueAr: 'هل تدرك ما الذي فعلته؟ العقار الذي قلّص جسدك... أنا من صنعته!',
            dialogueEn: 'Do you realize what happened? The poison that shrank you... I created it!',
            sfx: 'ガーン!!',
            characterId: 'haibara',
          },
        ],
      },
      {
        pageNumber: 4,
        layout: 'split',
        panels: [
          {
            narrationAr: 'بداية تحالف غامض بين العقلين الأذكى في مواجهة الظلال...',
            narrationEn: 'The birth of an unlikely alliance facing the shadows...',
            speakerAr: 'هايبرا',
            speakerEn: 'Haibara',
            dialogueAr: 'لم يعد هناك طريق للعودة... لكن معاً قد نصنع ترياقاً.',
            dialogueEn: 'There is no turning back... yet together we may find an antidote.',
            characterId: 'haibara',
          },
          {
            speakerAr: 'كونان',
            speakerEn: 'Conan',
            dialogueAr: 'لا تهربي من قدرك يا هايبرا... سأحميك من المنظمة!',
            dialogueEn: 'Do not run from your fate, Haibara... I will protect you from them!',
            characterId: 'conan',
          },
        ],
      },
      {
        pageNumber: 5,
        layout: 'climax',
        titleAr: 'شريكة السر — الفصل مستمر',
        titleEn: 'Partner in Secret — Continues',
        captionAr: 'أيقظ هذا الفصل أخطر وأروع صراع في تاريخ المانجا.',
        captionEn: 'This chapter ignited the greatest rivalry in manga history.',
      },
    ],
  },
  {
    id: 'manga-file-429',
    volume: 42,
    fileNumber: 'FILE 429',
    titleAr: 'مواجهة اكتمال القمر',
    titleEn: 'Head-to-Head Match on a Full Moon',
    subtitleAr: 'المعركة الكبرى ضد فيرموث تحت ضوء القمر',
    subtitleEn: 'The grand showdown against Vermouth beneath the full moon',
    arcAr: 'آرك فيرموث',
    arcEn: 'Vermouth Arc',
    year: '2003',
    accentColor: '#d97706',
    coverCharacterId: 'vermouth',
    pages: [
      {
        pageNumber: 1,
        layout: 'cover',
        titleAr: 'الملف 429: مواجهة اكتمال القمر',
        titleEn: 'FILE 429: Full Moon Showdown',
        captionAr: 'سرٌ يصنع امرأة... وطلقة فضية تكسر الظلام!',
        captionEn: 'A secret makes a woman woman... and a silver bullet shatters the dark!',
        clueTagAr: 'المجلد 42 · 5 صفحات',
        clueTagEn: 'Vol. 42 · 5 Pages',
      },
      {
        pageNumber: 2,
        layout: 'split',
        panels: [
          {
            speakerAr: 'فيرموث',
            speakerEn: 'Vermouth',
            dialogueAr: 'A secret makes a woman woman... حان وقت إسدال الستار.',
            dialogueEn: 'A secret makes a woman woman... time to close the curtain.',
            sfx: 'フッ...',
            characterId: 'vermouth',
          },
          {
            speakerAr: 'جودي ستارلينغ',
            speakerEn: 'Jodie Starling',
            dialogueAr: 'انتظرت هذه اللحظة طويلاً لإنهاء مطاردتي!',
            dialogueEn: 'I have waited far too long to end this chase!',
            characterId: 'jodie',
          },
        ],
      },
      {
        pageNumber: 3,
        layout: 'triple',
        clueTagAr: 'التدخل الحاسم: الرصاصة الفضية',
        clueTagEn: 'Decisive Entry: Silver Bullet',
        panels: [
          {
            narrationAr: 'على الرصيف البحري... تتصادم خطط الـFBI والمنظمة السوداء.',
            narrationEn: 'By the docks... FBI plans collide with the Black Organization.',
            sfx: 'バァン!!',
          },
          {
            speakerAr: 'شويتشي أكاي',
            speakerEn: 'Shuichi Akai',
            dialogueAr: 'تراجعي يا فيرموث... لقد انتهى عرضك الليلة.',
            dialogueEn: 'Stand down, Vermouth... your show ends tonight.',
            characterId: 'akai',
          },
          {
            speakerAr: 'كونان',
            speakerEn: 'Conan',
            dialogueAr: 'لم أترك أي قطعة في هذه اللعبة للصدفة!',
            dialogueEn: 'I did not leave a single move in this game to chance!',
            characterId: 'conan',
          },
        ],
      },
      {
        pageNumber: 4,
        layout: 'reveal',
        titleAr: 'الابتسامة الأخيرة في الظلام',
        titleEn: 'The Final Smile in the Dark',
        panels: [
          {
            speakerAr: 'فيرموث',
            speakerEn: 'Vermouth',
            dialogueAr: 'ربما لا نحتاج رصاصتين فضيتين... هناك واحدة تكفي لإسقاط الإمبراطورية!',
            dialogueEn: 'Perhaps we do not need two silver bullets... one alone may shatter it all!',
            sfx: 'ニヤリ',
            characterId: 'vermouth',
          },
        ],
      },
      {
        pageNumber: 5,
        layout: 'climax',
        titleAr: 'نهاية آرك فيرموث الأسطوري',
        titleEn: 'End of the Legendary Vermouth Arc',
        captionAr: 'مواجهة تُصنّف من أعظم فصول الإثارة والذكاء في المانجا.',
        captionEn: 'Ranked among the greatest suspense chapters ever drawn.',
      },
    ],
  },
  {
    id: 'manga-file-893',
    volume: 85,
    fileNumber: 'FILE 893',
    titleAr: 'العودة القرمزية',
    titleEn: 'The Scarlet Return',
    subtitleAr: 'خطة شينتشي وأكاي لإبهار بوربون وكشف الحقيقة',
    subtitleEn: 'Shinichi & Akai’s masterstroke to shock Bourbon',
    arcAr: 'الآرك القرمزي',
    arcEn: 'Scarlet Arc',
    year: '2014',
    accentColor: '#e11d48',
    coverCharacterId: 'akai',
    pages: [
      {
        pageNumber: 1,
        layout: 'cover',
        titleAr: 'الملف 893: العودة القرمزية',
        titleEn: 'FILE 893: The Scarlet Return',
        captionAr: 'المفاجأة الكبرى في ممر رايها... الرصاصة الفضية لا تموت!',
        captionEn: 'The grand reveal at Raiha Pass... the Silver Bullet returns!',
        clueTagAr: 'المجلد 85 · 4 صفحات',
        clueTagEn: 'Vol. 85 · 4 Pages',
      },
      {
        pageNumber: 2,
        layout: 'split',
        panels: [
          {
            speakerAr: 'تورو أمورو / بوربون',
            speakerEn: 'Toru Amuro / Bourbon',
            dialogueAr: 'الاستنتاج اكتمل... سوبارو أوكيا ليس سوى شويتشي أكاي متنكراً!',
            dialogueEn: 'My deduction is complete... Subaru Okiya is none other than Shuichi Akai!',
            sfx: 'バッ!!',
            characterId: 'amuro',
          },
          {
            speakerAr: 'كونان',
            speakerEn: 'Conan',
            dialogueAr: 'أحياناً عليك أن تتفوق على أذكى خصومك بخطوتين كاملتين...',
            dialogueEn: 'Sometimes you have to outthink your smartest rival by two full moves...',
            characterId: 'conan',
          },
        ],
      },
      {
        pageNumber: 3,
        layout: 'reveal',
        titleAr: 'الصوت الذي لم يتوقعه أحد',
        titleEn: 'The Voice Nobody Expected',
        panels: [
          {
            speakerAr: 'شويتشي أكاي',
            speakerEn: 'Shuichi Akai',
            dialogueAr: 'لقد عرفتم هويتي... لكنكم لم تفهموا بعد من أكون يا زيرو!',
            dialogueEn: 'You guessed my face... yet you still misread the move, Zero!',
            sfx: 'ドドド!',
            characterId: 'akai',
          },
        ],
      },
      {
        pageNumber: 4,
        layout: 'climax',
        titleAr: 'انتصار العقل والخطط المتقنة',
        titleEn: 'Triumph of Masterful Strategy',
        captionAr: 'استمتعت بقراءة الملفات؟ يمكنك رفع صفحات أي فصل من جهازك والقراءة بتقليب ثلاثي الأبعاد!',
        captionEn: 'Enjoyed reading? Upload your own chapter images to flip through them in 3D!',
      },
    ],
  },
];

export function loadMangaProgress(): Record<string, number> {
  try {
    const raw = localStorage.getItem(MANGA_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMangaProgress(chapterId: string, pageIndex: number): void {
  try {
    const current = loadMangaProgress();
    current[chapterId] = pageIndex;
    localStorage.setItem(MANGA_PROGRESS_KEY, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }
}
