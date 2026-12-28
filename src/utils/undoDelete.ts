import { Collection, deleteCollection, deleteSong, getSongCollectionIds, restoreCollection, restoreSong, Song } from '../db/Database';
import { emitLibraryChanged } from './libraryEvents';

/** Deletes a collection, not its songs, and offers Undo. */
export async function deleteCollectionWithUndo(collection: Collection, showUndo: (message: string, onUndo: () => void) => void) {
  const id = collection.id as number;
  await deleteCollection(id);
  emitLibraryChanged();
  showUndo(`Deleted "${collection.name}"`, async () => {
    await restoreCollection(id);
    emitLibraryChanged();
  });
}

/**
 * Deletes a song and offers Undo. The song and its collections are kept in memory, so Undo puts them back
 * under the same id. `showUndo` is the toast's function.
 */
export async function deleteWithUndo(song: Song, showUndo: (message: string, onUndo: () => void) => void) {
  const collectionIds = await getSongCollectionIds(song.id as number);
  await deleteSong(song.id as number);
  emitLibraryChanged();
  showUndo(`Deleted "${song.title}"`, async () => {
    await restoreSong(song, collectionIds);
    emitLibraryChanged();
  });
}
