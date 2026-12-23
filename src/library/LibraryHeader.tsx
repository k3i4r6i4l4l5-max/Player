import { LibrarySearch } from "./LibrarySearch";
import { LibraryTools } from "./LibraryTools";
import { PanelSwitches } from "./PanelSwitches";

export function LibraryHeader() {
  return (
    <div className="sidebar-header">
      <div className="library-heading">
        <div className="library-title">
          <button
            id="albums-back"
            className="icon-btn"
            aria-label="Назад в медиатеку"
            hidden
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
          <h2 id="library-title">Медиатека</h2>
        </div>
        <button
          id="library-action"
          type="button"
          className="library-action"
          disabled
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
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span id="library-action-label">Создать альбом</span>
        </button>
      </div>
      <nav className="sidebar-nav-menu" aria-label="Разделы медиатеки">
        <button
          type="button"
          className="sidebar-tab-btn"
          data-tab="queue"
          aria-pressed="false"
        >
          Очередь
        </button>
        <button
          type="button"
          className="sidebar-tab-btn active"
          data-tab="tracks"
          aria-pressed="true"
        >
          Треки
        </button>
        <button
          type="button"
          className="sidebar-tab-btn"
          data-tab="albums"
          aria-pressed="false"
        >
          Альбомы
        </button>
      </nav>
      <LibrarySearch />
      <LibraryTools />
      <PanelSwitches />
      <div id="library-status" role="status"></div>
    </div>
  );
}
