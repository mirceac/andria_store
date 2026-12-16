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

export async function connectFirebase(config: FirebaseWebConfig): Promise<FirebaseConnection> {
  const app = initializeApp(config, `gallery-export-${crypto.randomUUID()}`);
  try {
    const auth = initializeAuth(app, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    const storage = getStorage(app);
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

export function firebaseImagePath(folder: string, file: File) {
  let name = file.name.replace(/[\\/]/g, "_");
  if (/\.pdf$/i.test(name)) name += ".image";
  return [folder.replace(/^\/+|\/+$/g, ""), `${crypto.randomUUID()}-${name}`].filter(Boolean).join("/");
}

export async function uploadFirebaseImage(connection: FirebaseConnection, path: string, file: File) {
  const image = ref(connection.storage, path);
  const extensions: Record<string, string> = {
    avif: "image/avif", bmp: "image/bmp", gif: "image/gif", jpeg: "image/jpeg",
    jpg: "image/jpeg", png: "image/png", svg: "image/svg+xml", webp: "image/webp",
  };
  const contentType = file.type || extensions[file.name.split(".").pop()?.toLowerCase() ?? ""];
  if (!contentType?.startsWith("image/")) throw new Error("The selected file is not a supported image.");
  await uploadBytes(image, file, { contentType });
  return getDownloadURL(image);
}
