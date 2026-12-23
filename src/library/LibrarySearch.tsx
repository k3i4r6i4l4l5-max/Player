import { AlbumResults } from "./AlbumResults";

export function LibrarySearch() {
  return (
    <div className="sidebar-search-box">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="10.5" cy="10.5" r="5.5" />
        <path d="m15 15 4 4" />
      </svg>
      <AlbumResults />
      <input
        type="text"
        id="sidebar-search-input"
        placeholder="Поиск в медиатеке"
        aria-label="Поиск треков"
      />
      <button
        type="button"
        className="btn-clear-search"
        id="btn-clear-search"
        aria-label="Очистить поиск"
        hidden
      >
        ×
      </button>
    </div>
  );
}
