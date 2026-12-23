export interface MediaLink {
  quality: string;
  url: string;
}

export interface Episode {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  link: string;
  watchLinks?: MediaLink[];
  downloadLinks?: MediaLink[];
  showId?: string;
  staff?: string;
  description?: string;
  type?: 'manga' | 'filler' | 'anime_original' | 'mixed' | 'special' | 'movie' | string;
  arc?: string;
  coverImage?: string;
  duration?: string;
  releaseDate?: string;
  status?: 'published' | 'draft';
  adminNotes?: string;
  orderIndex?: number;
}

export interface Show {
  id: string;
  title: string;
  description: string;
  coverImage: string;
  releaseYear?: string;
  genres?: string[];
  status?: 'ongoing' | 'completed' | 'coming_soon';
  imdbRating?: string;
  episodes: Episode[];
}

export interface NewsItem {
  id: string;
  title: string;
  content: string;
  image?: string;
  date: string;
}

export type Role = 'guest' | 'moderator' | 'admin' | null;

export type AnnouncementTone = 'crimson' | 'amber' | 'emerald' | 'slate';
export type AccentTheme = 'crimson' | 'cobalt' | 'amber' | 'emerald';
export type RoomTabKey =
  | 'list'
  | 'form'
  | 'characters'
  | 'news'
  | 'trivia'
  | 'users_stats'
  | 'comments'
  | 'images'
  | 'moqtada'
  | 'customize'
  | 'settings';

export interface PlatformConfig {
  heroTitleAr: string;
  heroTitleEn: string;
  heroDescAr: string;
  heroDescEn: string;
  heroImage: string;
  // Brand & Theme
  brandNameAr: string;
  brandNameEn: string;
  accentTheme: AccentTheme;
  telegramUrl: string;
  // Live Top Announcement Bar
  announcementEnabled: boolean;
  announcementTextAr: string;
  announcementTextEn: string;
  announcementTone: AnnouncementTone;
  announcementLink: string;
  // Section & Feature Visibility Toggles
  showHeroSection: boolean;
  showMetricsStrip: boolean;
  showCharactersShowcase: boolean;
  showNewsStrip: boolean;
  showAgasaButton: boolean;
  showQuizButton: boolean;
  showFooterToggle: boolean;
  // Conan Works Hub ("الأعمال الكونانية") inside Episodes Tab
  showConanWorksHub: boolean;
  conanWorkTitleAr: string;
  conanWorkTitleEn: string;
  conanWorkDescAr: string;
  conanWorkDescEn: string;
  conanWorkPoster: string;
  conanWorkYearsAr: string;
  conanWorkYearsEn: string;
  // Movies Section & Staff Room Custom Backgrounds
  moviesBgLeft?: string;
  moviesBgRight?: string;
  roomBgImage?: string;
  // Staff Room Customization
  staffNoteAr: string;
  defaultRoomTab: RoomTabKey;
  // Maintenance Mode (Admin-only write)
  maintenanceMode: boolean;
  maintenanceMessageAr: string;
  maintenanceMessageEn: string;
}

export interface SecurityPublicStatus {
  adminConfigured: boolean;
  adminManagedByEnv: boolean;
  moderatorConfigured: boolean;
  autoRotateEnabled: boolean;
  rotationIntervalMinutes: number;
  lastRotatedAt: number | null;
  nextRotationAt: number | null;
  smtpConfigured: boolean;
}

export interface RotationLogItem {
  id: number;
  rotatedAt: number;
  reason: string;
  recipientEmail: string;
  emailStatus: string;
  emailError: string | null;
}

export interface AdminSecurityOverview {
  recipientEmail: string;
  rotationIntervalMinutes: number;
  autoRotateEnabled: boolean;
  lastRotatedAt: number | null;
  nextRotationAt: number | null;
  lastEmailStatus: string;
  lastEmailError: string | null;
  lastEmailedAt: number | null;
  smtpConfigured: boolean;
  adminManagedByEnv: boolean;
  logs: RotationLogItem[];
}

export interface ImageLibraryItem {
  key: string;
  label: string;
  url: string;
  updatedAt: number;
  builtIn?: boolean;
}

export type TriviaDifficulty = 'easy' | 'medium' | 'hard';

