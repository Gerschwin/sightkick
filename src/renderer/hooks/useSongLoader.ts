import { useEffect, useState } from 'react';
import { App } from 'antd';
import { useNavigate } from 'react-router-dom';
import {
  AudioData,
  IpcLoadSongResponse,
  IpcResult,
  isIpcError,
  LineUpPoint,
  Song,
  SongFormat,
} from '../../types';
import { TrackConfig } from '../services/audio-player/types';

interface SongLoaderResult {
  fileData: Buffer | undefined;
  format: SongFormat;
  songData: Song | undefined;
  trackData: TrackConfig[];
  /** How a score fits its recording, if that has been worked out. */
  lineUp: LineUpPoint[] | undefined;
}

export function useSongLoader(id: string | undefined): SongLoaderResult {
  const [fileData, setFileData] = useState<Buffer>();
  const [format, setFormat] = useState<SongFormat>('mid');
  const [songData, setSongData] = useState<Song>();
  const [trackData, setTrackData] = useState<TrackConfig[]>([]);
  const [lineUp, setLineUp] = useState<LineUpPoint[]>();
  const { notification } = App.useApp();
  const navigate = useNavigate();

  useEffect(() => {
    const off = window.electron.ipcRenderer.once<
      IpcResult<IpcLoadSongResponse>
    >('load-song', (payload) => {
      if (isIpcError(payload)) {
        notification.error({
          title: "Couldn't open this song",
          description:
            'The chart file may have been moved or deleted. Rescan your library from the song list to refresh it.',
          placement: 'bottomRight',
        });
        navigate('/');

        return;
      }

      const { data, fileData: fd, lineUp: points } = payload;

      setFileData(fd);
      setFormat(data.format);
      setSongData(data);
      setLineUp(points);

      const drums = data.audio
        .filter((file: AudioData) => file.name.includes('drums'))
        .map((file: AudioData) => file.src);
      const other = data.audio
        .filter((file: AudioData) => !file.name.includes('drums'))
        .map((file: AudioData) => ({ urls: [file.src], name: file.name }));

      setTrackData([
        ...(drums.length ? [{ name: 'drums', urls: drums }] : []),
        ...other,
      ]);
    });

    window.electron.ipcRenderer.sendMessage('load-song', id);

    return off;
  }, [id, notification, navigate]);

  return { fileData, format, songData, trackData, lineUp };
}
