export function TrackMenu() {
  return (
    <div
      id="track-menu"
      className="options-panel"
      role="menu"
      aria-label="Действия с треком"
      hidden
    >
      <button role="menuitem" data-action="delete">
        Удалить
      </button>
      <button role="menuitem" data-action="edit">
        Изменить
      </button>
      <button role="menuitem" data-action="move">
        Переместить в другой альбом
      </button>
      <button role="menuitem" data-action="copy">
        Копировать
      </button>
      <button role="menuitem" data-action="paste" disabled>
        Вставить
      </button>
    </div>
  );
}
