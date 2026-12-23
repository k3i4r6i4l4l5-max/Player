export function TrackDialog() {
  return (
    <div className="modal-overlay" id="track-modal">
      <form
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="track-heading"
      >
        <div className="modal-title">
          <span id="track-heading"></span>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>
        <div className="form-group">
          <label htmlFor="track-name">Название</label>
          <input id="track-name" maxLength={200} required />
          <label htmlFor="track-performer">Исполнитель</label>
          <input id="track-performer" maxLength={200} />
        </div>
        <div className="modal-content-text" id="track-warning"></div>
        <div className="form-feedback" role="status"></div>
        <div className="modal-form-actions">
          <button type="button" className="btn-secondary" data-close>
            Отмена
          </button>
          <button className="btn-primary" type="submit"></button>
        </div>
      </form>
    </div>
  );
}
