import { useState, useMemo, useEffect } from "react";
import {
  CharacterAffiliation,
  CharacterNotableEpisode,
  ConanCharacter,
  Episode,
  ImageLibraryItem,
} from "../types";
import { CONAN_CHARACTERS } from "../lib/charactersData";
import { Language, t } from "../lib/i18n";
import { resolveImageKey } from "../utils";
import {
  Search,
  X,
  Play,
  BookOpen,
  UserCheck,
  Shield,
  Skull,
  Sparkles,
  Film,
  ArrowUpRight,
  Globe,
} from "lucide-react";

interface CharacterDirectoryProps {
  characters?: ConanCharacter[];
  imageLibrary?: ImageLibraryItem[];
  language: Language;
  onToggleLanguage: () => void;
  phoneMode: boolean;
  episodes: Episode[];
  movies: Episode[];
  episodesCollectionTitle: string;
  moviesCollectionTitle: string;
  onPlayEpisode: (episode: Episode, collectionTitle: string) => void;
  onJumpToArchiveSearch: (query: string, isMovie: boolean) => void;
}

function CharacterEmblem({
  character,
  imageLibrary,
  language,
  size = "card",
}: {
  character: ConanCharacter;
  imageLibrary?: ImageLibraryItem[];
  language: Language;
  size?: "card" | "modal" | "spotlight";
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedPortrait = resolveImageKey(character.portraitImage, imageLibrary);
  const name = language === "ar" ? character.nameAr : character.nameEn;
  const initials = character.nameEn
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  useEffect(() => {
    setImgFailed(false);
  }, [character.id, resolvedPortrait]);

  if (resolvedPortrait && !imgFailed) {
    if (character.portraitVariant === "studio") {
      return (
        <div
          className={`relative w-full h-full flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#f8fafc_0%,#e2e8f0_68%,#cbd5e1_100%)] ${
            size === "spotlight" ? "p-4 sm:p-6" : "p-3"
          }`}
        >
          <img
            src={resolvedPortrait}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain drop-shadow-[0_12px_20px_rgba(15,23,42,0.22)] transition-transform duration-300 group-hover:scale-[1.04]"
          />
          <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-900/20 to-transparent pointer-events-none" />
        </div>
      );
    }

    return (
      <div className="relative w-full h-full overflow-hidden bg-[#090D16]">
        <img
          src={resolvedPortrait}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D111A] via-[#0D111A]/20 to-transparent pointer-events-none" />
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-[#0A0E17] select-none p-5"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 35%, ${character.accentColor}26 0%, rgba(10,14,23,0.95) 72%)`,
      }}
    >
      <svg
        viewBox="0 0 120 120"
        className="w-24 h-24 opacity-20 absolute pointer-events-none"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r="46"
          stroke={character.accentColor}
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        <circle cx="60" cy="60" r="32" stroke="#e2e8f0" strokeWidth="1" />
        <path d="M60 8v12M60 100v12M8 60h12M100 60h12" stroke="#e2e8f0" strokeWidth="1.2" />
      </svg>

      <div
        className="relative z-10 w-16 h-16 rounded-2xl border border-white/15 bg-[#07090E]/90 flex items-center justify-center shadow-lg font-mono text-xl font-bold tracking-wider text-white"
        style={{ boxShadow: `0 10px 28px -12px ${character.accentColor}` }}
      >
        {initials || "DC"}
      </div>
      <span className="relative z-10 mt-3 text-[11px] font-mono text-slate-400 text-center line-clamp-1">
        {language === "ar" ? character.aliasAr : character.aliasEn}
      </span>
    </div>
  );
}

export default function CharacterDirectory({
  characters = CONAN_CHARACTERS,
  imageLibrary,
  language,
  onToggleLanguage,
  phoneMode,
  episodes,
  movies,
  episodesCollectionTitle,
  moviesCollectionTitle,
  onPlayEpisode,
  onJumpToArchiveSearch,
}: CharacterDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [affiliationFilter, setAffiliationFilter] = useState<"all" | CharacterAffiliation>("all");
  const [selectedCharacter, setSelectedCharacter] = useState<ConanCharacter | null>(null);

  useEffect(() => {
    if (!selectedCharacter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedCharacter(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCharacter]);

  const resolvePlayableEpisode = (
    notable: CharacterNotableEpisode
  ): { episode: Episode; collectionTitle: string } | null => {
    const pool = notable.isMovie ? movies : episodes;
    const colTitle = notable.isMovie ? moviesCollectionTitle : episodesCollectionTitle;

    if (notable.episodeId) {
      const byId = pool.find((e) => e.id === notable.episodeId);
      if (byId) return { episode: byId, collectionTitle: colTitle };
    }
    const byNum = pool.find((e) => e.episodeNumber === notable.episodeNumber);
    if (byNum) return { episode: byNum, collectionTitle: colTitle };
    return null;
  };

  const filteredCharacters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return characters.filter((char) => {
      if (affiliationFilter !== "all" && char.affiliation !== affiliationFilter) {
        return false;
      }
      if (!q) return true;

      const notableSearchText = char.notableEpisodes
        .map(
          (ne) =>
            `${ne.episodeNumber} ${ne.titleAr} ${ne.titleEn} ${ne.roleNoteAr} ${ne.roleNoteEn}`
        )
        .join(" ");

      const haystack = [
        char.nameAr,
        char.nameEn,
        char.aliasAr,
        char.aliasEn,
        char.roleAr,
        char.roleEn,
        char.affiliationLabelAr,
        char.affiliationLabelEn,
        char.bioAr,
        char.bioEn,
        ...char.traitsAr,
        ...char.traitsEn,
        notableSearchText,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [characters, searchQuery, affiliationFilter]);

  const featuredConan = useMemo(
    () =>
      !searchQuery.trim() && (affiliationFilter === "all" || affiliationFilter === "detective")
        ? filteredCharacters.find((c) => c.featured) || null
        : null,
    [filteredCharacters, searchQuery, affiliationFilter]
  );

  const gridCharacters = useMemo(() => {
    if (!featuredConan) return filteredCharacters;
    return filteredCharacters.filter((c) => c.id !== featuredConan.id);
  }, [filteredCharacters, featuredConan]);

  const filterButtons: Array<{
    key: "all" | CharacterAffiliation;
    label: string;
    icon: typeof UserCheck;
  }> = [
    { key: "all", label: t(language, "characterFilterAll"), icon: BookOpen },
    { key: "detective", label: t(language, "characterFilterDetective"), icon: UserCheck },
    { key: "police_fbi", label: t(language, "characterFilterPolice"), icon: Shield },
    { key: "black_org", label: t(language, "characterFilterBlackOrg"), icon: Skull },
    { key: "rivals_allies", label: t(language, "characterFilterRivals"), icon: Sparkles },
  ];

  const handleOpenNotable = (notable: CharacterNotableEpisode) => {
    const resolved = resolvePlayableEpisode(notable);
    if (resolved) {
      setSelectedCharacter(null);
      onPlayEpisode(resolved.episode, resolved.collectionTitle);
      return;
    }
    setSelectedCharacter(null);
    onJumpToArchiveSearch(String(notable.episodeNumber), Boolean(notable.isMovie));
  };

  return (
    <section className="space-y-8">
      {/* Directory Header */}
      <div
        className={`flex justify-between gap-4 pb-6 border-b border-white/10 ${
          phoneMode ? "flex-col items-stretch" : "flex-col lg:flex-row lg:items-end"
        }`}
      >
        <div>
          <p className="text-xs font-mono text-red-400 mb-2 tabular-nums">
            {t(language, "navCharacters")} · {filteredCharacters.length}{" "}
            {t(language, "characterCountLabel")}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white text-balance">
            {t(language, "characterDirectoryTitle")}
          </h1>
          <p className="text-sm text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
            {t(language, "characterDirectorySubtitle")}
          </p>
        </div>

        <div className={`flex items-center gap-3 w-full ${phoneMode ? "" : "lg:w-auto"}`}>
          <div className={`relative flex-1 ${phoneMode ? "" : "lg:w-80"}`}>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(language, "characterSearchPlaceholder")}
              className="w-full bg-[#0D111A] border border-white/10 focus:border-red-500/70 rounded-lg ps-10 pe-9 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none transition-colors"
            />
            <Search className="w-4 h-4 text-slate-500 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label={t(language, "clearSearch")}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-200 bg-[#0D111A] hover:bg-white/5 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span>{t(language, "languageToggle")}</span>
          </button>
        </div>
      </div>

      {/* Affiliation Segmented Filter Controls */}
      <div className="flex items-center gap-1.5 p-1 bg-[#0D111A] border border-white/10 rounded-xl overflow-x-auto hide-scrollbar">
        {filterButtons.map((btn) => {
          const Icon = btn.icon;
          const active = affiliationFilter === btn.key;
          return (
            <button
              key={btn.key}
              type="button"
              data-sfx="tab"
              onClick={() => setAffiliationFilter(btn.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? "bg-red-600 text-white"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>

      {/* Featured Lead Character Spotlight (Conan Edogawa with attached portrait asset) */}
      {featuredConan && (
        <article
          onClick={() => setSelectedCharacter(featuredConan)}
          className="group bg-[#0D111A]/90 border border-white/15 hover:border-red-500/60 rounded-2xl overflow-hidden cursor-pointer transition-all"
        >
          <div
            className={`grid items-stretch ${
              phoneMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-12"
            }`}
          >
            <div
              className={`${
                phoneMode ? "aspect-[4/3]" : "lg:col-span-4 min-h-[280px] lg:min-h-[340px]"
              } overflow-hidden relative`}
            >
              <CharacterEmblem
                character={featuredConan}
                imageLibrary={imageLibrary}
                language={language}
                size="spotlight"
              />
            </div>

            <div className={`${phoneMode ? "p-5" : "lg:col-span-8 p-6 sm:p-8"} flex flex-col justify-between`}>
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                  <span className="text-red-400 font-semibold">
                    {language === "ar" ? featuredConan.affiliationLabelAr : featuredConan.affiliationLabelEn}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {language === "ar" ? featuredConan.aliasAr : featuredConan.aliasEn}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t(language, "characterFirstAppearance")}:{" "}
                    {language === "ar" ? featuredConan.firstAppearanceAr : featuredConan.firstAppearanceEn}
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-bold text-white mt-2 group-hover:text-red-400 transition-colors">
                  {language === "ar" ? featuredConan.nameAr : featuredConan.nameEn}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  {language === "ar" ? featuredConan.roleAr : featuredConan.roleEn}
                </p>

                <p className="text-sm text-slate-300 leading-relaxed mt-4 max-w-3xl">
                  {language === "ar" ? featuredConan.bioAr : featuredConan.bioEn}
                </p>

                <div className="mt-4 text-xs text-slate-400 leading-relaxed">
                  <span className="text-slate-200 font-semibold">
                    {t(language, "characterTraits")}:
                  </span>{" "}
                  {(language === "ar" ? featuredConan.traitsAr : featuredConan.traitsEn).join(" · ")}
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {featuredConan.notableEpisodes.slice(0, 3).map((ne) => {
                    const playable = resolvePlayableEpisode(ne);
                    const label = ne.isMovie
                      ? `${t(language, "movieLabel")} ${ne.episodeNumber}`
                      : `${t(language, "ep")} ${ne.episodeNumber}`;
                    return (
                      <button
                        key={`${featuredConan.id}-${ne.isMovie ? "m" : "e"}-${ne.episodeNumber}`}
                        type="button"
                        data-sfx="deduction"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenNotable(ne);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07090E] hover:bg-red-600 border border-white/10 hover:border-red-500 text-xs text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="w-3 h-3 text-red-400 fill-current shrink-0" />
                        <span className="font-mono font-semibold">{label}</span>
                        {playable && <span className="hidden sm:inline truncate max-w-[140px]">· {language === "ar" ? ne.titleAr : ne.titleEn}</span>}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  data-sfx="chime"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCharacter(featuredConan);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t(language, "characterOpenDossier")}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </article>
      )}

      {/* Character Directory Grid */}
      {filteredCharacters.length === 0 ? (
        <div className="border border-white/10 bg-[#0D111A]/85 rounded-2xl p-12 text-center space-y-4">
          <BookOpen className="w-9 h-9 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-400">{t(language, "characterNoResults")}</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setAffiliationFilter("all");
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 hover:bg-red-600 border border-white/15 hover:border-red-500 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            {t(language, "characterClearFilters")}
          </button>
        </div>
      ) : (
        <div
          className={`grid gap-5 ${
            phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {gridCharacters.map((character, idx) => {
            const name = language === "ar" ? character.nameAr : character.nameEn;
            const roleText = language === "ar" ? character.roleAr : character.roleEn;
            const bioText = language === "ar" ? character.bioAr : character.bioEn;
            const affiliationLabel =
              language === "ar" ? character.affiliationLabelAr : character.affiliationLabelEn;
            const firstApp =
              language === "ar" ? character.firstAppearanceAr : character.firstAppearanceEn;

            return (
              <article
                key={character.id}
                style={{ animationDelay: `${(idx % 9) * 35}ms` }}
                onClick={() => setSelectedCharacter(character)}
                className="group card-in card-lift bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-red-500/60 rounded-xl overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="aspect-[4/3] w-full overflow-hidden relative border-b border-white/5">
                    <CharacterEmblem
                      character={character}
                      imageLibrary={imageLibrary}
                      language={language}
                      size="card"
                    />
                  </div>

                  <div className="p-5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
                      <span className="text-red-400 font-semibold">{affiliationLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{firstApp}</span>
                    </div>

                    <h2 className="text-base sm:text-lg font-bold text-white mt-1.5 group-hover:text-red-400 transition-colors line-clamp-1">
                      {name}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{roleText}</p>

                    <p className="text-xs text-slate-300 mt-3 line-clamp-3 leading-relaxed">
                      {bioText}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-white/5 flex items-center justify-between gap-3 text-xs">
                  <span className="text-slate-400 font-mono tabular-nums">
                    {character.notableEpisodes.length}{" "}
                    {t(language, "characterNotableEpisodes")}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-red-400 group-hover:text-red-300 whitespace-nowrap shrink-0">
                    <span>{t(language, "characterOpenDossier")}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Character Full Bio & Notable Episodes Modal */}
      {selectedCharacter && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          onClick={() => setSelectedCharacter(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] bg-[#0B0F18] border border-white/15 rounded-2xl shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Bar */}
            <div className="sticky top-0 z-20 px-5 sm:px-6 py-4 bg-[#0D121D]/95 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 tabular-nums">
                  <span className="text-red-400 font-semibold">
                    {language === "ar"
                      ? selectedCharacter.affiliationLabelAr
                      : selectedCharacter.affiliationLabelEn}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {language === "ar" ? selectedCharacter.aliasAr : selectedCharacter.aliasEn}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-white truncate mt-0.5">
                  {language === "ar" ? selectedCharacter.nameAr : selectedCharacter.nameEn}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCharacter(null)}
                aria-label={t(language, "close")}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-7 space-y-6">
              {/* Top Portrait + Bio Split */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-5 aspect-[4/3] md:aspect-square rounded-xl overflow-hidden border border-white/10 bg-[#07090E]">
                  <CharacterEmblem
                    character={selectedCharacter}
                    imageLibrary={imageLibrary}
                    language={language}
                    size="modal"
                  />
                </div>

                <div className="md:col-span-7 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      {language === "ar" ? selectedCharacter.roleAr : selectedCharacter.roleEn}
                    </h3>
                    <p className="text-xs font-mono text-slate-400 mt-1 tabular-nums">
                      {t(language, "characterFirstAppearance")}:{" "}
                      {language === "ar"
                        ? selectedCharacter.firstAppearanceAr
                        : selectedCharacter.firstAppearanceEn}
                    </p>
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed">
                    {language === "ar" ? selectedCharacter.bioAr : selectedCharacter.bioEn}
                  </p>

                  <div className="pt-3 border-t border-white/10">
                    <span className="text-xs font-semibold text-white block mb-1.5">
                      {t(language, "characterTraits")}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {(language === "ar"
                        ? selectedCharacter.traitsAr
                        : selectedCharacter.traitsEn
                      ).join(" · ")}
                    </p>
                  </div>
                </div>
              </div>

              {/* Notable Episodes & Movies Section */}
              <div className="pt-5 border-t border-white/10 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                    <Film className="w-4 h-4 text-red-400" />
                    <span>{t(language, "characterNotableEpisodes")}</span>
                  </h3>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {selectedCharacter.notableEpisodes.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {selectedCharacter.notableEpisodes.map((notable) => {
                    const playable = resolvePlayableEpisode(notable);
                    const caseNumLabel = notable.isMovie
                      ? `${t(language, "movieLabel")} ${notable.episodeNumber}`
                      : `${t(language, "ep")} ${notable.episodeNumber}`;
                    const title = language === "ar" ? notable.titleAr : notable.titleEn;
                    const note = language === "ar" ? notable.roleNoteAr : notable.roleNoteEn;

                    return (
                      <div
                        key={`${selectedCharacter.id}-${notable.isMovie ? "m" : "e"}-${notable.episodeNumber}`}
                        className="p-3.5 sm:p-4 rounded-xl bg-[#07090E] border border-white/10 hover:border-red-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                            <span className="text-red-400 font-bold">{caseNumLabel}</span>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className="font-sans font-semibold text-white">{title}</span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">{note}</p>
                        </div>

                        <button
                          type="button"
                          data-sfx={playable ? "deduction" : "tab"}
                          onClick={() => handleOpenNotable(notable)}
                          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            playable
                              ? "bg-red-600 hover:bg-red-500 text-white"
                              : "bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 hover:text-white"
                          }`}
                        >
                          {playable ? (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>{t(language, "watchNow")}</span>
                            </>
                          ) : (
                            <>
                              <Search className="w-3.5 h-3.5" />
                              <span>{t(language, "characterFindInArchive")}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
