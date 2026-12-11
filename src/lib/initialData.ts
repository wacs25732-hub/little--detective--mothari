import { Show } from "../types";

export const HERO_FEATURE_IMAGE = "/assets/aistudio/image_d6cf86e0.png";
export const CONAN_CLOSEUP_IMAGE = "/assets/aistudio/image_3b0568f4.png";
export const KAITO_KID_IMAGE = "/assets/aistudio/image_c847637f.png";
export const CONAN_PORTRAIT_IMAGE = "/assets/aistudio/image_d765ba86.png";
export const AGASA_PORTRAIT_IMAGE = "/assets/aistudio/image_869f36a1.png";

export const EXPLICIT_IMAGES = [
  { key: "conan-main", label: "ملصق كونان الرئيسي", url: "/assets/aistudio/image_d6cf86e0.png" },
  { key: "conan-closeup", label: "لقطة كونان إيدوجاوا", url: "/assets/aistudio/image_3b0568f4.png" },
  { key: "conan-portrait", label: "شخصية كونان إيدوجاوا", url: "/assets/aistudio/image_d765ba86.png" },
  { key: "agasa-portrait", label: "البروفيسور هيروشي أغاسا", url: "/assets/aistudio/image_869f36a1.png" },
  { key: "kaito-kid", label: "كايتو كيد (Kaito Kid)", url: "/assets/aistudio/image_c847637f.png" },
  { key: "mothari-logo", label: "شعار الموقع (Mothari)", url: "/assets/aistudio/image_71736792.png" },
];

