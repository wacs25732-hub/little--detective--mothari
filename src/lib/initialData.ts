import { Show } from "../types";

export const HERO_FEATURE_IMAGE = "/assets/aistudio/image_d6cf86e0.png";
export const CONAN_CLOSEUP_IMAGE = "/assets/aistudio/image_3b0568f4.png";
export const CONAN_IMAGE = "/assets/aistudio/image_acbfe2df.png";
export const HAIBARA_IMAGE = "/assets/aistudio/image_94e5c9d4.png";
export const AKAI_IMAGE = "/assets/aistudio/image_ce65e45b.png";
export const AMURO_IMAGE = "/assets/aistudio/image_409d76cf.png";
export const RAN_IMAGE = "/assets/aistudio/image_b7b068f4.png";
export const GIN_IMAGE = "/assets/aistudio/image_5f1ffbf4.png";
export const KOGORO_IMAGE = "/assets/aistudio/image_07cf016e.png";
export const KAITO_KID_IMAGE = "/assets/aistudio/image_2c7f09d7.png";
export const CONAN_PORTRAIT_IMAGE = "/assets/aistudio/image_d765ba86.png";
export const AGASA_PORTRAIT_IMAGE = "/assets/aistudio/image_869f36a1.png";

export const EXPLICIT_IMAGES = [
  { key: "conan-main", label: "ملصق كونان الرئيسي", url: "/assets/aistudio/image_d6cf86e0.png" },
  { key: "conan-closeup", label: "لقطة كونان إيدوجاوا", url: "/assets/aistudio/image_3b0568f4.png" },
  { key: "conan-portrait", label: "شخصية كونان إيدوجاوا", url: "/assets/aistudio/image_acbfe2df.png" },
  { key: "haibara-portrait", label: "آي هايبارا", url: "/assets/aistudio/image_94e5c9d4.png" },
  { key: "akai-portrait", label: "شويشي أكاي", url: "/assets/aistudio/image_ce65e45b.png" },
  { key: "amuro-portrait", label: "تورو أمورو", url: "/assets/aistudio/image_409d76cf.png" },
  { key: "ran-portrait", label: "ران موري", url: "/assets/aistudio/image_b7b068f4.png" },
  { key: "gin-portrait", label: "جين", url: "/assets/aistudio/image_5f1ffbf4.png" },
  { key: "kogoro-portrait", label: "كوغورو موري", url: "/assets/aistudio/image_07cf016e.png" },
  { key: "agasa-portrait", label: "البروفيسور هيروشي أغاسا", url: "/assets/aistudio/image_869f36a1.png" },
  { key: "kaito-kid", label: "كايتو كيد (Kaito Kid)", url: "/assets/aistudio/image_2c7f09d7.png" },
  { key: "mothari-logo", label: "شعار الموقع (Mothari)", url: "/assets/aistudio/image_71736792.png" },
];

export const PURGED_DEMO_EPISODE_IDS = [
  "conan-ep-1120",
  "conan-ep-1121",
  "conan-ep-1077",
  "conan-ep-701",
  "conan-ep-345",
  "conan-ep-11",
  "conan-ep-1",
  "conan-ep-1122",
] as const;

export const PURGED_DEMO_EPISODE_ID_SET = new Set<string>(PURGED_DEMO_EPISODE_IDS);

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
    episodes: []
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
        link: "",
        watchLinks: [],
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
        link: "",
        watchLinks: [],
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
        link: "",
        watchLinks: [],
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
        link: "",
        watchLinks: [],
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
        link: "",
        watchLinks: [],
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
        link: "",
        watchLinks: [],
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
