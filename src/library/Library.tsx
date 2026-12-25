import { TracksPanel } from "./TracksPanel";
import { LibraryHeader } from "./LibraryHeader";
import { AlbumSettings } from "./AlbumSettings";
import { AlbumGallery } from "./AlbumGallery";
import { TrackPane } from "./TrackPane";

export function Library() {
  return (
    <div
      role="region"
      className="app-sidebar"
      id="app-sidebar"
      aria-label="Список треков"
      inert
    >
      <LibraryHeader />
      <TracksPanel />
      <div className="sidebar-content-scroll">
        <AlbumSettings />
        <AlbumGallery />
        <TrackPane />
      </div>
      <input type="file" id="file-input" accept="audio/*" multiple hidden />
    </div>
  );
}
