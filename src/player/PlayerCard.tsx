import { usePlayer } from "./store";
import { PlaybackControls } from "./PlaybackControls";

export function PlayerCard() {
  const { title, artist, playing, currentTime, totalTime, trackId } =
    usePlayer();
  return (
    <section
      className={playing ? "player-card playing" : "player-card"}
      aria-label="Плеер"
    >
      <div className="album-art-container">
        <div className="track-info-header" aria-live="polite">
          <div
            className="track-title"
            id="track-title"
            title={trackId ? title : ""}
            data-track-id={trackId}
          >
            {title}
          </div>
          <nav className="album-switch" aria-label="Выбор альбома">
            <button
              id="album-menu"
              title="Управление альбомами"
              aria-controls="app-sidebar"
            >
              <svg
                viewBox="0 0 24 24"
                width="17"
                height="17"
                stroke="currentColor"
                strokeWidth="1.7"
                fill="none"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <rect x="3" y="8" width="18" height="13" rx="3" />
                <path d="M5 5h14M8 2h8" />
              </svg>
              <span id="album-frame-title">Альбомы</span>
            </button>
          </nav>
          <div className="track-artist" id="track-artist" hidden={!artist}>
            {artist}
          </div>
        </div>
      </div>

      <div className="progress-container">
        <span id="current-time">{currentTime}</span>
        <span aria-hidden="true">/</span>
        <span id="total-time">{totalTime}</span>
      </div>

      <button id="show-tracks" className="btn-secondary">
        Список треков
      </button>
      <PlaybackControls />
    </section>
  );
}
