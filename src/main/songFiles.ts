import { SngStream } from '@eliwhite/parse-sng';
import fs from 'fs';
import path from 'path';
import { isUnderDirectory } from './util';

export interface SongFile {
  name: string;
  data: Uint8Array;
}

export function songFolderName(song: {
  name: string;
  artist: string;
  charter: string;
}): string {
  return `${song.artist} - ${song.name} (${song.charter})`.replace(
    /[\\/:*?"<>|]/g,
    '',
  );
}

/** Unpacks a `.sng`, the single file that Encore keeps a song in. */
export function readSng(bytes: Uint8Array): Promise<SongFile[]> {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  const sngStream = new SngStream(stream, { generateSongIni: true });
  const files: SongFile[] = [];

  return new Promise((resolve, reject) => {
    sngStream.on('error', reject);
    sngStream.on(
      'file',
      async (
        name: string,
        fileStream: ReadableStream<Uint8Array>,
        nextFile: (() => void) | null,
      ) => {
        try {
          const data = await new Response(fileStream).arrayBuffer();

          files.push({ name, data: new Uint8Array(data) });
        } catch (error) {
          reject(error);

          return;
        }

        if (nextFile) {
          nextFile();
        } else {
          resolve(files);
        }
      },
    );
    sngStream.start();
  });
}

export function writeSongFiles(dir: string, files: SongFile[]): void {
  fs.mkdirSync(dir, { recursive: true });

  for (const file of files) {
    const dest = path.join(dir, file.name);

    if (!isUnderDirectory(dest, dir)) {
      throw new Error(`Unsafe file path in archive: ${file.name}`);
    }

    fs.writeFileSync(dest, file.data);
  }
}
