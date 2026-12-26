import { bindTimeline, formatTime } from '../player/timeline.js';
import {showToast} from '../feedback/Toasts'
import {useSearch} from './AlbumResults'
import {usePlayer} from '../player/store'
export async function bindLibrary(audioEngine) {
  const byId = id => document.getElementById(id);
  const library = new window.LibraryStore(audioEngine);
  const appContainer = document.querySelector('.app-container');
  const appSidebar = byId('app-sidebar');
  const sidebarToggle = byId('btn-header-sidebar-toggle');
  const sidebarTabs = document.querySelectorAll('.sidebar-tab-btn');
  const desktop = window.matchMedia('(min-width: 851px)');
  const playBtn = byId('btn-play');
  const deck = document.querySelector('.album-deck');
  const volumeBtn = byId('btn-volume');
  const fullscreenBtn = byId('btn-fullscreen');
  const showUiBtn = byId('toggle-ui-pill');
  const search = byId('sidebar-search-input');
  const clearSearch = byId('btn-clear-search');
  const albumSelect = byId('library-album-select');
  const tagFilter = byId('library-tag-filter');
  const manageTagsBtn = byId('library-tags');
  const libraryStatus = byId('library-status');
  const libraryAction = byId('library-action');
  const libraryActionLabel = byId('library-action-label');
  const moveLibraryBtn = byId('library-move');
  const fileInput = byId('file-input');
  const drumStage = byId('drum-stage');
  const drumViewport = byId('drum-viewport');
  const createAlbumModal = byId('create-album-modal');
  const createAlbumForm = byId('form-create-album');
  const albumCoverInput = byId('input-album-cover');
  const albumSubmit = byId('album-submit');
  const albumFeedback = byId('album-feedback');
  const albumsBack = byId('albums-back');
  const stageAlbumTitle = byId('album-frame-title');
  const tagsModal = byId('tags-modal');
  const tagList = byId('tag-list');
  const tagName = byId('tag-name');
  const tagFeedback = byId('tag-feedback');
  const uploadModal = byId('upload-modal');
  const uploadAlbumSelect = byId('upload-album-select');
  const trackModal = byId('track-modal');
  const moveModal = byId('move-modal');
  const infoModal = byId('info-modal');
  const tracksToggle = byId('tracks-open');
  const tracksPanel = byId('tracks-panel');
  const downloadOpen = byId('download-open');

  let libraryReady = false;
  let libraryBusy = false;
  let currentSidebarTab = 'tracks';
  let selectedLibraryAlbumId = '';
  let uploadTargetAlbumId = null;
  let pendingFiles = [];
  let activeDrumIndex = 0;
  let drumItems = [];
  let drumButtons = [];
  let editedAlbum = null;
  let pendingCover;
  let coverRequest = 0;
  let tagTrack = null;
  let selectedTags = new Set();
  const tagCollator = new Intl.Collator('ru', {sensitivity: 'base'});

  function showOptions(details) {
    document.querySelectorAll('details.options[open]').forEach(other => {
      if (other !== details) other.open = false;
    });
  }

  document.addEventListener('click', event => showOptions(event.target.closest('details.options')));

  const dialogFocus = new WeakMap();
  function openDialog(dialog, focus) {
    dialogFocus.set(dialog, document.activeElement.closest('details')?.querySelector('summary') || document.activeElement);
    if (dialog === tagsModal && createAlbumModal.classList.contains('active')) createAlbumModal.inert = true;
    showOptions(null);
    appContainer.inert = true;
    dialog.classList.add('active');
    focus.focus();
  }

  function closeDialog(dialog, saved = false) {
    if (!saved && libraryBusy && (dialog === createAlbumModal || dialog === tagsModal || dialog === trackModal || dialog === moveModal)) return;
    dialog.classList.remove('active');
    if (dialog === uploadModal) pendingFiles = [];
    if (dialog === createAlbumModal) {
      coverRequest++;
      if (managing()) showInlineAlbum(audioEngine.getAlbum(selectedLibraryAlbumId));
    }
    if (dialog === tagsModal) createAlbumModal.inert = false;
    appContainer.inert = appContainer.classList.contains('ui-hidden') || !!document.querySelector('.modal-overlay.active');
    const dialogReturnFocus = dialogFocus.get(dialog);
    if (dialogReturnFocus?.isConnected) dialogReturnFocus.focus();
  }

  function trapDialogFocus(dialog, event) {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')]
      .filter(control => control.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  [createAlbumModal, uploadModal, tagsModal, infoModal, trackModal, moveModal].forEach(dialog => {
    dialog.querySelectorAll('[data-close], .modal-close-btn').forEach(button => {
      button.addEventListener('click', () => closeDialog(dialog));
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) closeDialog(dialog);
    });
    dialog.addEventListener('keydown', event => trapDialogFocus(dialog, event));
  });

  function setSidebarOpen(open) {
    if (!open && appSidebar.contains(document.activeElement)) sidebarToggle.focus();
    appContainer.classList.toggle('sidebar-open', open);
    appSidebar.inert = !open;
    albumsBack.hidden = !tracksOpen() && !managing() && desktop.matches;
    sidebarToggle.setAttribute('aria-expanded', managing());
    if (!open) showOptions(null);
  }

  const selection = new Set();
  const managing = () => currentSidebarTab === 'albums';
  const panelButtons = [byId('settings-toggle'), byId('tracks-toggle')];
  const widePanels = [true, true];
  let mobilePanel = -1;
  function refreshPanels() {
    byId('album-gallery').inert = managing() && !desktop.matches && mobilePanel !== -1;
    panelButtons.forEach((button, index) => {
      const open = desktop.matches ? widePanels[index] : mobilePanel === index;
      const panel = byId(button.getAttribute('aria-controls'));
      const available = managing() && audioEngine.albums.length > 0;
      const expanded = available && open;
      button.disabled = !available;
      button.setAttribute('aria-expanded', String(expanded));
      button.title = (expanded ? 'Скрыть ' : 'Показать ') + button.getAttribute('aria-label').toLowerCase();
      panel.classList.toggle('panel-closed', managing() && !expanded);
      panel.inert = managing() && !expanded;
    });
  }
  // Capture the same deck on both sides of the layout change.
  let layoutTransition;
  function animateLayout(update) {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return update();
    }
    layoutTransition?.skipTransition();
    document.documentElement.classList.add('changing-layout');
    const transition = document.startViewTransition(update);
    layoutTransition = transition;
    transition.finished.finally(() => {
      if (layoutTransition !== transition) return;
      layoutTransition = null;
      document.documentElement.classList.remove('changing-layout');
    });
  }

  panelButtons.forEach((button, index) => button.addEventListener('click', () => {
    if (desktop.matches) widePanels[index] = !widePanels[index];
    else mobilePanel = mobilePanel === index ? -1 : index;
    animateLayout(refreshPanels);
  }));
  let previousFilter = '';
  let previousTab = 'tracks';
  let previousOpen = false;
  const tracksOpen = () => appContainer.classList.contains('tracks-view');
  const downloadsNav = byId('downloads-nav');
  const downloadsOpen = () => appContainer.classList.contains('downloads-view');
  function showDownloads(open, initialTab) {
    if (open && managing()) return closeManager(false, true);
    appContainer.classList.toggle('downloads-view', open);
    downloadsNav.setAttribute('aria-expanded', String(open));
    tracksToggle.setAttribute('aria-expanded', String(!open && tracksOpen()));
    downloadOpen.setAttribute('aria-expanded', String(open));
    tracksPanel.dispatchEvent(new CustomEvent(open ? 'open' : 'close', {detail: initialTab}));
    if (open) {
      tracksPanel.scrollTop = 0;
      byId('downloads-back').focus();
    } else {
      (tracksOpen() ? downloadOpen : downloadsNav).focus();
    }
  }
  downloadsNav.addEventListener('click', () => showDownloads(!downloadsOpen()));
  byId('downloads-back').addEventListener('click', () => showDownloads(false));
  function setTracksView(open) {
    if (downloadsOpen()) showDownloads(false);
    appContainer.classList.toggle('tracks-view', open);
    tracksToggle.setAttribute('aria-expanded', String(open));
    tagFilter.value = '';
    switchSidebarTab('tracks', true);
    setSidebarOpen(open || desktop.matches);
    if (open) albumsBack.focus();
    else tracksToggle.focus();
    appSidebar.scrollTop = drumStage.scrollTop = 0;
  }
  function backFromTracks() {
    if (downloadsOpen()) showDownloads(false);
    else setTracksView(false);
  }
  tracksToggle.addEventListener('click', () => {
    if (downloadsOpen()) return setTracksView(true);
    if (managing()) return closeManager(true);
    setTracksView(!tracksOpen());
  });
  downloadOpen.addEventListener('click', () => showDownloads(true, 'new'));
  byId('local-import').addEventListener('click', () => pickFiles('loose'));
  function filterTracks(id) {
    selectedLibraryAlbumId = id;
    search.value = tagFilter.value = '';
    renderCurrentSidebarView();
    drumStage.scrollTop = 0;
  }
  byId('tracks-all').onclick = () => filterTracks('');
  byId('tracks-loose').onclick = () => filterTracks('loose');
  tracksPanel.addEventListener('show-downloads', event => {
    setTracksView(true);
    const id = audioEngine.getAlbum(event.detail)?.id || '';
    filterTracks(id);
    (id === 'loose' ? byId('tracks-loose') : albumSelect).focus();
  });
  tracksPanel.addEventListener('download-state', async event => {
    const {state, title, albumId} = event.detail;
    downloadsNav.classList.toggle('has-downloads', state === 'loading');
    if (state !== 'done') return;
    try {
      const response = await fetch('/api/library', {cache: 'no-store'});
      if (!response.ok) throw new Error();
      const data = await response.json();
      library.applyResult(data);
      if (!managing()) renderCurrentSidebarView();
      else updateLibraryTools();
      if (!usePlayer.getState().trackId) updateTrackUI(audioEngine.getCurrentTrack());
      if (title && !downloadsOpen()) showToast('Сохранено в «' + (audioEngine.getAlbum(albumId)?.title || 'Без альбома') + '» · ' + title);
    } catch {
      showToast('Файл сохранён. Обновите страницу для синхронизации.');
    }
  });

  function openManager() {
    if (downloadsOpen()) showDownloads(false);
    if (tracksOpen()) setTracksView(false);
    audioEngine.pause();
    animateLayout(() => {
      mobilePanel = -1;
      previousFilter = selectedLibraryAlbumId;
      previousTab = currentSidebarTab;
      previousOpen = !appSidebar.inert;
      selectedLibraryAlbumId = audioEngine.albums.find(a => a.id === centerId)?.id || audioEngine.albums[0]?.id || '';
      setSidebarOpen(true);
      switchSidebarTab('albums');
      albumsBack.focus();
    });
  }
  function closeManager(toTracks = false, toDownloads = false) {
    if (libraryBusy) return;
    animateLayout(() => {
      stashAlbumDraft();
      selectedLibraryAlbumId = audioEngine.getAlbum(previousFilter) ? previousFilter : '';
      switchSidebarTab(previousTab);
      setSidebarOpen(previousOpen && desktop.matches);
      if (toDownloads) showDownloads(true);
      else if (toTracks) setTracksView(true);
      else sidebarToggle.focus();
    });
  }
  sidebarToggle.addEventListener('click', () => managing() ? closeManager() : openManager());
  byId('show-tracks').addEventListener('click', () => setSidebarOpen(appSidebar.inert));
  desktop.addEventListener('change', event => {
    mobilePanel = -1;
    if (managing()) refreshPanels();
    else setSidebarOpen(tracksOpen() || event.matches);
  });

  function switchSidebarTab(tab, resetAlbum = false) {
    const manager = tab === 'albums';
    currentSidebarTab = tab;
    const stage = manager ? byId('gallery-stage') : document.querySelector('.cover-clock');
    if (deck.parentElement !== stage) stage.prepend(deck);
    byId('album-gallery').hidden = !manager;
    byId('album-settings').hidden = !manager;
    if (!manager) restoreModalForm();
    appContainer.classList.toggle('managing', manager);
    sidebarToggle.setAttribute('aria-expanded', manager);
    sidebarToggle.title = manager ? 'К плееру' : 'Альбомы';
    albumsBack.hidden = !tracksOpen() && !manager && desktop.matches;
    document.querySelector('.sidebar-nav-menu').hidden = manager;
    byId('library-title').textContent = manager ? 'Альбомы' : tracksOpen() ?
      'Треки' : 'Список треков';
    appSidebar.setAttribute('aria-label', byId('library-title').textContent);
    search.placeholder = manager ? 'Поиск по альбомам и тегам' : 'Поиск треков';
    if (resetAlbum) selectedLibraryAlbumId = '';
    search.value = '';
    sidebarTabs.forEach(button => {
      const current = button.dataset.tab === tab;
      button.classList.toggle('active', current);
      button.setAttribute('aria-pressed', current);
    });
    search.setAttribute('aria-label', tab === 'albums' ? 'Поиск альбомов' : 'Поиск треков');
    renderCurrentSidebarView();
  }

  byId('album-menu').addEventListener('click', openManager);
  albumsBack.addEventListener('click', () => managing() ? closeManager() : tracksOpen() ? backFromTracks() : setSidebarOpen(false));
  sidebarTabs.forEach(button => button.addEventListener('click', () => {
    if (button.dataset.tab !== currentSidebarTab) switchSidebarTab(button.dataset.tab, button.dataset.tab === 'tracks');
  }));
  search.addEventListener('input', () => {
    if (!managing()) return renderCurrentSidebarView();
    clearSearch.hidden = !search.value;
    showAlbumResults();
  });
  clearSearch.addEventListener('click', () => {
    search.value = '';
    search.focus();
    renderCurrentSidebarView();
  });
  albumSelect.addEventListener('change', () => {
    selectedLibraryAlbumId = albumSelect.value;
    switchSidebarTab('tracks');
  });
  tagFilter.addEventListener('change', renderCurrentSidebarView);
  manageTagsBtn.addEventListener('click', () => openTagsDialog());

  function optionForAlbum(album) {
    const option = document.createElement('option');
    option.value = album.id;
    option.textContent = album.title;
    return option;
  }

  function updateLibraryTools() {
    const albums = audioEngine.albums;
    if (usePlayer.getState().albums !== albums) usePlayer.setState({albums});
    downloadsNav.disabled = downloadOpen.disabled = !libraryReady;
    const tracksTab = currentSidebarTab === 'tracks';
    const target = audioEngine.getAlbum(selectedLibraryAlbumId);
    const loose = audioEngine.loose;
    const looseOnly = selectedLibraryAlbumId === loose.id;
    byId('tracks-all').setAttribute('aria-pressed', String(!looseOnly));
    byId('tracks-loose').setAttribute('aria-pressed', String(looseOnly));
    byId('tracks-all').querySelector('span').textContent = albums.reduce((n, a) => n + a.tracks.length, loose.tracks.length);
    byId('tracks-loose').querySelector('span').textContent = loose.tracks.length;
    byId('local-import').disabled = libraryBusy || !libraryReady;
    albumSelect.hidden = !tracksTab || (tracksOpen() ? looseOnly || !albums.length : !albums.length && !target);
    albumSelect.replaceChildren(new Option('Все альбомы', ''), ...(tracksOpen() ? [] : [optionForAlbum(loose)]), ...albums.map(optionForAlbum));
    albumSelect.value = selectedLibraryAlbumId;
    albumSelect.disabled = libraryBusy;
    libraryAction.hidden = tracksOpen() || currentSidebarTab === 'queue';
    libraryAction.disabled = !libraryReady || libraryBusy;
    byId('delete-managed').disabled = byId('manage-upload').disabled = libraryBusy;
    if (managing()) refreshSelection();
    libraryActionLabel.textContent = managing() ? 'Создать альбом' : 'С компьютера';
    const canMove = tracksTab && albums.length > 0 && (target ? target.tracks.length : loose.tracks.length || albums.some(a => a.tracks.length));
    moveLibraryBtn.closest('details').hidden = !tracksTab;
    moveLibraryBtn.hidden = !canMove;
    moveLibraryBtn.disabled = !libraryReady || libraryBusy;
    byId('tags-open').disabled = manageTagsBtn.disabled = !libraryReady || libraryBusy;
    tagFilter.hidden = !tracksTab || !library.tags.length;
    tagFilter.disabled = libraryBusy;
    const activeTag = tagFilter.value;
    tagFilter.replaceChildren(new Option('Все теги', ''), new Option('Без тегов', 'untagged'),
      ...[...library.tags].sort(tagCollator.compare).map(tag => new Option(tag, 'tag:' + tag)));
    if (activeTag) tagFilter.value = activeTag;
    drumViewport.querySelectorAll('.drum-tag-button').forEach(button => {
      button.disabled = !libraryReady || libraryBusy;
    });
  }

  function positionTrackGlass() {
    const row = drumViewport.querySelector('.drum-item.act');
    const visible = Boolean(row?.offsetHeight);
    drumViewport.classList.toggle('has-selection', visible);
    if (!visible) return;
    drumViewport.style.setProperty('--selection-y', row.offsetTop + 'px');
    drumViewport.style.setProperty('--selection-height', row.offsetHeight + 'px');
  }
  new ResizeObserver(positionTrackGlass).observe(drumViewport);

  function updateDrumLayout(revealSelection = false) {
    if (revealSelection) drumButtons[activeDrumIndex]?.row.scrollIntoView({block: "nearest"});
    const currentId = audioEngine.getCurrentTrack()?.id;
    drumButtons.forEach(({row, play}) => {
      const current = !managing() && row.dataset.trackId === currentId;
      play.setAttribute('aria-current', String(current));
      row.classList.toggle('act', current);
    });
    positionTrackGlass();
  }

  function selectDrumTrack(index, fromScroll = false) {
    const track = drumItems[index];
    if (!track || managing()) return;
    if (tracksOpen() && !fromScroll) {
      setTracksView(false);
      index = drumItems.findIndex(item => item.id === track.id);
    } else if (!desktop.matches && !fromScroll) setSidebarOpen(false);
    activeDrumIndex = index;
    updateDrumLayout();

    const queueIndex = audioEngine.playlist.findIndex(item => item.id === track.id);
    if (currentSidebarTab === 'tracks' && (queueIndex < 0 ||
        (selectedLibraryAlbumId && selectedLibraryAlbumId !== audioEngine.currentAlbumId))) {
      const album = audioEngine.getAlbum(track.albumId);
      audioEngine.playAlbum(album.id, album.tracks.findIndex(item => item.id === track.id));
      return;
    }
    if (audioEngine.getCurrentTrack()?.id === track.id) {
      if (!fromScroll || !audioEngine.isPlaying) audioEngine.togglePlay();
      return;
    }
    if (queueIndex < 0) return;
    const wasPlaying = audioEngine.isPlaying;
    audioEngine.loadTrack(queueIndex);
    if (!wasPlaying) audioEngine.play();
  }

  function spinDrum(direction) {
    if (appSidebar.inert || currentSidebarTab === 'albums' || drumItems.length < 2) return;
    const focused = drumViewport.contains(document.activeElement);
    const count = drumItems.length;
    const index = (activeDrumIndex + direction + count) % count;
    activeDrumIndex = index;
    updateDrumLayout(true);
    if (focused) drumButtons[activeDrumIndex].play.focus({preventScroll: true});
    selectDrumTrack(index, true);
  }

  function emptyState(title, message = '') {
    const empty = document.createElement('div');
    empty.className = 'drum-empty';
    const heading = document.createElement('strong');
    heading.textContent = title;
    empty.append(heading);
    if (message) {
      const details = document.createElement('span');
      details.textContent = message;
      empty.append(details);
    }
    return empty;
  }

  // The first album keeps the original landscape. Others use type until a cover is added.
  function setSleeve(element, album) {
    const index = audioEngine.albums.indexOf(album);
    if (index <= 0 || album.coverUrl) {
      delete element.dataset.letters;
      element.style.removeProperty('--sleeve');
      return;
    }
    const colors = ['#ffd28c', '#9acee7', '#b8d5aa', '#f4ad98', '#bab4de'];
    element.style.setProperty('--sleeve', colors[(index - 1) % colors.length]);
    element.dataset.letters = album.title.trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
  }

  function renderDrum(items, query) {
    drumViewport.replaceChildren();
    drumViewport.classList.toggle('is-scrollable', items.length > 1);
    drumItems = items;
    drumButtons = [];
    activeDrumIndex = Math.max(0, items.findIndex(track => track.id === audioEngine.getCurrentTrack()?.id));
    if (!items.length) {
      positionTrackGlass();
      drumViewport.append(query || (currentSidebarTab === 'tracks' && tagFilter.value) ? emptyState('Ничего не найдено') :
        currentSidebarTab === 'queue' ? emptyState('Очередь пуста', 'Выберите трек на вкладке «Треки».') :
        emptyState('Пока нет треков'));
      return;
    }

    drumButtons = items.map((track, index) => {
      const row = document.createElement('div');
      row.className = 'drum-item';
      row.dataset.trackId = track.id;
      row.innerHTML = `
        <button type="button" class="drum-item-play">
        <span class="drum-item-left">
          <span class="drum-item-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
          <span class="track-thumb"></span>
          <span class="drum-item-details">
            <span class="drum-item-title"></span>
            <span class="drum-item-artist"></span>
          </span>
        </span>
        <span class="drum-item-duration">${track.duration ? formatTime(track.duration) : ''}</span>
        </button>
        <button type="button" class="icon-btn drum-tag-button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 4h7.2L20 13.3a1.5 1.5 0 0 1 0 2.1l-4.6 4.6a1.5 1.5 0 0 1-2.1 0L4 10.7z"/><path d="M8 8h.01"/></svg>
        </button>`;
      const play = row.querySelector('.drum-item-play');
      const tags = row.querySelector('.drum-tag-button');
      row.querySelector('.drum-item-title').textContent = track.title;
      const subtitle = row.querySelector('.drum-item-artist');
      const collection = track.albumTitle || audioEngine.getAlbum(audioEngine.currentAlbumId)?.title;
      subtitle.textContent = [track.artist, collection].filter(Boolean).join(' · ');
      if (tracksOpen()) {
        const format = document.createElement('span');
        format.className = 'track-format';
        format.textContent = track.format || '';
        play.insertBefore(format, play.lastElementChild);
        const more = document.createElement('button');
        more.className = 'icon-btn track-more';
        more.type = 'button';
        more.setAttribute('aria-label', 'Действия с треком «' + track.title + '»');
        more.setAttribute('aria-haspopup', 'menu');
        more.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
        more.onclick = () => openItemMenu(row, null, more);
        row.append(more);
      }
      subtitle.hidden = !subtitle.textContent;
      play.title = track.title;
      if (managing()) {
        play.setAttribute('aria-pressed', 'false');
        play.addEventListener('click', () => {
          if (selection.has(track.id)) selection.delete(track.id);
          else selection.add(track.id);
          refreshSelection();
        });
        row.draggable = true;
        row.addEventListener('dragstart', event => {
          if (!selection.has(track.id)) {
            selection.clear();
            selection.add(track.id);
            refreshSelection();
          }
          event.dataTransfer.setData('application/x-player-tracks', 'move');
          event.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragend', () => appSidebar.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target')));
      } else play.addEventListener('click', () => selectDrumTrack(index));
      const album = audioEngine.getAlbum(track.albumId) || audioEngine.getAlbum(audioEngine.currentAlbumId);
      const thumb = row.querySelector('.track-thumb');
      setSleeve(thumb, album);
      if (album?.coverUrl) {
        const image = new Image();
        image.alt = '';
        image.src = album.coverUrl;
        thumb.append(image);
      }
      tags.classList.toggle('has-tags', Boolean(track.tags?.length));
      tags.title = track.tags?.length ? track.tags.join(', ') : 'Теги трека';
      tags.setAttribute('aria-label', `Теги трека «${track.title}»`);
      tags.addEventListener('click', () => openTagsDialog(track));
      return {row, play, tags};
    });
    drumViewport.append(...drumButtons.map(item => item.row));
    updateDrumLayout();
  }

  function showAlbumResults() {
    useSearch.setState({
      query: managing() ? search.value.trim().toLowerCase() : '',
      albums: audioEngine.albums,
      select(id) {
        chooseAlbum(id);
        search.focus();
      }
    });
  }

  deck.addEventListener('dragover', event => {
    const card = event.target.closest('.square-cover');
    if (!managing() || !card || card.dataset.albumId === selectedLibraryAlbumId ||
        !event.dataTransfer.types.includes('application/x-player-tracks')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    card.classList.add('drop-target');
  });
  deck.addEventListener('dragleave', event => {
    const card = event.target.closest('.square-cover');
    if (card && !card.contains(event.relatedTarget)) card.classList.remove('drop-target');
  });
  deck.addEventListener('drop', event => {
    if (!managing()) return;
    event.preventDefault();
    const card = event.target.closest('.square-cover');
    if (!card) return;
    card.classList.remove('drop-target');
    if (event.dataTransfer.getData('application/x-player-tracks') === 'move') moveSelection(card.dataset.albumId);
  });

  function refreshSelection() {
    for (const {row, play} of drumButtons) {
      play.setAttribute('aria-pressed', String(selection.has(row.dataset.trackId)));
    }
    const all = byId('manage-all');
    all.disabled = !drumButtons.length;
    all.checked = selection.size > 0 && selection.size === drumButtons.length;
    all.indeterminate = selection.size > 0 && !all.checked;
    byId('manage-move').disabled = libraryBusy || !selection.size || audioEngine.albums.length < 1;
    byId('manage-move').textContent = selection.size ? 'Переместить (' + selection.size + ')' : 'Переместить';
  }

  byId('manage-all').addEventListener('change', e => {
    selection.clear();
    if (e.target.checked) drumItems.forEach(t => selection.add(t.id));
    refreshSelection();
  });
  byId('delete-managed').onclick = () => deleteLibraryAlbum(audioEngine.getAlbum(selectedLibraryAlbumId));
  byId('gallery-prev').onclick = () => stepAlbum(-1);
  byId('gallery-next').onclick = () => stepAlbum(1);
  byId('manage-upload').onclick = () => pickFiles(selectedLibraryAlbumId);
  byId('manage-move').onclick = () => openMoveTracks(selectedLibraryAlbumId);

  async function moveSelection(target) {
    if (libraryBusy || !selection.size || target === selectedLibraryAlbumId) return;
    libraryBusy = true;
    updateLibraryTools();
    try {
      await library.move([...selection], target);
      showToast('Перемещено треков: ' + selection.size);
      selectedLibraryAlbumId = target;
      switchSidebarTab('albums');
    } catch (error) { showToast(error.message); }
    finally { libraryBusy = false; updateLibraryTools(); }
  }

  function renderCurrentSidebarView() {
    updateAlbumArtwork();
    clearSearch.hidden = !search.value;
    updateLibraryTools();
    const query = search.value.trim().toLowerCase();
    const matches = (...fields) => fields.some(value => value?.toLowerCase().includes(query));
    showAlbumResults();
    refreshPanels();
    byId('album-tools').hidden = true;
    selection.clear();
    if (managing()) {
      const current = audioEngine.getAlbum(selectedLibraryAlbumId) || audioEngine.albums[0];
      selectedLibraryAlbumId = current?.id || '';
      showInlineAlbum(current);
      byId('album-tools').hidden = !current;
      byId('managed-title').textContent = current?.title || 'Создайте первый альбом';
      byId('track-count').textContent = current?.tracks.length ?? 0;
      byId('album-position').textContent = current ? (audioEngine.albums.indexOf(current) + 1) + ' / ' + audioEngine.albums.length : '';
      byId('gallery-prev').disabled = byId('gallery-next').disabled = audioEngine.albums.length < 2;
      renderDrum(audioEngine.getAllTracks().filter(t => t.albumId === selectedLibraryAlbumId), '');
      refreshSelection();
    } else {
      const queue = currentSidebarTab === 'queue';
      const tracks = queue ? audioEngine.playlist : audioEngine.getAllTracks();
      renderDrum(tracks.filter(track => {
        const inAlbum = queue || !selectedLibraryAlbumId || track.albumId === selectedLibraryAlbumId;
        const tags = track.tags || [];
        const filter = queue ? '' : tagFilter.value;
        const inTag = !filter || (filter === 'untagged' ? !tags.length : tags.includes(filter.slice(4)));
        return inAlbum && inTag && (!query || matches(track.title, track.artist, track.albumTitle, ...tags));
      }), query);
    }
  }

  function pickFiles(albumId) {
    uploadTargetAlbumId = albumId;
    fileInput.click();
  }

  function startUpload(files = []) {
    const target = selectedLibraryAlbumId || (!audioEngine.albums.length ? 'loose' : null);
    if (target) {
      if (files.length) handleFiles(files, target);
      else pickFiles(target);
      return;
    }
    pendingFiles = files;
    byId('upload-confirm').textContent = files.length ? 'Добавить' : 'Выбрать файлы';
    uploadAlbumSelect.replaceChildren(optionForAlbum(audioEngine.loose), ...audioEngine.albums.map(optionForAlbum));
    uploadAlbumSelect.value = audioEngine.getAlbum(audioEngine.currentAlbumId)?.id || 'loose';
    openDialog(uploadModal, uploadAlbumSelect);
  }

  uploadModal.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const files = pendingFiles;
    pendingFiles = [];
    const albumId = uploadAlbumSelect.value;
    closeDialog(uploadModal);
    if (files.length) handleFiles(files, albumId);
    else pickFiles(albumId);
  });

  libraryAction.addEventListener('click', () => {
    if (managing()) openAlbumDialog();
    else if (!audioEngine.albums.length) pickFiles('loose');
    else startUpload();
  });
  libraryAction.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (!libraryAction.disabled && currentSidebarTab === 'tracks') libraryAction.classList.add('dragover');
  });
  libraryAction.addEventListener('dragleave', () => libraryAction.classList.remove('dragover'));
  libraryAction.addEventListener('drop', event => {
    event.preventDefault();
    libraryAction.classList.remove('dragover');
    if (!libraryAction.disabled && currentSidebarTab === 'tracks' && event.dataTransfer.files.length) {
      startUpload(Array.from(event.dataTransfer.files));
    }
  });

  function showCover(image, url) {
    image.hidden = !url;
    if (url && image.getAttribute('src') !== url) image.src = url;
    if (!url) image.removeAttribute('src');
  }

  // Adapted from the supplied Originkit Coverflow. Keep each cover's DOM node
  // between selections so CSS can interpolate its full 3D transform.
  let centerId = null;
  let hideNeighbors;
  const covers = new Map();

  function updateAlbumArtwork(track = audioEngine.getCurrentTrack()) {
    const loose = audioEngine.loose;
    const playingLoose = !managing() && loose.tracks.some(t => t.id === track?.id);
    const albums = playingLoose ? [loose, ...audioEngine.albums] : audioEngine.albums;
    const active = managing() ? (audioEngine.getAlbum(selectedLibraryAlbumId) || albums[0]) : albums.find(a => a.tracks.some(t => t.id === track?.id)) ||
      albums.find(a => a.id === audioEngine.currentAlbumId) || albums[0];
    centerId = active?.id || null;
    const center = albums.indexOf(active);
    const count = albums.length;
    stageAlbumTitle.textContent = active?.title || 'Альбомы';
    byId('album-menu').setAttribute('aria-label', 'Альбомы · ' + (active?.title || 'Управление'));
    byId('album-prev').hidden = byId('album-next').hidden = count < 2;
    deck.dataset.count = Math.min(count, 5);
    const visible = new Set();
    for (let i = 0; i < count; i++) {
      let offset = i - center;
      if (offset > count / 2) offset -= count;
      if (offset < -count / 2) offset += count;
      const distance = Math.abs(offset);
      // Keep one extra sleeve offstage to animate both edges of the loop.
      if (distance > 3) continue;
      const album = albums[i];
      visible.add(album.id);
      let card = covers.get(album.id);
      if (!card) {
        card = document.createElement('button');
        card.type = 'button';
        card.className = 'square-cover';
        const img = new Image();
        img.alt = '';
        img.draggable = false;
        img.hidden = true;
        img.onerror = () => { img.hidden = true; };
        card.append(img);
        card.addEventListener('click', () => {
          if (managing() && centerId === album.id) stepAlbum(1);
          else if (centerId === album.id) playBtn.click();
          else chooseAlbum(album.id);
        });
        deck.append(card);
        covers.set(album.id, card);
      }
      setSleeve(card, album);
      const img = card.firstElementChild;
      const source = managing() && editedAlbum?.id === album.id && pendingCover !== undefined
        ? pendingCover : album.coverUrl;
      if ((img.getAttribute('src') || '') !== (source || '')) showCover(img, source);
      card.style.transform = 'translateX(' + offset * 60 + '%) translateZ(' + (-distance * 240) +
        'px) rotateY(' + (-offset * 12) + 'deg) rotateZ(' + offset * 8 + 'deg) scale(' + Math.max(.4, 1 - distance * .16) + ')';
      card.dataset.albumId = album.id;
      card.dataset.offset = offset;
      card.classList.toggle('offstage', distance > 2);
      card.inert = distance > 2 || (!managing() && distance !== 0);
      card.id = distance ? '' : 'cover-play';
      img.id = distance ? '' : 'album-frame-cover';
      card.disabled = !managing() && !distance && !track;
      const label = distance ? 'Выбрать альбом «' + album.title + '»' : managing() ? album.title + ' · Следующий альбом' : audioEngine.isPlaying ? 'Пауза' : 'Воспроизвести';
      card.title = label;
      card.setAttribute('aria-label', label);
    }
    for (const [id, card] of covers) {
      if (!visible.has(id)) {
        card.remove();
        covers.delete(id);
      }
    }
  }

  function chooseAlbum(id, reveal = false) {
    const album = audioEngine.getAlbum(id);
    if (!album || libraryBusy) return;
    if (reveal && !managing() && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      clearTimeout(hideNeighbors);
      deck.classList.add('show-neighbors');
      hideNeighbors = setTimeout(() => deck.classList.remove('show-neighbors'), 240);
    }
    selectedLibraryAlbumId = id;
    tagFilter.value = '';
    if (managing()) {
      switchSidebarTab('albums');
      drumStage.scrollTop = 0;
      return;
    }
    if (id !== centerId) {
      const resume = audioEngine.isPlaying;
      audioEngine.pause();
      audioEngine.currentAlbumId = id;
      audioEngine.playlist = [...album.tracks];
      audioEngine.currentIndex = 0;
      if (album.tracks.length) {
        audioEngine.loadTrack(0);
        if (resume) audioEngine.play();
      } else {
        updateTrackUI(null);
      }
    }
    switchSidebarTab('tracks');
    if (!desktop.matches) setSidebarOpen(false);
  }

  function stepAlbum(direction, reveal = true) {
    const albums = centerId === 'loose' ? [audioEngine.loose, ...audioEngine.albums] : audioEngine.albums;
    if (albums.length < 2) return;
    const index = albums.findIndex(a => a.id === centerId);
    chooseAlbum(albums[(index + direction + albums.length) % albums.length].id, reveal);
  }
  byId('album-prev').addEventListener('click', () => stepAlbum(-1));
  byId('album-next').addEventListener('click', () => stepAlbum(1));
  let swipeStart;
  deck.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) swipeStart = event;
  });
  deck.addEventListener('pointercancel', () => { swipeStart = null; });
  deck.addEventListener('pointerup', event => {
    if (event.pointerId !== swipeStart?.pointerId) return;
    const dx = event.clientX - swipeStart.clientX;
    const dy = event.clientY - swipeStart.clientY;
    swipeStart = null;
    if (Math.abs(dx) < 38 || Math.abs(dx) <= Math.abs(dy)) return;
    deck.addEventListener('click', e => e.stopPropagation(), {capture: true, once: true, signal: AbortSignal.timeout(350)});
    stepAlbum(dx < 0 ? 1 : -1, false);
  });

  function updateCoverPreview() {
    const preview = pendingCover === undefined ? editedAlbum?.coverUrl : pendingCover;
    const thumbnail = byId('cover-preview');
    showCover(thumbnail, preview);
    setSleeve(thumbnail.parentElement, !preview && inlineEditor.contains(createAlbumForm) ? editedAlbum : null);
    if (managing() && editedAlbum?.id === centerId && covers.has(centerId)) {
      showCover(covers.get(centerId).firstElementChild, preview);
    }
    byId('cover-placeholder').hidden = Boolean(preview);
    byId('album-cover-label').textContent = preview ? 'Заменить обложку' : 'Добавить обложку';
    byId('remove-album-cover').hidden = !preview;
  }

  const drafts = new Map();
  const inlineEditor = byId('inline-editor');
  const albumFields = [...createAlbumForm.querySelectorAll('.form-group input, textarea')];
  function stashAlbumDraft() {
    if (!editedAlbum || !audioEngine.getAlbum(editedAlbum.id) || !inlineEditor.contains(createAlbumForm)) return;
    drafts.set(editedAlbum.id, {values: albumFields.map(field => field.value), cover: pendingCover});
  }
  function restoreModalForm() {
    if (!inlineEditor.contains(createAlbumForm)) return;
    coverRequest++;
    createAlbumModal.querySelector('.modal-card').append(createAlbumForm);
    editedAlbum = null;
  }
  function showInlineAlbum(album) {
    byId('album-settings').hidden = !album;
    if (inlineEditor.contains(createAlbumForm) && editedAlbum?.id === album?.id) return;
    stashAlbumDraft();
    if (!album) return restoreModalForm();
    inlineEditor.append(createAlbumForm);
    populateAlbum(album);
    const draft = drafts.get(album.id);
    if (draft) {
      albumFields.forEach((field, i) => { field.value = draft.values[i]; });
      setAlbumTags(JSON.parse(byId('album-tags').value));
      pendingCover = draft.cover;
      updateCoverPreview();
    }
  }
  function openAlbumDialog(album = null) {
    stashAlbumDraft();
    restoreModalForm();
    populateAlbum(album);
    openDialog(createAlbumModal, byId('input-album-title'));
  }
  function populateAlbum(album) {
    coverRequest++;
    editedAlbum = album;
    pendingCover = undefined;
    createAlbumForm.reset();
    albumFeedback.textContent = '';
    albumSubmit.disabled = false;
    const title = byId('input-album-title');
    title.value = album?.title || '';
    setAlbumTags(album?.tags || []);
    byId('album-description').value = album?.description || '';
    byId('create-album-title').textContent = album ? 'Изменить альбом' : 'Новый альбом';
    albumSubmit.textContent = album ? 'Сохранить' : 'Создать';
    updateCoverPreview();

  }

  albumCoverInput.addEventListener('change', async () => {
    const [file] = albumCoverInput.files;
    if (!file) return;
    albumCoverInput.value = '';
    const request = ++coverRequest;
    albumSubmit.disabled = true;
    albumFeedback.textContent = '';
    try {
      const bitmap = await createImageBitmap(file);
      try {
        if (request !== coverRequest) return;
        const side = Math.min(bitmap.width, bitmap.height);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = Math.min(side, 768);
        const image = canvas.getContext('2d');
        image.fillStyle = '#14141a';
        image.fillRect(0, 0, canvas.width, canvas.height);
        image.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
        pendingCover = canvas.toDataURL('image/jpeg', .88);
        updateCoverPreview();
      } finally {
        bitmap.close();
      }
    } catch {
      if (request === coverRequest) albumFeedback.textContent = 'Не удалось открыть изображение. Выберите другой файл.';
    } finally {
      if (request === coverRequest) albumSubmit.disabled = false;
    }
  });

  byId('remove-album-cover').addEventListener('click', () => {
    coverRequest++;
    pendingCover = null;
    albumSubmit.disabled = false;
    albumFeedback.textContent = '';
    updateCoverPreview();
    albumCoverInput.focus();
  });

  createAlbumForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!libraryReady || libraryBusy || albumSubmit.disabled) return;
    const title = byId('input-album-title').value.trim();
    const artist = editedAlbum?.artist || '';
    const tags = JSON.parse(byId('album-tags').value);
    const values = {title, artist, tags, description: byId('album-description').value};
    if (pendingCover !== undefined) values.cover = pendingCover;
    const existingId = editedAlbum?.id;
    albumSubmit.disabled = albumCoverInput.disabled = libraryBusy = true;
    byId('remove-album-cover').disabled = true;
    albumFeedback.textContent = '';
    updateLibraryTools();
    try {
      if (existingId) {
        await library.editAlbum(existingId, values);
        drafts.delete(existingId);
        if (inlineEditor.contains(createAlbumForm)) {
          populateAlbum(audioEngine.getAlbum(existingId));
          showToast('Параметры сохранены');
        } else closeDialog(createAlbumModal, true);
        renderCurrentSidebarView();
      } else {
        const album = await library.createAlbum(values);
        selectedLibraryAlbumId = album.id;
        tagFilter.value = '';
        closeDialog(createAlbumModal, true);
        switchSidebarTab(managing() ? 'albums' : 'tracks');
      }
    } catch (error) {
      albumFeedback.textContent = error.message;
    } finally {
      albumSubmit.disabled = albumCoverInput.disabled = libraryBusy = false;
      byId('remove-album-cover').disabled = false;
      updateLibraryTools();
      if (!existingId && !createAlbumModal.classList.contains('active')) libraryAction.focus();
    }
  });

  let pickingAlbumTags = false;
  function setAlbumTags(tags) {
    byId('album-tags').value = JSON.stringify(tags);
    const summary = byId('album-tag-summary');
    summary.replaceChildren();
    if (!tags.length) summary.textContent = 'Выбрать теги';
    for (const name of tags) {
      const chip = document.createElement('span');
      chip.textContent = name;
      summary.append(chip);
    }
  }

  byId('tags-open').onclick = () => openTagsDialog();
  byId('album-tags-open').onclick = () => openTagsDialog(null, true);

  function browseTag(tag) {
    closeDialog(tagsModal);
    if (managing()) {
      search.value = tag;
      search.dispatchEvent(new Event('input'));
      search.focus();
    } else {
      if (downloadsOpen()) showDownloads(false);
      setSidebarOpen(true);
      switchSidebarTab('tracks', true);
      tagFilter.value = 'tag:' + tag;
      renderCurrentSidebarView();
      tagFilter.focus();
    }
  }

  function renderTagList() {
    tagList.replaceChildren();
    const picking = pickingAlbumTags || !!tagTrack;
    const names = new Set(library.tags);
    if (!tagTrack && managing()) for (const album of audioEngine.albums) {
      for (const tag of album.tags || []) names.add(tag);
    }
    const items = managing() ? audioEngine.albums : audioEngine.getAllTracks();
    for (const tag of [...names].sort(tagCollator.compare)) {
      const chip = document.createElement(picking ? 'label' : 'button');
      chip.className = 'tag-chip';
      if (picking) {
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.checked = selectedTags.has(tag);
        check.addEventListener('change', () => {
          if (check.checked) selectedTags.add(tag);
          else selectedTags.delete(tag);
        });
        chip.append(check);
      }
      chip.append(tag);
      if (!picking) {
        const count = document.createElement('small');
        count.textContent = items.filter(item => item.tags?.includes(tag)).length;
        chip.append(count);
        chip.onclick = () => browseTag(tag);
      }
      tagList.append(chip);
    }
    if (!names.size) {
      const empty = document.createElement('span');
      empty.className = 'tag-empty';
      empty.textContent = 'Пока нет тегов';
      tagList.append(empty);
    }
  }

  const tagOriginal = byId('tag-original');
  const editMode = byId('tag-edit-mode');
  const addMode = byId('tag-add-mode');
  const tagForm = byId('tag-create-form');
  let editingTag = false;

  function editableTags() {
    return [...new Set([...library.tags, ...audioEngine.albums.flatMap(album => album.tags || [])])]
      .sort(tagCollator.compare);
  }

  function setTagMode(edit, selected = '') {
    editingTag = edit;
    tagFeedback.textContent = '';
    addMode.setAttribute('aria-pressed', String(!edit));
    editMode.setAttribute('aria-pressed', String(edit));
    editMode.disabled = !editableTags().length;
    byId('tag-edit-fields').hidden = !edit;
    byId('tag-track-title').hidden = edit;
    byId('tag-track-actions').hidden = edit || !(tagTrack || pickingAlbumTags);
    tagList.hidden = edit;
    byId('tag-name-label').textContent = edit ? 'Новое название' : 'Новый тег';
    tagForm.querySelector('button').textContent = edit ? 'Сохранить' : 'Добавить';
    if (edit) {
      tagOriginal.replaceChildren(new Option('Выберите тег', ''),
        ...editableTags().map(name => new Option(name, name)));
      tagOriginal.value = selected;
    }
    tagForm.hidden = edit && !selected;
    tagName.value = selected;
  }

  addMode.onclick = () => {
    if (editingTag) setTagMode(false);
    tagName.focus();
  };
  editMode.onclick = () => {
    if (!editingTag) setTagMode(true);
    tagOriginal.focus();
  };
  tagOriginal.onchange = () => {
    tagFeedback.textContent = '';
    tagForm.hidden = !tagOriginal.value;
    tagName.value = tagOriginal.value;
    if (tagOriginal.value) tagName.select();
  };

  function refreshRenamedTag(old, name) {
    const replace = tags => tags.map(tag => tag === old ? name : tag);
    selectedTags = new Set(replace([...selectedTags]));
    const field = byId('album-tags');
    const index = albumFields.indexOf(field);
    for (const draft of drafts.values()) {
      draft.values[index] = JSON.stringify(replace(JSON.parse(draft.values[index])));
    }
    setAlbumTags(replace(JSON.parse(field.value || '[]')));
    if (tagFilter.value === 'tag:' + old) {
      updateLibraryTools();
      tagFilter.value = 'tag:' + name;
    }
    if (managing() && search.value === old) search.value = name;
    if (managing()) showAlbumResults();
    else renderCurrentSidebarView();
  }

  function openTagsDialog(track = null, album = false) {
    pickingAlbumTags = album;
    tagTrack = track;
    selectedTags = new Set(album ? JSON.parse(byId('album-tags').value) : track?.tags || []);
    setTagMode(false);
    byId('tags-title').textContent = album ? 'Теги альбома' : track ? 'Теги трека' : 'Теги медиатеки';
    const trackLabel = byId('tag-track-title');
    trackLabel.textContent = album ? 'Выберите теги и сохраните параметры альбома.' :
      track?.title || (managing() ? 'Выберите тег для поиска альбомов.' : 'Выберите тег для фильтрации треков.');
    byId('save-track-tags').textContent = album ? 'Применить' : 'Сохранить';
    renderTagList();
    const firstCheck = tagList.querySelector('input');
    openDialog(tagsModal, firstCheck || tagName);
  }

  function setTagDialogBusy(busy) {
    libraryBusy = busy;
    tagsModal.querySelectorAll('button, input, select').forEach(control => {
      control.disabled = busy;
    });
    editMode.disabled = busy || !editableTags().length;
    updateLibraryTools();
  }

  tagForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (libraryBusy) return;
    const name = tagName.value.trim();
    if (!name) {
      tagFeedback.textContent = 'Введите название тега';
      return;
    }
    tagFeedback.textContent = '';
    setTagDialogBusy(true);
    try {
      if (editingTag) {
        const old = tagOriginal.value;
        const tag = await library.renameTag(old, name);
        refreshRenamedTag(old, tag);
        setTagMode(false);
        showToast('Название тега сохранено');
      } else {
        const tag = await library.addTag(name);
        if (tagTrack || pickingAlbumTags) selectedTags.add(tag);
        tagName.value = '';
      }
      renderTagList();
    } catch (error) {
      tagFeedback.textContent = error.message;
    } finally {
      setTagDialogBusy(false);
      tagName.focus();
    }
  });

  byId('save-track-tags').addEventListener('click', async () => {
    if (libraryBusy) return;
    if (pickingAlbumTags) {
      setAlbumTags([...selectedTags]);
      closeDialog(tagsModal);
      return;
    }
    if (!tagTrack) return;
    const id = tagTrack.id;
    tagFeedback.textContent = '';
    setTagDialogBusy(true);
    try {
      await library.setTrackTags(id, [...selectedTags]);
      closeDialog(tagsModal, true);
      renderCurrentSidebarView();
    } catch (error) {
      tagFeedback.textContent = error.message;
    } finally {
      setTagDialogBusy(false);
      if (tagsModal.classList.contains('active')) {
        byId('save-track-tags').focus();
      } else {
        const tagButton = drumButtons.find(({row}) => row.dataset.trackId === id)?.tags;
        (tagButton || (tagFilter.hidden ? sidebarToggle : tagFilter)).focus();
      }
    }
  });

  fileInput.addEventListener('change', () => {
    const files = Array.from(fileInput.files);
    const target = uploadTargetAlbumId;
    fileInput.value = '';
    uploadTargetAlbumId = null;
    if (target && files.length) handleFiles(files, target);
  });
  fileInput.addEventListener('cancel', () => { uploadTargetAlbumId = null; });

  async function handleFiles(files, target) {
    if (!libraryReady || libraryBusy) return;
    const queueWasEmpty = !audioEngine.playlist.length;
    libraryBusy = true;
    updateLibraryTools();
    let saved = 0;
    try {
      for (const [index, file] of files.entries()) {
        libraryStatus.textContent = `Загрузка ${index + 1} из ${files.length}…`;
        try {
          await library.upload(target, file);
          saved++;
        } catch (error) {
          showToast(`${file.name} · ${error.message}`);
        }
      }
      if (saved) {
        tagFilter.value = '';
        if (queueWasEmpty && !audioEngine.isPlaying) {
          audioEngine.currentAlbumId = target;
          audioEngine.playlist = [...audioEngine.getAlbum(target).tracks];
          audioEngine.currentIndex = 0;
        }
        selectedLibraryAlbumId = managing() && target === 'loose' ? selectedLibraryAlbumId : target;
        switchSidebarTab(managing() ? 'albums' : 'tracks');
        if (audioEngine.getCurrentTrack()?.id !== usePlayer.getState().trackId) updateTrackUI(audioEngine.getCurrentTrack());
        showToast(`Добавлено треков: ${saved}`);
      }
    } finally {
      libraryBusy = false;
      libraryStatus.textContent = '';
      updateLibraryTools();
    }
  }

  const menu = byId('track-menu');
  const trackForm = trackModal.querySelector('form');
  const trackSubmit = trackForm.querySelector('[type=submit]');
  const trackFeedback = trackForm.querySelector('.form-feedback');
  let copiedId, menuTrack, destination, origin;

  function closeTrackMenu(restore = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    if (restore) origin?.focus({preventScroll: true});
  }

  appSidebar.addEventListener('contextmenu', event => {
    const row = event.target.closest('.drum-item');
    const card = event.target.closest('#gallery-stage .square-cover');
    if (!row && !card && !event.target.closest('.drum-stage')) return;
    if (libraryBusy || !libraryReady) return;
    event.preventDefault();
    openItemMenu(row, card, null, event);
  });
  function openItemMenu(row, card, trigger, event) {
    if (libraryBusy || !libraryReady) return;
    const tracks = audioEngine.getAllTracks();
    menuTrack = row && tracks.find(t => t.id === row.dataset.trackId);
    destination = menuTrack?.albumId || card?.dataset.albumId ||
      (currentSidebarTab !== 'queue' && selectedLibraryAlbumId) ||
      (audioEngine.albums.length === 1 && audioEngine.albums[0].id);
    if (!destination) return;
    showOptions(null);
    origin = trigger || row?.querySelector('.drum-item-play') || card || sidebarToggle;
    for (const button of menu.children) {
      const action = button.dataset.action;
      button.hidden = !menuTrack && !['paste', 'edit', 'delete'].includes(action);
      if (!menuTrack && !card) button.hidden = action !== 'paste';
      if (action === 'move') button.disabled = destination === 'loose' && !audioEngine.albums.length;
      if (action === 'paste') button.disabled = !tracks.some(t => t.id === copiedId);
    }
    menu.hidden = false;
    const bounds = origin.getBoundingClientRect();
    const x = event?.clientX || bounds.left;
    const y = event?.clientY || bounds.bottom;
    menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
    menu.querySelector('button:not([hidden]):enabled')?.focus({preventScroll: true});
  }
  document.addEventListener('pointerdown', e => {
    if (!menu.contains(e.target)) closeTrackMenu();
  });
  document.addEventListener('scroll', e => {
    if (!menu.contains(e.target)) closeTrackMenu();
  }, true);
  window.addEventListener('resize', () => closeTrackMenu());
  window.addEventListener('blur', () => closeTrackMenu());
  document.addEventListener('keydown', e => {
    if (menu.hidden) return;
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') closeTrackMenu(true);
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const items = [...menu.querySelectorAll('button:not([hidden]):enabled')];
      const next = items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
      items[next % items.length]?.focus();
      if (next < 0) items.at(-1)?.focus();
    }
  });

  menu.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.action;
    if (!action || libraryBusy) return;
    closeTrackMenu(true);
    if (action === 'paste') return saveTrack('copy', copiedId, {targetAlbumId: destination});
    if (!menuTrack) {
      const album = audioEngine.getAlbum(destination);
      return action === 'edit' ? openAlbumDialog(album) : deleteLibraryAlbum(album);
    }
    if (action === 'copy') {
      copiedId = menuTrack.id;
      return showToast('Трек скопирован');
    }
    if (action === 'move') return openMoveTracks(destination, menuTrack.id);
    const edit = action === 'edit';
    trackForm.dataset.action = action;
    byId('track-heading').textContent = edit ? 'Изменить трек' : 'Удалить трек?';
    trackForm.querySelector('.form-group').hidden = !edit;
    byId('track-name').required = edit;
    byId('track-name').value = menuTrack.title;
    byId('track-performer').value = menuTrack.artist || '';
    byId('track-warning').hidden = edit;
    byId('track-warning').textContent = '«' + menuTrack.title + '» исчезнет из медиатеки и очереди. Файл останется в архиве.';
    trackSubmit.textContent = edit ? 'Сохранить' : 'Удалить';
    trackFeedback.textContent = '';
    openDialog(trackModal, edit ? byId('track-name') : trackForm.querySelector('[data-close]'));
  });
  trackForm.addEventListener('submit', event => {
    event.preventDefault();
    saveTrack(trackForm.dataset.action, menuTrack.id, {
      title: byId('track-name').value, artist: byId('track-performer').value
    });
  });

  async function saveTrack(action, id, fields) {
    if (libraryBusy) return;
    const before = audioEngine.getCurrentTrack()?.id;
    trackSubmit.disabled = libraryBusy = true;
    updateLibraryTools();
    try {
      await library.changeTrack(action, id, fields);
      if (action === 'delete' && copiedId === id) copiedId = null;
      if (action !== 'copy') closeDialog(trackModal, true);
      const current = audioEngine.getCurrentTrack();
      updateTrackUI(current, Boolean(current && current.id === before));
      if (action === 'copy') {
        selectedLibraryAlbumId = fields.targetAlbumId;
        tagFilter.value = '';
        switchSidebarTab(managing() ? 'albums' : 'tracks');
        drumButtons.at(-1)?.row.scrollIntoView({block: 'nearest'});
      } else {
        renderCurrentSidebarView();
      }
      showToast({edit: 'Изменения сохранены', delete: 'Трек удалён', copy: 'Трек вставлен'}[action]);
    } catch (error) {
      if (action === 'copy') showToast(error.message);
      else trackFeedback.textContent = error.message;
    } finally {
      trackSubmit.disabled = libraryBusy = false;
      updateLibraryTools();
    }
  }

  const moveForm = moveModal.querySelector('form');
  const moveList = moveModal.querySelector('.move-track-list');
  const moveTarget = byId('move-target-album');
  const moveAll = byId('move-select-all');
  const moveSelectionBar = moveModal.querySelector('.move-selection');
  const moveSearch = byId('move-search');
  const moveFeedback = moveModal.querySelector('.move-feedback');
  const moveSubmit = moveForm.querySelector('[type=submit]');
  const highlight = document.createElement('i');
  highlight.className = 'move-highlight';
  highlight.setAttribute('aria-hidden', 'true');
  const plurals = new Intl.PluralRules('ru');
  const trackWords = {one: 'трек', few: 'трека', many: 'треков'};

  function moveOption(album) {
    const label = document.createElement('label');
    label.className = 'move-option';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'destination';
    radio.value = album.id;
    const cover = document.createElement('span');
    cover.className = 'track-thumb';
    cover.setAttribute('aria-hidden', 'true');
    if (album.id === 'loose') {
      cover.classList.add('unassigned-cover');
      cover.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="17" cy="15.5" rx="3" ry="2.5"/></svg>';
    } else {
      setSleeve(cover, album);
      if (album.coverUrl) {
        const image = new Image();
        image.alt = '';
        image.loading = 'lazy';
        image.src = album.coverUrl;
        cover.append(image);
      }
    }
    const details = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = label.title = album.title;
    const count = document.createElement('small');
    const n = album.tracks.length;
    count.textContent = n + ' ' + trackWords[plurals.select(n)];
    details.append(title, count);
    label.append(cover, details, radio);
    return label;
  }

  function showDestination(animate = false) {
    const option = moveTarget.querySelector('input:checked')?.parentElement;
    if (!option) return highlight.remove();
    if (highlight.parentElement === option) return;
    const previous = animate && highlight.isConnected && highlight.getBoundingClientRect();
    option.prepend(highlight);
    if (previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const current = option.getBoundingClientRect();
      highlight.getAnimations().forEach(animation => animation.cancel());
      highlight.animate([
        {transform: 'translate(' + (previous.left - current.left) + 'px,' + (previous.top - current.top) + 'px)'},
        {transform: 'none'}
      ], {duration: 280, easing: 'cubic-bezier(.22,.85,.25,1)'});
    }
  }

  function pendingMoves() {
    const target = moveTarget.querySelector('input:checked')?.value;
    return [...moveList.querySelectorAll('input:checked')].filter(input => input.dataset.source !== target);
  }

  function updateMoveState() {
    const total = moveList.childElementCount;
    const count = moveList.querySelectorAll('input:checked').length;
    moveAll.checked = count > 0 && count === total;
    moveAll.indeterminate = count > 0 && count < total;
    byId('move-count').textContent = 'Выбрано ' + count + ' из ' + total;
    const target = moveTarget.querySelector('input:checked');
    const moving = pendingMoves().length;
    moveSubmit.disabled = !target || !moving;
    moveSubmit.textContent = moving && !moveSelectionBar.hidden ? 'Переместить (' + moving + ')' : 'Переместить';
    moveFeedback.textContent = !total ? 'Нет треков для переноса.' :
      !moveTarget.childElementCount ? 'Сначала создайте альбом.' :
      !target ? 'Альбомы не найдены.' :
      count && !moving ? 'Выбранные треки уже здесь.' : '';
  }

  function filterDestinations() {
    const query = moveSearch.value.trim().toLowerCase();
    for (const option of moveTarget.children) {
      option.hidden = !option.title.toLowerCase().includes(query);
      if (option.hidden) option.querySelector('input').checked = false;
    }
    if (!moveTarget.querySelector('input:checked')) {
      const first = moveTarget.querySelector('label:not([hidden]) input');
      if (first) first.checked = true;
    }
    moveTarget.scrollTop = 0;
    moveTarget.querySelector('input:checked')?.parentElement.scrollIntoView({block: 'nearest'});
    showDestination();
    updateMoveState();
  }

  moveSearch.addEventListener('input', filterDestinations);
  moveTarget.addEventListener('change', () => { showDestination(true); updateMoveState(); });
  moveAll.addEventListener('change', () => {
    moveList.querySelectorAll('input').forEach(input => input.checked = moveAll.checked);
    updateMoveState();
  });
  moveList.addEventListener('change', updateMoveState);

  function openMoveTracks(sourceAlbumId = selectedLibraryAlbumId, trackId = null) {
    const tracks = trackId ? audioEngine.getAllTracks().filter(t => t.id === trackId) : drumItems;
    moveSelectionBar.hidden = Boolean(trackId);
    byId('move-tracks-title').textContent = trackId ? 'Переместить трек' : 'Переместить треки';
    moveList.replaceChildren();
    for (const track of tracks) {
      const label = document.createElement(trackId ? 'div' : 'label');
      label.className = 'move-track-row';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'track';
      checkbox.value = track.id;
      checkbox.dataset.source = track.albumId;
      checkbox.hidden = Boolean(trackId);
      checkbox.checked = Boolean(trackId) || (managing() && selection.has(track.id));
      const details = document.createElement('span');
      const title = document.createElement('strong');
      title.textContent = track.title;
      const album = document.createElement('small');
      album.textContent = [track.artist, track.albumTitle].filter(Boolean).join(' · ');
      details.append(title, album);
      label.append(checkbox, details);
      moveList.append(label);
    }
    const destinations = [...audioEngine.albums, audioEngine.loose].filter(a => a.id !== sourceAlbumId);
    moveTarget.replaceChildren(...destinations.map(moveOption));
    moveSearch.value = '';
    moveSearch.hidden = destinations.length < 7;
    filterDestinations();
    openDialog(moveModal, moveModal.querySelector('.modal-close-btn'));
    moveList.scrollTop = moveTarget.scrollTop = moveModal.querySelector('.move-body').scrollTop = 0;
  }
  moveLibraryBtn.addEventListener('click', () => openMoveTracks());

  async function deleteLibraryAlbum(album) {
    const archive = library.mode === 'browser' ? 'Треки будут сохранены в архиве браузера.' : 'Его папка и файлы будут сохранены в library/.trash.';
    if (!window.confirm(`Удалить альбом «${album.title}» из медиатеки?\n\nТреков: ${album.tracks.length}. ${archive}`)) return;
    libraryBusy = true;
    updateLibraryTools();
    try {
      await library.deleteAlbum(album.id);
      drafts.delete(album.id);
      if (selectedLibraryAlbumId === album.id) selectedLibraryAlbumId = '';
      updateTrackUI(audioEngine.getCurrentTrack());
      renderCurrentSidebarView();
      showToast(`Альбом «${album.title}» удалён из медиатеки`);
    } catch (error) { showToast(error.message); }
    finally { libraryBusy = false; updateLibraryTools(); }
  }
  moveForm.addEventListener('submit', async e => {
    e.preventDefault();
    const ids = pendingMoves().map(input => input.value);
    const targetId = moveTarget.querySelector('input:checked')?.value;
    if (!targetId || !ids.length || libraryBusy || !libraryReady) return;
    libraryBusy = true;
    updateLibraryTools();
    moveForm.querySelectorAll('button, input').forEach(el => el.disabled = true);
    moveFeedback.textContent = 'Перемещение файлов…';
    try {
      await library.move(ids, targetId);
      tagFilter.value = '';
      selectedLibraryAlbumId = managing() && targetId === 'loose' ? selectedLibraryAlbumId : targetId;
      closeDialog(moveModal, true);
      switchSidebarTab(managing() ? 'albums' : 'tracks');
      showToast(`Перемещено треков: ${ids.length}`);
      (managing() ? byId('manage-upload') : albumSelect.hidden ? sidebarTabs[1] : albumSelect).focus();
    } catch (error) { moveFeedback.textContent = error.message; }
    finally {
      libraryBusy = false;
      moveForm.querySelectorAll('button, input').forEach(el => el.disabled = false);
      updateLibraryTools();
    }
  });

  const timeline = bindTimeline(audioEngine);

  function updateTrackUI(track, preserveTime = false) {
    updateAlbumArtwork(track);
    usePlayer.setState({trackId:track?.id || '',title:track?.title || (centerId ? 'Альбом пуст' : 'Выберите трек в медиатеке'),artist:track?.artist || ''})
    if (preserveTime) return;
    timeline.loadTrack(track);

    const index = drumItems.findIndex(item => item.id === track?.id);
    if (index >= 0) {
      activeDrumIndex = index;
      drumButtons[index].row.scrollIntoView({block: 'nearest'});
    }
    updateDrumLayout();
  }

  function updatePlayButton(playing) {
    timeline.setPlaying(playing);
    if (playing) updateAlbumArtwork();
    usePlayer.setState({playing})
    const label = playing ? 'Пауза' : 'Воспроизвести';
    const cover = byId('cover-play');
    if (cover && !managing()) {
      cover.title = label;
      cover.setAttribute('aria-label', label);
    }
  }

  audioEngine.onError = showToast;
  audioEngine.onTrackChange = track => updateTrackUI(track);
  audioEngine.onPlayStateChange = updatePlayButton;

  function toggleUI() {
    const hidden = appContainer.classList.toggle('ui-hidden');
    if (hidden) showOptions(null);
    appContainer.inert = hidden;
    showUiBtn.hidden = !hidden;
    (hidden ? showUiBtn : sidebarToggle).focus();
  }

  showUiBtn.addEventListener('click', toggleUI);
  fullscreenBtn.hidden = !document.fullscreenEnabled;
  fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenEnabled) return;
    const result = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    result.catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    const label = document.fullscreenElement ? 'Выйти из полного экрана' : 'Полный экран';
    fullscreenBtn.setAttribute('aria-label', label);
    fullscreenBtn.title = `${label} (F)`;
  });
  byId('btn-info').addEventListener('click', () => openDialog(infoModal, byId('modal-close')));

  window.addEventListener('keydown', event => {
    const dialog = document.querySelector('.modal-overlay.active:not([inert])');
    if (dialog) {
      if (event.key === 'Escape') closeDialog(dialog);
      return;
    }
    if (event.key === 'Escape') {
      const options = document.querySelector('details.options[open]');
      if (options) {
        options.open = false;
        options.querySelector('summary').focus();
      } else if (downloadsOpen()) {
        showDownloads(false);
      } else if (managing()) {
        if (!desktop.matches && mobilePanel !== -1) {
          panelButtons[mobilePanel].focus();
          mobilePanel = -1;
          animateLayout(refreshPanels);
        } else closeManager();
      } else if (tracksOpen()) {
        backFromTracks();
      } else if (!desktop.matches && !appSidebar.inert) {
        setSidebarOpen(false);
        sidebarToggle.focus();
      }
      return;
    }
    if (downloadsOpen()) return;
    if (managing()) {
      if (byId('album-gallery').inert || event.target.closest('input, textarea, select') || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        stepAlbum(event.key === 'ArrowLeft' ? -1 : 1);
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, select, textarea')) return;
    if (['Space', 'Enter'].includes(event.code) && event.target.closest('button, summary')) return;

    if (['ArrowLeft', 'ArrowRight'].includes(event.code) && !tracksOpen() && !appContainer.inert &&
        (desktop.matches || appSidebar.inert) && !event.target.closest('.options')) {
      event.preventDefault();
      stepAlbum(event.code === 'ArrowLeft' ? -1 : 1);
    } else if (event.code === 'Space') {
      event.preventDefault();
      playBtn.click();
    } else if (event.code === 'KeyH' && !event.repeat) {
      toggleUI();
    } else if (event.code === 'KeyM' && !event.repeat) {
      volumeBtn.click();
    } else if (event.code === 'KeyF' && !event.repeat) {
      fullscreenBtn.click();
    } else if (!appContainer.inert && !appSidebar.inert && currentSidebarTab !== 'albums' &&
        !event.target.closest('.options')) {
      if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
        event.preventDefault();
        spinDrum(event.code === 'ArrowUp' ? -1 : 1);
      } else if (event.code === 'Enter') {
        selectDrumTrack(activeDrumIndex);
      }
    }
  });

  switchSidebarTab('tracks');
  setSidebarOpen(desktop.matches);
  libraryStatus.textContent = 'Подключение медиатеки…';
  renderCurrentSidebarView();
  try {
    await library.init();
    libraryReady = true;
    libraryStatus.textContent = '';
    renderCurrentSidebarView();
    updateTrackUI(audioEngine.getCurrentTrack());
  } catch (error) {
    libraryStatus.textContent = error.message;
  }
}
