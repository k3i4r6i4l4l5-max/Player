export function LibraryTools() {
  return (
    <div className="library-tools">
      <select
        id="library-album-select"
        aria-label="Фильтр по альбому"
        hidden
      ></select>
      <select
        className="library-tag-filter"
        id="library-tag-filter"
        aria-label="Фильтр по тегу"
        hidden
      ></select>
      <details className="options library-options" hidden>
        <summary
          className="icon-btn"
          aria-label="Действия с треками"
          title="Действия с треками"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="19" cy="12" r="1.5" />
          </svg>
        </summary>
        <div className="options-panel">
          <button id="library-tags" type="button">
            Управление тегами
          </button>
          <button id="library-move" type="button" hidden>
            Переместить треки
          </button>
        </div>
      </details>
    </div>
  );
}
