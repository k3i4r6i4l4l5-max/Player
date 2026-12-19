import { AlbumResults, Toasts } from "./LibraryFeedback";
import { audio, usePlayer, changeVolume, toggleMute } from "./player";

function PlaybackControls() {
  const { playing, trackId, shuffle, repeat } = usePlayer();
  const label = playing ? "Пауза" : "Воспроизвести";
  const repeatLabel = {
    all: "Повтор всех треков",
    one: "Повтор одного трека",
    off: "Повтор выключен",
  }[repeat];

  return (
    <div className="playback-controls">
      <button
        className="icon-btn"
        id="btn-shuffle"
        aria-pressed={shuffle}
        onClick={() => usePlayer.setState({ shuffle: audio.toggleShuffle() })}
        aria-label="Случайный порядок"
        title="Случайный порядок"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q2-3 4-3h2m-3-3 3 3-3 3" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-btn"
        id="btn-prev"
        onClick={() => audio.prevTrack()}
        aria-label="Предыдущий трек"
        title="Предыдущий трек"
        disabled={!trackId}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 6v12m12-12-9 6 9 6Z" fill="currentColor" />
        </svg>
      </button>
      <button
        type="button"
        className="play-btn-large"
        id="btn-play"
        onClick={() => audio.togglePlay()}
        aria-label={label}
        title={label + " (Пробел)"}
        disabled={!trackId}
      >
        <svg
          id="play-icon"
          display={playing ? "none" : undefined}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M8 5.5v13l11-6.5z" />
        </svg>
        <svg
          id="pause-icon"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          display={playing ? undefined : "none"}
        >
          <path d="M6.5 5.5H10v13H6.5zm7.5 0h3.5v13H14z" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-btn"
        id="btn-next"
        onClick={() => audio.nextTrack()}
        aria-label="Следующий трек"
        title="Следующий трек"
        disabled={!trackId}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 6v12M6 6l9 6-9 6Z" fill="currentColor" />
        </svg>
      </button>
      <button
        className="icon-btn"
        id="btn-repeat"
        aria-label={repeatLabel}
        title={repeatLabel}
        data-mode={repeat}
        onClick={() => usePlayer.setState({ repeat: audio.toggleRepeat() })}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M17 2l3 3-3 3M20 5H8a5 5 0 0 0-5 5v2m4 10-3-3 3-3m-3 3h12a5 5 0 0 0 5-5v-2" />
        </svg>
      </button>
    </div>
  );
}

function Volume() {
  const volume = usePlayer((s) => s.volume);
  const label = volume ? "Выключить звук" : "Включить звук";

  return (
    <div className="volume-dock">
      <button
        type="button"
        className="icon-btn"
        id="btn-volume"
        aria-label={label}
        title={label + " (M)"}
        onClick={toggleMute}
      >
        <svg
          id="volume-icon-high"
          display={volume ? undefined : "none"}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 5 6 9H3v6h3l4 4z" />
          <path d="M14 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12" />
        </svg>
        <svg
          id="volume-icon-mute"
          display={volume ? "none" : undefined}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 5 6 9H3v6h3l4 4z" />
          <path d="m15 9 6 6m0-6-6 6" />
        </svg>
      </button>
      <input
        type="range"
        className="slider"
        id="volume-track"
        min="0"
        max="1"
        step="0.01"
        value={volume}
        style={{ "--level": volume * 100 + "%" } as React.CSSProperties}
        onChange={(e) => changeVolume(e.target.valueAsNumber)}
        aria-label="Громкость"
      />
    </div>
  );
}

