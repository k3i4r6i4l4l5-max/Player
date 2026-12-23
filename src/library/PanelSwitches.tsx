export function PanelSwitches() {
  return (
    <div className="panel-switches">
      <button
        type="button"
        className="icon-btn"
        id="settings-toggle"
        aria-controls="album-settings"
        aria-label="Параметры альбома"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M10 4v16" />
          <rect
            x="5"
            y="6"
            width="3"
            height="12"
            rx="1"
            stroke="none"
            fill="currentColor"
          />
        </svg>
        <span>Параметры</span>
      </button>
      <button
        type="button"
        className="icon-btn"
        id="tracks-toggle"
        aria-controls="track-pane"
        aria-label="Треки альбома"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M14 4v16" />
          <rect
            x="16"
            y="6"
            width="3"
            height="12"
            rx="1"
            stroke="none"
            fill="currentColor"
          />
        </svg>
        <span>Треки</span>
      </button>
    </div>
  );
}
