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
  albumId: string;
  state: "loading" | "converting" | "done" | "error";
  total?: number;
  downloaded?: number;
  file?: string;
  title?: string;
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

export function TracksPanel() {
  const panel = useRef<HTMLElement>(null);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [video, setVideo] = useState<Video>();
  const [playing, setPlaying] = useState(false);
  const [format, setFormat] = useState('m4a');
  const albums = usePlayer(state => state.albums);
  const [albumId, setAlbumId] = useState('loose');
  const [job, setJob] = useState<Job>();
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retry, setRetry] = useState(0);
  const active = job?.state === 'loading' || job?.state === 'converting';
  const busy = starting || active;
  const destination = albums.find(album => album.id === (job?.state === 'done' ? job.albumId : albumId));
  const destinationName = destination?.title || 'Без альбома';

  useEffect(() => {
    const section = panel.current!;
    const stop = () => setPlaying(false);
    section.addEventListener('close', stop);
    return () => section.removeEventListener('close', stop);
  }, []);

  useEffect(() => {
    if (!url.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await request<Video>('preview', {url}, controller.signal);
        if (!controller.signal.aborted) {
          setTitle(result.title || '');
          setVideo(result);
        }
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

  const status = active ? 'loading' : job?.state;
  useEffect(() => {
    if (status) panel.current?.dispatchEvent(new CustomEvent('download-state', {
      detail: {state: status, title: job?.title || title, albumId: job?.albumId}
    }));
  }, [status]);

  function changeUrl(next: string) {
    setPlaying(false);
    setVideo(undefined);
    setJob(undefined);
    setError('');
    setChecking(!!next.trim());
    setUrl(next);
  }

  async function start() {
    if (!video || busy) return;
    setPlaying(false);
    setStarting(true);
    setError('');
    try {
      setJob(await request<Job>('start', {
        url: video.url, format, title: title.trim(), albumId: destination?.id || 'loose'
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }

  return (
    <section id="tracks-panel" ref={panel} aria-label="Скачать треки">
      <div className="tracks-content">
        <div className="form-group">
          <label htmlFor="download-url">Ссылка на видео YouTube</label>
          <div className="link-field">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M10 13.5a4 4 0 0 0 6 0l4-4a4 4 0 0 0-5.7-5.7L12 6M14 10.5a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 5.7 5.7L12 18"/>
            </svg>
            <input id="download-url" type="url" placeholder="https://youtu.be/…" value={url}
              disabled={busy} autoComplete="off" onChange={event => changeUrl(event.target.value)} />
            {url && !busy && <button className="icon-btn" type="button" aria-label="Очистить ссылку"
              onClick={() => { changeUrl(''); document.getElementById('download-url')?.focus(); }}>×</button>}
          </div>
        </div>
        {checking && <span role="status">Получаем данные видео…</span>}
        {video && <>
          <div className="video-preview">
            {playing && video.embedUrl ?
              <iframe title="Предпросмотр видео" src={video.embedUrl + '?autoplay=1'}
                allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /> :
              <button type="button" className="download-cover" disabled={!video.embedUrl}
                aria-label="Смотреть видео" onClick={() => {
                  if (usePlayer.getState().playing) audio.togglePlay();
                  setPlaying(true);
                }}>
                <img src={video.thumbnail} alt="" />
                {video.embedUrl && <span><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg></span>}
              </button>}
            <div className="download-details">
              <strong>{video.title}</strong>
              <div>{video.channel}{video.duration != null && ' · ' + Math.floor(video.duration / 60) + ':' + String(video.duration % 60).padStart(2, '0')}</div>
              <a href={video.url} target="_blank" rel="noopener noreferrer">Открыть на YouTube ↗</a>
            </div>
          </div>
          <div className="form-group">
            <div className="download-label">
              <label htmlFor="download-title">Название трека</label>
              <button type="button" className="reset-title" disabled={busy || job?.state === 'done' || title === video.title}
                onClick={() => setTitle(video.title)}>Вернуть оригинал</button>
            </div>
            <input id="download-title" value={title} maxLength={200} disabled={busy || job?.state === 'done'}
              placeholder={video.title} onChange={event => setTitle(event.target.value)} />
          </div>
        </>}
        <div className="form-group">
          <label htmlFor="download-album">Сохранить в альбом</label>
          <select id="download-album" value={destination?.id || 'loose'}
            disabled={busy || job?.state === 'done'} onChange={event => setAlbumId(event.target.value)}>
            <option value="loose">Без альбома</option>
            {albums.map(album => (
              <option key={album.id} value={album.id}>
                {album.title}{album.artist && ' · ' + album.artist}
              </option>
            ))}
          </select>
        </div>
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
        {active && <div className="download-meter">
          <progress aria-label="Загрузка аудио" max={job.total || 1}
          value={job.total && job.state === 'loading' ? job.downloaded : undefined} />
          {!!job.total && job.state === 'loading' && <span>{Math.min(100, Math.round(100 * (job.downloaded || 0) / job.total))}%</span>}
        </div>}
        <p className="tracks-location" role="status">
          {job?.state === 'done' ? <>Сохранено · {job.file}<br />
            <button type="button" onClick={() => panel.current?.dispatchEvent(new CustomEvent('show-downloads', {detail: job.albumId}))}>
              Перейти в «{destinationName}» →
            </button></> : destination ? 'Трек появится в альбоме «' + destinationName + '».' : 'Трек появится в разделе «Без альбома».'}
        </p>
        {job?.state === 'done' && <button type="button" className="btn-secondary" onClick={() => {
          changeUrl('');
          document.getElementById('download-url')?.focus();
        }}>Скачать ещё один трек</button>}
        {(error || job?.error) && <div role="alert">{error || job?.error}</div>}
        {error && (!video || active) && <button className="btn-secondary" onClick={() => {
          setError('');
          if (job && active) setJob({...job});
          else { setChecking(true); setRetry(n => n + 1); }
        }}>Повторить запрос</button>}
      </div>
    </section>
  );
}