function AudioOptions() {
  const { bass, spatial } = usePlayer();
  return (
    <details className="options audio-options">
      <summary
        className="icon-btn"
        aria-label="Настройки плеера"
        title="Настройки плеера"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="8" cy="6" r="2" fill="white" />
          <circle cx="15.5" cy="12" r="2" fill="white" />
          <circle cx="10.5" cy="18" r="2" fill="white" />
        </svg>
      </summary>
      <div className="options-panel">
        <button
          type="button"
          id="btn-bass-boost"
          aria-pressed={bass}
          onClick={() => usePlayer.setState({ bass: audio.toggleBassBoost() })}
        >
          Усиление баса
        </button>
        <button
          type="button"
          id="btn-spatial-audio"
          aria-pressed={spatial}
          onClick={() =>
            usePlayer.setState({ spatial: audio.toggleSpatialAudio() })
          }
        >
          Объёмный звук
        </button>
        <button type="button" id="btn-info">
          Горячие клавиши
        </button>
      </div>
    </details>
  );
}

function Header() {
  return (
    <header className="top-header">
      <div className="header-actions">
        <Volume />

        <AudioOptions />
      </div>

      <div className="brand-section">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4" />
        </svg>
        <h1 className="brand-title">Lado</h1>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4" />
        </svg>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="icon-btn"
          id="btn-fullscreen"
          aria-label="Полный экран"
          title="Полный экран (F)"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />
          </svg>
        </button>
        <button
          id="tags-open"
          type="button"
          className="btn-secondary"
          aria-label="Теги"
          title="Теги"
          aria-haspopup="dialog"
          disabled
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 4h9l9 9-8 8-10-10z" />
            <circle cx="8" cy="9" r="1.3" />
          </svg>
          <span>Теги</span>
        </button>
        <button
          type="button"
          className="library-toggle"
          id="btn-header-sidebar-toggle"
          aria-controls="app-sidebar"
          aria-expanded="false"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="5" width="17" height="14" rx="2" />
            <path d="M14 5v14m3-10h.5m-.5 3h.5" />
          </svg>
          <span id="library-toggle-label">Медиатека</span>
        </button>
      </div>
    </header>
  );
}

function PlayerCard() {
  const { title, artist, playing, currentTime, totalTime, trackId } =
    usePlayer();
  return (
    <section
      className={playing ? "player-card playing" : "player-card"}
      aria-label="Плеер"
    >
      <div className="album-art-container">
        <div className="track-info-header" aria-live="polite">
          <div
            className="track-title"
            id="track-title"
            title={trackId ? title : ""}
            data-track-id={trackId}
          >
            {title}
          </div>
          <nav className="album-switch" aria-label="Выбор альбома">
            <button
              id="album-menu"
              title="Управление альбомами"
              aria-controls="app-sidebar"
            >
              <svg
                viewBox="0 0 24 24"
                width="17"
                height="17"
                stroke="currentColor"
                strokeWidth="1.7"
                fill="none"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <rect x="3" y="8" width="18" height="13" rx="3" />
                <path d="M5 5h14M8 2h8" />
              </svg>
              <span id="album-frame-title">Альбомы</span>
            </button>
          </nav>
          <div className="track-artist" id="track-artist" hidden={!artist}>
            {artist}
          </div>
        </div>
      </div>

      <div className="progress-container">
        <span id="current-time">{currentTime}</span>
        <span aria-hidden="true">/</span>
        <span id="total-time">{totalTime}</span>
      </div>

      <button id="show-tracks" className="btn-secondary">
        Список треков
      </button>
      <PlaybackControls />
    </section>
  );
}

