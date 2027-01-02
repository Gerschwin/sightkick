import path from 'path';
import fs from 'fs';
import ini from 'ini';
import JSZip from 'jszip';
import { randomUUID } from 'crypto';
import { Difficulty, parseChartFile } from 'scan-chart';
import { AudioData, Song, SongData, SongFormat } from '../types';
import { ALL_DIFFICULTIES } from '../constants';
import { stripColorMarkup } from '../colorMarkup';

export const SONG_ID_FILE = '.sightkick';

export function writeSongIdFile(dir: string, id: string): void {
  fs.writeFileSync(path.join(dir, SONG_ID_FILE), JSON.stringify({ id }));
}

function readSongIdFile(dir: string): string | undefined {
  try {
    const parsed = JSON.parse(
      fs.readFileSync(path.join(dir, SONG_ID_FILE), 'utf-8'),
    );

    return typeof parsed.id === 'string' ? parsed.id : undefined;
  } catch {
    return undefined;
  }
}

/** Charts from elsewhere don't always spell it "True", as Encore's do. */
function isOn(value: unknown): boolean {
  return ['true', '1'].includes(String(value).trim().toLowerCase());
}

export function toSong(stored: SongData): Song {
  const rating = parseInt(stored.diff_drums ?? '', 10);

  return {
    id: stored.id,
    dir: stored.dir,
    albumCover: stored.albumCover ?? undefined,
    name: stripColorMarkup(stored.name ?? ''),
    artist: stripColorMarkup(stored.artist ?? ''),
    album: stripColorMarkup(stored.album ?? ''),
    charter: stripColorMarkup(stored.charter ?? ''),
    genre: stored.genre ?? '',
    year: stored.year ?? '',
    fiveLaneDrums: isOn(stored.five_lane_drums),
    proDrums: isOn(stored.pro_drums),
    delaySeconds: (Number(stored.delay) || 0) / 1000,
    drumDifficulty: Number.isNaN(rating) || rating < 0 ? 0 : rating,
    format: stored.format,
    audio: stored.audio,
    drumDifficulties: stored.drumDifficulties,
    liked: stored.liked,
    updatedAt: stored.updatedAt,
    scoreData: stored.scoreData,
  };
}

function readDrumDifficulties(
  dir: string,
  format: SongFormat,
  proDrums: boolean,
  fiveLaneDrums: boolean,
): Difficulty[] {
  // A score is one piece of music, with nothing simpler to choose.
  if (format === 'musicxml') {
    return ['expert'];
  }

  try {
    const file = path.join(dir, format === 'mid' ? 'notes.mid' : 'notes.chart');
    const chart = parseChartFile(
      new Uint8Array(fs.readFileSync(file)),
      format,
      { pro_drums: proDrums, five_lane_drums: fiveLaneDrums },
    );
    const present = new Set(
      chart.trackData
        .filter((t) => t.instrument === 'drums')
        .map((t) => t.difficulty),
    );

    return ALL_DIFFICULTIES.filter((d) => present.has(d));
  } catch {
    return [];
  }
}

export function resolveHtmlPath(_htmlFileName: string) {
  if (process.env.NODE_ENV === 'development') {
    return process.env['ELECTRON_RENDERER_URL']!;
  }

  return `file://${path.resolve(__dirname, '../renderer/index.html')}`;
}

export function chartGlobPattern(rootDir: string): string {
  return `${rootDir.replace(
    /\\/g,
    '/',
  )}/**/{notes.mid,notes.chart,*.musicxml,*.mxl}`;
}

/** Notation programs name the file after the song, so any name will do. */
export function isScoreFile(name: string): boolean {
  return /^[^.].*\.(musicxml|mxl)$/i.test(name);
}

export function findScoreFile(dir: string): string | undefined {
  const name = fs.readdirSync(dir).sort().find(isScoreFile);

  return name && path.join(dir, name);
}

