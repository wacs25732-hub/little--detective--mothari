import { useCallback, useEffect, useMemo, useState } from "react";
import { Language } from "../../lib/i18n";
import {
  playButtonClick,
  playConanChime,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileSearch,
  HelpCircle,
  Lightbulb,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";

interface CrimeCaseGameProps {
  language: Language;
  phoneMode?: boolean;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

type CasePhase = "briefing" | "investigating" | "solved" | "timeout";
type DossierTab = "clues" | "suspects" | "solve";
type HotspotKind = "corpse" | "desk" | "window" | "safe" | "clock";

interface CaseHotspot {
  id: string;
  kind: HotspotKind;
  x: number;
  y: number;
  labelAr: string;
  labelEn: string;
  clueTitleAr: string;
  clueTitleEn: string;
  clueDetailAr: string;
  clueDetailEn: string;
  isCritical?: boolean;
}

interface CaseSuspect {
  id: string;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  roleEn: string;
  alibiAr: string;
  alibiEn: string;
  traitAr: string;
  traitEn: string;
}

interface DeductionQuestion {
  correctIndex: number;
  optionsAr: string[];
  optionsEn: string[];
}

interface CrimeCaseScenario {
  id: string;
  code: string;
  titleAr: string;
  titleEn: string;
  roomNameAr: string;
  roomNameEn: string;
  victimNameAr: string;
  victimNameEn: string;
  briefingAr: string;
  briefingEn: string;
  corpsePose: { x: number; y: number; angle: number };
  hotspots: CaseHotspot[];
  suspects: CaseSuspect[];
  culpritId: string;
  evidenceDeduction: DeductionQuestion;
  trickDeduction: DeductionQuestion;
  truthSummaryAr: string;
  truthSummaryEn: string;
}

const CASE_DURATION_SECONDS = 10 * 60; // 10 minutes
const WRONG_GUESS_PENALTY_SECONDS = 45;
const CASE_RECORDS_STORAGE_KEY = "conan_crime_case_records_v1";

const CRIME_CASES: CrimeCaseScenario[] = [
  {
    id: "locked-study",
    code: "CASE-01",
    titleAr: "جريمة غرفة المكتبة المغلقة",
    titleEn: "The Locked Study Murder",
    roomNameAr: "المكتبة الخاصة — الطابق الثاني",
    roomNameEn: "Private Study — 2nd Floor",
    victimNameAr: "البارون كورودا",
    victimNameEn: "Baron Kuroda",
    briefingAr:
      "عُثر على البارون كورودا جثةً هامدة داخل مكتبته المغلقة من الداخل الساعة 11:55 ليلاً. افحص الجثة وأركان الغرفة، اجمع الدلائل الخمسة، واكشف القاتل وخدعة الغرفة المغلقة خلال 10 دقائق.",
    briefingEn:
      "Baron Kuroda was found dead inside his locked study at 11:55 PM. Examine the corpse and room hotspots, gather all 5 clues, and deduce the killer and locked-room trick within 10 minutes.",
    corpsePose: { x: 205, y: 175, angle: -24 },
    hotspots: [
      {
        id: "hs-corpse",
        kind: "corpse",
        x: 205,
        y: 175,
        labelAr: "الجثة ومحيط الطباشير",
        labelEn: "Corpse & Chalk Outline",
        clueTitleAr: "ساعة متوقفة وقصاصة قماش أزرق",
        clueTitleEn: "Stopped Watch & Torn Blue Linen",
        clueDetailAr:
          "توقفت ساعة جيب الضحية عند 11:42 إثر سقوطه، وفي قبضته اليمنى قصاصة ممزقة من سترة كتان زرقاء عليها خيط فضي.",
        clueDetailEn:
          "The victim's pocket watch shattered at 11:42 upon collapse. Clutched in his right hand is a torn cuff corner of blue linen fabric.",
        isCritical: true,
      },
      {
        id: "hs-desk",
        kind: "desk",
        x: 112,
        y: 108,
        labelAr: "المكتب وكوب الشاي",
        labelEn: "Mahogany Desk & Teacup",
        clueTitleAr: "سمّ سريع المفعول في الشاي",
        clueTitleEn: "Sedative Poison in Teacup",
        clueDetailAr:
          "بقايا سمّ في الكوب وتلطخ ممسوح على المقبض بمنديل، بينما بصمات كبير الخدم موجودة فقط على الصحن السفلي الذي قدّمه الساعة 11:15.",
        clueDetailEn:
          "Poison residue inside the cup with the handle wiped clean. The butler's prints appear only on the saucer from serving at 11:15.",
      },
      {
        id: "hs-window",
        kind: "window",
        x: 342,
        y: 82,
        labelAr: "نافذة الشرفة المغلقة",
        labelEn: "Latched Balcony Window",
        clueTitleAr: "خيط صيد رفيع على المزلاج",
        clueTitleEn: "Thin Fishing Line on Latch",
        clueDetailAr:
          "النافذة مقفلة من الداخل ولا آثار أقدام على الشرفة المبتلة، لكن علق خيط صيد شفاف رفيع بحافة المزلاج المعدني.",
        clueDetailEn:
          "Window latched from inside with zero wet footprints outside, yet a taut snippet of clear fishing line is snagged on the metal latch.",
        isCritical: true,
      },
      {
        id: "hs-safe",
        kind: "safe",
        x: 64,
        y: 214,
        labelAr: "رف الكتب والخزنة",
        labelEn: "Bookshelf & Open Safe",
        clueTitleAr: "سجل اختلاس بحرف R",
        clueTitleEn: "Embezzlement Ledger Marked 'R'",
        clueDetailAr:
          "باب الخزنة مفتوح والوصية الجديدة مفقودة؛ وبجانبها صفحة محترقة جزئياً تكشف اختلاس 40 مليون ين مسجلة باسم يبدأ بالحرف (R).",
        clueDetailEn:
          "The new will is missing from the open safe. A half-burned ledger sheet reveals a ¥40M embezzlement tied to the initial 'R'.",
        isCritical: true,
      },
      {
        id: "hs-clock",
        kind: "clock",
        x: 332,
        y: 222,
        labelAr: "ساعة الحائط الأرضية",
        labelEn: "Grandfather Clock",
        clueTitleAr: "بكرة خيط مخبأة خلف البندول",
        clueTitleEn: "Spool Hidden Behind Pendulum",
        clueDetailAr:
          "داخل صندوق الساعة بكرة خيط صيد متطابقة مع الخيط المعلق على مزلاج النافذة؛ سُحبت لإغلاق المزلاج من الممر بعد خروج الجاني.",
        clueDetailEn:
          "Inside the clock cabinet sits a fishing-line spool matching the window latch fiber—used to pull the latch shut from outside.",
      },
    ],
    suspects: [
      {
        id: "rintaro",
        nameAr: "رينتارو (Rintaro)",
        nameEn: "Rintaro (Secretary)",
        roleAr: "السكرتير المالي للبارون",
        roleEn: "Financial Secretary",
        alibiAr: "يدّعي أنه بقي في المطبخ يراجع الفواتير من 11:20 حتى 12:00 دون شهود.",
        alibiEn: "Claims he stayed alone in the kitchen checking receipts from 11:20 to 12:00.",
        traitAr: "يرتدي سترة كتان زرقاء ينقصها جزء من الكم الأيمن، واسمه يبدأ بحرف R.",
        traitEn: "Wearing a blue linen jacket missing a cuff corner; initial starts with R.",
      },
      {
        id: "hikaru",
        nameAr: "هيكارو (Hikaru)",
        nameEn: "Hikaru (Head Butler)",
        roleAr: "كبير الخدم منذ 20 عاماً",
        roleEn: "Head Butler",
        alibiAr: "أعدّ الشاي الساعة 11:15 ثم استقبل سائق التوصيل عند البوابة من 11:30 حتى 11:50.",
        alibiEn: "Served tea at 11:15, then met the courier at the front gate from 11:30 to 11:50.",
        traitAr: "يرتدي بدلة صوفية سوداء وقفازات بيضاء، وبصماته على صحن التقديم.",
        traitEn: "Wears a black wool tailcoat and white gloves; saucer prints only.",
      },
      {
        id: "mariko",
        nameAr: "ماريكو (Mariko)",
        nameEn: "Mariko (Niece)",
        roleAr: "ابنة أخت البارون",
        roleEn: "Baron's Niece",
        alibiAr: "كانت تعزف البيانو في الصالون السفلي أمام ثلاثة ضيوف بين 11:30 و11:50.",
        alibiEn: "Played piano in the downstairs parlor before 3 witnesses from 11:30 to 11:50.",
        traitAr: "ترتدي فستاناً قرمزي اللون؛ تشاجرت مع عمها عصراً حول القصر.",
        traitEn: "Wears a crimson dress; argued with her uncle earlier in the afternoon.",
      },
    ],
    culpritId: "rintaro",
    evidenceDeduction: {
      correctIndex: 0,
      optionsAr: [
        "قصاصة السترة الكتانية الزرقاء + سجل الاختلاس بحرف R",
        "بصمة كبير الخدم على صحن كوب الشاي",
        "شجار ابنة الأخت حول القصر عصراً",
      ],
      optionsEn: [
        "Torn blue linen cuff in victim's hand + 'R' embezzlement ledger",
        "Butler's fingerprint on the tea saucer",
        "Afternoon argument over the mansion",
      ],
    },
    trickDeduction: {
      correctIndex: 1,
      optionsAr: [
        "هرب القاتل عبر مدفأة الغرفة إلى السطح",
        "سحب مزلاج النافذة من الخارج باستخدام خيط الصيد وبكرة الساعة",
        "تزييف توقيت ساعة الضحية إلى 11:42 قبل القتل بساعتين",
      ],
      optionsEn: [
        "Escaped up the fireplace chimney to the roof",
        "Pulled the window latch shut from outside using fishing line & clock spool",
        "Set the victim's pocket watch back two hours prior",
      ],
    },
    truthSummaryAr:
      "أخفى رينتارو اختلاس 40 مليون ين، لكن البارون اكتشف السجل وأوشك على فصله. دسّ رينتارو السم في الشاي وعندما حاول البارون منعه مزّق طرف سترته الزرقاء، ثم خرج وأغلق مزلاج الشرفة من الممر بسحب خيط الصيد المخبأ في الساعة.",
    truthSummaryEn:
      "Rintaro embezzled ¥40M and faced exposure. After poisoning the tea, the Baron tore Rintaro's blue cuff during the struggle. Rintaro slipped out and snapped the balcony latch shut remotely using fishing line anchored inside the clock.",
  },
  {
    id: "suite-1408",
    code: "CASE-02",
    titleAr: "لغز جناح الفندق 1408",
    titleEn: "Suite 1408 Velvet Mystery",
    roomNameAr: "الجناح الفاخر 1408 — فندق بيكا",
    roomNameEn: "Penthouse Suite 1408 — Beika Hotel",
    victimNameAr: "كينجي ساتو (مقيّم اللوحات)",
    victimNameEn: "Kenji Sato (Art Appraiser)",
    briefingAr:
      "قُتل خبير اللوحات كينجي ساتو أثناء انقطاع الكهرباء داخل الجناح 1408 وبدا المشهد وكأنه سطو مسلح. افحص الجثة والغرفة لتكشف الخدعة والقاتل قبل نفاد الـ 10 دقائق.",
    briefingEn:
      "Art appraiser Kenji Sato was struck down during a blackout in Suite 1408 in an apparent burglary. Inspect the corpse and suite to expose the staged crime within 10 minutes.",
    corpsePose: { x: 215, y: 185, angle: 16 },
    hotspots: [
      {
        id: "s2-corpse",
        kind: "corpse",
        x: 215,
        y: 185,
        labelAr: "الجثة ومحيط الطباشير",
        labelEn: "Corpse & Chalk Outline",
        clueTitleAr: "ساعة مكسورة وغبار جص أبيض",
        clueTitleEn: "Cracked Watch & White Plaster Dust",
        clueDetailAr:
          "توقفت ساعة الضحية عند 10:15 بضربة على الصدغ الأيسر، وعلى كتفه بقايا غبار جص أبيض ناعم لا يتطابق مع الطابق.",
        clueDetailEn:
          "Victim's watch cracked at 10:15 from a temple blow; fine white wall-plaster dust coats his left shoulder.",
        isCritical: true,
      },
      {
        id: "s2-desk",
        kind: "desk",
        x: 105,
        y: 118,
        labelAr: "الطاولة والمزهرية المحطمة",
        labelEn: "Side Table & Shattered Vase",
        clueTitleAr: "زر قميص فضي بنقش النسر",
        clueTitleEn: "Silver Eagle Cufflink Under Rug",
        clueDetailAr:
          "تحت طرف السجادة قرب شظايا الكريستال سقط زر قميص فضي محفور عليه شعار النسر الخاص بإدارة الفندق.",
        clueDetailEn:
          "Wedged beneath the rug corner near crystal shards lies a silver eagle cufflink issued exclusively to hotel management.",
        isCritical: true,
      },
      {
        id: "s2-safe",
        kind: "safe",
        x: 70,
        y: 218,
        labelAr: "اللوحة المائلة وفتحة التهوية",
        labelEn: "Tilted Painting & Air Vent",
        clueTitleAr: "إطار مخلوع بمفك لتزييف السرقة",
        clueTitleEn: "Pried Frame Staging a Theft",
        clueDetailAr:
          "خلف اللوحة المائلة غبار جص متطاير حديثاً؛ لم تُسرق اللوحة الأصلية بل بقيت في حقيبة الضحية، ما يثبت أن السرقة مفبركة.",
        clueDetailEn:
          "Fresh plaster dust inside the vent behind the tilted painting—while the real artwork stayed untouched inside Sato's briefcase.",
      },
      {
        id: "s2-window",
        kind: "window",
        x: 342,
        y: 95,
        labelAr: "شرفة العاصفة والستائر",
        labelEn: "Storm Balcony & Drapes",
        clueTitleAr: "شرفة مطلة على فراغ عمودي",
        clueTitleEn: "Sheer 14th-Floor Drop",
        clueDetailAr:
          "النافذة مغلقة ومواجهة لهبوط عمودي بارتفاع 14 طابقاً يستحيل التسلق منه أو الهرب عبره أثناء العاصفة.",
        clueDetailEn:
          "Windows are bolted shut above a sheer 14-story drop—impossible entry or exit route during the storm.",
      },
      {
        id: "s2-clock",
        kind: "clock",
        x: 325,
        y: 222,
        labelAr: "باب الجناح وسجل البطاقة",
        labelEn: "Suite Door & Keycard Log",
        clueTitleAr: "بطاقة المدير فُتحت الساعة 10:12",
        clueTitleEn: "Manager Keycard Used at 10:12 PM",
        clueDetailAr:
          "النظام الاحتياطي لسجل الأبواب يظهر أن البطاقة الرئيسية رقم 2 فُتحت الساعة 10:12، أي قبل الانقطاع الكهربائي بـ 3 دقائق!",
        clueDetailEn:
          "Battery-backed door log shows Master Card #2 unlocked Suite 1408 at 10:12 PM—not 10:30 as claimed.",
        isCritical: true,
      },
    ],
    suspects: [
      {
        id: "takahashi",
        nameAr: "تاكاهاشي (Takahashi)",
        nameEn: "Takahashi (Hotel Manager)",
        roleAr: "مدير فندق بيكا — حامل البطاقة #2",
        roleEn: "Hotel Manager — Keycard #2",
        alibiAr: "يزعم أنه صعد إلى الجناح الساعة 10:30 فقط لتفقد انقطاع الكهرباء.",
        alibiEn: "Claims he only entered the suite at 10:30 PM to check on the power outage.",
        traitAr: "كمّ قميصه الأيسر مفتوح بدون زر النسر الفضي، وعلى يده أثر جص أبيض.",
        traitEn: "Left sleeve cuff is missing its silver eagle cufflink; faint plaster smudge on sleeve.",
      },
      {
        id: "yuki",
        nameAr: "يوكي (Yuki)",
        nameEn: "Yuki (Assistant)",
        roleAr: "مساعدة المقيّم كينجي",
        roleEn: "Appraiser's Assistant",
        alibiAr: "تظهر في تسجيل كاميرا مقهى البهو من 10:00 حتى 10:30 تتحدث مع النادل.",
        alibiEn: "Visible on lobby cafe CCTV continuously from 10:00 to 10:30 PM.",
        traitAr: "ترتدي معطفاً بيجياً ولا تحمل أي بطاقة رئيسية للأجنحة.",
        traitEn: "Wearing a beige trench coat; carries no master keycards.",
      },
      {
        id: "goro",
        nameAr: "غورو (Goro)",
        nameEn: "Goro (Art Collector)",
        roleAr: "جامع تحف ومنافس سابق",
        roleEn: "Art Collector",
        alibiAr: "غادر الفندق الساعة 9:45 بموجب إيصال استلام السيارة من المواقف.",
        alibiEn: "Left the hotel at 9:45 PM verified by timestamped valet parking ticket.",
        traitAr: "يضع ساعة ذهبية وكان يحاول شراء اللوحة سراً.",
        traitEn: "Wears a gold watch; previously tried to buy the painting privately.",
      },
    ],
    culpritId: "takahashi",
    evidenceDeduction: {
      correctIndex: 1,
      optionsAr: [
        "شهادة إيصال المواقف الساعة 9:45",
        "زر النسر الفضي تحت السجادة + سجل البطاقة #2 الساعة 10:12",
        "وجود اللوحة الأصلية داخل حقيبة الضحية فقط",
      ],
      optionsEn: [
        "Valet parking ticket at 9:45 PM",
        "Silver eagle cufflink under the rug + Keycard #2 log at 10:12",
        "Original painting staying inside the briefcase",
      ],
    },
    trickDeduction: {
      correctIndex: 0,
      optionsAr: [
        "استخدام البطاقة الرئيسية قبل انقطاع الكهرباء وتزييف سرقة اللوحة لتضليل التوقيت",
        "التسلق عبر واجهة الطابق الرابع عشر أثناء العاصفة",
        "تسميم القهوة قبل وصول المساعدة يوكي",
      ],
      optionsEn: [
        "Entering with Master Card #2 before the blackout and staging a robbery",
        "Climbing down the 14th-floor exterior wall in the storm",
        "Poisoning the coffee before Yuki arrived",
      ],
    },
    truthSummaryAr:
      "دخل المدير تاكاهاشي ببطاقته #2 الساعة 10:12 لسرقة وثيقة التقييم المزورة، فباغته ساتو فضربه بالمزهرية مما أوقف ساعته عند 10:15 وسقط زر قميصه الفضي تحت السجادة. فكّ تاكاهاشي لوحة الجدار لتزييف عملية سرقة وإبعاد الشبهات عن وقت دخوله.",
    truthSummaryEn:
      "Manager Takahashi used Keycard #2 at 10:12 PM to silence Sato over forged appraisals. During the struggle at 10:15, Takahashi lost his silver eagle cufflink and tilted the painting to fake a burglary.",
  },
  {
    id: "atelier-case",
    code: "CASE-03",
    titleAr: "لغز استوديو الرسم المعزول",
    titleEn: "Locked Atelier Studio Case",
    roomNameAr: "المرسم الزجاجي — السطح العلوي",
    roomNameEn: "Rooftop Glass Atelier",
    victimNameAr: "هارو أوكي (الرسام الكبير)",
    victimNameEn: "Haruo Aoki (Master Painter)",
    briefingAr:
      "وُجد الرسام هارو أوكي جثةً داخل مرسمه المعزول ذي الكوة السقفية المغلقة وبجواره ألوان مبعثرة. افحص الجثة والدلائل في الغرفة لتكشف القاتل خلال 10 دقائق.",
    briefingEn:
      "Master painter Haruo Aoki was found dead inside his sealed rooftop studio with an unreachable skylight bolted shut. Inspect the body and studio clues to solve the case within 10 minutes.",
    corpsePose: { x: 200, y: 182, angle: -8 },
    hotspots: [
      {
        id: "s3-corpse",
        kind: "corpse",
        x: 200,
        y: 182,
        labelAr: "الجثة وبقعة الطلاء الأزرق",
        labelEn: "Corpse & Cobalt Paint Spill",
        clueTitleAr: "أثر حذاء مقاس 42 قرب الجثة",
        clueTitleEn: "Size 42 Footprint Beside Body",
        clueDetailAr:
          "الضحية يرتدي خفاً مقاس 39، لكن بجانب بقعة الطلاء الكوبالتي الأزرق يظهر أثر حذاء رياضي جاف مقاس 42 متجهاً نحو المدخل.",
        clueDetailEn:
          "The victim wore size 39 slippers, yet a clean size 42 boot print borders the cobalt blue paint spill toward the door.",
        isCritical: true,
      },
      {
        id: "s3-desk",
        kind: "desk",
        x: 110,
        y: 112,
        labelAr: "حامل الرسم واللوحة",
        labelEn: "Easel & Fresh Canvas",
        clueTitleAr: "توقيع مزيف بالأحرف K.M.",
        clueTitleEn: "Forged Initials 'K.M.' on Canvas",
        clueDetailAr:
          "تحت طبقة طلاء أحمر غير جاف حُفرت الأحرف (K.M.) بسكين الرسم في إشارة مستعجلة لهوية مزوّر اللوحات.",
        clueDetailEn:
          "Scratched beneath wet red oil paint with a palette knife are the initials 'K.M.' exposing an art forger.",
        isCritical: true,
      },
      {
        id: "s3-window",
        kind: "window",
        x: 335,
        y: 84,
        labelAr: "كوة السقف وبكرة الحبل",
        labelEn: "Skylight Pulley & Vent",
        clueTitleAr: "ثقل ثلج جاف أغلق الكوة تلقائياً",
        clueTitleEn: "Dry-Ice Counterweight Trick",
        clueDetailAr:
          "علبة المذيبات السامة مفتوحة وكوة السقف مغلقة بإحكام؛ بقايا بخار بارد وحبل منكمش تكشف استخدام ثقل ذائب لإغلاق الكوة تلقائياً بعد خروج الجاني.",
        clueDetailEn:
          "Toxic solvent left open with a shrunken cord tied around a melted dry-ice block that lowered the skylight latch minutes after exit.",
        isCritical: true,
      },
      {
        id: "s3-safe",
        kind: "safe",
        x: 68,
        y: 215,
        labelAr: "سلة المهملات والرسالة",
        labelEn: "Trash Bin & Burnt Note",
        clueTitleAr: "مسودة رسالة تهديد بكشف التزوير",
        clueTitleEn: "Torn Draft Threatening Exposure",
        clueDetailAr:
          "ورقة ممزقة بخط الضحية تتوعد بإبلاغ لجنة المعرض غداً صباحاً عن تزوير التلميذ السابق للوحاته.",
        clueDetailEn:
          "Torn draft in Aoki's handwriting warning that his former apprentice's forgery will be exposed tomorrow morning.",
      },
      {
        id: "s3-clock",
        kind: "clock",
        x: 336,
        y: 222,
        labelAr: "رف أحذية الزوار عند الباب",
        labelEn: "Studio Entry Shoe Rack",
        clueTitleAr: "نقاط طلاء أزرق على حذاء مقاس 42",
        clueTitleEn: "Cobalt Specks on Size 42 Boots",
        clueDetailAr:
          "على نعل حذاء الضيوف مقاس 42 الخاص بالتلميذ السابق كايتو موريتا نقاط من نفس طلاء الكوبالت الأزرق المنسكب.",
        clueDetailEn:
          "The size 42 boots belonging to former student Kaito Morita carry fresh specks of the exact cobalt paint.",
      },
    ],
    suspects: [
      {
        id: "kaito_m",
        nameAr: "كايتو موريتا (Kaito Morita)",
        nameEn: "Kaito Morita (Ex-Apprentice)",
        roleAr: "تلميذ الضحية السابق — مقاس حذاء 42",
        roleEn: "Former Apprentice — Size 42",
        alibiAr: "يقول إنه غادر المرسم قبل الثامنة مساءً ولم يدخل غرفة الرسم مطلقاً.",
        alibiEn: "Claims he left before 8:00 PM and never stepped near the spilled paint.",
        traitAr: "أحرف اسمه (K.M.) وحذاؤه مقاس 42 ملوث بنقاط زرقاء.",
        traitEn: "Initials K.M., wears size 42 boots matching the cobalt paint flecks.",
      },
      {
        id: "sakura",
        nameAr: "ساكورا (Sakura)",
        nameEn: "Sakura (Gallery Curator)",
        roleAr: "أمينة المعرض الفني",
        roleEn: "Gallery Curator",
        alibiAr: "وصلت مع الشرطة بعد انطلاق إنذار الدخان الساعة 8:45 مساءً.",
        alibiEn: "Arrived alongside police after the smoke detector sounded at 8:45 PM.",
        traitAr: "ترتدي كعباً مقاس 37 وكانت تدعم عرض لوحات أستاذها.",
        traitEn: "Wears size 37 heels; championed Aoki's retrospective exhibition.",
      },
      {
        id: "taro",
        nameAr: "تارو (Taro)",
        nameEn: "Taro (Security Guard)",
        roleAr: "حارس المبنى الليلي",
        roleEn: "Building Guard",
        alibiAr: "كان في مكتب الاستقبال السفلي يوقع سجل استلام الطرود الساعة 8:20.",
        alibiEn: "Signed parcel logs at the ground-floor lobby desk at 8:20 PM.",
        traitAr: "حذاؤه مقاس 44 وثقيل ومخصص للمناوبة الليلية.",
        traitEn: "Wears heavy size 44 patrol boots.",
      },
    ],
    culpritId: "kaito_m",
    evidenceDeduction: {
      correctIndex: 2,
      optionsAr: [
        "دفتر تسليم الطرود في الاستقبال الساعة 8:20",
        "انطلاق إنذار الدخان الساعة 8:45 مساءً",
        "أثر الحذاء مقاس 42 بالطلاء الأزرق + التوقيع K.M. ورسالة التهديد",
      ],
      optionsEn: [
        "Ground-floor parcel log signed at 8:20 PM",
        "Smoke detector alarm at 8:45 PM",
        "Size 42 cobalt paint footprint + 'K.M.' signature & exposure draft",
      ],
    },
    trickDeduction: {
      correctIndex: 0,
      optionsAr: [
        "استخدام كتلة ثلج جاف على بكرة كوة السقف لإغلاقها بعد الخروج وخنق الغرفة",
        "استخدام قفل مغناطيسي من الشارع المقابل",
        "ترك النافذة الجانبية مفتوحة طوال الليل",
      ],
      optionsEn: [
        "Dry-ice counterweight on the skylight rope that sealed the studio after exit",
        "Remote magnetic lock operated from across the street",
        "Leaving the side window open all night",
      ],
    },
    truthSummaryAr:
      "أراد التلميذ السابق كايتو موريتا (K.M.) منع أستاذه من فضح تزويره للوحات. دخل بحذائه مقاس 42 تاركاً آثار الطلاء الأزرق، ثم علّق ثقل الثلج الجاف على بكرة كوة السقف لتغلق تلقائياً بعد خروجه ويبدو المرسم مغلقاً من الداخل.",
    truthSummaryEn:
      "Former apprentice Kaito Morita (K.M.) silenced his mentor before the forgery report. Stepping in cobalt paint (size 42), he rigged dry ice on the skylight pulley so the studio sealed itself after he walked out.",
  },
];

function readCaseRecords(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(CASE_RECORDS_STORAGE_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function saveCaseRecord(caseId: string, elapsedSeconds: number) {
  try {
    const current = readCaseRecords();
    const prevBest = typeof current[caseId] === "number" ? current[caseId] : Infinity;
    if (elapsedSeconds < prevBest) {
      current[caseId] = elapsedSeconds;
      localStorage.setItem(CASE_RECORDS_STORAGE_KEY, JSON.stringify(current));
    }
  } catch {
    /* ignore storage errors */
  }
}

function formatClockMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60)
    .toString()
    .padStart(2, "0");
  const secs = (s % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function CrimeCaseGame({
  language,
  phoneMode = false,
  onComplete,
}: CrimeCaseGameProps) {
  const isAr = language === "ar";
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [phase, setPhase] = useState<CasePhase>("briefing");
  const [dossierTab, setDossierTab] = useState<DossierTab>("clues");
  const [timeLeft, setTimeLeft] = useState<number>(CASE_DURATION_SECONDS);
  const [inspectedIds, setInspectedIds] = useState<string[]>([]);
  const [activeSpotId, setActiveSpotId] = useState<string | null>(null);
  const [hintsLeft, setHintsLeft] = useState<number>(2);
  const [hintMessage, setHintMessage] = useState<string>("");
  const [selectedCulpritId, setSelectedCulpritId] = useState<string>("");
  const [selectedEvidenceIdx, setSelectedEvidenceIdx] = useState<number | null>(null);
  const [selectedTrickIdx, setSelectedTrickIdx] = useState<number | null>(null);
  const [deductionFeedback, setDeductionFeedback] = useState<string>("");
  const [wrongAttempts, setWrongAttempts] = useState<number>(0);
  const [records, setRecords] = useState<Record<string, number>>(() => readCaseRecords());

  const activeCase = CRIME_CASES[selectedCaseIdx] || CRIME_CASES[0];

  const startCase = useCallback((idx: number = selectedCaseIdx) => {
    playConanChime();
    setSelectedCaseIdx(idx);
    setPhase("investigating");
    setDossierTab("clues");
    setTimeLeft(CASE_DURATION_SECONDS);
    setInspectedIds([]);
    setActiveSpotId(CRIME_CASES[idx].hotspots[0]?.id || null);
    setHintsLeft(2);
    setHintMessage("");
    setSelectedCulpritId("");
    setSelectedEvidenceIdx(null);
    setSelectedTrickIdx(null);
    setDeductionFeedback("");
    setWrongAttempts(0);
  }, [selectedCaseIdx]);

  // 10-minute live countdown loop while investigating
  useEffect(() => {
    if (phase !== "investigating") return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          playWrongTone();
          setPhase("timeout");
          onComplete(10, 0, 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, onComplete]);

  const activeHotspot = useMemo(
    () =>
      activeCase.hotspots.find((h) => h.id === activeSpotId) ||
      activeCase.hotspots[0],
    [activeCase, activeSpotId]
  );

  const inspectHotspot = useCallback(
    (spotId: string) => {
      if (phase !== "investigating") return;
      const isNew = !inspectedIds.includes(spotId);
      setActiveSpotId(spotId);
      setDossierTab("clues");
      setDeductionFeedback("");
      if (isNew) {
        playDeductionChord();
        setInspectedIds((prev) => [...prev, spotId]);
      } else {
        playButtonClick();
      }
    },
    [phase, inspectedIds]
  );

  const useConanHint = () => {
    if (phase !== "investigating" || hintsLeft <= 0) return;
    const uninspectedCritical = activeCase.hotspots.find(
      (h) => !inspectedIds.includes(h.id) && h.isCritical
    );
    const uninspectedAny = activeCase.hotspots.find(
      (h) => !inspectedIds.includes(h.id)
    );
    const targetSpot = uninspectedCritical || uninspectedAny;

    playConanChime();
    setHintsLeft((prev) => Math.max(0, prev - 1));

    if (targetSpot) {
      setActiveSpotId(targetSpot.id);
      if (!inspectedIds.includes(targetSpot.id)) {
        setInspectedIds((prev) => [...prev, targetSpot.id]);
      }
      setDossierTab("clues");
      setHintMessage(
        isAr
          ? `تلميح كونان: راجع دليل "${targetSpot.labelAr}" وطابق المواصفات مع المشتبه بهم!`
          : `Conan's Hint: Check "${targetSpot.labelEn}" and cross-reference it with suspect traits!`
      );
    } else {
      const culprit = activeCase.suspects.find((s) => s.id === activeCase.culpritId);
      setDossierTab("suspects");
      setHintMessage(
        isAr
          ? `تلميح كونان: ركّز على السمة الفيزيائية للمشتبه به: "${culprit?.traitAr || ""}"`
          : `Conan's Hint: Focus on the physical trait: "${culprit?.traitEn || ""}"`
      );
    }
  };

  const handleSubmitDeduction = () => {
    if (phase !== "investigating") return;
    if (!selectedCulpritId || selectedEvidenceIdx === null || selectedTrickIdx === null) {
      setDeductionFeedback(
        isAr
          ? "اختر القاتل والدليل القاطع وخدعة الغرفة المغلقة قبل إغلاق القضية."
          : "Select the culprit, decisive clue, and locked-room method before submitting."
      );
      return;
    }

    const culpritOk = selectedCulpritId === activeCase.culpritId;
    const evidenceOk = selectedEvidenceIdx === activeCase.evidenceDeduction.correctIndex;
    const trickOk = selectedTrickIdx === activeCase.trickDeduction.correctIndex;
    const matchedParts = Number(culpritOk) + Number(evidenceOk) + Number(trickOk);

    if (matchedParts === 3) {
      playDeductionChord();
      window.setTimeout(() => playSuccessBell(), 160);
      const elapsed = Math.max(1, CASE_DURATION_SECONDS - timeLeft);
      saveCaseRecord(activeCase.id, elapsed);
      setRecords(readCaseRecords());
      setPhase("solved");

      const timeBonus = Math.round((timeLeft / CASE_DURATION_SECONDS) * 200);
      const clueBonus = inspectedIds.length * 25;
      const penalty = wrongAttempts * 40;
      const finalScore = Math.max(120, 300 + timeBonus + clueBonus - penalty);
      const xpEarned = Math.max(55, 85 + Math.round(timeLeft / 20) - wrongAttempts * 10);
      onComplete(xpEarned, finalScore, inspectedIds.length);
      return;
    }

    playWrongTone();
    const nextWrong = wrongAttempts + 1;
    setWrongAttempts(nextWrong);
    setTimeLeft((prev) => {
      const reduced = prev - WRONG_GUESS_PENALTY_SECONDS;
      if (reduced <= 0) {
        setPhase("timeout");
        onComplete(10, 0, 0);
        return 0;
      }
      return reduced;
    });
    setDeductionFeedback(
      isAr
        ? `استنتاج غير مكتمل (${matchedParts}/3 صحيح) — تم خصم 45 ثانية! راجع الدلائل وملاحظات المشتبه بهم.`
        : `Incomplete deduction (${matchedParts}/3 matched) — 45s penalty! Double-check the clues and suspect traits.`
    );
  };

  const timerRatio = Math.max(0, Math.min(100, (timeLeft / CASE_DURATION_SECONDS) * 100));
  const isCriticalTime = timeLeft <= 60;
  const isLowTime = timeLeft <= 150 && timeLeft > 60;
  const elapsedSeconds = Math.max(0, CASE_DURATION_SECONDS - timeLeft);

  // ================= BRIEFING LOBBY =================
  if (phase === "briefing") {
    return (
      <div className="space-y-5">
        <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-red-400">
              <FileSearch className="w-4 h-4 shrink-0" />
              <span>{isAr ? "فعالية قضية مسرح الجريمة" : "Crime Scene Investigation Event"}</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {isAr
                ? "قضية: غرفة، جثة، ودلائل خلال 10 دقائق"
                : "Case: Room, Corpse & Clues in 10 Minutes"}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isAr
                ? "ادخل غرفة الجريمة، افحص الجثة والدلائل الخمسة المخفية، طابقها مع المشتبه بهم، وأثبت الحل قبل نفاد الـ 10 دقائق."
                : "Enter the crime scene, inspect the corpse and 5 hidden clues, cross-check suspects, and solve the locked-room mystery before 10:00 expires."}
            </p>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-red-600/15 border border-red-500/35 text-center shrink-0">
            <div className="text-[11px] text-red-200">
              {isAr ? "الحد الزمني" : "Time Limit"}
            </div>
            <div className="text-lg font-bold font-mono text-white tabular-nums">10:00</div>
          </div>
        </div>

        {/* Select Case Scenario */}
        <div className={`grid gap-3 ${phoneMode ? "grid-cols-1" : "grid-cols-1 md:grid-cols-3"}`}>
          {CRIME_CASES.map((c, idx) => {
            const selected = idx === selectedCaseIdx;
            const bestSec = records[c.id];
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  playButtonClick();
                  setSelectedCaseIdx(idx);
                }}
                className={`text-start rounded-xl p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  selected
                    ? "bg-red-600/12 border-red-500/60 text-white"
                    : "bg-[#07090E] border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/[0.03]"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                    <span className="text-red-400 font-bold">{c.code}</span>
                    <span className="tabular-nums">
                      {typeof bestSec === "number"
                        ? `${isAr ? "أفضل حل:" : "Best:"} ${formatClockMmSs(bestSec)}`
                        : isAr
                        ? "10:00 · 5 دلائل"
                        : "10:00 · 5 clues"}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-white">
                    {isAr ? c.titleAr : c.titleEn}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {isAr ? `المكان: ${c.roomNameAr}` : `Room: ${c.roomNameEn}`}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isAr ? `الضحية: ${c.victimNameAr}` : `Victim: ${c.victimNameEn}`}
                  </p>
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">
                    {c.suspects.length} {isAr ? "مشتبه بهم" : "suspects"}
                  </span>
                  <span className={selected ? "text-red-400 font-bold" : "text-slate-400"}>
                    {selected
                      ? isAr
                        ? "محددة الآن"
                        : "Selected"
                      : isAr
                      ? "اضغط للاختيار"
                      : "Select"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Briefing Preview + Start CTA */}
        <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <span className="font-bold text-white">
              {isAr ? activeCase.titleAr : activeCase.titleEn}
            </span>
            <span className="font-mono text-amber-300 tabular-nums">
              {isAr ? "مكافأة تصل إلى 150 XP" : "Up to 150 XP Reward"}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isAr ? activeCase.briefingAr : activeCase.briefingEn}
          </p>
          <button
            type="button"
            data-sfx="deduction"
            onClick={() => startCase(selectedCaseIdx)}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {isAr ? "دخول مسرح الجريمة وبدء العد (10:00)" : "Enter Crime Scene & Start (10:00)"}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // ================= SOLVED / TIMEOUT END STATES =================
  if (phase === "solved" || phase === "timeout") {
    const won = phase === "solved";
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-[#07090E] border border-white/10 p-5 sm:p-6 text-center space-y-4">
          <div
            className={`w-16 h-16 mx-auto rounded-2xl border flex items-center justify-center ${
              won
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-400"
                : "bg-red-500/15 border-red-500/40 text-red-400"
            }`}
          >
            {won ? <Trophy className="w-8 h-8" /> : <ShieldAlert className="w-8 h-8" />}
          </div>

          <div>
            <p className="text-xs font-mono text-slate-400">
              {activeCase.code} · {isAr ? activeCase.roomNameAr : activeCase.roomNameEn}
            </p>
            <h3 className="text-lg sm:text-xl font-bold text-white mt-1">
              {won
                ? isAr
                  ? "أُغلقت القضية! الحقيقة واحدة دائماً!"
                  : "Case Solved! There Is Always Only One Truth!"
                : isAr
                ? "انتهت الـ 10 دقائق! تمكّن الجاني من الهرب"
                : "Time Expired (10:00)! The Culprit Escaped"}
            </h3>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-[#0B0F18] border border-white/10">
              <span className="text-[11px] text-slate-400 block">
                {isAr ? "الوقت المستغرق" : "Time Taken"}
              </span>
              <span className="text-sm sm:text-base font-bold font-mono text-white tabular-nums mt-0.5 block">
                {formatClockMmSs(elapsedSeconds)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0F18] border border-white/10">
              <span className="text-[11px] text-slate-400 block">
                {isAr ? "الدلائل المكتشفة" : "Clues Found"}
              </span>
              <span className="text-sm sm:text-base font-bold font-mono text-emerald-400 tabular-nums mt-0.5 block">
                {inspectedIds.length} / {activeCase.hotspots.length}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#0B0F18] border border-white/10">
              <span className="text-[11px] text-slate-400 block">
                {isAr ? "أخطاء التحقيق" : "Penalties"}
              </span>
              <span className="text-sm sm:text-base font-bold font-mono text-amber-300 tabular-nums mt-0.5 block">
                {wrongAttempts}
              </span>
            </div>
          </div>

          <div className="text-start rounded-xl bg-[#0B0F18] border border-white/10 p-4 space-y-2">
            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? "ملخص كشف الجريمة" : "Full Case Deduction"}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isAr ? activeCase.truthSummaryAr : activeCase.truthSummaryEn}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <button
              type="button"
              data-sfx="deduction"
              onClick={() => startCase((selectedCaseIdx + 1) % CRIME_CASES.length)}
              className="w-full sm:flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isAr ? "القضية التالية" : "Next Case"}</span>
            </button>
            <button
              type="button"
              onClick={() => startCase(selectedCaseIdx)}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isAr ? "إعادة هذه القضية" : "Replay Case"}</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase("briefing")}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <span>{isAr ? "قائمة القضايا" : "All Cases"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= ACTIVE INVESTIGATION ROOM =================
  return (
    <div className="space-y-4">
      {/* Top Unobtrusive HUD: 10-Min Countdown, Clue Progress, Hint & Case Switch */}
      <div className="rounded-xl bg-[#07090E] border border-white/10 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`px-3 py-1.5 rounded-lg border font-mono text-sm font-extrabold tabular-nums inline-flex items-center gap-1.5 ${
                isCriticalTime
                  ? "bg-red-600/20 border-red-500/60 text-red-300"
                  : isLowTime
                  ? "bg-amber-500/15 border-amber-400/50 text-amber-300"
                  : "bg-[#0B0F18] border-white/15 text-white"
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>{formatClockMmSs(timeLeft)}</span>
              <span className="text-[10px] font-normal opacity-80">
                {isCriticalTime
                  ? isAr
                    ? "حرج"
                    : "CRITICAL"
                  : isLowTime
                  ? isAr
                    ? "سريع"
                    : "HURRY"
                  : "/ 10:00"}
              </span>
            </div>

            <div className="min-w-0 text-xs">
              <div className="font-bold text-white truncate">
                {isAr ? activeCase.titleAr : activeCase.titleEn}
              </div>
              <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                {isAr
                  ? `الدلائل: ${inspectedIds.length}/${activeCase.hotspots.length}`
                  : `Clues: ${inspectedIds.length}/${activeCase.hotspots.length}`}{" "}
                · {isAr ? activeCase.roomNameAr : activeCase.roomNameEn}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={hintsLeft <= 0}
              onClick={useConanHint}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>
                {isAr ? `تلميح (${hintsLeft})` : `Hint (${hintsLeft})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPhase("briefing")}
              title={isAr ? "تغيير القضية" : "Switch Case"}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isAr ? "القضايا" : "Cases"}</span>
            </button>
          </div>
        </div>

        {/* Remaining 10-Min Timer Bar */}
        <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              isCriticalTime
                ? "bg-red-500"
                : isLowTime
                ? "bg-amber-400"
                : "bg-emerald-500"
            }`}
            style={{ width: `${timerRatio}%` }}
          />
        </div>

        {hintMessage && (
          <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200 flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 shrink-0 text-amber-400" />
            <span>{hintMessage}</span>
          </div>
        )}
      </div>

      {/* Main 2-Column Interactive Workspace: Room + Dossier */}
      <div
        className={`grid gap-4 items-start ${
          phoneMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-12"
        }`}
      >
        {/* LEFT: Interactive Crime Scene Room SVG + Active Inspection Card */}
        <div className={`${phoneMode ? "" : "lg:col-span-7"} space-y-3`}>
          <div className="rounded-xl bg-[#07090E] border border-white/10 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-red-400" />
                <span>
                  {isAr
                    ? "غرفة الجريمة — اضغط على الجثة والدلائل لفحصها"
                    : "Crime Scene Room — Tap the corpse & markers to inspect"}
                </span>
              </span>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                {inspectedIds.length}/{activeCase.hotspots.length}
              </span>
            </div>

            {/* Interactive SVG Room Blueprint + Corpse Chalk Outline */}
            <div className="relative w-full rounded-lg overflow-hidden border border-white/10 bg-[#0A0E17]">
              <svg
                viewBox="0 0 400 270"
                className="w-full h-auto block select-none"
                role="img"
                aria-label={isAr ? "مخطط غرفة مسرح الجريمة" : "Crime scene room map"}
              >
                <defs>
                  <pattern
                    id="woodFloorPattern"
                    width="28"
                    height="14"
                    patternUnits="userSpaceOnUse"
                  >
                    <rect width="28" height="14" fill="#131926" />
                    <path
                      d="M0 13.5 H28 M14 0 V14"
                      stroke="rgba(255,255,255,0.045)"
                      strokeWidth="0.8"
                    />
                  </pattern>
                  <radialGradient id="crimeLampGlow" cx="50%" cy="50%" r="55%">
                    <stop offset="0%" stopColor="rgba(239, 68, 68, 0.14)" />
                    <stop offset="65%" stopColor="rgba(245, 158, 11, 0.05)" />
                    <stop offset="100%" stopColor="rgba(10, 14, 23, 0)" />
                  </radialGradient>
                </defs>

                {/* Floor & Room Walls */}
                <rect x="12" y="14" width="376" height="242" rx="6" fill="url(#woodFloorPattern)" />
                <rect
                  x="12"
                  y="14"
                  width="376"
                  height="242"
                  rx="6"
                  fill="none"
                  stroke="#334155"
                  strokeWidth="4"
                />

                {/* Center Rug */}
                <rect
                  x="105"
                  y="85"
                  width="195"
                  height="130"
                  rx="4"
                  fill="#1E1B2E"
                  stroke="rgba(220,38,38,0.28)"
                  strokeWidth="1.5"
                />
                <rect
                  x="114"
                  y="94"
                  width="177"
                  height="112"
                  rx="2"
                  fill="none"
                  stroke="rgba(245,158,11,0.16)"
                  strokeDasharray="4 3"
                  strokeWidth="1"
                />

                {/* Ambient Forensic Spotlight */}
                <circle cx="205" cy="175" r="95" fill="url(#crimeLampGlow)" />

                {/* Locked Entrance Door (Bottom Center-Left) */}
                <g>
                  <rect x="172" y="250" width="56" height="8" fill="#475569" />
                  <path
                    d="M174 252 A42 42 0 0 1 214 218"
                    fill="none"
                    stroke="rgba(148,163,184,0.2)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <rect x="188" y="246" width="24" height="5" rx="2" fill="#dc2626" />
                </g>

                {/* Desk / Easel / Side Table (Top Left) */}
                <g>
                  <rect
                    x="55"
                    y="64"
                    width="110"
                    height="56"
                    rx="4"
                    fill="#3B2314"
                    stroke="#6B4423"
                    strokeWidth="1.5"
                  />
                  <rect x="70" y="74" width="28" height="18" rx="1" fill="#E2E8F0" opacity="0.2" />
                  <circle cx="116" cy="96" r="7" fill="#E2E8F0" opacity="0.35" />
                  <circle cx="116" cy="96" r="4" fill="#0F172A" />
                </g>

                {/* Bookshelf / Safe / Art Wall (Middle Left) */}
                <g>
                  <rect
                    x="22"
                    y="168"
                    width="56"
                    height="68"
                    rx="3"
                    fill="#262F40"
                    stroke="#475569"
                    strokeWidth="1.5"
                  />
                  <rect
                    x="32"
                    y="180"
                    width="34"
                    height="36"
                    rx="2"
                    fill="#0F172A"
                    stroke="#64748B"
                    strokeWidth="1.2"
                  />
                  <circle cx="57" cy="198" r="5" fill="#F59E0B" opacity="0.7" />
                </g>

                {/* Window / Balcony / Skylight (Top Right) */}
                <g>
                  <rect
                    x="284"
                    y="22"
                    width="90"
                    height="66"
                    rx="4"
                    fill="#0E1726"
                    stroke="#38BDF8"
                    strokeOpacity="0.45"
                    strokeWidth="2"
                  />
                  <line
                    x1="329"
                    y1="22"
                    x2="329"
                    y2="88"
                    stroke="rgba(148,163,184,0.35)"
                    strokeWidth="1.5"
                  />
                  <line
                    x1="284"
                    y1="55"
                    x2="374"
                    y2="55"
                    stroke="rgba(148,163,184,0.25)"
                    strokeWidth="1"
                  />
                </g>

                {/* Grandfather Clock / Door Log / Shoe Rack (Bottom Right) */}
                <g>
                  <rect
                    x="306"
                    y="184"
                    width="58"
                    height="58"
                    rx="4"
                    fill="#271D1A"
                    stroke="#78533E"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="335"
                    cy="213"
                    r="15"
                    fill="#0F172A"
                    stroke="#D97706"
                    strokeWidth="1.4"
                  />
                  <path
                    d="M335 213 L335 203 M335 213 L342 217"
                    stroke="#FDE68A"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </g>

                {/* Yellow Police Crime-Scene Ribbon Corner */}
                <path
                  d="M16 48 L48 16"
                  stroke="#F59E0B"
                  strokeWidth="4"
                  strokeDasharray="6 3"
                  opacity="0.7"
                />
                <path
                  d="M352 254 L386 220"
                  stroke="#F59E0B"
                  strokeWidth="4"
                  strokeDasharray="6 3"
                  opacity="0.7"
                />

                {/* CHALK OUTLINE CORPSE (الجثة) */}
                <g
                  transform={`translate(${activeCase.corpsePose.x}, ${activeCase.corpsePose.y}) rotate(${activeCase.corpsePose.angle})`}
                >
                  {/* Blood / Paint Evidence Stain Under Victim */}
                  <ellipse cx="-8" cy="-8" rx="18" ry="12" fill="rgba(220, 38, 38, 0.28)" />
                  {/* Chalk Outline Silhouette */}
                  <circle
                    cx="0"
                    cy="-24"
                    r="9.5"
                    fill="rgba(226, 232, 240, 0.1)"
                    stroke="#F8FAFC"
                    strokeWidth="1.8"
                    strokeDasharray="3.5 2.5"
                  />
                  <path
                    d="M-6 -14 L-22 -4 L-19 2 L-8 -5 L-9 14 L-17 34 L-10 36 L-2 17 L4 17 L13 35 L20 32 L10 13 L9 -5 L21 4 L24 -3 L7 -14 Z"
                    fill="rgba(248, 250, 252, 0.08)"
                    stroke="#F8FAFC"
                    strokeWidth="1.8"
                    strokeDasharray="4 2.5"
                    strokeLinejoin="round"
                  />
                  {/* Subtle Suit / Victim Coat Accent */}
                  <path
                    d="M-7 -12 L7 -12 L9 12 L-9 12 Z"
                    fill="rgba(30, 41, 59, 0.65)"
                    stroke="rgba(148,163,184,0.4)"
                    strokeWidth="1"
                  />
                </g>

                {/* Interactive Room Hotspot Markers */}
                {activeCase.hotspots.map((spot, idx) => {
                  const isInspected = inspectedIds.includes(spot.id);
                  const isActive = activeSpotId === spot.id;
                  const ringColor = isActive
                    ? "#EF4444"
                    : isInspected
                    ? "#10B981"
                    : "#F59E0B";
                  return (
                    <g
                      key={spot.id}
                      role="button"
                      tabIndex={0}
                      aria-label={isAr ? spot.labelAr : spot.labelEn}
                      onClick={() => inspectHotspot(spot.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          inspectHotspot(spot.id);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      {/* Invisible large hit target >= 44px equivalent */}
                      <circle cx={spot.x} cy={spot.y} r="24" fill="transparent" />
                      {isActive && (
                        <circle
                          cx={spot.x}
                          cy={spot.y}
                          r="20"
                          fill="rgba(239,68,68,0.16)"
                          stroke="#EF4444"
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle
                        cx={spot.x}
                        cy={spot.y}
                        r="12"
                        fill={isInspected ? "#064E3B" : "#1E1B18"}
                        stroke={ringColor}
                        strokeWidth="2.2"
                      />
                      <text
                        x={spot.x}
                        y={spot.y + 3.8}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="10"
                        fontWeight="bold"
                        fontFamily="monospace"
                      >
                        {isInspected ? "✓" : idx + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Accessible Quick Hotspot Strip for Easy Mobile & Keyboard Tap */}
            <div className="flex flex-wrap gap-1.5">
              {activeCase.hotspots.map((spot, idx) => {
                const isInspected = inspectedIds.includes(spot.id);
                const isActive = activeSpotId === spot.id;
                return (
                  <button
                    key={`btn-${spot.id}`}
                    type="button"
                    onClick={() => inspectHotspot(spot.id)}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? "bg-red-600 border-red-400 text-white"
                        : isInspected
                        ? "bg-emerald-500/12 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/20"
                        : "bg-[#0B0F18] border-white/10 text-slate-300 hover:border-amber-400/50 hover:text-white"
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-85">
                      {isInspected ? "✓" : `${idx + 1}.`}
                    </span>
                    <span>{isAr ? spot.labelAr : spot.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Forensic Inspection Output Box */}
          {activeHotspot && (
            <div className="rounded-xl bg-[#07090E] border border-white/12 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-300 flex items-center gap-1.5">
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>
                    {isAr
                      ? `فحص: ${activeHotspot.labelAr}`
                      : `Inspecting: ${activeHotspot.labelEn}`}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-emerald-400">
                  {inspectedIds.includes(activeHotspot.id)
                    ? isAr
                      ? "تم التسجيل في ملف الأدلة"
                      : "Logged in Clues"
                    : ""}
                </span>
              </div>
              <h4 className="text-sm font-bold text-white">
                {isAr ? activeHotspot.clueTitleAr : activeHotspot.clueTitleEn}
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                {isAr ? activeHotspot.clueDetailAr : activeHotspot.clueDetailEn}
              </p>
            </div>
          )}
        </div>

        {/* RIGHT: Investigation Dossier Tabs (Clues / Suspects / Solve Case) */}
        <div className={`${phoneMode ? "" : "lg:col-span-5"} rounded-xl bg-[#07090E] border border-white/10 overflow-hidden flex flex-col`}>
          {/* Dossier Tabs */}
          <div className="grid grid-cols-3 p-1 bg-[#0B0F18] border-b border-white/10 gap-1">
            <button
              type="button"
              onClick={() => setDossierTab("clues")}
              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                dossierTab === "clues"
                  ? "bg-red-600 text-white"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <FileSearch className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? `الدلائل (${inspectedIds.length}/${activeCase.hotspots.length})`
                  : `Clues (${inspectedIds.length}/${activeCase.hotspots.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDossierTab("suspects")}
              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                dossierTab === "suspects"
                  ? "bg-red-600 text-white"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? "المشتبه بهم" : "Suspects"}</span>
            </button>

            <button
              type="button"
              onClick={() => setDossierTab("solve")}
              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                dossierTab === "solve"
                  ? "bg-emerald-600 text-white"
                  : "text-emerald-300 hover:text-white hover:bg-emerald-600/20"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? "حل القضية" : "Solve"}</span>
            </button>
          </div>

          {/* Tab Content */}
          <div className="p-3.5 sm:p-4 space-y-3 max-h-[430px] overflow-y-auto">
            {dossierTab === "clues" && (
              <div className="space-y-2.5">
                {activeCase.hotspots.map((spot, idx) => {
                  const found = inspectedIds.includes(spot.id);
                  return (
                    <button
                      key={`clue-row-${spot.id}`}
                      type="button"
                      onClick={() => inspectHotspot(spot.id)}
                      className={`w-full text-start p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                        found
                          ? activeSpotId === spot.id
                            ? "bg-red-600/10 border-red-500/50"
                            : "bg-[#0B0F18] border-emerald-500/30 hover:border-emerald-400/50"
                          : "bg-[#0B0F18] border-dashed border-white/15 hover:border-amber-400/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          {found ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span>
                            {idx + 1}. {isAr ? spot.labelAr : spot.labelEn}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {found
                            ? isAr
                              ? "مكتشف"
                              : "Found"
                            : isAr
                            ? "اضغط للفحص"
                            : "Tap to inspect"}
                        </span>
                      </div>
                      {found && (
                        <p className="text-[11px] text-slate-300 leading-relaxed ps-5">
                          {isAr ? spot.clueTitleAr : spot.clueTitleEn} —{" "}
                          <span className="text-slate-400">
                            {isAr ? spot.clueDetailAr : spot.clueDetailEn}
                          </span>
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {dossierTab === "suspects" && (
              <div className="space-y-2.5">
                {activeCase.suspects.map((sus) => (
                  <div
                    key={sus.id}
                    className="p-3 rounded-xl bg-[#0B0F18] border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs sm:text-sm font-bold text-white">
                        {isAr ? sus.nameAr : sus.nameEn}
                      </h4>
                      <span className="text-[11px] text-slate-400 truncate">
                        {isAr ? sus.roleAr : sus.roleEn}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      <strong className="text-amber-300">
                        {isAr ? "الإفادة:" : "Alibi:"}
                      </strong>{" "}
                      {isAr ? sus.alibiAr : sus.alibiEn}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      <strong className="text-red-300">
                        {isAr ? "الملاحظة الجنائية:" : "Observation:"}
                      </strong>{" "}
                      {isAr ? sus.traitAr : sus.traitEn}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {dossierTab === "solve" && (
              <div className="space-y-4">
                {inspectedIds.length < activeCase.hotspots.length && (
                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                    <span>
                      {isAr
                        ? `لقد جمعت ${inspectedIds.length} من ${activeCase.hotspots.length} دلائل. الخطأ يخصم 45 ثانية من المؤقت.`
                        : `You've inspected ${inspectedIds.length} of ${activeCase.hotspots.length} clues. Wrong submissions cost a 45s penalty.`}
                    </span>
                  </div>
                )}

                {/* Step 1: Culprit */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-white block">
                    {isAr ? "1. من هو القاتل الحقيقي؟" : "1. Who is the real culprit?"}
                  </label>
                  <div className="space-y-1.5">
                    {activeCase.suspects.map((sus) => {
                      const active = selectedCulpritId === sus.id;
                      return (
                        <button
                          key={`pick-${sus.id}`}
                          type="button"
                          onClick={() => {
                            playButtonClick();
                            setSelectedCulpritId(sus.id);
                            setDeductionFeedback("");
                          }}
                          className={`w-full text-start px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? "bg-red-600/20 border-red-500 text-white"
                              : "bg-[#0B0F18] border-white/10 text-slate-300 hover:border-white/25"
                          }`}
                        >
                          {isAr ? `${sus.nameAr} — ${sus.roleAr}` : `${sus.nameEn} — ${sus.roleEn}`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Decisive Evidence */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-white block">
                    {isAr ? "2. ما الدليل القاطع ضد الجاني؟" : "2. What is the decisive evidence?"}
                  </label>
                  <div className="space-y-1.5">
                    {activeCase.evidenceDeduction.optionsAr.map((optAr, idx) => {
                      const active = selectedEvidenceIdx === idx;
                      const label = isAr ? optAr : activeCase.evidenceDeduction.optionsEn[idx];
                      return (
                        <button
                          key={`ev-${idx}`}
                          type="button"
                          onClick={() => {
                            playButtonClick();
                            setSelectedEvidenceIdx(idx);
                            setDeductionFeedback("");
                          }}
                          className={`w-full text-start px-3 py-2 rounded-lg border text-xs leading-snug transition-colors cursor-pointer ${
                            active
                              ? "bg-red-600/20 border-red-500 text-white"
                              : "bg-[#0B0F18] border-white/10 text-slate-300 hover:border-white/25"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 3: Locked-Room Trick */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-white block">
                    {isAr ? "3. كيف نُفّذت خدعة الجريمة؟" : "3. How was the crime executed?"}
                  </label>
                  <div className="space-y-1.5">
                    {activeCase.trickDeduction.optionsAr.map((optAr, idx) => {
                      const active = selectedTrickIdx === idx;
                      const label = isAr ? optAr : activeCase.trickDeduction.optionsEn[idx];
                      return (
                        <button
                          key={`tr-${idx}`}
                          type="button"
                          onClick={() => {
                            playButtonClick();
                            setSelectedTrickIdx(idx);
                            setDeductionFeedback("");
                          }}
                          className={`w-full text-start px-3 py-2 rounded-lg border text-xs leading-snug transition-colors cursor-pointer ${
                            active
                              ? "bg-red-600/20 border-red-500 text-white"
                              : "bg-[#0B0F18] border-white/10 text-slate-300 hover:border-white/25"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {deductionFeedback && (
                  <div className="p-2.5 rounded-lg bg-red-600/15 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{deductionFeedback}</span>
                  </div>
                )}

                <button
                  type="button"
                  data-sfx="deduction"
                  onClick={handleSubmitDeduction}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>{isAr ? "تثبيت الاستنتاج وحل القضية" : "Submit Deduction & Solve Case"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
