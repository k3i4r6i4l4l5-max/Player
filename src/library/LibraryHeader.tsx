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
            aria-label="К плееру"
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
          <h2 id="library-title">Список треков</h2>
        </div>
        <div className="track-imports">
          <button type="button" className="btn-secondary" id="local-import">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <path d="M5 12h14M12 5v14" />
            </svg>
            С компьютера
          </button>
          <button type="button" className="btn-primary" id="download-open" aria-controls="tracks-panel" aria-expanded="false">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
            </svg>
            <span>Скачать треки</span>
          </button>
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
        <i className="switch-lens" aria-hidden="true" />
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
      </nav>
      <nav className="tracks-filters" aria-label="Состав списка">
        <i className="switch-lens" aria-hidden="true" />
        <button type="button" id="tracks-all" aria-pressed="true">Все треки <span /></button>
        <button type="button" id="tracks-loose" aria-pressed="false">Без альбома <span /></button>
      </nav>
      <LibrarySearch />
      <LibraryTools />
      <PanelSwitches />
      <div id="library-status" role="status"></div>
    </div>
  );
}
