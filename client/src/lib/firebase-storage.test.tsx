import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  app: { name: "gallery-export" },
  auth: { authStateReady: () => Promise.resolve() },
  storage: {},
  initializeApp: vi.fn(),
  deleteApp: vi.fn(),
  initializeAuth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  ref: vi.fn(),
  list: vi.fn(),
  upload: vi.fn(),
  url: vi.fn(),
}));
vi.mock("firebase/app", () => ({ deleteApp: mocks.deleteApp, initializeApp: mocks.initializeApp }));
vi.mock("firebase/auth", () => ({
  browserPopupRedirectResolver: {}, inMemoryPersistence: {},
  initializeAuth: mocks.initializeAuth, signInWithPopup: mocks.signIn, signOut: mocks.signOut,
  GoogleAuthProvider: class { setCustomParameters = vi.fn(); },
}));
vi.mock("firebase/storage", () => ({
  getStorage: () => mocks.storage, ref: mocks.ref, list: mocks.list, uploadBytes: mocks.upload, getDownloadURL: mocks.url,
}));

import { connectFirebase, disconnectFirebase, firebaseImagePath, listFirebaseFolders, uploadFirebaseImage } from "./firebase-storage";

afterEach(() => { vi.restoreAllMocks(); });

it("uses the signed-in Firebase client to list and upload with image metadata", async () => {
  const config = { apiKey: "key", authDomain: "auth", projectId: "project", storageBucket: "bucket", appId: "app" };
  mocks.initializeApp.mockReturnValue(mocks.app);
  mocks.initializeAuth.mockReturnValue(mocks.auth);
  mocks.signIn.mockResolvedValue({ user: { email: "person@example.test" } });
  mocks.ref.mockImplementation((_storage, path) => ({ path }));
  mocks.list.mockResolvedValue({ prefixes: [{ name: "photos", fullPath: "andria/photos" }], nextPageToken: "next" });
  mocks.upload.mockResolvedValue({});
  mocks.url.mockResolvedValue("https://example.test/image");

  const connection = await connectFirebase(config);
  expect(connection.account).toBe("person@example.test");
  expect(mocks.initializeApp).toHaveBeenCalledWith(config, expect.stringMatching(/^gallery-export-/));
  expect(await listFirebaseFolders(connection, "andria")).toEqual({
    folders: [{ name: "photos", path: "andria/photos" }], nextPageToken: "next",
  });
  const file = new File(["image"], "photo.png");
  expect(await uploadFirebaseImage(connection, "andria/photo.png", file)).toBe("https://example.test/image");
  expect(mocks.upload).toHaveBeenCalledWith({ path: "andria/photo.png" }, file, { contentType: "image/png" });
  await disconnectFirebase(connection);
  expect(mocks.signOut).toHaveBeenCalledWith(mocks.auth);
  expect(mocks.deleteApp).toHaveBeenCalledWith(mocks.app);
});

it("cleans up the Firebase app if popup sign-in fails", async () => {
  mocks.initializeApp.mockReturnValue(mocks.app);
  mocks.initializeAuth.mockReturnValue(mocks.auth);
  mocks.signIn.mockRejectedValueOnce(new Error("Popup closed"));
  await expect(connectFirebase({ apiKey: "key", authDomain: "auth", projectId: "project", storageBucket: "bucket", appId: "app" })).rejects.toThrow("Popup closed");
  expect(mocks.deleteApp).toHaveBeenCalledWith(mocks.app);
});

it("uses the entered name without a generated prefix", () => {
  expect(firebaseImagePath("/andria/photos/", "My product.png")).toBe("andria/photos/My product.png");
  expect(firebaseImagePath("", "My product.png")).toBe("My product.png");
});

it("rejects names that would change the path or make the gallery misidentify the image", () => {
  expect(() => firebaseImagePath("andria", "other/photo.png")).toThrow("cannot contain");
  expect(() => firebaseImagePath("andria", "photo.pdf")).toThrow("PDF or video");
  expect(() => firebaseImagePath("andria", "photo.mp4")).toThrow("PDF or video");
});

it("keeps a PDF extension on exported PDF paths", () => {
  expect(firebaseImagePath("andria", "Plan", true)).toBe("andria/Plan.pdf");
  expect(firebaseImagePath("andria", "Plan.PDF", true)).toBe("andria/Plan.PDF");
  expect(() => firebaseImagePath("andria", "other/plan.pdf", true)).toThrow("cannot contain");
});

it("uploads PDFs with PDF metadata even when the browser omits the type", async () => {
  const connection = { app: mocks.app, auth: mocks.auth, storage: mocks.storage, account: "user" } as never;
  const file = new File(["pdf"], "plan.pdf");
  mocks.ref.mockImplementation((_storage, path) => ({ path }));
  mocks.upload.mockResolvedValue({});
  mocks.url.mockResolvedValue("https://example.test/plan.pdf");
  expect(await uploadFirebaseImage(connection, "andria/plan.pdf", file)).toBe("https://example.test/plan.pdf");
  expect(mocks.upload).toHaveBeenCalledWith({ path: "andria/plan.pdf" }, file, { contentType: "application/pdf" });
  const genericFile = new File(["pdf"], "plan.pdf", { type: "application/octet-stream" });
  await uploadFirebaseImage(connection, "andria/plan.pdf", genericFile);
  expect(mocks.upload).toHaveBeenLastCalledWith({ path: "andria/plan.pdf" }, genericFile, { contentType: "application/pdf" });
});
