import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { browserPopupRedirectResolver, GoogleAuthProvider, inMemoryPersistence, initializeAuth, signInWithPopup, signOut } from "firebase/auth";
import { getDownloadURL, getStorage, list, ref, uploadBytes, type FirebaseStorage } from "firebase/storage";

export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  appId: string;
};

export type FirebaseConnection = {
  app: FirebaseApp;
  auth: ReturnType<typeof initializeAuth>;
  storage: FirebaseStorage;
  account: string;
};

export type PreparedFirebase = { app: FirebaseApp; auth: ReturnType<typeof initializeAuth>; storage: FirebaseStorage; ready: Promise<void> };

// Mobile browsers block popups that are not opened synchronously inside the tap handler.
// Firebase loads its popup resolver asynchronously, so initialize auth ahead of the click.
export function prepareFirebase(config: FirebaseWebConfig): PreparedFirebase {
  const app = initializeApp(config, `gallery-export-${crypto.randomUUID()}`);
  try {
    const auth = initializeAuth(app, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    const storage = getStorage(app);
    return { app, auth, storage, ready: auth.authStateReady().catch(() => undefined) };
  } catch (error) {
    void deleteApp(app).catch((cleanupError) => console.error("Firebase cleanup failed:", cleanupError));
    throw error;
  }
}

export async function discardFirebase(prepared: PreparedFirebase) {
  await deleteApp(prepared.app);
}

export async function connectFirebase(config: FirebaseWebConfig, prepared?: PreparedFirebase): Promise<FirebaseConnection> {
  const { app, auth, storage } = prepared ?? prepareFirebase(config);
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const result = await signInWithPopup(auth, provider);
    return { app, auth, storage, account: result.user.email ?? result.user.displayName ?? result.user.uid };
  } catch (error) {
    try {
      await deleteApp(app);
    } catch (cleanupError) {
      console.error("Firebase cleanup failed:", cleanupError);
    }
    throw error;
  }
}

export async function disconnectFirebase(connection: FirebaseConnection) {
  try {
    await signOut(connection.auth);
  } finally {
    await deleteApp(connection.app);
  }
}

export async function listFirebaseFolders(connection: FirebaseConnection, path: string, pageToken?: string) {
  const result = await list(ref(connection.storage, path), { maxResults: 100, pageToken });
  return { folders: result.prefixes.map((folder) => ({ name: folder.name, path: folder.fullPath })), nextPageToken: result.nextPageToken };
}

export function firebaseImageNameError(name: string, isPdf = false): string | null {
  if (!name.trim()) return "Enter a product name.";
  if (/[\\/]/.test(name)) return "Product names cannot contain / or \\.";
  if (!isPdf && /\.(pdf|mp4|m4v|webm|mov|ogv|ogg)$/i.test(name.trim())) {
    return "Use a name without a PDF or video extension for this image.";
  }
  return null;
}

export function firebaseImagePath(folder: string, name: string, isPdf = false) {
  const error = firebaseImageNameError(name, isPdf);
  if (error) throw new Error(error);
  const filename = isPdf && !/\.pdf$/i.test(name) ? `${name}.pdf` : name;
  return [folder.replace(/^\/+|\/+$/g, ""), filename].filter(Boolean).join("/");
}

export async function uploadFirebaseImage(connection: FirebaseConnection, path: string, file: File) {
  const image = ref(connection.storage, path);
  const extensions: Record<string, string> = {
    avif: "image/avif", bmp: "image/bmp", gif: "image/gif", jpeg: "image/jpeg",
    jpg: "image/jpeg", png: "image/png", svg: "image/svg+xml", webp: "image/webp", pdf: "application/pdf",
  };
  const contentType = file.type === "application/pdf" || (!file.type.startsWith("image/") && /\.pdf$/i.test(file.name))
    ? "application/pdf"
    : file.type || extensions[file.name.split(".").pop()?.toLowerCase() ?? ""];
  if (!contentType?.startsWith("image/") && contentType !== "application/pdf") throw new Error("The selected file is not a supported image or PDF.");
  await uploadBytes(image, file, { contentType });
  return getDownloadURL(image);
}