function CoverClock() {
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

function Library() {
  return (
    <div
      role="region"
      className="app-sidebar"
      id="app-sidebar"
      aria-label="Медиатека"
      inert
    >
      <div className="sidebar-header">
        <div className="library-heading">
          <div className="library-title">
            <button
              id="albums-back"
              className="icon-btn"
              aria-label="Назад в медиатеку"
              hidden
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
            <h2 id="library-title">Медиатека</h2>
          </div>
          <button
            id="library-action"
            type="button"
            className="library-action"
            disabled
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span id="library-action-label">Создать альбом</span>
          </button>
        </div>
        <nav className="sidebar-nav-menu" aria-label="Разделы медиатеки">
          <button
            type="button"
            className="sidebar-tab-btn"
            data-tab="queue"
            aria-pressed="false"
          >
            Очередь
          </button>
          <button
            type="button"
            className="sidebar-tab-btn active"
            data-tab="tracks"
            aria-pressed="true"
          >
            Треки
          </button>
          <button
            type="button"
            className="sidebar-tab-btn"
            data-tab="albums"
            aria-pressed="false"
          >
            Альбомы
          </button>
        </nav>

        <div className="sidebar-search-box">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="10.5" cy="10.5" r="5.5" />
            <path d="m15 15 4 4" />
          </svg>
          <AlbumResults />
          <input
            type="text"
            id="sidebar-search-input"
            placeholder="Поиск в медиатеке"
            aria-label="Поиск треков"
          />
          <button
            type="button"
            className="btn-clear-search"
            id="btn-clear-search"
            aria-label="Очистить поиск"
            hidden
          >
            ×
          </button>
        </div>

        <div className="library-tools">
          <select
            id="library-album-select"
            aria-label="Фильтр по альбому"
            hidden
          ></select>
          <select
            className="library-tag-filter"
            id="library-tag-filter"
            aria-label="Фильтр по тегу"
            hidden
          ></select>
          <details className="options library-options" hidden>
            <summary
              className="icon-btn"
              aria-label="Действия с треками"
              title="Действия с треками"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.5" />
                <circle cx="12" cy="12" r="1.5" />
                <circle cx="19" cy="12" r="1.5" />
              </svg>
            </summary>
            <div className="options-panel">
              <button id="library-tags" type="button">
                Управление тегами
              </button>
              <button id="library-move" type="button" hidden>
                Переместить треки
              </button>
            </div>
          </details>
        </div>
        <div className="panel-switches">
          <button
            type="button"
            className="icon-btn"
            id="settings-toggle"
            aria-controls="album-settings"
            aria-label="Параметры альбома"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="M10 4v16" />
              <rect
                x="5"
                y="6"
                width="3"
                height="12"
                rx="1"
                stroke="none"
                fill="currentColor"
              />
            </svg>
            <span>Параметры</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            id="tracks-toggle"
            aria-controls="track-pane"
            aria-label="Треки альбома"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="M14 4v16" />
              <rect
                x="16"
                y="6"
                width="3"
                height="12"
                rx="1"
                stroke="none"
                fill="currentColor"
              />
            </svg>
            <span>Треки</span>
          </button>
        </div>
        <div id="library-status" role="status"></div>
      </div>

      <div className="sidebar-content-scroll">
        <aside id="album-settings" aria-label="Параметры альбома" hidden>
          <div className="panel-heading">
            <h2>Параметры</h2>
            <button
              type="button"
              className="icon-btn"
              id="delete-managed"
              title="Удалить альбом"
              aria-label="Удалить альбом"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7" />
              </svg>
            </button>
          </div>
          <div id="inline-editor"></div>
        </aside>
        <section id="album-gallery" hidden aria-label="Альбомы">
          <div id="gallery-stage"></div>
          <div className="gallery-controls">
            <button
              id="gallery-prev"
              className="album-arrow"
              aria-label="Предыдущий альбом"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
            <div aria-live="polite">
              <h2 id="managed-title"></h2>
              <span id="album-position"></span>
            </div>
            <button
              id="gallery-next"
              className="album-arrow"
              aria-label="Следующий альбом"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
          </div>
        </section>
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
      </div>

      <input type="file" id="file-input" accept="audio/*" multiple hidden />
    </div>
  );
}

export function App() {
  return (
    <>
      {" "}
      <div className="app-container">
        <Header />

        <main className="main-stage">
          <CoverClock />

          <PlayerCard />

          <Library />
        </main>
      </div>
      <button
        type="button"
        className="toggle-ui-pill"
        id="toggle-ui-pill"
        hidden
      >
        Показать интерфейс
      </button>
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
      <Toasts />
    </>
  );
}
