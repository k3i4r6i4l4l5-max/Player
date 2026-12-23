export function TrackPane() {
  return (
    <aside className="track-pane" id="track-pane" aria-label="Треки">
      <section id="album-tools" hidden>
        <div className="panel-heading">
          <h2>
            Треки <span id="track-count"></span>
          </h2>
          <button
            id="manage-upload"
            className="btn-secondary"
            aria-label="Добавить треки"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M3 10h14M10 3v14" />
            </svg>
            Добавить
          </button>
        </div>
        <div className="manage-actions">
          <label>
            <input id="manage-all" type="checkbox" /> Выбрать все
          </label>
          <button id="manage-move" className="btn-primary" disabled>
            Переместить
          </button>
        </div>
      </section>
      <div className="drum-stage" id="drum-stage">
        <div className="drum-viewport" id="drum-viewport"></div>
      </div>
    </aside>
  );
}