/** The music itself, which an `.mxl` has zipped up with other files. */
export async function readScoreFile(dir: string): Promise<Uint8Array> {
  const file = findScoreFile(dir);

  if (!file) {
    throw new Error('No score found');
  }

  const bytes = new Uint8Array(await fs.promises.readFile(file));

  if (path.extname(file).toLowerCase() !== '.mxl') {
    return bytes;
  }

  const zip = await JSZip.loadAsync(bytes);
  const container = await zip.file('META-INF/container.xml')?.async('string');
  const name =
    /<rootfile[^>]*full-path\s*=\s*["']([^"']+)/.exec(container ?? '')?.[1] ??
    Object.keys(zip.files).find((item) =>
      /^[^/]+\.(musicxml|xml)$/i.test(item),
    );
  const score = name ? zip.file(name) : null;

  if (!score) {
    throw new Error('No score found');
  }

  return score.async('uint8array');
}

export const ASSET_PROTOCOL = 'sightkick';

export function toAssetUrl(absPath: string): string {
  return `${ASSET_PROTOCOL}://local/${encodeURIComponent(absPath)}`;
}

export function assetUrlToFilePath(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

export function isUnderDirectory(songDir: string, rootDir: string): boolean {
  const relative = path.relative(rootDir, songDir);

  return !relative.startsWith('..') && !path.isAbsolute(relative);
}

export function resolveAssetFilePath(
  url: string,
  rootDir: string | undefined,
): string | undefined {
  const filePath = assetUrlToFilePath(url);

  if (!rootDir || !isUnderDirectory(filePath, rootDir)) {
    return undefined;
  }

  return filePath;
}

/** A chart that came with the song goes before a score added to it. */
function findFormat(dir: string): SongFormat | undefined {
  if (fs.existsSync(path.join(dir, 'notes.mid'))) {
    return 'mid';
  }

  if (fs.existsSync(path.join(dir, 'notes.chart'))) {
    return 'chart';
  }

  return findScoreFile(dir) ? 'musicxml' : undefined;
}

export function buildSongFromDir(
  dir: string,
  existing?: {
    id?: string;
    liked?: boolean;
    scoreData?: SongData['scoreData'];
    drumDifficulties?: SongData['drumDifficulties'];
  },
): SongData | null {
  const songIniPath = path.join(dir, 'song.ini');

  if (!fs.existsSync(songIniPath)) {
    return null;
  }

  const info = ini.parse(
    stripColorMarkup(fs.readFileSync(songIniPath, 'utf-8')),
  );
  const supportedImageExtensions = ['png', 'jpg', 'jpeg'];
  const albumCoverPath = supportedImageExtensions
    .map((ext) => path.join(dir, `album.${ext}`))
    .find((p) => fs.existsSync(p));
  const format = findFormat(dir);

  if (!format) {
    return null;
  }

  const meta = info.song ?? info.Song ?? info;
  const drumDifficulties =
    existing?.drumDifficulties && existing.drumDifficulties.length > 0
      ? existing.drumDifficulties
      : readDrumDifficulties(
          dir,
          format,
          isOn(meta.pro_drums),
          isOn(meta.five_lane_drums),
        );
  const audio: AudioData[] = fs
    .readdirSync(dir)
    .filter(
      (f) =>
        ['.ogg', '.opus', '.mp3'].includes(path.extname(f)) &&
        path.parse(f).name !== 'preview',
    )
    .map((f) => ({
      src: toAssetUrl(path.join(dir, f)),
      name: path.parse(f).name,
    }));

  return {
    ...meta,
    id: existing?.id ?? readSongIdFile(dir) ?? randomUUID(),
    dir,
    albumCover: albumCoverPath ? toAssetUrl(albumCoverPath) : null,
    format,
    audio,
    drumDifficulties,
    updatedAt: fs.statSync(dir).mtime.toISOString(),
    ...(existing?.liked !== undefined ? { liked: existing.liked } : {}),
    ...(existing?.scoreData !== undefined
      ? { scoreData: existing.scoreData }
      : {}),
  };
}
