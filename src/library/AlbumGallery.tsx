export function AlbumGallery() {
  return (
    <section id="album-gallery" hidden aria-label="Альбомы">
      <div id="gallery-stage"></div>
      <div className="gallery-controls">
        <button
          id="gallery-prev"
          className="album-arrow"
          aria-label="Предыдущий альбом"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <div aria-live="polite">
          <h2 id="managed-title"></h2>
          <span id="album-position"></span>
        </div>
        <button
          id="gallery-next"
          className="album-arrow"
          aria-label="Следующий альбом"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>
    </section>
  );
}
