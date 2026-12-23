export function CoverClock() {
  return (
    <div className="scene-area">
      <div className="cover-clock">
        <div
          className="album-deck"
          role="group"
          aria-roledescription="Карусель"
          aria-label="Обложки альбомов"
        ></div>
        <button
          id="album-prev"
          className="album-arrow"
          aria-label="Предыдущий альбом"
          title="Предыдущий альбом (←)"
          hidden
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 12H4m7-7-7 7 7 7" />
          </svg>
        </button>
        <button
          id="album-next"
          className="album-arrow"
          aria-label="Следующий альбом"
          title="Следующий альбом (→)"
          hidden
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 12h16m-7-7 7 7-7 7" />
          </svg>
        </button>
        <input
          type="range"
          className="slider"
          id="timeline-track"
          min="0"
          max="1"
          step="any"
          defaultValue="0"
          aria-label="Позиция воспроизведения"
          aria-valuetext="0:00"
          disabled
        />
        <svg
          className="time-ring"
          viewBox="0 0 400 400"
          fill="none"
          aria-hidden="true"
        >
          <circle className="ring-base" cx="200" cy="200" r="180" />
          <circle
            id="remaining-arc"
            cx="200"
            cy="200"
            r="180"
            pathLength="1"
            stroke="#ff572c"
            strokeDasharray="1 1"
            transform="rotate(-90 200 200)"
          />
          <circle id="ring-marker" cx="200" cy="20" r="6" />
          <circle
            id="ring-hit"
            cx="200"
            cy="200"
            r="180"
            stroke="transparent"
            strokeWidth="40"
          />
        </svg>
      </div>
    </div>
  );
}
