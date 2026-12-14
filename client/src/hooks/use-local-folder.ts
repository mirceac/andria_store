import { useEffect, useRef, useState } from "react";
import { makeLocalGalleryItems, readLocalFolder, readSelectedFiles, type LocalDirectoryHandle } from "@/lib/local-folder";
import type { Category } from "@/lib/category-tree";
import type { GalleryItem } from "@/lib/gallery-media";

// `id` changes per load, not per batch, so views can tell a new folder from more items of the same one
type Folder = { id: number; name: string; handle: LocalDirectoryHandle | null; categories: Category[]; items: GalleryItem[] };
type FolderPickerWindow = Window & { showDirectoryPicker?: () => Promise<LocalDirectoryHandle> };

export function useLocalFolder(userId: number | undefined) {
  const [folder, setFolder] = useState<Folder | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const generation = useRef(0);
  const itemsRef = useRef<GalleryItem[]>([]);
  const directoryInput = useRef<HTMLInputElement | null>(null);
  const filesInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => { generation.current++; }, []);
  const revokeAll = () => {
    itemsRef.current.forEach((item) => URL.revokeObjectURL(item.fullUrl));
    itemsRef.current = [];
  };
  useEffect(() => revokeAll, []);

  const hasDirectoryPicker = typeof window !== "undefined" && typeof (window as FolderPickerWindow).showDirectoryPicker === "function";
  const supported = hasDirectoryPicker || (typeof document !== "undefined" && "webkitdirectory" in document.createElement("input"));

  function chooseFolder() {
    if (hasDirectoryPicker) return load(true);
    directoryInput.current?.click();
  }

  function selectFiles(files: FileList | null) {
    if (!userId || !files?.length) return;
    generation.current++;
    setLoading(false);
    setError(null);
    try {
      const { name, contents } = readSelectedFiles(Array.from(files));
      const items = makeLocalGalleryItems(contents, userId);
      revokeAll();
      itemsRef.current = items;
      setProgress(null);
      setFolder({ id: generation.current, name, handle: null, categories: contents.categories, items });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read the selected files.");
    }
  }

  async function load(choose: boolean) {
    if (!userId) return;
    const request = ++generation.current;
    setLoading(true);
    setError(null);
    setProgress(null);
    try {
      const handle = choose ? await (window as FolderPickerWindow).showDirectoryPicker!() : folder?.handle;
      if (!handle) throw new Error("Choose a folder first.");
      let first = true;
      let items: GalleryItem[] = [];
      await readLocalFolder(handle, (batch) => {
        if (request !== generation.current) return;
        const created = makeLocalGalleryItems(batch, userId, items.length + 1);
        if (first) {
          revokeAll();
          items = created;
        } else {
          items = [...items, ...created];
        }
        itemsRef.current = items;
        const snapshot = items;
        const isFirst = first;
        first = false;
        setProgress(batch.progress);
        setFolder((current) => ({
          id: isFirst || !current ? request : current.id,
          name: handle.name,
          handle,
          categories: batch.categories,
          items: snapshot,
        }));
      }, () => request !== generation.current);
      if (request === generation.current && first) {
        revokeAll();
        setFolder({ id: request, name: handle.name, handle, categories: [], items: [] });
      }
    } catch (err) {
      if (request === generation.current && !(err instanceof DOMException && err.name === "AbortError")) {
        setError(err instanceof Error ? err.message : "Unable to read the folder.");
      }
    } finally {
      if (request === generation.current) {
        setLoading(false);
        setProgress(null);
      }
    }
  }

  return {
    folder, loading, progress, error, supported, chooseFolder, refresh: () => load(false),
    directoryInput, filesInput, selectFiles, chooseFiles: () => filesInput.current?.click(),
  };
}
