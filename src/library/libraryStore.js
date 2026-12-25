/** Persistent local library. The server owns folder and file operations. */
class LibraryStore {
  constructor(engine) {
    this.engine = engine;
    this.mode = 'server';
    this.blobUrls = new Map();
    this.tags = [];
    this.supportsTagsAndCovers = true;
  }

  removeBuiltInTracks(albums) {
    const demoAlbums = new Map([
      ['CYBER VOID // VOL. 1', 'Void Synthesizer'],
      ['NEURAL HORIZON', 'Quantum Drone'],
      ['OBSIDIAN REACTOR', 'Aether Engine']
    ]);
    return albums.map(album => ({
      ...album,
      tracks: album.tracks.filter(track => !(track.type === 'procedural' && /^synth_[1-7]$/.test(track.id)))
    })).filter(album => album.tracks.length || !demoAlbums.has(album.title) || demoAlbums.get(album.title) !== album.artist);
  }

  async request(path, body, raw = false) {
    if (this.mode === 'browser') return this.browserRequest(path, body);
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'X-Player-Request': '1', 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
      body: raw ? body : JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось сохранить медиатеку');
    return data;
  }

  apply(albums, unassigned = []) {
    const engine = this.engine;
    const currentId = engine.getCurrentTrack()?.id;
    engine.loose.tracks = unassigned;
    engine.albums = albums;
    const tracks = new Map(engine.getAllTracks().map(t => [t.id, t]));
    if (currentId && !tracks.has(currentId)) engine.pause();
    // Moving a playing track preserves its place in the queue.
    engine.playlist = engine.playlist.map(t => tracks.get(t.id)).filter(Boolean);
    if (!engine.getAlbum(engine.currentAlbumId)) engine.currentAlbumId = albums[0]?.id || (unassigned.length ? 'loose' : null);
    if (!engine.playlist.length) engine.playlist = [...(engine.getAlbum(engine.currentAlbumId)?.tracks || [])];
    engine.currentIndex = Math.max(0, engine.playlist.findIndex(t => t.id === currentId));
  }

  applyResult(data) {
    this.tags = data.tags || [];
    this.apply(data.albums, data.unassigned);
  }

  async init() {
    if (location.protocol === 'file:') {
      this.mode = 'browser';
      this.database = await new Promise((resolve, reject) => {
        const request = indexedDB.open('3d-player-library', 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore('state');
          request.result.createObjectStore('files');
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new Error('Браузер запретил сохранение. Запустите start.bat.'));
      });
      const {state} = await this.updateBrowserState(state => {
        state.albums = this.removeBuiltInTracks(state.albums);
      });
      this.applyResult(await this.browserResult(state));
      return;
    }
    const data = await this.request('/api/bootstrap', {albums: this.engine.albums});
    this.supportsTagsAndCovers = Array.isArray(data.tags);
    this.applyResult(data);
  }

