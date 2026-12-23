import { audio, usePlayer } from "../player/store";

export function AudioOptions() {
  const { bass, spatial } = usePlayer();
  return (
    <details className="options audio-options">
      <summary
        className="icon-btn"
        aria-label="Настройки плеера"
        title="Настройки плеера"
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
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="8" cy="6" r="2" fill="white" />
          <circle cx="15.5" cy="12" r="2" fill="white" />
          <circle cx="10.5" cy="18" r="2" fill="white" />
        </svg>
      </summary>
      <div className="options-panel">
        <button
          type="button"
          id="btn-bass-boost"
          aria-pressed={bass}
          onClick={() => usePlayer.setState({ bass: audio.toggleBassBoost() })}
        >
          Усиление баса
        </button>
        <button
          type="button"
          id="btn-spatial-audio"
          aria-pressed={spatial}
          onClick={() =>
            usePlayer.setState({ spatial: audio.toggleSpatialAudio() })
          }
        >
          Объёмный звук
        </button>
        <button type="button" id="btn-info">
          Горячие клавиши
        </button>
      </div>
    </details>
  );
}