export const INITIAL_SHOWS: Show[] = [
  {
    id: "conan-episodes",
    title: "المحقق كونان — الحلقات",
    description:
      "سينشي كودو، متحرٍ عبقري في المرحلة الثانوية يتقلص جسده بعد إجباره على تناول عقار APTX 4869 السام من المنظمة السوداء، ليواصل حل أعقد الجرائم متخفياً بهوية الطفل كونان إيدوجاوا.",
    coverImage: HERO_FEATURE_IMAGE,
    releaseYear: "1996",
    status: "ongoing",
    imdbRating: "8.5",
    genres: ["حلقات", "غموض", "تحقيق"],
    episodes: [
      {
        id: "conan-ep-1120",
        showId: "conan-episodes",
        seasonNumber: 29,
        episodeNumber: 1120,
        title: "لغز الكنز المفقود في القصر القديم",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        watchLinks: [
          { quality: "1080p FHD", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4" },
          { quality: "720p HD", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4" }
        ],
        duration: "24:30",
        releaseDate: "2026-10-15",
        status: "published",
        staff: "ترجمة: فريق موثاري · تدقيق: كودو",
        description:
          "يصل كونان وران وموري إلى قصر أثري معزول إثر دعوة غامضة، وسرعان ما تنكشف سلسلة من الرموز المشفرة التي تهدد حياة الورثة.",
        type: "manga",
        arc: "القضايا الحديثة",
        coverImage: CONAN_CLOSEUP_IMAGE,
        orderIndex: 0
      },
      {
        id: "conan-ep-1121",
        showId: "conan-episodes",
        seasonNumber: 29,
        episodeNumber: 1121,
        title: "تحدي كايتو كيد وجوهرة القمر القرمزي",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        watchLinks: [
          { quality: "1080p FHD", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4" }
        ],
        duration: "24:10",
        releaseDate: "2026-10-22",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "يتلقى العم جيروكيتشي بطاقة تحدٍ جديدة من اللص الطائر كايتو كيد لسرقة جوهرة نادرة وسط حراسة أمنية مشددة.",
        type: "manga",
        arc: "مواجهات كايتو كيد",
        coverImage: KAITO_KID_IMAGE,
        orderIndex: 1
      },
      {
        id: "conan-ep-1077",
        showId: "conan-episodes",
        seasonNumber: 27,
        episodeNumber: 1077,
        title: "مكيدة المنظمة السوداء: الصيد",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
        duration: "24:45",
        releaseDate: "2023-03-25",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "تعود خيوط المواجهة مع جين وفودكا للواجهة عندما يكتشف مكتب التحقيقات الفيدرالي شيفرة سرية تشير إلى تحرك جديد للمنظمة.",
        type: "manga",
        arc: "أرك روم والمنظمة السوداء",
        coverImage: HERO_FEATURE_IMAGE,
        orderIndex: 2
      },
      {
        id: "conan-ep-701",
        showId: "conan-episodes",
        seasonNumber: 21,
        episodeNumber: 701,
        title: "قطار الغموض الأسود — المغادرة",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
        duration: "48:00",
        releaseDate: "2013-07-13",
        status: "published",
        staff: "ترجمة وتوقيت: فريق موثاري",
        description:
          "رحلة على متن قطار بيل تري السريع تتحول إلى سباق مع الزمن عندما تحاصر المنظمة السوداء شيهو ميانو داخل المقصورات المغلقة.",
        type: "special",
        arc: "أرك بوربون",
        coverImage: "",
        orderIndex: 3
      },
      {
        id: "conan-ep-345",
        showId: "conan-episodes",
        seasonNumber: 12,
        episodeNumber: 345,
        title: "المواجهة المباشرة مع المنظمة السوداء: لغزان في ليلة اكتمال القمر",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        duration: "110:00",
        releaseDate: "2004-01-05",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "حلقة خاصة تكشف هوية بلموت الحقيقية وسط حفل تنكري غامض ومواجهة حاسمة على الميناء.",
        type: "special",
        arc: "أرك بلموت",
        coverImage: "",
        orderIndex: 4
      },
      {
        id: "conan-ep-11",
        showId: "conan-episodes",
        seasonNumber: 1,
        episodeNumber: 11,
        title: "جريمة سوناتا ضوء القمر",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        duration: "48:00",
        releaseDate: "1996-04-08",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "أول حلقة خاصة في تاريخ المحقق كونان؛ جرائم متسلسلة على جزيرة تسوكيكاجي تتزامن مع عزف مقطوعة بيتهوفن الشهيرة.",
        type: "special",
        arc: "البدايات الكلاسيكية",
        coverImage: "",
        orderIndex: 5
      },
      {
        id: "conan-ep-1",
        showId: "conan-episodes",
        seasonNumber: 1,
        episodeNumber: 1,
        title: "جريمة في قطار الموت",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
        duration: "24:20",
        releaseDate: "1996-01-08",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "نقطة البداية: يحل سينشي كودو جريمة داخل مدينة الملاهي قبل أن يشهد صفقة مشبوهة تقلب حياته رأساً على عقب.",
        type: "manga",
        arc: "البدايات الكلاسيكية",
        coverImage: CONAN_CLOSEUP_IMAGE,
        orderIndex: 6
      },
      {
        id: "conan-ep-1122",
        showId: "conan-episodes",
        seasonNumber: 29,
        episodeNumber: 1122,
        title: "مواجهة في برج طوكيو (مسودة قيد التدقيق)",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        duration: "25:00",
        releaseDate: "2026-12-10",
        status: "draft",
        adminNotes: "الحلقة قيد التدقيق النهائي ورفع نسخة Google Drive 1080p.",
        staff: "فريق موثاري",
        description: "حلقة خاصة لم تُنشر بعد للزوار.",
        type: "manga",
        arc: "القضايا الحديثة",
        coverImage: "",
        orderIndex: 7
      }
    ]
  },
  {
    id: "conan-movies",
    title: "أفلام المحقق كونان السينمائية",
    description:
      "السلسلة السينمائية الكاملة لأفلام المحقق كونان بأعلى جودة ترجمة، من المواجهات البحرية ضد المنظمة السوداء إلى مغامرات كايتو كيد.",
    coverImage: "",
    releaseYear: "1997–2024",
    status: "ongoing",
    imdbRating: "8.8",
    genres: ["أفلام", "سينما", "غموض"],
    episodes: [
      {
        id: "conan-movie-27",
        showId: "conan-movies",
        seasonNumber: 1,
        episodeNumber: 27,
        title: "نجم الخماسي بمليون دولار (The Million-dollar Pentagram)",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
        watchLinks: [
          { quality: "Blu-ray 1080p", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4" }
        ],
        duration: "110:00",
        releaseDate: "2024-04-12",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "يرسل كايتو كيد بطاقة تحدٍ في مدينة هاكوداته مستهدفاً سيفاً تاريخياً، لتتشابك خيوط السرقة مع هيجي هاتوري ولغز كنز قديم.",
        type: "movie",
        arc: "الفيلم السابع والعشرون",
        coverImage: "",
        orderIndex: 0
      },
      {
        id: "conan-movie-26",
        showId: "conan-movies",
        seasonNumber: 1,
        episodeNumber: 26,
        title: "الغواصة الحديدية السوداء (Black Iron Submarine)",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
        watchLinks: [
          { quality: "Blu-ray 1080p", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4" }
        ],
        duration: "109:00",
        releaseDate: "2023-04-14",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "في منشأة العوامة الهادئة قبالة سواحل طوكيو، تهاجم المنظمة السوداء نظام التعرف العالمي وتخطف مهندسة، ليواجه كونان خطراً يهدد هوية هايبارا.",
        type: "movie",
        arc: "الفيلم السادس والعشرون",
        coverImage: "",
        orderIndex: 1
      },
      {
        id: "conan-movie-25",
        showId: "conan-movies",
        seasonNumber: 1,
        episodeNumber: 25,
        title: "عروس هالوين (The Bride of Halloween)",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        duration: "110:00",
        releaseDate: "2022-04-15",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "تتحول احتفالات شيبويا الصاخبة إلى ساحة مطاردة متفجرة عندما يظهر مفجر غامض يرتبط بقضية قديمة لفرقة أكاديمية الشرطة.",
        type: "movie",
        arc: "الفيلم الخامس والعشرون",
        coverImage: "",
        orderIndex: 2
      },
      {
        id: "conan-movie-24",
        showId: "conan-movies",
        seasonNumber: 1,
        episodeNumber: 24,
        title: "الرصاصة القرمزية (The Scarlet Bullet)",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        duration: "110:00",
        releaseDate: "2021-04-16",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "تتجمع عائلة أكاي في طوكيو بالتزامن مع اختطاف رعاة الألعاب الرياضية العالمية وانطلاق أسرع قطار فائق السرعة في العالم.",
        type: "movie",
        arc: "الفيلم الرابع والعشرون",
        coverImage: "",
        orderIndex: 3
      },
      {
        id: "conan-movie-13",
        showId: "conan-movies",
        seasonNumber: 1,
        episodeNumber: 13,
        title: "المطارد الأسود (The Raven Chaser)",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        duration: "111:00",
        releaseDate: "2009-04-18",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "جرائم قتل غامضة عبر عدة محافظات يابانية تترك خلفها قطع ماهجونغ، بينما يتسلل عضو جديد من المنظمة السوداء يُدعى أيريش لكشف سر كونان.",
        type: "movie",
        arc: "الفيلم الثالث عشر",
        coverImage: "",
        orderIndex: 4
      },
      {
        id: "conan-movie-6",
        showId: "conan-movies",
        seasonNumber: 1,
        episodeNumber: 6,
        title: "خيال شارع بيكر (The Phantom of Baker Street)",
        link: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        duration: "107:00",
        releaseDate: "2002-04-20",
        status: "published",
        staff: "ترجمة: فريق موثاري",
        description:
          "يُحتجز خمسون طفلاً داخل محاكاة افتراضية للندن في القرن التاسع عشر، وعلى كونان حل لغز جاك السفاح لإنقاذ الجميع.",
        type: "movie",
        arc: "الفيلم السادس",
        coverImage: "",
        orderIndex: 5
      }
    ]
  }
];
