import { useEffect, useRef, useState } from "react";
import { audio, usePlayer } from "../player/store";

type Entry = {
  id: string;
  index: number;
  title: string;
  channel: string;
  duration: number | null;
  reason: string;
};
type Preview = {
  title: string;
  channel: string;
  duration?: number;
  thumbnail: string;
  embedUrl?: string;
  url: string;
  entries?: Entry[];
  known?: Record<string, string[]>;
};
type Job = {
  id: string;
  albumId: string;
  videoId: string;
  batch: string;
  playlistId?: string;
  playlistTitle?: string;
  displayTitle?: string;
  format: string;
  state: 'queued' | 'loading' | 'converting' | 'done' | 'error' | 'skipped' | 'cancelled';
  total?: number;
  downloaded?: number;
  file?: string;
  title: string;
  error?: string;
};
type Queue = {paused: boolean; jobs: Job[]};
const active = (job: Job) => ['queued', 'loading', 'converting'].includes(job.state);
const labels = {queued: 'Ожидает', loading: 'Загрузка', converting: 'Конвертация', done: 'Сохранено',
  error: 'Ошибка', skipped: 'Уже в медиатеке', cancelled: 'Отменено'};

async function request<T>(action: string, data: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/downloads/' + action, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-Player-Request': '1'},
    body: JSON.stringify(data), signal
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Запустите сервер через start.bat.');
  return result;
}

function sourceType(url: string) {
  try {
    const link = new URL(url);
    if (!link.searchParams.get('list')) return 'video';
    return link.pathname === '/playlist' ? 'playlist' : 'mixed';
  } catch { return 'video'; }
}

function time(seconds?: number | null) {
  return seconds ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') : '';
}

async function coverImage(url: string) {
  if (!url?.startsWith('https://i.ytimg.com/')) return;
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(6000)});
    if (!response.ok) return;
    const image = await createImageBitmap(await response.blob());
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(side, 640);
    canvas.getContext('2d')!.drawImage(image, (image.width-side)/2, (image.height-side)/2,
      side, side, 0, 0, canvas.width, canvas.height);
    image.close();
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch { return; }
}

function Meter({jobs}: {jobs: Job[]}) {
  const current = jobs.find(j => j.state === 'loading' || j.state === 'converting');
  const complete = jobs.filter(j => !active(j)).length;
  const fraction = current?.total ? Math.min(1, (current.downloaded || 0) / current.total) : 0;
  return <div className="download-meter">
    <progress aria-label="Обработка треков" max={jobs.length}
      value={jobs.length === 1 && current && !current.total ? undefined : complete + fraction} />
    <span>{jobs.length === 1 ? current ? labels[current.state] : 'В очереди' : complete + ' из ' + jobs.length}</span>
  </div>;
}

