import { create } from "zustand";

interface Album {
  id: string;
  title: string;
  artist?: string;
  description?: string;
  tags?: string[];
}

interface Search {
  query: string;
  albums: Album[];
  select: (id: string) => void;
}

export const useSearch = create<Search>(() => ({
  query: "",
  albums: [],
  select: () => {},
}));

export function AlbumResults() {
  const { query, albums, select } = useSearch();
  const matches = query ? albums.filter(album =>
    [album.title, album.artist, album.description, ...(album.tags ?? [])]
      .some(field => field?.toLowerCase().includes(query))
  ) : [];

  return (
    <div className="albums-grid-view" id="albums-grid-view" hidden={!query}>
      {matches.map(album => (
        <button key={album.id} onClick={() => select(album.id)}>
          {album.title}
        </button>
      ))}
      {query && !matches.length && (
        <div className="drum-empty"><strong>Ничего не найдено</strong></div>
      )}
    </div>
  );
}

type Toast = { id: number; message: string };
const useToasts = create<Toast[]>(() => []);
let sequence = 0;

export function showToast(message: string) {
  const id = ++sequence;
  useToasts.setState(items => [...items, { id, message }], true);
  setTimeout(() => {
    useToasts.setState(items => items.filter(item => item.id !== id), true);
  }, 3200);
}

export function Toasts() {
  const items = useToasts();
  return (
    <div className="toast-container" id="toast-container" aria-live="polite">
      {items.map(({ id, message }) => <div className="toast" key={id}>{message}</div>)}
    </div>
  );
}
