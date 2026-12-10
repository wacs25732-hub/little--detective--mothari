import firebaseConfig from '../../firebase-applet-config.json';
import { Show, Episode, NewsItem } from '../types';
import { getAccessToken } from './auth';

let cachedSpreadsheetId = import.meta.env.VITE_SPREADSHEET_ID || "";
const API_KEY = firebaseConfig.apiKey;

export function setCachedSpreadsheetId(id: string) {
  cachedSpreadsheetId = id;
}

export function getCachedSpreadsheetId(): string {
  return cachedSpreadsheetId;
}

// Make sure to parse complex JSON strings safely
const safeParse = (str: string | undefined, fallback: any = []) => {
  if (!str) return fallback;
  try {
    const trimmed = str.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      return JSON.parse(trimmed);
    }
    throw new Error('Not JSON');
  } catch {
    const parts = str.split('|').map(p => p.trim()).filter(Boolean);
    const parsedLinks = parts.map(part => {
      if (part.includes(',')) {
        const idx = part.indexOf(',');
        return {
          quality: part.slice(0, idx).trim(),
          url: part.slice(idx + 1).trim()
        };
      }
      return { quality: 'Link', url: part };
    });
    
    if (parsedLinks.length > 0) {
      return parsedLinks;
    }
    return fallback;
  }
};

import Papa from "papaparse";

async function fetchSheetPublic(sheetName: string): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${cachedSpreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch public sheet: ${res.statusText}`);
  }
  const text = await res.text();
  
  const parsed = Papa.parse(text, {
    header: false,
    skipEmptyLines: true
  });
  
  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error("Failed to parse CSV: " + parsed.errors[0].message);
  }
  
  return parsed.data as string[][];
}

export async function fetchShowsAndEpisodes(): Promise<{ shows: Show[], news: NewsItem[] }> {
  try {
    let token = await getAccessToken();

    const processShowsData = (showsRows: string[][], animeRows: string[][], mangaRows: string[][], moviesRows: string[][]) => {
        const parseRows = (rows: string[][], defaultGenre: string) => {
            const hasHeader = rows.length > 0 && rows[0][0] && (rows[0][0].toLowerCase() === 'id');
            const filtered = hasHeader ? rows.slice(1) : rows;
            return filtered.map((row: string[]) => {
               const parsedGenres = row[6] ? row[6].split(',').map((g: string) => g.trim()) : [defaultGenre];
               return {
                 id: row[0] || '',
                 title: row[1] || '',
                 description: row[2] || '',
                 coverImage: row[3] || '',
                 releaseYear: row[4] || '',
                 status: row[5] || 'ongoing',
                 genres: parsedGenres,
                 imdbRating: row[7] || '',
                 episodes: []
               } as Show;
            }).filter(s => s.id);
        };

        const allShows = [
            ...parseRows(showsRows, 'أنمي'),
            ...parseRows(animeRows, 'أنمي'),
            ...parseRows(mangaRows, 'مانجا'),
            ...parseRows(moviesRows, 'فيلم')
        ];

        const uniqueShowsMap = new Map<string, Show>();
        for (let s of allShows) uniqueShowsMap.set(s.id, s);
        return Array.from(uniqueShowsMap.values());
    };

    const processEpisodesData = (episodesRows: string[][]) => {
        const hasHeader = episodesRows.length > 0 && episodesRows[0][0] && (episodesRows[0][0].toLowerCase() === 'id');
        const filtered = hasHeader ? episodesRows.slice(1) : episodesRows;
        return filtered.map((row: string[]) => ({
            id: row[0] || '',
            showId: row[1] || '',
            title: row[2] || '',
            link: row[3] || '',
            seasonNumber: parseInt(row[4] || '1', 10),
            episodeNumber: parseInt(row[5] || '1', 10),
            watchLinks: safeParse(row[6]),
            downloadLinks: safeParse(row[7])
        })) as Episode[];
    };

    const processNewsData = (newsRows: string[][]) => {
        const hasHeader = newsRows.length > 0 && newsRows[0][0] && (newsRows[0][0].toLowerCase() === 'id');
        const filtered = hasHeader ? newsRows.slice(1) : newsRows;
        return filtered.map((row: string[]) => ({
            id: row[0] || '',
            title: row[1] || '',
            content: row[2] || '',
            image: row[3] || '',
            date: row[4] || ''
        })) as NewsItem[];
    };

    // 1. Normal Users / Server API fetch
    try {
      const serverRes = await fetch("/api/shows");
      if (serverRes.ok) {
        const serverData = await serverRes.json();
        if (serverData && serverData.shows) {
          return { shows: serverData.shows as Show[], news: (serverData.news || []) as NewsItem[] };
        }
      }
    } catch (serverErr) {
      console.warn("Server API fetch failed...", serverErr);
    }

    // 2. Fall-safe Public Fetch
    if (cachedSpreadsheetId) {
      try {
        const showsRows = await fetchSheetPublic('Shows').catch(() => []);
        const animeRows = await fetchSheetPublic('Anime').catch(() => []);
        const mangaRows = await fetchSheetPublic('Manga').catch(() => []);
        const moviesRows = await fetchSheetPublic('Movies').catch(() => []);
        const episodesRows = await fetchSheetPublic('Episodes').catch(() => []);
        const newsRows = await fetchSheetPublic('News').catch(() => []);

        const shows = processShowsData(showsRows, animeRows, mangaRows, moviesRows);
        const episodes = processEpisodesData(episodesRows);
        const news = processNewsData(newsRows);

        if (shows.length > 0 || news.length > 0) {
          return {
            shows: shows.map(show => ({
              ...show,
              episodes: episodes.filter(ep => ep.showId === show.id).sort((a, b) => {
                if (a.seasonNumber !== b.seasonNumber) return a.seasonNumber - b.seasonNumber;
                return a.episodeNumber - b.episodeNumber;
              })
            })),
            news
          };
        }
      } catch (gvizErr: any) {
        console.warn("GViz public fetch failed:", gvizErr?.message);
      }
    }

    // 3. API Key Fetch
    if (cachedSpreadsheetId && API_KEY) {
      try {
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${cachedSpreadsheetId}/values:batchGet?key=${API_KEY}&ranges=Shows&ranges=Anime&ranges=Manga&ranges=Movies&ranges=Episodes&ranges=News`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const getValues = (prefix: string) => {
            const vr = data.valueRanges?.find((v: any) => v.range.startsWith(prefix) || v.range.startsWith(`'${prefix}'`));
            return vr?.values || [];
          };

          const shows = processShowsData(getValues('Shows'), getValues('Anime'), getValues('Manga'), getValues('Movies'));
          const episodes = processEpisodesData(getValues('Episodes'));
          const news = processNewsData(getValues('News'));

          return {
            shows: shows.map(show => ({
              ...show,
              episodes: episodes.filter(ep => ep.showId === show.id).sort((a, b) => {
                if (a.seasonNumber !== b.seasonNumber) return a.seasonNumber - b.seasonNumber;
                return a.episodeNumber - b.episodeNumber;
              })
            })),
            news
          };
        }
      } catch (err: any) {
        console.warn("API Key fallback failed:", err?.message);
      }
    }

    return { shows: [], news: [] };
  } catch (error: any) {
    return { shows: [], news: [] };
  }
}

