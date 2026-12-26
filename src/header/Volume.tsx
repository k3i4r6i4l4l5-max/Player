import { changeVolume, toggleMute, usePlayer } from "../player/store";

export function Volume() {
  const volume = usePlayer((s) => s.volume);
  const label = volume ? "Выключить звук" : "Включить звук";

  return (
    <div className="volume-dock">
      <button
        type="button"
        className="icon-btn"
        id="btn-volume"
        aria-label={label}
        title={label + " (M)"}
        onClick={toggleMute}
      >
        <svg
          id="volume-icon-high"
          display={volume ? undefined : "none"}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 5 6 9H3v6h3l4 4z" />
          <path d="M14 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12" />
        </svg>
        <svg
          id="volume-icon-mute"
          display={volume ? "none" : undefined}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 5 6 9H3v6h3l4 4z" />
          <path d="m15 9 6 6m0-6-6 6" />
        </svg>
      </button>
      <div className="volume-range" style={{ "--level": volume * 100 + "%" } as React.CSSProperties}>
        <input
          type="range"
          className="slider"
          id="volume-track"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(e) => changeVolume(e.target.valueAsNumber)}
          aria-label="Громкость"
        />
        <span className="volume-readout" aria-hidden="true">{Math.round(volume * 100)}%</span>
      </div>
    </div>
  );
}
