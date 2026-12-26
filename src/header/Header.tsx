import { Volume } from "./Volume";
import { AudioOptions } from "./AudioOptions";

export function Header() {
  return (
    <header className="top-header">
      <div className="header-actions">
        <Volume />

        <AudioOptions />
        <button type="button" className="library-toggle" id="downloads-nav" aria-label="Загрузки"
          title="Загрузки" aria-controls="tracks-panel" aria-expanded="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
          </svg>
          <span>Загрузки</span>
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
        <button type="button" className="library-toggle" id="tracks-open"
          aria-label="Треки" title="Треки" aria-controls="app-sidebar" aria-expanded="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 5h12M3 10h8M3 15h5M16 17V8l5-1" />
            <ellipse cx="13" cy="17" rx="3" ry="2.5" />
          </svg>
          <span>Треки</span>
        </button>
        <button
          type="button"
          className="library-toggle"
          id="btn-header-sidebar-toggle"
          aria-label="Альбомы"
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
          <span>Альбомы</span>
        </button>
      </div>
    </header>
  );
}
