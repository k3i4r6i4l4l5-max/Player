export function MoveDialog() {
  return (
    <div className="modal-overlay" id="move-modal">
      <form className="modal-card move-tracks-form" role="dialog" aria-modal="true" aria-labelledby="move-tracks-title">
        <div className="modal-title">
          <span id="move-tracks-title">Переместить треки</span>
          <button type="button" className="modal-close-btn" aria-label="Закрыть">×</button>
        </div>
        <div className="move-body">
          <div className="move-selection">
            <label><input type="checkbox" id="move-select-all" />Выбрать все</label>
            <span id="move-count" aria-live="polite" />
          </div>
          <div className="move-track-list" role="group" aria-label="Треки для переноса" />
          <div className="move-heading">
            <span id="move-target-label">Куда переместить</span>
            <input id="move-search" type="search" placeholder="Поиск альбома" aria-label="Поиск альбома" hidden />
          </div>
          <div id="move-target-album" role="radiogroup" aria-labelledby="move-target-label" />
          <div className="move-feedback" role="status" />
        </div>
        <div className="modal-form-actions">
          <button type="button" className="btn-secondary move-cancel" data-close>Отмена</button>
          <button type="submit" className="btn-primary">Переместить</button>
        </div>
      </form>
    </div>
  );
}
