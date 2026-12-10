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

export interface PlatformConfig {
  heroTitleAr: string;
  heroTitleEn: string;
  heroDescAr: string;
  heroDescEn: string;
  heroImage: string;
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
