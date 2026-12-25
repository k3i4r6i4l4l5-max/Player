import { Header } from "./header/Header";
import { CoverClock } from "./player/CoverClock";
import { PlayerCard } from "./player/PlayerCard";
import { Library } from "./library/Library";
import { AlbumDialog } from "./dialogs/AlbumDialog";
import { TagsDialog } from "./dialogs/TagsDialog";
import { UploadDialog } from "./dialogs/UploadDialog";
import { DownloadsDialog } from "./dialogs/DownloadsDialog";
import { ShortcutsDialog } from "./dialogs/ShortcutsDialog";
import { TrackMenu } from "./library/TrackMenu";
import { TrackDialog } from "./dialogs/TrackDialog";
import { Toasts } from "./feedback/Toasts";

export function App() {
  return (
    <>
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
      <AlbumDialog />
      <TagsDialog />
      <UploadDialog />
      <DownloadsDialog />
      <ShortcutsDialog />
      <TrackMenu />
      <TrackDialog />
      <Toasts />
    </>
  );
}
