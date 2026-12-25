import { useEffect, useRef, useState } from "react";
import { audio, usePlayer } from "../player/store";

type Video = {
  title: string;
  channel: string;
  duration: number | null;
  thumbnail: string;
  embedUrl: string | null;
  url: string;
};
type Job = {
  id: string;
  state: "loading" | "converting" | "done" | "error";
  total?: number;
  downloaded?: number;
  file?: string;
  error?: string;
};

async function request<T>(action: string, data: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/downloads/' + action, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-Player-Request': '1'},
    body: JSON.stringify(data), signal
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(result?.error === 'Unknown job' ? 'Задача не найдена. Проверьте папку загрузок.' :
      result?.error || 'Проверьте, что сервер LADO запущен через start.bat.');
  }
  return result;
}

export function DownloadsDialog() {
  const modal = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState('');
  const [video, setVideo] = useState<Video>();
  const [playing, setPlaying] = useState(false);
  const [format, setFormat] = useState('m4a');
  const [job, setJob] = useState<Job>();
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retry, setRetry] = useState(0);
  const active = job?.state === 'loading' || job?.state === 'converting';
  const busy = starting || active;

  useEffect(() => {
    const overlay = modal.current!;
    const stop = () => setPlaying(false);
    overlay.addEventListener('close', stop);
    return () => overlay.removeEventListener('close', stop);
  }, []);

  useEffect(() => {
    if (!url.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await request<Video>('preview', {url}, controller.signal);
        if (!controller.signal.aborted) setVideo(result);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }, 550);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [url, retry]);

  useEffect(() => {
    if (!job || !active) return;
    const timer = setTimeout(async () => {
      try {
        setJob(await request<Job>('status', {id: job.id}));
        setError('');
      } catch (e) {
        setError((e as Error).message);
      }
    }, 850);
    return () => clearTimeout(timer);
  }, [job, active]);

  async function start() {
    if (!video || busy) return;
    setStarting(true);
    setError('');
    try {
      setJob(await request<Job>('start', {url: video.url, format}));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="modal-overlay" id="downloads-modal" ref={modal}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="downloads-title">
        <div className="modal-title">
          <span id="downloads-title">Загрузки</span>
          <button type="button" className="modal-close-btn" aria-label="Закрыть">×</button>
        </div>
        <div className="form-group">
          <label htmlFor="download-url">Ссылка на видео YouTube</label>
          <input id="download-url" type="url" placeholder="https://youtu.be/…" value={url}
            disabled={busy} autoComplete="off" onChange={event => {
              const next = event.target.value;
              setPlaying(false);
              setVideo(undefined);
              setJob(undefined);
              setError('');
              setChecking(!!next.trim());
              setUrl(next);
            }} />
        </div>
        {checking && <span role="status">Получаем данные видео…</span>}
        {video && <>
          {playing && video.embedUrl ?
            <iframe title="Предпросмотр видео" src={video.embedUrl + '?autoplay=1'}
              allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /> :
            <button type="button" className="download-cover" disabled={!video.embedUrl}
              aria-label="Смотреть видео" onClick={() => {
                if (usePlayer.getState().playing) audio.togglePlay();
                setPlaying(true);
              }}>
              <img src={video.thumbnail} alt="" />
              {video.embedUrl && <span>▶</span>}
            </button>}
          <div className="download-details">
            <strong>{video.title}</strong>
            <div>{video.channel}{video.duration != null && ' · ' + Math.floor(video.duration / 60) + ':' + String(video.duration % 60).padStart(2, '0')}</div>
            <a href={video.url} target="_blank" rel="noopener noreferrer">Открыть на YouTube ↗</a>
          </div>
        </>}
        <div className="download-actions">
          <select aria-label="Формат аудио" disabled={busy} value={format}
            onChange={event => { setFormat(event.target.value); setJob(undefined); setError(''); }}>
            <option value="m4a">M4A</option>
            <option value="mp3">MP3</option>
          </select>
          <button className="btn-primary" disabled={!video || busy || job?.state === 'done'} onClick={start}>
            {starting ? 'Запускаем…' : job?.state === 'loading' ? 'Загрузка…' :
              job?.state === 'converting' ? 'Конвертация…' : job?.state === 'done' ? 'Сохранено' : 'Скачать аудио'}
          </button>
        </div>
        {active && <progress aria-label="Загрузка аудио" max={job.total || 1}
          value={job.total && job.state === 'loading' ? job.downloaded : undefined} />}
        <p className="modal-content-text" role="status">
          {job?.state === 'done' ? 'Готово · library/downloads/' + job.file :
            'Папка сохранения · library/downloads'}
        </p>
        {(error || job?.error) && <div role="alert">{error || job?.error}</div>}
        {error && (!video || active) && <button className="btn-secondary" onClick={() => {
          setError('');
          if (job && active) setJob({...job});
          else { setChecking(true); setRetry(n => n + 1); }
        }}>Повторить запрос</button>}
      </div>
    </div>
  );
}