  readBrowserValue(store, key) {
    return new Promise((resolve, reject) => {
      const request = this.database.transaction([store], 'readonly').objectStore(store).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  updateBrowserState(change) {
    return new Promise((resolve, reject) => {
      const transaction = this.database.transaction(['state', 'files'], 'readwrite');
      const store = transaction.objectStore('state');
      const read = store.get('library');
      let state, extra, failure;
      read.onsuccess = () => {
        try {
          state = JSON.parse(JSON.stringify(read.result || {albums: this.engine.albums, trash: [], tags: []}));
          state.tags ||= [];
          state.unassigned ||= [];
          state.trash ||= [];
          extra = change(state, transaction.objectStore('files'));
          store.put(state, 'library');
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve({state, extra});
      transaction.onerror = transaction.onabort = () => reject(failure || new Error('Не удалось сохранить медиатеку в браузере.'));
    });
  }

  async browserFileUrl(id) {
    if (!this.blobUrls.has(id)) {
      const blob = await this.readBrowserValue('files', id);
      if (blob) this.blobUrls.set(id, URL.createObjectURL(blob));
    }
    return this.blobUrls.get(id) || '';
  }

  async hydrateBrowserAlbums(albums) {
    const result = JSON.parse(JSON.stringify(albums));
    const covers = new Set(result.map(album => album.coverFile));
    for (const [key, url] of this.blobUrls) {
      if (key.startsWith('cover-') && !covers.has(key)) {
        URL.revokeObjectURL(url);
        this.blobUrls.delete(key);
      }
    }
    for (const album of result) {
      if (album.coverFile) album.coverUrl = await this.browserFileUrl(album.coverFile);
      for (const track of album.tracks) {
        if (track.storage === 'browser') track.url = await this.browserFileUrl(track.id);
      }
    }
    return result;
  }

  async browserResult(state) {
    const [loose, ...albums] = await this.hydrateBrowserAlbums([{tracks: state.unassigned}, ...state.albums]);
    return {albums, unassigned: loose.tracks, tags: state.tags};
  }

  async browserRequest(path, body) {
    const {state, extra} = await this.updateBrowserState((state, files) => this.changeBrowserLibrary(state, files, path, body));
    return {...await this.browserResult(state), ...extra};
  }

  changeBrowserLibrary(state, files, path, body) {
    const collections = [{id: 'loose', tracks: state.unassigned, artist: '', genre: ''}, ...state.albums];
    let albumId, tag;
    if (path === '/api/albums') {
      albumId = 'album_' + crypto.randomUUID();
      const album = {id: albumId, genre: body.genre || 'Electronic', theme: body.theme || 'onyx', tracks: [], year: String(new Date().getFullYear())};
      this.editBrowserAlbum(album, body, files);
      state.albums.push(album);
    } else if (path === '/api/albums/edit') {
      const album = state.albums.find(album => album.id === body.albumId);
      if (!album) throw new Error('Альбом не найден');
      this.editBrowserAlbum(album, body, files);
    } else if (path === '/api/tags' || path === '/api/tags/rename') {
      const name = body.name.trim().replace(/\s+/g, ' ');
      if (!name || [...name].length > 48) throw new Error('Введите название тега (до 48 символов)');
      if (path === '/api/tags/rename') {
        const {old} = body;
        const known = [...state.tags, ...state.albums.flatMap(album => album.tags || [])];
        if (!known.includes(old)) throw new Error('Тег не найден');
        if (name !== old && known.some(t => t !== old && t.toLowerCase() === name.toLowerCase())) {
          throw new Error('Тег с таким названием уже есть');
        }
        const rename = t => t === old ? name : t;
        if (name !== old) {
          state.tags = state.tags.map(rename);
          if (!state.tags.includes(name)) state.tags.push(name);
          for (const album of collections) {
            for (const item of [album, ...album.tracks]) {
              if (item.tags) item.tags = item.tags.map(rename);
            }
          }
        }
        tag = name;
      } else {
        tag = state.tags.find(tag => tag.toLowerCase() === name.toLowerCase()) || name;
        if (!state.tags.includes(tag)) state.tags.push(tag);
      }
    } else if (path === '/api/tracks/tags') {
      const track = collections.flatMap(album => album.tracks).find(track => track.id === body.trackId);
      if (!track) throw new Error('Трек не найден');
      if (!Array.isArray(body.tags) || body.tags.some(tag => !state.tags.includes(tag))) throw new Error('Выберите теги из списка');
      track.tags = [...new Set(body.tags)];
    } else if (path.startsWith('/api/upload/')) {
      const targetId = decodeURIComponent(path.split('?')[0].slice('/api/upload/'.length));
      const album = collections.find(a => a.id === targetId);
      if (!album) throw new Error('Альбом не найден');
      if (!/\.(mp3|wav|ogg|flac|m4a|aac|opus|webm)$/i.test(body.name) || !body.size || body.size > 512 * 1024 * 1024) throw new Error('Выберите аудиофайл размером до 512 МБ');
      const id = 'track_' + crypto.randomUUID();
      const name = body.name.replace(/\.[^.]+$/, '');
      const parts = name.split(' - ');
      album.tracks.push({ id, title: parts.length > 1 ? parts.slice(1).join(' - ') : name, artist: parts.length > 1 ? parts[0] : album.artist, type: 'file', storage: 'browser', originalName: body.name, format: body.name.split('.').pop().toUpperCase(), genre: album.genre, duration: 0 });
      files.put(body, id);
    } else if (['/api/tracks/edit', '/api/tracks/delete', '/api/tracks/copy'].includes(path)) {
      const album = collections.find(a => a.tracks.some(t => t.id === body.trackId));
      if (!album) throw new Error('Трек не найден');
      const track = album.tracks.find(t => t.id === body.trackId);
      if (path === '/api/tracks/edit') {
        const title = body.title.trim();
        if (!title || [...title].length > 200) throw new Error('Укажите название трека (до 200 символов)');
        track.title = title;
        track.artist = body.artist.trim().slice(0, 200);
      } else if (path === '/api/tracks/delete') {
        state.trash.push({albumId: album.id, track});
        album.tracks.splice(album.tracks.indexOf(track), 1);
      } else {
        const target = collections.find(a => a.id === body.targetAlbumId);
        if (!target) throw new Error('Альбом не найден');
        const id = 'track_' + crypto.randomUUID();
        if (track.storage === 'browser') {
          const read = files.get(track.id);
          read.onsuccess = () => {
            if (!read.result) return files.transaction.abort();
            files.put(read.result, id);
          };
        }
        target.tracks.push({...track, id});
      }
    } else if (path === '/api/move') {
      const target = collections.find(a => a.id === body.targetAlbumId);
      const wanted = new Set(body.trackIds);
      const tracks = collections.flatMap(a => a.tracks).filter(t => wanted.has(t.id));
      if (!target || !wanted.size || tracks.length !== wanted.size) throw new Error('Выберите треки и целевой альбом');
      collections.forEach(a => a.tracks = a.tracks.filter(t => !wanted.has(t.id)));
      target.tracks.push(...tracks);
      state.unassigned = collections[0].tracks;
    } else if (path === '/api/albums/delete') {
      const album = state.albums.find(a => a.id === body.albumId);
      if (!album) throw new Error('Альбом не найден');
      state.trash.push(album);
      state.albums = state.albums.filter(a => a.id !== body.albumId);
    } else {
      throw new Error('Неизвестное действие с медиатекой');
    }
    return {albumId, tag};
  }

  editBrowserAlbum(album, body, files) {
    const title = body.title?.trim();
    if (!title || [...title].length > 200) throw new Error('Укажите название альбома (до 200 символов)');
    album.title = title;
    album.artist = (body.artist || '').trim().slice(0, 200);
    if (body.tags) {
      if (body.tags.some(t => [...t].length > 48)) throw new Error('Теги должны быть не длиннее 48 символов');
      album.tags = [...new Set(body.tags.map(t => t.trim()).filter(Boolean))];
    }
    if (body.description !== undefined) album.description = body.description.trim().slice(0, 500);
    if (!Object.hasOwn(body, 'cover')) return;
    if (album.coverFile) files.delete(album.coverFile);
    delete album.coverFile;
    delete album.coverUrl;
    if (body.cover !== null) {
      const prefix = 'data:image/jpeg;base64,';
      if (typeof body.cover !== 'string' || !body.cover.startsWith(prefix)) throw new Error('Не удалось прочитать обложку');
      const bytes = Uint8Array.from(atob(body.cover.slice(prefix.length)), char => char.charCodeAt(0));
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217 || bytes.length > 640 * 1024) {
        throw new Error('Не удалось прочитать обложку');
      }
      album.coverFile = 'cover-' + crypto.randomUUID() + '.jpg';
      files.put(new Blob([bytes], {type: 'image/jpeg'}), album.coverFile);
    }
  }

  requireTagsAndCovers() {
    if (!this.supportsTagsAndCovers) throw new Error('Перезапустите сервер через start.bat, чтобы сохранять обложки и теги.');
  }

  async createAlbum(values) {
    this.requireTagsAndCovers();
    const data = await this.request('/api/albums', values);
    this.applyResult(data);
    return this.engine.getAlbum(data.albumId);
  }

  async editAlbum(albumId, values) {
    this.requireTagsAndCovers();
    this.applyResult(await this.request('/api/albums/edit', {...values, albumId}));
  }

  async addTag(name) {
    this.requireTagsAndCovers();
    const data = await this.request('/api/tags', {name});
    this.applyResult(data);
    return data.tag;
  }

  async renameTag(old, name) {
    this.requireTagsAndCovers();
    const data = await this.request('/api/tags/rename', {old, name});
    this.applyResult(data);
    return data.tag;
  }

  async setTrackTags(trackId, tags) {
    this.requireTagsAndCovers();
    this.applyResult(await this.request('/api/tracks/tags', {trackId, tags}));
  }

  async upload(albumId, file) {
    const data = await this.request('/api/upload/' + encodeURIComponent(albumId) + '?name=' + encodeURIComponent(file.name), file, true);
    this.applyResult(data);
  }

  async changeTrack(action, trackId, fields = {}) {
    this.applyResult(await this.request('/api/tracks/' + action, {...fields, trackId}));
    if (action === 'delete' && this.blobUrls.has(trackId)) {
      URL.revokeObjectURL(this.blobUrls.get(trackId));
      this.blobUrls.delete(trackId);
    }
  }

  async move(trackIds, targetAlbumId) {
    const data = await this.request('/api/move', { trackIds, targetAlbumId });
    this.applyResult(data);
  }

  async deleteAlbum(albumId) {
    const data = await this.request('/api/albums/delete', { albumId });
    this.applyResult(data);
  }
}
window.LibraryStore = LibraryStore;
