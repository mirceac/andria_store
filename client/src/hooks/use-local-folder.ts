import { useEffect, useRef, useState } from "react";
import { makeLocalGalleryItems, readLocalFolder, readSelectedFiles, type LocalDirectoryHandle } from "@/lib/local-folder";
import type { Category } from "@/lib/category-tree";
import type { GalleryItem } from "@/lib/gallery-media";

type Folder = { name: string; handle: LocalDirectoryHandle | null; categories: Category[]; items: GalleryItem[] };
type FolderPickerWindow = Window & { showDirectoryPicker?: () => Promise<LocalDirectoryHandle> };

export function useLocalFolder(userId: number | undefined) {
  const [folder, setFolder] = useState<Folder | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const directoryInput = useRef<HTMLInputElement | null>(null);
  const filesInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => () => {
    folder?.items.forEach((item) => URL.revokeObjectURL(item.fullUrl));
  }, [folder]);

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
      setFolder({ name, handle: null, categories: contents.categories, items });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read the selected files.");
    }
  }

  async function load(choose: boolean) {
    if (!userId) return;
    const request = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const handle = choose ? await (window as FolderPickerWindow).showDirectoryPicker!() : folder?.handle;
      if (!handle) throw new Error("Choose a folder first.");
      const contents = await readLocalFolder(handle);
      if (request !== generation.current) return;
      const items = makeLocalGalleryItems(contents, userId);
      setFolder({ name: handle.name, handle, categories: contents.categories, items });
    } catch (err) {
      if (request === generation.current && !(err instanceof DOMException && err.name === "AbortError")) {
        setError(err instanceof Error ? err.message : "Unable to read the folder.");
      }
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }

  return {
    folder, loading, error, supported, chooseFolder, refresh: () => load(false),
    directoryInput, filesInput, selectFiles, chooseFiles: () => filesInput.current?.click(),
  };
}
