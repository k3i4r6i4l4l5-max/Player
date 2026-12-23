export function ShortcutsDialog() {
  return (
    <div className="modal-overlay" id="info-modal">
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="info-title"
      >
        <div className="modal-title">
          <span id="info-title">Горячие клавиши</span>
          <button
            type="button"
            className="modal-close-btn"
            id="modal-close"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>
        <dl className="modal-shortcuts-list">
          <div>
            <dt>Воспроизведение и пауза</dt>
            <dd>
              <kbd>Пробел</kbd>
            </dd>
          </div>
          <div>
            <dt>Предыдущий или следующий альбом</dt>
            <dd>
              <kbd>← / →</kbd>
            </dd>
          </div>
          <div>
            <dt>Предыдущий или следующий трек в списке</dt>
            <dd>
              <kbd>↑ / ↓</kbd>
            </dd>
          </div>
          <div>
            <dt>Включить выбранный трек</dt>
            <dd>
              <kbd>Enter</kbd>
            </dd>
          </div>
          <div>
            <dt>Выключить или включить звук</dt>
            <dd>
              <kbd>M</kbd>
            </dd>
          </div>
          <div>
            <dt>Скрыть или показать интерфейс</dt>
            <dd>
              <kbd>H</kbd>
            </dd>
          </div>
          <div>
            <dt>Полный экран</dt>
            <dd>
              <kbd>F</kbd>
            </dd>
          </div>
        </dl>
        <p className="modal-content-text">
          Нажмите на трек в списке, чтобы начать воспроизведение.
        </p>
      </div>
    </div>
  );
}
