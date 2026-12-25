import { Volume } from "./Volume";
import { AudioOptions } from "./AudioOptions";

export function Header() {
  return (
    <header className="top-header">
      <div className="header-actions">
        <Volume />

        <AudioOptions />
        <button type="button" className="icon-btn" id="downloads-open" aria-label="Загрузки" title="Загрузки" aria-haspopup="dialog">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
          </svg>
        </button>
      </div>

      <div className="brand-section">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4" />
        </svg>
        <h1 className="brand-title">Lado</h1>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4" />
        </svg>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="icon-btn"
          id="btn-fullscreen"
          aria-label="Полный экран"
          title="Полный экран (F)"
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
            <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />
          </svg>
        </button>
        <button
          id="tags-open"
          type="button"
          className="btn-secondary"
          aria-label="Теги"
          title="Теги"
          aria-haspopup="dialog"
          disabled
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 4h9l9 9-8 8-10-10z" />
            <circle cx="8" cy="9" r="1.3" />
          </svg>
          <span>Теги</span>
        </button>
        <button
          type="button"
          className="library-toggle"
          id="btn-header-sidebar-toggle"
          aria-controls="app-sidebar"
          aria-expanded="false"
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
            <rect x="3.5" y="5" width="17" height="14" rx="2" />
            <path d="M14 5v14m3-10h.5m-.5 3h.5" />
          </svg>
          <span id="library-toggle-label">Медиатека</span>
        </button>
      </div>
    </header>
  );
}
