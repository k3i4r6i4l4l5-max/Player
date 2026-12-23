export function AlbumDialog() {
  return (
    <div className="modal-overlay" id="create-album-modal">
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-album-title"
      >
        <div className="modal-title">
          <span id="create-album-title">Новый альбом</span>
          <button
            className="modal-close-btn"
            type="button"
            id="close-create-album-modal"
            aria-label="Закрыть"
          >
            &times;
          </button>
        </div>
        <form id="form-create-album" className="modal-form">
          <div className="cover-field">
            <div className="cover-preview" aria-hidden="true">
              <span id="cover-placeholder">1:1</span>
              <img id="cover-preview" alt="" hidden />
            </div>
            <div className="cover-actions">
              <input
                className="cover-input"
                type="file"
                id="input-album-cover"
                accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              />
              <label
                className="btn-secondary"
                htmlFor="input-album-cover"
                id="album-cover-label"
              >
                Добавить обложку
              </label>
              <button
                type="button"
                className="cover-remove"
                id="remove-album-cover"
                hidden
              >
                Убрать
              </button>
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="input-album-title">Название</label>
            <input
              type="text"
              id="input-album-title"
              maxLength={200}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="album-tags-open">Теги</label>
            <input type="hidden" id="album-tags" defaultValue="[]" />
            <button type="button" id="album-tags-open" aria-haspopup="dialog">
              <span id="album-tag-summary"></span>
              <span aria-hidden="true">+</span>
            </button>
          </div>
          <div className="form-group">
            <label htmlFor="album-description">Описание</label>
            <textarea
              id="album-description"
              placeholder="Об альбоме"
              maxLength={500}
              rows={2}
            ></textarea>
          </div>
          <div
            className="form-feedback"
            id="album-feedback"
            role="status"
          ></div>
          <div className="modal-form-actions">
            <button type="button" className="btn-secondary" data-close>
              Отмена
            </button>
            <button type="submit" className="btn-primary" id="album-submit">
              Создать
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
