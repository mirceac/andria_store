import type { SelectProduct } from "@db/schema";
import type { Category } from "@/lib/category-tree";
import type { GalleryItem, GalleryMediaKind } from "@/lib/gallery-media";

type LocalFileHandle = {
  kind: "file";
  getFile(): Promise<File>;
};

export type LocalDirectoryHandle = {
  kind: "directory";
  name: string;
  values(): AsyncIterableIterator<LocalDirectoryHandle | LocalFileHandle>;
};

type LocalFile = { file: File; categoryId: number | null; kind: GalleryMediaKind };
export type LocalFolderContents = { categories: Category[]; files: LocalFile[] };

function mediaKind(file: File): GalleryMediaKind | null {
  if (file.type.startsWith("image/") || /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(file.name)) return "image";
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf";
  if (/\.(mp4|m4v|webm|mov|ogv|ogg)$/i.test(file.name)) return "video";
  return null;
}

export async function readLocalFolder(root: LocalDirectoryHandle): Promise<LocalFolderContents> {
  const categories: Category[] = [];
  const files: LocalFile[] = [];

  async function visit(directory: LocalDirectoryHandle, parentId: number | null) {
    for await (const entry of directory.values()) {
      if (entry.kind === "directory") {
        const id = categories.length + 1;
        categories.push({ id, name: entry.name, parent_id: parentId, description: null, created_at: "" });
        await visit(entry, id);
      } else if (entry.kind === "file") {
        const file = await entry.getFile();
        const kind = mediaKind(file);
        if (kind) files.push({ file, categoryId: parentId, kind });
      }
    }
  }

  await visit(root, null);
  return { categories, files };
}

export function readSelectedFiles(selected: File[]): { name: string; contents: LocalFolderContents } {
  const categories: Category[] = [];
  const files: LocalFile[] = [];
  const directories = new Map<string, number>();
  const name = selected[0]?.webkitRelativePath?.split("/")[0] || "Selected files";

  for (const file of selected) {
    const parts = file.webkitRelativePath ? file.webkitRelativePath.split("/").slice(1, -1) : [];
    let parentId: number | null = null;
    let path = "";
    for (const part of parts) {
      path += `/${part}`;
      let id = directories.get(path);
      if (id === undefined) {
        id = categories.length + 1;
        directories.set(path, id);
        categories.push({ id, name: part, parent_id: parentId, description: null, created_at: "" });
      }
      parentId = id;
    }
    const kind = mediaKind(file);
    if (kind) files.push({ file, categoryId: parentId, kind });
  }
  return { name, contents: { categories, files } };
}

export function makeLocalGalleryItems(contents: LocalFolderContents, userId: number): GalleryItem[] {
  const items: GalleryItem[] = [];
  try {
    contents.files.forEach(({ file, categoryId, kind }, index) => {
      const url = URL.createObjectURL(file);
      const product: SelectProduct = {
        id: index + 1, name: file.name, description: null, price: "0", stock: 0,
        category_id: categoryId, user_id: userId, is_public: false,
        image_file: null, image_data: null, pdf_file: null, pdf_data: null, storage_url: null,
        has_physical_variant: false, physical_price: null, hidden: false,
        created_at: new Date(file.lastModified), updated_at: new Date(file.lastModified),
      };
      items.push({ product, kind, thumbUrl: url, fullUrl: url, isPrivate: true });
    });
    return items;
  } catch (error) {
    items.forEach((item) => URL.revokeObjectURL(item.fullUrl));
    throw error;
  }
}
