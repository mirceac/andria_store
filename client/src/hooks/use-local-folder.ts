import { useEffect, useRef, useState } from "react";
import { makeLocalGalleryItems, readLocalFolder, type LocalDirectoryHandle } from "@/lib/local-folder";
import type { Category } from "@/lib/category-tree";
import type { GalleryItem } from "@/lib/gallery-media";

type Folder = { handle: LocalDirectoryHandle; categories: Category[]; items: GalleryItem[] };
type FolderPickerWindow = Window & { showDirectoryPicker?: () => Promise<LocalDirectoryHandle> };

export function useLocalFolder(userId: number | undefined) {
  const [folder, setFolder] = useState<Folder | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);

  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => () => {
    folder?.items.forEach((item) => URL.revokeObjectURL(item.fullUrl));
  }, [folder]);

  const supported = typeof window !== "undefined" && typeof (window as FolderPickerWindow).showDirectoryPicker === "function";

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
      setFolder({ handle, categories: contents.categories, items });
    } catch (err) {
      if (request === generation.current && !(err instanceof DOMException && err.name === "AbortError")) {
        setError(err instanceof Error ? err.message : "Unable to read the folder.");
      }
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }

  return { folder, loading, error, supported, chooseFolder: () => load(true), refresh: () => load(false) };
}
