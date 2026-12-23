export function UploadDialog() {
  return (
    <div className="modal-overlay" id="upload-modal">
      <form
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-title"
      >
        <div className="modal-title">
          <span id="upload-title">Добавить треки</span>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>
        <label htmlFor="upload-album-select">В альбом</label>
        <select id="upload-album-select" required></select>
        <div className="modal-form-actions">
          <button type="button" className="btn-secondary" data-close>
            Отмена
          </button>
          <button type="submit" className="btn-primary" id="upload-confirm">
            Выбрать файлы
          </button>
        </div>
      </form>
    </div>
  );
}