export async function syncToGoogleSheets(shows: Show[], news: NewsItem[]) {
  const token = await getAccessToken();
  if (!token) throw new Error("Must be logged in to sync to admin Google Sheet.");
  if (!cachedSpreadsheetId) throw new Error("VITE_SPREADSHEET_ID is missing.");

  const showsHeader = ['id', 'title', 'description', 'coverImage', 'releaseYear', 'status', 'genres', 'imdbRating'];
  const toRows = (sArr: Show[]) => sArr.map(s => [s.id, s.title, s.description, s.coverImage || '', s.releaseYear || '', s.status || '', (s.genres || []).join(','), s.imdbRating || '']);

  const animeShows = shows.filter(s => (s.genres || []).some(g => g.toLowerCase() === 'أنمي' || g.toLowerCase() === 'anime'));
  const mangaShows = shows.filter(s => !animeShows.includes(s) && (s.genres || []).some(g => g.toLowerCase() === 'مانجا' || g.toLowerCase() === 'manga'));
  const movieShows = shows.filter(s => !animeShows.includes(s) && !mangaShows.includes(s) && (s.genres || []).some(g => g.toLowerCase() === 'فيلم' || g.toLowerCase() === 'movie' || g.toLowerCase() === 'أفلام'));
  const otherShows = shows.filter(s => !animeShows.includes(s) && !mangaShows.includes(s) && !movieShows.includes(s));
  
  const finalAnime = [...animeShows, ...otherShows];

  const showsData = [showsHeader, ...toRows(shows)]; // Complete backup in Shows
  const animeData = [showsHeader, ...toRows(finalAnime)];
  const mangaData = [showsHeader, ...toRows(mangaShows)];
  const movieData = [showsHeader, ...toRows(movieShows)];

  const episodesHeader = ['id', 'showId', 'title', 'videoUrl', 'seasonNumber', 'episodeNumber', 'watchLinks', 'downloadLinks'];
  const episodesData = [
    episodesHeader,
    ...shows.flatMap(s => s.episodes).map(e => [
      e.id, 
      (e as any).showId || shows.find(s => s.episodes.some(ep => ep.id === e.id))?.id || '',
      e.title, 
      e.link || '', 
      e.seasonNumber.toString(), 
      e.episodeNumber.toString(), 
      JSON.stringify(e.watchLinks || []), 
      JSON.stringify(e.downloadLinks || [])
    ])
  ];

  const newsHeader = ['id', 'title', 'content', 'image', 'date'];
  const newsData = [
    newsHeader,
    ...news.map(n => [n.id, n.title, n.content, n.image || '', n.date])
  ];

  const body = {
    valueInputOption: 'USER_ENTERED',
    data: [
      { range: 'Shows!A1:Z', values: showsData },
      { range: 'Anime!A1:Z', values: animeData },
      { range: 'Manga!A1:Z', values: mangaData },
      { range: 'Movies!A1:Z', values: movieData },
      { range: 'Episodes!A1:Z', values: episodesData },
      { range: 'News!A1:Z', values: newsData }
    ]
  };

  const syncRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${cachedSpreadsheetId}/values:batchUpdate`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  
  const syncData = await syncRes.json();
  if (!syncRes.ok) {
     throw new Error(syncData.error?.message || "Failed to batch update Google Sheets");
  }
}
