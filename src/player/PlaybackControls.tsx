import { audio, usePlayer } from "./store";

export function PlaybackControls() {
  const { playing, trackId, shuffle, repeat } = usePlayer();
  const label = playing ? "Пауза" : "Воспроизвести";
  const repeatLabel = {
    all: "Повтор всех треков",
    one: "Повтор одного трека",
    off: "Повтор выключен",
  }[repeat];

  return (
    <div className="playback-controls">
      <button
        className="icon-btn"
        id="btn-shuffle"
        aria-pressed={shuffle}
        onClick={() => usePlayer.setState({ shuffle: audio.toggleShuffle() })}
        aria-label="Случайный порядок"
        title="Случайный порядок"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q2-3 4-3h2m-3-3 3 3-3 3" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-btn"
        id="btn-prev"
        onClick={() => audio.prevTrack()}
        aria-label="Предыдущий трек"
        title="Предыдущий трек"
        disabled={!trackId}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 6v12m12-12-9 6 9 6Z" fill="currentColor" />
        </svg>
      </button>
      <button
        type="button"
        className="play-btn-large"
        id="btn-play"
        onClick={() => audio.togglePlay()}
        aria-label={label}
        title={label + " (Пробел)"}
        disabled={!trackId}
      >
        <svg
          id="play-icon"
          display={playing ? "none" : undefined}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M8 5.5v13l11-6.5z" />
        </svg>
        <svg
          id="pause-icon"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          display={playing ? undefined : "none"}
        >
          <path d="M6.5 5.5H10v13H6.5zm7.5 0h3.5v13H14z" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-btn"
        id="btn-next"
        onClick={() => audio.nextTrack()}
        aria-label="Следующий трек"
        title="Следующий трек"
        disabled={!trackId}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 6v12M6 6l9 6-9 6Z" fill="currentColor" />
        </svg>
      </button>
      <button
        className="icon-btn"
        id="btn-repeat"
        aria-label={repeatLabel}
        title={repeatLabel}
        data-mode={repeat}
        onClick={() => usePlayer.setState({ repeat: audio.toggleRepeat() })}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M17 2l3 3-3 3M20 5H8a5 5 0 0 0-5 5v2m4 10-3-3 3-3m-3 3h12a5 5 0 0 0 5-5v-2" />
        </svg>
      </button>
    </div>
  );
}
