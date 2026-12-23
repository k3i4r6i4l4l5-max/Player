export function AlbumSettings() {
  return (
    <aside id="album-settings" aria-label="Параметры альбома" hidden>
      <div className="panel-heading">
        <h2>Параметры</h2>
        <button
          type="button"
          className="icon-btn"
          id="delete-managed"
          title="Удалить альбом"
          aria-label="Удалить альбом"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7" />
          </svg>
        </button>
      </div>
      <div id="inline-editor"></div>
    </aside>
  );
}
