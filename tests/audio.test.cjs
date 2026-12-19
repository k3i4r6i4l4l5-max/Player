const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  let timers = [];
  class Audio {
    constructor() { this.currentTime = 0; this.duration = 180; this.writes = 0; this.volume = 1; }
    addEventListener() {}
    pause() {}
    async play() {}
    set src(value) { this.url = value; this.writes++; this.currentTime = 0; }
    get src() { return this.url; }
  }
  const context = vm.createContext({ window: {}, Audio, console: {warn() {}}, Uint8Array,
    setInterval(fn) { timers.push(fn); return timers.length; }, clearInterval() {}, location: { protocol: 'http:' } });
  for (const file of ['audio.js', 'library.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file), 'utf8'), context);
  const engine = new context.window.AudioEngine();
  engine.ctx = { state: 'running' };
  engine.initContext = () => {};
  return { engine, context, timers };
}

test('procedural pause and resume preserves musical position', async () => {
  const {engine} = setup();
  engine.playlist = [{id: 'custom-synth', type: 'procedural', duration: 180, bpm: 112}];
  await engine.play(); engine.proceduralCurrentTime = 42; engine.synthStep = 100;
  engine.pause(); await engine.play();
  assert.equal(engine.proceduralCurrentTime, 42); assert.equal(engine.synthStep, 100);
});

test('file resume does not reload source', async () => {
  const {engine} = setup();
  engine.playlist = [{id: 'file', type: 'file', url: '/media/file'}];
  await engine.play(); engine.audioElement.currentTime = 42;
  engine.pause(); await engine.play();
  assert.equal(engine.audioElement.writes, 1); assert.equal(engine.audioElement.currentTime, 42);
});

test('switching album starts one scheduler', async () => {
  const {engine,timers} = setup();
  engine.albums = ['a', 'b'].map(id => ({id, tracks: [{id, type: 'procedural', duration: 180, bpm: 112}]}));
  engine.playlist = [...engine.albums[0].tracks];
  await engine.play();
  const before = timers.length; engine.playAlbum(engine.albums[1].id);
  assert.equal(timers.length - before, 1);
  assert.equal(engine.currentAlbumId, engine.albums[1].id);
});

test('rejected playback resets state and reports error', async () => {
  const {engine} = setup();
  engine.playlist = [{id:'bad',type:'file',url:'/media/bad'}];
  engine.audioElement.play = async () => { throw Error('decode error'); };
  let message; engine.onError = text => message = text;
  await engine.play(); assert.equal(engine.isPlaying, false); assert.ok(message);
});

test('moving a track retains the independent queue and stable playing source', () => {
  const {engine,context} = setup();
  const track = {id:'file',type:'file',url:'/media/file'};
  engine.albums = [{id:'a',tracks:[track]}, {id:'b',tracks:[]}];
  engine.currentAlbumId = 'a'; engine.playlist = [track]; engine.currentIndex = 0; engine.isPlaying = true;
  const store = new context.window.LibraryStore(engine);
  store.apply([{id:'a',tracks:[]}, {id:'b',tracks:[{...track}]}]);
  assert.equal(engine.getCurrentTrack().id, 'file'); assert.equal(engine.getCurrentTrack().url, '/media/file');
  assert.equal(engine.isPlaying, true); assert.equal(engine.getAlbum('b').tracks.length, 1);
});

test('stale file-play completion cannot change paused state', async () => {
  const {engine} = setup();
  engine.playlist = [{id:'file',type:'file',url:'/media/file'}];
  let finish; engine.audioElement.play = () => new Promise(resolve => finish = resolve);
  const states = []; engine.onPlayStateChange = state => states.push(state);
  const pending = engine.play(); engine.pause(); finish(); await pending;
  assert.equal(engine.isPlaying, false); assert.deepEqual(states, [false]);
});

test('rapid drum scroll starts only the final selected track; cancellation stops autoplay', () => {
  const source = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  const start = source.indexOf('  let scrollPlayTimer;');
  const end = source.indexOf('  function emptyState', start);
  assert.ok(start >= 0 && end > start);
  const pending = new Map(); let next = 0; const played = [];
  const context = vm.createContext({
    drumItems: [{id:'a'}, {id:'b'}, {id:'c'}], activeDrumIndex: 0, currentSidebarTab: 'tracks',
    appSidebar: {inert: false}, drumViewport: {contains: () => false}, document: {},
    updateDrumLayout() {}, playDrumTick() {},
    selectDrumTrack(index, fromScroll) { played.push([index, fromScroll]); },
    setTimeout(fn) { const id = ++next; pending.set(id, fn); return id; },
    clearTimeout(id) { pending.delete(id); }
  });
  vm.runInContext(source.slice(start, end), context);
  context.spinDrum(1); context.spinDrum(1);
  assert.deepEqual(played, []); assert.equal(pending.size, 1);
  [...pending.values()][0](); assert.deepEqual(played, [[2, true]]);
  pending.clear(); context.spinDrum(1); context.cancelScrollPlay(); assert.equal(pending.size, 0);
  context.appSidebar.inert = true;
  context.spinDrum(1); assert.equal(pending.size, 0);
});

test('deleting the playing album stops playback and allows an empty library', () => {
  const {engine,context} = setup();
  engine.playlist = [{id:'file',type:'file',url:'/media/file'}];
  engine.isPlaying = true;
  const store = new context.window.LibraryStore(engine);
  store.apply([]);
  assert.equal(engine.isPlaying, false);
  assert.equal(engine.getCurrentTrack(), undefined);
  assert.doesNotThrow(() => engine.prevTrack());
  assert.doesNotThrow(() => engine.nextTrack());
});

test('file launch enables persistent browser albums, upload, move and delete without a server', async () => {
  const {engine, context} = setup();
  const stores = {state: new Map(), files: new Map()};
  const database = {
    createObjectStore() {},
    transaction(names) {
      const transaction = {
        abort() { this.aborted = true; this.onabort?.(); },
        objectStore(name) {
          return {
            get(key) {
              const request = {};
              queueMicrotask(() => { request.result = stores[name].get(key); request.onsuccess?.(); });
              return request;
            },
            put(value, key) { stores[name].set(key, value); },
            delete(key) { stores[name].delete(key); }
          };
        }
      };
      setImmediate(() => { if (!transaction.aborted) transaction.oncomplete?.(); });
      return transaction;
    }
  };
  context.location.protocol = 'file:';
  context.indexedDB = {open() {
    const request = {};
    queueMicrotask(() => { request.result = database; request.onupgradeneeded?.(); request.onsuccess?.(); });
    return request;
  }};
  context.crypto = require('node:crypto').webcrypto;
  context.atob = atob;
  context.Blob = Blob;
  context.URL = {
    createObjectURL(blob) {
      assert.ok(blob instanceof Blob);
      return blob.type === 'image/jpeg' ? 'blob:test-cover' : 'blob:test-audio';
    },
    revokeObjectURL() {}
  };
  const store = new context.window.LibraryStore(engine);
  await store.init();
  assert.equal(store.mode, 'browser');
  assert.equal(engine.albums.length, 0);
  const source = await store.createAlbum({title:'Source',artist:'Artist'});
  const cover = 'data:image/jpeg;base64,/9j/4P/Z';
  const created = await store.createAlbum({title:'New album', cover});
  assert.equal(created.artist, '');
  assert.equal(created.coverUrl, 'blob:test-cover');
  const file = new Blob(['RIFFdata'], {type:'audio/wav'});
  Object.defineProperty(file, 'name', {value:'Artist - Song.wav'});
  await store.upload(created.id, file);
  const track = engine.getAlbum(created.id).tracks[0];
  assert.equal(track.title, 'Song');
  assert.equal(track.url, 'blob:test-audio');
  assert.equal(stores.files.get(track.id), file);
  assert.equal(await store.addTag('  Мой   тег  '), 'Мой тег');
  assert.equal(await store.addTag('мой тег'), 'Мой тег');
  await store.setTrackTags(track.id, ['Мой тег']);
  await store.move([track.id], source.id);
  assert.equal(engine.getAlbum(created.id).tracks.length, 0);
  assert.ok(engine.getAlbum(source.id).tracks.some(t => t.id === track.id));
  const restored = new context.window.LibraryStore(engine);
  await restored.init();
  assert.ok(engine.getAlbum(source.id).tracks.some(t => t.id === track.id && t.url === 'blob:test-audio'));
  assert.equal(restored.tags.join(','), 'Мой тег');
  assert.equal(engine.getAlbum(source.id).tracks[0].tags.join(','), 'Мой тег');
  assert.equal(engine.getAlbum(created.id).coverUrl, 'blob:test-cover');
  await restored.editAlbum(created.id, {title:'Renamed',cover:null});
  assert.equal(engine.getAlbum(created.id).title, 'Renamed');
  assert.equal(engine.getAlbum(created.id).coverUrl, undefined);
  assert.equal(stores.files.has(created.coverFile), false);
  await restored.deleteAlbum(source.id);
  assert.equal(engine.getAlbum(source.id), null);
  assert.ok(stores.state.get('library').trash.some(a => a.id === source.id));
  assert.equal(stores.files.get(track.id), file);
});

test('new players start without built-in albums or a playback queue', () => {
  const {engine} = setup();
  assert.equal(engine.albums.length, 0);
  assert.equal(engine.playlist.length, 0);
  assert.equal(engine.getCurrentTrack(), undefined);
});

test('browser migration removes moved demo tracks and preserves user music', () => {
  const {engine, context} = setup();
  const store = new context.window.LibraryStore(engine);
  const file = {id:'file',type:'file',url:'blob:user'};
  const albums = store.removeBuiltInTracks([
    {title:'CYBER VOID // VOL. 1',artist:'Void Synthesizer',tracks:[{id:'synth_1',type:'procedural'}]},
    {title:'NEURAL HORIZON',artist:'Quantum Drone',tracks:[file, {id:'synth_2',type:'procedural'}]},
    {title:'User album',artist:'User',tracks:[{id:'synth_3',type:'procedural'}]},
    {title:'Empty album',artist:'User',tracks:[]}
  ]);
  assert.equal(albums.length, 3);
  assert.deepEqual(Array.from(albums[0].tracks), [file]);
  assert.equal(albums[1].tracks.length, 0);
  assert.equal(albums[2].title, 'Empty album');
});

test('volume, mute and the last audible level survive restart', () => {
  const {context} = setup();
  const values = new Map();
  context.localStorage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
  const restart = () => new context.window.AudioEngine();
  const first = restart();
  assert.equal(first.audioElement.volume, .2);
  first.setVolume(.07);
  assert.equal(restart().audioElement.volume, .07);
  first.toggleMute();
  const muted = restart();
  assert.equal(muted.audioElement.volume, 0);
  muted.toggleMute();
  assert.equal(muted.audioElement.volume, .07);
  muted.setVolume(0);
  const silent = restart();
  assert.equal(silent.audioElement.volume, 0);
  assert.equal(silent.lastAudibleVolume, .07);
  context.localStorage.getItem = () => '{';
  assert.equal(restart().audioElement.volume, .2);
});
