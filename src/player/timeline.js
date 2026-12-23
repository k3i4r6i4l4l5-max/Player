import { usePlayer } from './store';

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function bindTimeline(audioEngine) {
  const byId = id => document.getElementById(id);
  const timeline = byId('timeline-track');
  let timelineDuration = 0;

  function setSlider(slider, fraction) {
    slider.value = Math.max(0, Math.min(1, fraction));
    slider.style.setProperty('--level', `${Number(slider.value) * 100}%`);
  }

  const arc = byId('remaining-arc');
  const marker = byId('ring-marker');
  const ring = byId('ring-hit');
  let drag = null;
  let ringFrame = null;
  let synthTick = 0;

  function drawRing(fraction) {
    arc.setAttribute('stroke-dashoffset', -fraction);
    marker.setAttribute('transform', 'rotate(' + fraction * 360 + ' 200 200)');
  }

  // Keep the SVG on the playback clock between sparse media timeupdate events.
  function animateRing() {
    const track = audioEngine.getCurrentTrack();
    if (!drag && timelineDuration && track) {
      if (track.type === 'file' && audioEngine.loadedTrackId === track.id) {
        drawRing(Math.min(1, media.currentTime / timelineDuration));
      } else if (track.type === 'procedural') {
        const step = 15 / (track.bpm || 110);
        const elapsed = Math.min(step, (performance.now() - synthTick) / 1000);
        drawRing(Math.min(1, (audioEngine.proceduralCurrentTime + elapsed) / timelineDuration));
      }
    }
    ringFrame = requestAnimationFrame(animateRing);
  }

  function updateTimeline(position, duration) {
    timelineDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
    timeline.disabled = !timelineDuration;
    setSlider(timeline, timelineDuration ? position / timelineDuration : 0);
    if (ringFrame === null || drag) drawRing(Number(timeline.value));
    const currentTime = formatTime(position);
    usePlayer.setState({currentTime,totalTime:formatTime(timelineDuration)})
    timeline.setAttribute('aria-valuetext', currentTime);
  }

  function loadTrack(track) {
    drag = null;
    if (track?.type === 'file' && audioEngine.loadedTrackId !== track.id) {
      media.preload = 'metadata';
      media.src = track.url;
      audioEngine.loadedTrackId = track.id;
    }
    updateTimeline(0, track?.type === 'procedural' ? track.duration : 0);
    if (track?.type === 'file' && media.readyState >= 1) updateFileTimeline();
    if (!timelineDuration && track?.type === 'file' && Number.isFinite(track.duration) && track.duration > 0) {
      usePlayer.setState({totalTime:formatTime(track.duration)})
    }
  }

  function setPlaying(playing) {
    cancelAnimationFrame(ringFrame);
    ringFrame = null;
    if (playing) {
      synthTick = performance.now();
      ringFrame = requestAnimationFrame(animateRing);
    } else {
      updateFileTimeline();
    }
  }

  const media = audioEngine.audioElement;
  function updateFileTimeline() {
    const track = audioEngine.getCurrentTrack();
    if (!drag && track?.type === 'file' && audioEngine.loadedTrackId === track.id && Number.isFinite(media.duration)) {
      updateTimeline(media.currentTime, media.duration);
    }
  }

  // Twelve o'clock is the shared boundary between the beginning and the end.
  function seekOnRing(event) {
    const rect = ring.ownerSVGElement.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    if (Math.hypot(x, y) < rect.width * .15) return;
    let fraction = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
    if (drag.last != null && Math.abs(fraction - drag.last) > .5) {
      fraction = drag.last > .5 ? 1 : 0;
    }
    drag.last = fraction;
    timeline.value = fraction;
    timeline.dispatchEvent(new Event('input'));
  }
  ring.addEventListener('pointerdown', event => {
    if (timeline.disabled || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    ring.setPointerCapture(event.pointerId);
    timeline.focus({preventScroll: true});
    drag = {id: event.pointerId, last: null};
    seekOnRing(event);
  });
  ring.addEventListener('pointermove', event => {
    if (drag?.id === event.pointerId) seekOnRing(event);
  });
  ring.addEventListener('lostpointercapture', () => { drag = null; });
  timeline.addEventListener('keydown', event => {
    const delta = {ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5}[event.key];
    if (!delta || !timelineDuration) return;
    event.preventDefault();
    timeline.value = Number(timeline.value) + delta / timelineDuration;
    timeline.dispatchEvent(new Event('input'));
  });
  timeline.addEventListener('input', () => {
    const fraction = Number(timeline.value);
    synthTick = performance.now();
    audioEngine.seek(fraction);
    updateTimeline(fraction * timelineDuration, timelineDuration);
  });

  audioEngine.onTimeUpdate = (position, duration) => {
    if (audioEngine.getCurrentTrack()?.type === 'procedural') {
      synthTick = performance.now();
      if (!drag) updateTimeline(position, duration);
    } else updateFileTimeline();
  };
  media.addEventListener('loadedmetadata', updateFileTimeline);
  media.addEventListener('durationchange', updateFileTimeline);

  return { loadTrack, setPlaying };
}
