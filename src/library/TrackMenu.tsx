export function TrackMenu() {
  return (
    <div
      id="track-menu"
      className="options-panel"
      role="menu"
      aria-label="Действия с треком"
      hidden
    >
      <button role="menuitem" data-action="edit">
        Изменить
      </button>
      <button role="menuitem" data-action="move">
        Переместить
      </button>
      <button role="menuitem" data-action="copy">
        Копировать
      </button>
      <button role="menuitem" data-action="paste" disabled>
        Вставить
      </button>
      <button role="menuitem" data-action="delete">
        Удалить
      </button>
    </div>
  );
}
