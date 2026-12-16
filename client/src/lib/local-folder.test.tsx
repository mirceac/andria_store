import { expect, it, vi } from "vitest";
import { makeLocalGalleryItems, readLocalFolder, readSelectedFiles, type LocalDirectoryHandle } from "./local-folder";

it("reconstructs folders from relative paths and keeps individually selected photos at the root", () => {
  const file = (name: string, path: string, type: string) => {
    const result = new File(["content"], name, { type });
    Object.defineProperty(result, "webkitRelativePath", { value: path });
    return result;
  };
  const result = readSelectedFiles([
    file("cover.jpg", "Portfolio/cover.jpg", "image/jpeg"),
    file("plan.pdf", "Portfolio/Designs/Plans/plan.pdf", "application/pdf"),
    file("photo.png", "Portfolio/Designs/photo.png", "image/png"),
    file("note.txt", "Portfolio/Designs/note.txt", "text/plain"),
  ]);
  expect(result.name).toBe("Portfolio");
  expect(result.contents.categories.map(({ name, parent_id }) => [name, parent_id])).toEqual([["Designs", null], ["Plans", 1]]);
  expect(result.contents.files.map(({ file, categoryId }) => [file.name, categoryId])).toEqual([
    ["cover.jpg", null], ["plan.pdf", 2], ["photo.png", 1],
  ]);
  const flat = readSelectedFiles([file("phone.jpg", "", "image/jpeg")]);
  expect(flat.name).toBe("Selected files");
  expect(flat.contents.categories).toEqual([]);
  expect(flat.contents.files[0].categoryId).toBeNull();
});

it("preserves nested and empty directories, ignores unsupported files, and keeps root files uncategorised", async () => {
  const file = (name: string, type: string) => ({
    kind: "file" as const, name,
    getFile: async () => new File(["content"], name, { type, lastModified: 123 }),
  });
  const empty = { kind: "directory" as const, name: "Empty", async *values() {} };
  const nested = {
    kind: "directory" as const, name: "Plans",
    async *values() { yield empty; yield file("plan.pdf", "application/pdf"); yield file("notes.txt", "text/plain"); },
  };
  const root: LocalDirectoryHandle = {
    kind: "directory" as const, name: "Root",
    async *values() { yield file("cover.jpg", "image/jpeg"); yield nested; },
  };

  const contents = await readLocalFolder(root);
  expect(contents.categories.map(({ name, parent_id }) => [name, parent_id])).toEqual([["Plans", null], ["Empty", 1]]);
  expect(contents.files.map(({ file, categoryId, kind }) => [file.name, categoryId, kind])).toEqual([
    ["cover.jpg", null, "image"], ["plan.pdf", 1, "pdf"],
  ]);
  const create = vi.fn().mockReturnValueOnce("blob:cover").mockReturnValueOnce("blob:plan");
  const previous = URL.createObjectURL;
  URL.createObjectURL = create;
  try {
    const items = makeLocalGalleryItems(contents, 3);
    expect(items.map(({ fullUrl, isPrivate }) => [fullUrl, isPrivate])).toEqual([["blob:cover", true], ["blob:plan", true]]);
    expect(items[0].localFile).toBe(contents.files[0].file);
  } finally {
    URL.createObjectURL = previous;
  }
});
