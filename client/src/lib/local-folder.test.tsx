import { expect, it, vi } from "vitest";
import { makeLocalGalleryItems, readLocalFolder, type LocalDirectoryHandle } from "./local-folder";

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
  } finally {
    URL.createObjectURL = previous;
  }
});
