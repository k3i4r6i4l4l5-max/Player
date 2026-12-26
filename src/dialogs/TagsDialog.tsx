export function TagsDialog() {
  return (
    <div className="modal-overlay" id="tags-modal">
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tags-title"
      >
        <div className="modal-title">
          <span id="tags-title">Теги медиатеки</span>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>
        <p className="tag-track-title" id="tag-track-title" hidden></p>
        <div className="tag-modes" role="group" aria-label="Управление тегами">
        <i className="switch-lens" aria-hidden="true" />
          <button type="button" id="tag-add-mode" aria-pressed="true">Добавить тег</button>
          <button type="button" id="tag-edit-mode" aria-pressed="false">Редактировать тег</button>
        </div>
        <div id="tag-edit-fields" hidden>
          <label htmlFor="tag-original">Какой тег изменить</label>
          <select id="tag-original" />
          <p id="tag-edit-note">Название изменится у всех треков и альбомов с этим тегом.</p>
        </div>
        <form className="tag-create-form" id="tag-create-form">
          <label id="tag-name-label" htmlFor="tag-name">Новый тег</label>
          <input
            type="text"
            id="tag-name"
            placeholder="Например, джаз"
            maxLength={48}
            autoComplete="off"
            required
          />
          <button type="submit" className="btn-secondary">
            Добавить
          </button>
        </form>
        <div
          className="tag-list"
          id="tag-list"
          role="group"
          aria-label="Теги медиатеки"
        ></div>
        <div className="form-feedback" id="tag-feedback" role="status"></div>
        <div className="modal-form-actions" id="tag-track-actions" hidden>
          <button type="button" className="btn-secondary" data-close>
            Отмена
          </button>
          <button type="button" className="btn-primary" id="save-track-tags">
            Сохранить
          </button>
        </div>
      </div>
    </div>
  );
}
