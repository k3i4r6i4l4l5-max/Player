/**
 * Lado — Web Audio
 * Web Audio API + Процедурный синтезатор
 */

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.audioElement = new Audio();
    this.audioElement.crossOrigin = "anonymous";
    this.audioSourceNode = null;

    // Эффекты
    this.bassFilter = null;
    this.spatialPanner = null;
    this.bassBoostActive = false;
    this.spatialAudioActive = false;

    // Буферы частотного анализатора
    this.fftSize = 512;
    this.frequencyData = null;
    this.timeDomainData = null;

    // Детектор бита
    this.beatCutOff = 0;
    this.beatDecayRate = 0.96;
    this.beatHoldTime = 12;
    this.beatFrameCounter = 0;

    // Медиатека заполняется только пользовательскими треками.
    this.albums = [];
    this.loose = {id: 'loose', title: 'Без альбома', tracks: []};
    this.currentAlbumId = null;
    this.playlist = [];

    this.currentIndex = 0;
    this.isPlaying = false;
    this.isMuted = false;
    this.volume = 0.2;
    this.lastAudibleVolume = this.volume;
    try {
      const saved = JSON.parse(localStorage.getItem('3d-player.audio'));
      const valid = value => Number.isFinite(value) && value >= 0 && value <= 1;
      if (valid(saved?.volume)) {
        this.volume = saved.volume;
        this.isMuted = saved.muted === true;
        if (valid(saved.lastAudible) && saved.lastAudible > 0) this.lastAudibleVolume = saved.lastAudible;
        if (saved.volume > 0) this.lastAudibleVolume = saved.volume;
      }
    } catch { /* Storage may be disabled or contain invalid JSON. */ }
    this.audioElement.volume = this.isMuted ? 0 : this.volume;
    this.isShuffle = false;
    this.repeatMode = 'all';

    // Процедурный генератор
    this.synthInterval = null;
    this.synthStep = 0;
    this.synthMasterGain = null;

    // Callbacks
    this.onTrackChange = null;
    this.onPlayStateChange = null;
    this.onTimeUpdate = null;
    this.onBeat = null;
    this.onAlbumsUpdated = null;

    this.initAudioElementEvents();
  }

  /** Инициализация Web Audio API */
  initContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = this.fftSize;
    this.analyser.smoothingTimeConstant = 0.82;

    this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeDomainData = new Uint8Array(this.analyser.frequencyBinCount);

    this.bassFilter = this.ctx.createBiquadFilter();
    this.bassFilter.type = 'lowshelf';
    this.bassFilter.frequency.value = 180;
    this.bassFilter.gain.value = 0;

    if (this.ctx.createStereoPanner) {
      this.spatialPanner = this.ctx.createStereoPanner();
      this.spatialPanner.pan.value = 0;
    }

    this.synthMasterGain = this.ctx.createGain();
    this.synthMasterGain.gain.value = this.isMuted ? 0 : this.volume;
    this.audioElement.volume = this.isMuted ? 0 : this.volume;

    this.audioSourceNode = this.ctx.createMediaElementSource(this.audioElement);

    let node = this.audioSourceNode;
    node.connect(this.bassFilter);

    if (this.spatialPanner) {
      this.bassFilter.connect(this.spatialPanner);
      this.spatialPanner.connect(this.analyser);
    } else {
      this.bassFilter.connect(this.analyser);
    }

    this.synthMasterGain.connect(this.bassFilter);
    this.analyser.connect(this.ctx.destination);
  }

  initAudioElementEvents() {
    this.audioElement.addEventListener('timeupdate', () => {
      if (this.getCurrentTrack() && this.getCurrentTrack().type === 'file' && this.onTimeUpdate) {
        this.onTimeUpdate(this.audioElement.currentTime, this.audioElement.duration || 1);
      }
    });

    this.audioElement.addEventListener('ended', () => {
      this.handleTrackEnded();
    });

    this.audioElement.addEventListener('error', (e) => {
      console.warn("Ошибка загрузки аудиофайла/потока:", e);
    });
  }

  getCurrentTrack() {
    return this.playlist[this.currentIndex] || this.playlist[0];
  }

  getAlbum(id) {
    if (id === this.loose.id) return this.loose;
    return this.albums.find(a => a.id === id) || null;
  }

  getAllTracks() {
    const list = [];
    [this.loose, ...this.albums].forEach(album => {
      album.tracks.forEach(track => {
        list.push({ ...track, albumTitle: album.title, albumId: album.id });
      });
    });
    return list;
  }

  /* --------------------------------------------------------------------------
     Управление Альбомами
     -------------------------------------------------------------------------- */
  createAlbum({ title, artist, genre, theme = 'onyx', coverUrl = null }) {
    const id = 'album_' + Date.now();
    const newAlbum = {
      id: id,
      title: title || 'Безымянный альбом',
      artist: artist || 'Неизвестный исполнитель',
      year: new Date().getFullYear().toString(),
      genre: genre || 'Electronic',
      theme: theme,
      coverUrl: coverUrl,
      tracks: []
    };
    this.albums.push(newAlbum);

    if (this.onAlbumsUpdated) this.onAlbumsUpdated(this.albums);
    return newAlbum;
  }

  addTrackToAlbum(albumId, trackData) {
    const album = this.getAlbum(albumId);
    if (!album) return null;

    const newTrack = {
      id: 'track_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      title: trackData.title || 'Новый трек',
      artist: trackData.artist || album.artist,
      type: 'file',
      genre: album.genre,
      format: trackData.format || 'AUDIO STEREO',
      url: trackData.url,
      duration: trackData.duration || 180,
      isApi: !!trackData.isApi
    };

    album.tracks.push(newTrack);

    // Если этот альбом сейчас активен в очереди, добавляем и в текущий плейлист
    if (this.currentAlbumId === albumId) {
      this.playlist.push(newTrack);
    }

    if (this.onAlbumsUpdated) this.onAlbumsUpdated(this.albums);
    return newTrack;
  }

  playAlbum(albumId, startIndex = 0) {
    const album = this.getAlbum(albumId);
    if (!album || album.tracks.length === 0) return;

    this.pause();
    this.currentAlbumId = albumId;
    this.playlist = [...album.tracks];
    this.loadTrack(Math.max(0, Math.min(startIndex, this.playlist.length - 1)));
    this.play();
  }

  async play() {
    const request = this.playRequest = (this.playRequest || 0) + 1;
    this.initContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (request !== this.playRequest) return;

    const track = this.getCurrentTrack();
    if (!track) return;

    this.isPlaying = true;

    if (track.type === 'procedural') {
      this.audioElement.pause();
      this.startProceduralPlayback(track);
    } else {
      this.stopProceduralPlayback();
      try {
        if (this.loadedTrackId !== track.id) {
          this.audioElement.src = track.url;
          this.loadedTrackId = track.id;
        }
        await this.audioElement.play();
      } catch (err) {
        if (request !== this.playRequest) return;
        console.warn("Audio play prevented:", err);
        this.isPlaying = false;
        if (this.onPlayStateChange) this.onPlayStateChange(false);
        if (this.onError) this.onError('Не удалось воспроизвести трек. Проверьте аудиофайл или ссылку.');
        return;
      }
    }

    if (request !== this.playRequest) return;
    if (this.onPlayStateChange) this.onPlayStateChange(true);
  }

  pause() {
    this.playRequest = (this.playRequest || 0) + 1;
    this.isPlaying = false;
    const track = this.getCurrentTrack();

    if (track && track.type === 'procedural') {
      this.pauseProceduralPlayback();
    } else {
      this.audioElement.pause();
    }

    if (this.onPlayStateChange) this.onPlayStateChange(false);
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  loadTrack(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.playlist.length) return;
    const wasPlaying = this.isPlaying;
    this.pause();

    this.currentIndex = index;
    const track = this.playlist[index];

    if (track.type === 'file') {
      this.audioElement.src = track.url;
      this.loadedTrackId = track.id;
      this.audioElement.currentTime = 0;
    } else {
      this.synthStep = 0;
      this.proceduralCurrentTime = 0;
    }

    if (this.onTrackChange) this.onTrackChange(track, this.currentIndex);

    if (wasPlaying) {
      this.play();
    }
  }

  nextTrack() {
    if (!this.playlist.length) return;
    if (this.isShuffle) {
      let nextIdx = Math.floor(Math.random() * this.playlist.length);
      if (nextIdx === this.currentIndex && this.playlist.length > 1) {
        nextIdx = (nextIdx + 1) % this.playlist.length;
      }
      this.loadTrack(nextIdx);
    } else {
      let nextIdx = (this.currentIndex + 1) % this.playlist.length;
      this.loadTrack(nextIdx);
    }
  }

  prevTrack() {
    if (!this.getCurrentTrack()) return;
    if (this.getCurrentTrack().type === 'file' && this.audioElement.currentTime > 3) {
      this.seek(0);
      return;
    }
    let prevIdx = (this.currentIndex - 1 + this.playlist.length) % this.playlist.length;
    this.loadTrack(prevIdx);
  }

  seek(percentage) {
    const track = this.getCurrentTrack();
    if (!track) return;
    if (track.type === 'file' && this.audioElement.duration) {
      this.audioElement.currentTime = percentage * this.audioElement.duration;
    } else if (track.type === 'procedural') {
      this.proceduralCurrentTime = percentage * track.duration;
      this.synthStep = Math.floor((this.proceduralCurrentTime / track.duration) * 128);
    }
  }

  setVolume(val) {
    if (!Number.isFinite(val)) return;
    this.volume = Math.max(0, Math.min(1, val));
    if (this.volume > 0) this.lastAudibleVolume = this.volume;
    try {
      localStorage.setItem('3d-player.audio', JSON.stringify({
        volume: this.volume, muted: this.isMuted, lastAudible: this.lastAudibleVolume
      }));
    } catch { /* Keep playback working without persistent storage. */ }
    if (this.audioElement) {
      this.audioElement.volume = this.isMuted ? 0 : this.volume;
    }
    if (this.synthMasterGain && this.ctx) {
      this.synthMasterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    this.setVolume(this.volume);
    return this.isMuted;
  }

  toggleBassBoost() {
    this.initContext();
    this.bassBoostActive = !this.bassBoostActive;
    if (this.bassFilter) {
      this.bassFilter.gain.setTargetAtTime(this.bassBoostActive ? 9.5 : 0, this.ctx.currentTime, 0.1);
    }
    return this.bassBoostActive;
  }

  toggleSpatialAudio() {
    this.initContext();
    this.spatialAudioActive = !this.spatialAudioActive;
    return this.spatialAudioActive;
  }

  updateSpatialPan(cameraX) {
    if (this.spatialPanner && this.spatialAudioActive && this.ctx) {
      const pan = Math.max(-1, Math.min(1, cameraX * 0.15));
      this.spatialPanner.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.1);
    }
  }

  toggleRepeat() {
    const modes = ['off', 'all', 'one'];
    const idx = (modes.indexOf(this.repeatMode) + 1) % modes.length;
    this.repeatMode = modes[idx];
    return this.repeatMode;
  }

  toggleShuffle() {
    this.isShuffle = !this.isShuffle;
    return this.isShuffle;
  }

  handleTrackEnded() {
    if (this.repeatMode === 'one') {
      this.seek(0);
      this.play();
    } else if (this.repeatMode === 'all' || this.isShuffle) {
      this.nextTrack();
    } else {
      if (this.currentIndex < this.playlist.length - 1) {
        this.nextTrack();
      } else {
        this.pause();
      }
    }
  }

  /* --------------------------------------------------------------------------
     Процедурный музыкальный синтезатор
     -------------------------------------------------------------------------- */
  startProceduralPlayback(track) {
    this.pauseProceduralPlayback();
    if (!this.proceduralCurrentTime) this.proceduralCurrentTime = 0;

    const bpm = track.bpm || 110;
    const stepIntervalMs = (60 / bpm / 4) * 1000;

    this.synthInterval = setInterval(() => {
      if (!this.isPlaying) return;

      this.triggerProceduralStep(track, this.synthStep % 64);
      this.synthStep++;
      this.proceduralCurrentTime += stepIntervalMs / 1000;

      if (this.onTimeUpdate) {
        this.onTimeUpdate(this.proceduralCurrentTime % track.duration, track.duration);
      }

      if (this.proceduralCurrentTime >= track.duration) {
        this.proceduralCurrentTime = 0;
        this.handleTrackEnded();
      }
    }, stepIntervalMs);
  }

  pauseProceduralPlayback() {
    if (this.synthInterval) {
      clearInterval(this.synthInterval);
      this.synthInterval = null;
    }
  }

  stopProceduralPlayback() {
    this.pauseProceduralPlayback();
    this.synthStep = 0;
    this.proceduralCurrentTime = 0;
  }

  triggerProceduralStep(track, step) {
    if (!this.ctx || this.ctx.state !== 'running') return;

    const time = this.ctx.currentTime;
    const rootFreqs = {
      synth_1: 65.41,
      synth_2: 55.00,
      synth_3: 49.00,
      synth_4: 73.42,
      synth_5: 43.65,
      synth_6: 41.20,
      synth_7: 61.74
    };
    const rootFreq = rootFreqs[track.id] || 65.41;

    if (step % 4 === 0) {
      this.synthKick(time);
    }
    if (step % 2 === 0) {
      this.synthHat(time, step % 4 === 2 ? 0.35 : 0.15);
    }
    if (step % 16 === 4 || step % 16 === 12) {
      this.synthSnare(time);
    }

    const bassScale = [0, 3, 5, 7, 10, 12];
    const bassNoteOffset = bassScale[(Math.floor(step / 2)) % bassScale.length];
    const bassFreq = rootFreq * Math.pow(2, bassNoteOffset / 12);
    if (step % 2 === 0 || step % 8 === 7) {
      this.synthBass(time, bassFreq, 0.2);
    }

    if (step % 4 === 0 || step % 16 === 6 || step % 16 === 14) {
      const melodyScale = [12, 15, 19, 22, 24, 27, 31];
      const noteIdx = (step * 3) % melodyScale.length;
      const melodyFreq = rootFreq * Math.pow(2, melodyScale[noteIdx] / 12);
      this.synthLead(time, melodyFreq, 0.4);
    }
  }

  synthKick(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(32, time + 0.18);
    gain.gain.setValueAtTime(0.9, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
    osc.connect(gain);
    gain.connect(this.synthMasterGain);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  synthSnare(time) {
    const bufferSize = this.ctx.sampleRate * 0.15;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1000;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.4, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    whiteNoise.connect(filter);
    filter.connect(gain);
    gain.connect(this.synthMasterGain);
    whiteNoise.start(time);
  }

  synthHat(time, vol = 0.2) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    osc.type = 'square';
    osc.frequency.setValueAtTime(8000 + Math.random() * 2000, time);
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6000, time);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.synthMasterGain);
    osc.start(time);
    osc.stop(time + 0.06);
  }

  synthBass(time, freq, dur = 0.25) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(350, time);
    filter.frequency.exponentialRampToValueAtTime(90, time + dur);
    gain.gain.setValueAtTime(0.45, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.synthMasterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  synthLead(time, freq, dur = 0.35) {
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.005, time);
    gain.gain.setValueAtTime(0.18, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.synthMasterGain);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
  }

  getAudioData() {
    if (!this.analyser) {
      return {
        frequencies: new Uint8Array(64),
        waveform: new Uint8Array(64),
        bass: 0,
        mid: 0,
        treble: 0,
        energy: 0,
        isBeat: false
      };
    }

    this.analyser.getByteFrequencyData(this.frequencyData);
    this.analyser.getByteTimeDomainData(this.timeDomainData);

    const length = this.frequencyData.length;
    let bassSum = 0;
    const bassCount = Math.floor(length * 0.08);
    for (let i = 0; i < bassCount; i++) bassSum += this.frequencyData[i];
    const bass = (bassSum / bassCount) / 255;

    let midSum = 0;
    const midCount = Math.floor(length * 0.35);
    for (let i = bassCount; i < midCount; i++) midSum += this.frequencyData[i];
    const mid = (midSum / (midCount - bassCount)) / 255;

    let trebleSum = 0;
    const trebleCount = Math.floor(length * 0.85);
    for (let i = midCount; i < trebleCount; i++) trebleSum += this.frequencyData[i];
    const treble = (trebleSum / (trebleCount - midCount)) / 255;

    const energy = (bass * 0.5 + mid * 0.35 + treble * 0.15);

    let isBeat = false;
    if (this.beatFrameCounter > 0) {
      this.beatFrameCounter--;
    } else {
      if (bass > this.beatCutOff && bass > 0.35) {
        isBeat = true;
        this.beatCutOff = bass * 1.15;
        this.beatFrameCounter = this.beatHoldTime;
        if (this.onBeat) this.onBeat(bass);
      } else {
        this.beatCutOff *= this.beatDecayRate;
        this.beatCutOff = Math.max(this.beatCutOff, 0.25);
      }
    }

    return {
      frequencies: this.frequencyData,
      waveform: this.timeDomainData,
      bass: bass,
      mid: mid,
      treble: treble,
      energy: energy,
      isBeat: isBeat
    };
  }
}

window.AudioEngine = AudioEngine;