export interface TriviaQuestion {
  id: string;
  questionAr: string;
  questionEn: string;
  optionsAr: string[];
  optionsEn: string[];
  correctIndex: number;
  explanationAr?: string;
  explanationEn?: string;
  difficulty: TriviaDifficulty;
  episodeId?: string;
  isActive: boolean;
  createdBy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface EpisodeRatingSummary {
  average: number;
  count: number;
  myRating: number | null;
}

export type EpisodeRatingsMap = Record<string, EpisodeRatingSummary>;

export type CharacterAffiliation =
  | 'detective'
  | 'police_fbi'
  | 'black_org'
  | 'rivals_allies';

export interface CharacterNotableEpisode {
  episodeId?: string;
  episodeNumber: number;
  isMovie?: boolean;
  titleAr: string;
  titleEn: string;
  roleNoteAr: string;
  roleNoteEn: string;
}

export interface ConanCharacter {
  id: string;
  nameAr: string;
  nameEn: string;
  aliasAr: string;
  aliasEn: string;
  roleAr: string;
  roleEn: string;
  affiliation: CharacterAffiliation;
  affiliationLabelAr: string;
  affiliationLabelEn: string;
  firstAppearanceAr: string;
  firstAppearanceEn: string;
  bioAr: string;
  bioEn: string;
  traitsAr: string[];
  traitsEn: string[];
  portraitImage?: string;
  portraitVariant?: 'studio' | 'cinematic';
  accentColor: string;
  featured?: boolean;
  notableEpisodes: CharacterNotableEpisode[];
}

export type SiteEventType =
  | 'visit'
  | 'login'
  | 'tab_view'
  | 'play_episode'
  | 'play_movie'
  | 'comment_post'
  | 'comment_delete'
  | 'discussion_create'
  | 'discussion_reply'
  | 'discussion_delete'
  | 'rate'
  | 'search'
  | 'favorite_toggle'
  | 'watchlist_toggle'
  | 'character_open'
  | 'news_open'
  | 'quiz_open'
  | 'agasa_open'
  | 'download'
  | 'share';

export interface TrackedVisitorAccount {
  visitorId: string;
  accountType: 'google' | 'guest';
  accountUid: string;
  accountName: string;
  accountEmail: string;
  accountPhoto: string;
  layoutMode: 'desktop' | 'phone';
  firstSeen: number;
  lastSeen: number;
  visitCount: number;
  totalActions: number;
  playCount: number;
  commentCount: number;
  rateCount: number;
  searchCount: number;
}

export interface SiteActivityEvent {
  id: number;
  visitorId: string;
  accountType: 'google' | 'guest';
  accountUid: string;
  accountName: string;
  accountEmail: string;
  accountPhoto: string;
  layoutMode: 'desktop' | 'phone';
  eventType: SiteEventType;
  targetId: string;
  targetLabel: string;
  detail: string;
  createdAt: number;
}

export interface TopWatchedItem {
  targetId: string;
  targetLabel: string;
  eventType: 'play_episode' | 'play_movie';
  playCount: number;
  lastPlayedAt: number;
}

export interface DailyActivityPoint {
  dateKey: string;
  events: number;
  uniqueVisitors: number;
  plays: number;
}

export interface CommunityStatsSummary {
  totalVisitors: number;
  totalSessions?: number;
  activeToday: number;
  googleVisitors: number;
  guestVisitors: number;
  phoneModeUsers: number;
  desktopModeUsers?: number;
  totalRatings: number;
  globalAverage: number;
  totalCharacters: number;
  totalTriviaQuestions: number;
  totalNews: number;
  totalEvents?: number;
  eventsToday?: number;
  totalPlays?: number;
  totalCommentsPosted?: number;
  totalDiscussions?: number;
  totalSearches?: number;
  totalLogins?: number;
  totalQuizOpens?: number;
  totalAgasaOpens?: number;
  totalDownloads?: number;
  totalFavorites?: number;
  totalWatchlist?: number;
  totalTabViews?: number;
  eventBreakdown?: Array<{ type: string; count: number }>;
  dailyTrend?: DailyActivityPoint[];
  topWatched?: TopWatchedItem[];
  realAccounts?: TrackedVisitorAccount[];
  recentAccounts?: TrackedVisitorAccount[];
  recentEvents?: SiteActivityEvent[];
}