export function DownloadsPage() {
  const panel = useRef<HTMLElement>(null);
  const albums = usePlayer(state => state.albums);
  const [url, setUrl] = useState('');
  const [scope, setScope] = useState('');
  const [title, setTitle] = useState('');
  const [video, setVideo] = useState<Preview>();
  const [playing, setPlaying] = useState('');
  const [format, setFormat] = useState('m4a');
  const [albumId, setAlbumId] = useState('loose');
  const [albumName, setAlbumName] = useState('');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retry, setRetry] = useState(0);
  const [excluded, setExcluded] = useState(new Set<number>());
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [queue, setQueue] = useState<Queue>({jobs: [], paused: false});
  const [queueError, setQueueError] = useState('');
  const [queueView, setQueueView] = useState(false);
  const [visible, setVisible] = useState(false);
  const [revision, setRevision] = useState(0);
  const [batch, setBatch] = useState('');
  const [notice, setNotice] = useState('');
  const doneIds = useRef<Set<string> | null>(null);
  const source = sourceType(url);
  const mode = source === 'mixed' ? scope : source;
  const jobs = queue.jobs.filter(j => j.batch === batch);
  const job = jobs[0];
  const pending = queue.jobs.filter(active);
  const destination = albums.find(album => album.id === albumId);
  const creating = albumId === 'new' && !!video?.entries;
  const known = new Set(queue.jobs.filter(j => active(j) && j.format === format).map(j => j.videoId));
  const rows = (video?.entries || []).map(item => ({...item, reason: item.reason ||
    (video?.known?.[item.id]?.includes(format) || known.has(item.id) ? 'Уже добавлен' : '')}));
  const available = rows.filter(item => !item.reason);
  const selected = available.filter(item => !excluded.has(item.index));
  const singleDone = !video?.entries && job?.state === 'done';
  const busy = starting || (!video?.entries && jobs.some(active));

  function changePage(history: boolean) {
    setPlaying('');
    setQueueView(history);
    if (panel.current) panel.current.scrollTop = 0;
    setRevision(n => n + 1);
  }

  useEffect(() => {
    const section = panel.current!;
    const open = (event: Event) => {
      if ((event as CustomEvent).detail === 'new') setQueueView(false);
      setVisible(true);
      setRevision(n => n + 1);
    };
    const close = () => { setVisible(false); setPlaying(''); };
    section.addEventListener('open', open);
    section.addEventListener('close', close);
    return () => {
      section.removeEventListener('open', open);
      section.removeEventListener('close', close);
    };
  }, []);

  useEffect(() => {
    if (location.protocol === 'file:') return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await request<Queue>('queue', {}, controller.signal);
        if (controller.signal.aborted) return;
        setQueue(result);
        setQueueError('');
        const done = result.jobs.filter(j => j.state === 'done');
        const latest = doneIds.current && done.filter(j => !doneIds.current!.has(j.id)).at(-1);
        doneIds.current = new Set(done.map(j => j.id));
        const report = (state: string) => panel.current?.dispatchEvent(new CustomEvent('download-state', {
          detail: {state, title: latest?.title, albumId: latest?.albumId}
        }));
        if (latest) report('done');
        const running = result.jobs.some(active);
        report(running ? 'loading' : 'idle');
        if (running || visible) timer = setTimeout(poll, running && !result.paused ? 1100 : 5500);
      } catch {
        if (controller.signal.aborted) return;
        setQueueError('Нет связи с очередью. Повторяем запрос…');
        timer = setTimeout(poll, 4000);
      }
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [revision, visible]);

  useEffect(() => {
    if (!url.trim() || !mode || !visible || queueView || video) return;
    const controller = new AbortController();
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const result = await request<Preview>(mode === 'playlist' ? 'playlist' : 'preview', {url}, controller.signal);
        if (controller.signal.aborted) return;
        setTitle(result.title || '');
        setAlbumName((result.title || '').slice(0,200));
        setVideo(result);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }, 500);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [url, mode, retry, visible, queueView, video]);

  function changeUrl(next: string, choice = '') {
    setPlaying('');
    setVideo(undefined);
    setExcluded(new Set());
    setEdits({});
    setBatch('');
    setScope(choice);
    setChecking(false);
    setError('');
    setNotice('');
    setUrl(next);
    if (albumId === 'new') setAlbumId('loose');
  }

  async function control(action: string, data = {}) {
    try {
      setError('');
      setQueue(await request<Queue>(action, data));
      setRevision(n => n + 1);
    } catch (e) { setError((e as Error).message); }
  }

  async function start() {
    if (!video || busy) return;
    setPlaying('');
    setStarting(true);
    setError('');
    setNotice('');
    try {
      const cover = creating ? await coverImage(video.thumbnail) : undefined;
      const result = await request<Job & {count: number; skipped: number}>(video.entries ? 'batch' : 'start', {
        url: video.url, format, title: title.trim(), albumId: destination?.id || 'loose',
        playlistTitle: video.entries ? video.title : undefined,
        newAlbum: creating ? {title: albumName.trim(), artist: video.channel, cover} : undefined,
        entries: video.entries ? selected.map(item => ({
          id: item.id, title: edits[item.index]?.trim() || '', displayTitle: item.title
        })) : undefined
      });
      setBatch(result.batch);
      setQueue(q => ({...q, jobs: [...q.jobs.filter(j => j.id !== result.id), result]}));
      if (creating) {
        panel.current?.dispatchEvent(new CustomEvent('download-state', {detail:{state:'done'}}));
        setAlbumId(result.albumId);
      }
      if (video.entries) {
        setNotice('Добавлено в очередь: ' + result.count + (result.skipped ? ' · Пропущено: ' + result.skipped : '') +
          (creating && !cover ? ' · Альбом создан без обложки' : ''));
        changeUrlAfterBatch();
      }
      setRevision(n => n + 1);
    } catch (e) { setError((e as Error).message); }
    finally { setStarting(false); }
  }

  function changeUrlAfterBatch() {
    setBatch('');
    setUrl('');
    setVideo(undefined);
    setExcluded(new Set());
    setEdits({});
    changePage(true);
  }

  function checkPlaylist(head: Job) {
    changeUrl('https://www.youtube.com/playlist?list=' + head.playlistId);
    setAlbumId(head.albumId);
    setFormat(head.format);
    changePage(false);
  }

  function play(embed: string) {
    if (usePlayer.getState().playing) audio.togglePlay();
    setPlaying(playing === embed ? '' : embed);
  }

  function goToAlbum(id: string) {
    panel.current?.dispatchEvent(new CustomEvent('show-downloads', {detail:id}));
  }

  const groups = new Map<string, Job[]>();
  for (const item of queue.jobs) {
    if (!groups.has(item.batch)) groups.set(item.batch, []);
    groups.get(item.batch)!.push(item);
  }

  return <section id="tracks-panel" ref={panel} aria-label="Загрузки">
    <div className="downloads-heading">
      <button type="button" className="icon-btn" id="downloads-back" aria-label="Назад">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
      </button>
      <h2>Загрузки</h2>
      <nav className="download-tabs" aria-label="Разделы загрузок">
        <button aria-pressed={!queueView} onClick={() => changePage(false)}>Новая загрузка</button>
        <button aria-pressed={queueView} onClick={() => changePage(true)}>Очередь{pending.length ? ' · ' + pending.length : ''}</button>
      </nav>
    </div>
    {location.protocol === 'file:' && <p>Откройте плеер через start.bat для загрузки с YouTube.</p>}
    {queueError && <p role="alert">{queueError}</p>}
    {error && <p role="alert">{error}</p>}
    {queueView ? <div className="queue-list">
      {notice && <p role="status">{notice}</p>}
      {!queue.jobs.length && !queue.paused ? <p>Очередь пуста. Добавьте видео или плейлист в разделе «Новая загрузка».</p> : <>
        <div className="queue-tools">
          <strong>{queue.paused ? pending.some(j => j.state !== 'queued') ? 'Пауза после текущего трека' : 'Очередь на паузе' : 'Всего треков · ' + queue.jobs.length}</strong>
          {(pending.length > 0 || queue.paused) && <button className="btn-secondary" onClick={() => control('pause', {paused:!queue.paused})}>
            {queue.paused ? 'Продолжить' : 'Приостановить'}
          </button>}
          {pending.length < queue.jobs.length && <button className="btn-secondary" onClick={() => control('clear')}>Очистить историю</button>}
        </div>
        {Array.from(groups).map(([id, group]) => {
          const head = group[0];
          const saved = group.filter(j => j.state === 'done');
          const album = albums.find(a => a.id === saved[0]?.albumId);
          return <section className="queue-group" key={id}>
            <div className="queue-tools">
              <strong>{head.playlistTitle || head.title || head.videoId}</strong>
              {head.playlistId && <button className="reset-title" disabled={starting} onClick={() => checkPlaylist(head)}>Проверить обновления</button>}
              {saved.length > 0 && <button className="reset-title" onClick={() => goToAlbum(saved[0].albumId)}>Перейти в «{album?.title || 'Без альбома'}» →</button>}
            </div>
            {group.some(active) && <Meter jobs={group}/>}
            {group.map(item => <div key={item.id} className="queue-item">
              <div>{item.title || item.displayTitle || item.videoId}<small>{item.error || item.file || item.format.toUpperCase()}</small></div>
              <span>{labels[item.state]}</span>
              {item.state === 'queued' && <button className="reset-title" onClick={() => control('cancel',{id:item.id})}>Отменить</button>}
              {['error','cancelled'].includes(item.state) && <button className="reset-title" onClick={() => control('retry',{id:item.id})}>Повторить</button>}
            </div>)}
          </section>;
        })}
      </>}
    </div> : <>
      <div className="tracks-content">
        <div className="form-group">
          <label htmlFor="download-url">Ссылка на видео или плейлист YouTube</label>
          <div className="link-field">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M10 13.5a4 4 0 0 0 6 0l4-4a4 4 0 0 0-5.7-5.7L12 6M14 10.5a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 5.7 5.7L12 18"/>
            </svg>
            <input id="download-url" type="url" placeholder="https://youtube.com/…" value={url}
              disabled={starting} autoComplete="off" onChange={event => changeUrl(event.target.value)} />
            {url && !starting && <button className="icon-btn" type="button" aria-label="Очистить ссылку"
              onClick={() => { changeUrl(''); document.getElementById('download-url')?.focus(); }}>×</button>}
          </div>
        </div>
        {source === 'mixed' && <div className="download-tabs">
          <button disabled={starting} aria-pressed={mode === 'video'} onClick={() => changeUrl(url,'video')}>Только видео</button>
          <button disabled={starting} aria-pressed={mode === 'playlist'} onClick={() => changeUrl(url,'playlist')}>Весь плейлист</button>
        </div>}
        {checking && <span role="status">Получаем данные…</span>}
        {error && !video && <button className="btn-secondary" onClick={() => {setError(''); setRetry(n => n+1);}}>Повторить запрос</button>}
        {video && <>
          <div className="video-preview">
            {playing && !video.entries ?
              <iframe title="Предпросмотр видео" src={playing + '?autoplay=1'}
                allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /> :
              <button type="button" className="download-cover" disabled={!video.embedUrl}
                aria-label="Смотреть видео" onClick={() => video.embedUrl && play(video.embedUrl)}>
                {video.thumbnail && <img src={video.thumbnail} alt="" />}
                {video.embedUrl && <span>▶</span>}
              </button>}
            <div className="download-details">
              <strong>{video.title}</strong>
              <div>{[video.channel,video.entries ? 'Видео: '+rows.length : time(video.duration)].filter(Boolean).join(' · ')}</div>
              <a href={video.url} target="_blank" rel="noopener noreferrer">Открыть на YouTube ↗</a>
            </div>
          </div>
          {!video.entries && <div className="form-group">
            <div className="download-label">
              <label htmlFor="download-title">Название трека</label>
              <button type="button" className="reset-title" disabled={busy || singleDone || title === video.title}
                onClick={() => setTitle(video.title)}>Вернуть оригинал</button>
            </div>
            <input id="download-title" value={title} maxLength={200} disabled={busy || singleDone}
              placeholder={video.title} onChange={event => setTitle(event.target.value)} />
          </div>}
        </>}
        <div className="form-group">
          <label htmlFor="download-album">Сохранить в альбом</label>
          <select id="download-album" value={creating ? 'new' : destination?.id || 'loose'}
            disabled={busy || singleDone} onChange={event => setAlbumId(event.target.value)}>
            <option value="loose">Без альбома</option>
            {video?.entries && <option value="new">+ Создать из плейлиста</option>}
            {albums.map(album => <option key={album.id} value={album.id}>
              {album.title}{album.artist && ' · ' + album.artist}
            </option>)}
          </select>
        </div>
        {creating && <div className="form-group">
          <label htmlFor="new-album-name">Название нового альбома</label>
          <input id="new-album-name" value={albumName} maxLength={200} disabled={busy} onChange={e => setAlbumName(e.target.value)}/>
        </div>}
        <div className="download-actions">
          <select aria-label="Формат аудио" disabled={busy} value={format}
            onChange={event => { setFormat(event.target.value); setBatch(''); setError(''); }}>
            <option value="m4a">M4A</option><option value="mp3">MP3</option>
          </select>
          <button className="btn-primary" disabled={!video || busy || singleDone || (creating && !albumName.trim()) ||
            (!!video.entries && !selected.length)} onClick={start}>
            {starting ? 'Добавляем…' : video?.entries ? 'Скачать · ' + selected.length :
              singleDone ? 'Сохранено' : busy ? 'В очереди' : 'Скачать аудио'}
          </button>
        </div>
        {jobs.some(active) && !video?.entries && <Meter jobs={jobs}/>}
        {job?.error && <div role="alert">{job.error}</div>}
        <div className="tracks-location" role="status">
          {singleDone ? <>Сохранено · {job.file}<br />
            <button type="button" onClick={() => goToAlbum(job.albumId)}>
              Перейти в «{albums.find(a => a.id === job.albumId)?.title || 'Без альбома'}» →
            </button></> : video?.entries ? 'Отметьте треки и при необходимости измените названия ниже.' :
            'Можно добавить ещё одну ссылку, пока идёт загрузка.'}
        </div>
      </div>
      {video?.entries && <div className="playlist-items">
        <div className="queue-tools">
          <label><input type="checkbox" checked={!!selected.length && selected.length === available.length}
            disabled={starting || !available.length}
            onChange={e => setExcluded(new Set(e.target.checked ? [] : available.map(i => i.index)))}/> Выбрать все</label>
          <span>Выбрано {selected.length} из {rows.length}</span>
        </div>
        {rows.map(item => {
          const embed = 'https://www.youtube-nocookie.com/embed/' + item.id;
          return <div className="playlist-row" key={item.index}>
            <input type="checkbox" aria-label={'Выбрать ' + item.title} disabled={starting || !!item.reason}
              checked={!item.reason && !excluded.has(item.index)} onChange={e => {
                const next = new Set(excluded);
                if (e.target.checked) next.delete(item.index); else next.add(item.index);
                setExcluded(next);
              }}/>
            <span>{item.index}</span>
            <div className="entry-info">
              <input type="text" aria-label={'Название трека ' + item.index} maxLength={200} disabled={starting || !!item.reason}
                placeholder={item.title} value={edits[item.index] ?? item.title} onChange={e => setEdits({...edits,[item.index]:e.target.value})}/>
              <small>{[item.reason, item.channel, time(item.duration)].filter(Boolean).join(' · ')}</small>
            </div>
            {item.id && <button className="icon-btn" aria-label={'Предпросмотр ' + item.title} onClick={() => play(embed)}>
              {playing === embed ? '×' : '▶'}
            </button>}
            {playing === embed && item.id && <iframe title="Предпросмотр трека" src={embed+'?autoplay=1'} allow="autoplay; encrypted-media" allowFullScreen/>}
          </div>;
        })}
      </div>}
    </>}
  </section>;
}
