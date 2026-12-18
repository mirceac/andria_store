import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { connectFirebase, disconnectFirebase, discardFirebase, prepareFirebase, firebaseImageNameError, firebaseImagePath, listFirebaseFolders, uploadFirebaseImage, type FirebaseConnection, type PreparedFirebase, type FirebaseWebConfig } from "@/lib/firebase-storage";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Category } from "@/lib/category-tree";

const configFields: Array<{ key: keyof FirebaseWebConfig; label: string }> = [
  { key: "apiKey", label: "Web API key" },
  { key: "authDomain", label: "Auth domain" },
  { key: "projectId", label: "Project ID" },
  { key: "storageBucket", label: "Storage bucket" },
  { key: "appId", label: "App ID" },
];
const emptyConfig: FirebaseWebConfig = { apiKey: "", authDomain: "", projectId: "", storageBucket: "", appId: "" };

function isFirebaseWebConfig(value: unknown): value is FirebaseWebConfig {
  return value !== null && typeof value === "object"
    && configFields.every(({ key }) => typeof Reflect.get(value, key) === "string");
}

function categoryOptions(categories: Category[]) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return categories.map((category) => {
    const names = [category.name];
    const visited = new Set([category.id]);
    let parent = category.parent_id;
    while (parent !== null && !visited.has(parent)) {
      visited.add(parent);
      const current = byId.get(parent);
      if (!current) break;
      names.unshift(current.name);
      parent = current.parent_id;
    }
    return { id: category.id, label: names.join(" / ") };
  }).sort((a, b) => a.label.localeCompare(b.label));
}

export function FirebaseExportDialog({ file, categories, categoriesAvailable, userId, onClose }: {
  file: File;
  categories: Category[];
  categoriesAvailable: boolean;
  userId: number;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [connection, setConnection] = useState<FirebaseConnection | null>(null);
  const connectionRef = useRef<FirebaseConnection | null>(null);
  const mounted = useRef(false);
  const preparedRef = useRef<PreparedFirebase | null>(null);
  const [prepareEpoch, setPrepareEpoch] = useState(0);
  const [config, setConfig] = useState<FirebaseWebConfig>(emptyConfig);
  const [remember, setRemember] = useState(true);
  const [hasSavedConfig, setHasSavedConfig] = useState(false);
  const [folder, setFolder] = useState("");
  const [folderInput, setFolderInput] = useState("");
  const rootAutoSelectDone = useRef(false);
  const [folders, setFolders] = useState<Array<{ name: string; path: string }>>([]);
  const [nextPage, setNextPage] = useState<string>();
  const [category, setCategory] = useState("");
  const [productName, setProductName] = useState(file.name);
  const [busy, setBusy] = useState(false);
  const [listing, setListing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptedPath, setAttemptedPath] = useState<string | null>(null);
  const options = categoryOptions(categories);
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const mediaLabel = isPdf ? "PDF" : "image";
  const nameError = firebaseImageNameError(productName, isPdf);

  useEffect(() => {
    mounted.current = true;
    try {
      const saved = localStorage.getItem(`firebase-web-config-${userId}`);
      if (saved) {
        setHasSavedConfig(true);
        const parsed: unknown = JSON.parse(saved);
        if (!isFirebaseWebConfig(parsed)) throw new Error("Invalid saved configuration");
        setConfig({
          apiKey: parsed.apiKey, authDomain: parsed.authDomain, projectId: parsed.projectId,
          storageBucket: parsed.storageBucket, appId: parsed.appId,
        });
      }
    } catch (err) {
      console.error("Could not load Firebase configuration:", err);
      setRemember(false);
      setError("Could not load the saved Firebase configuration. Enter it below to continue.");
    }
    return () => {
      mounted.current = false;
      if (connectionRef.current) {
        void disconnectFirebase(connectionRef.current).catch((err) => console.error("Firebase sign-out failed:", err));
      }
    };
  }, [userId]);

  const configKey = JSON.stringify([config.apiKey, config.authDomain, config.projectId, config.storageBucket, config.appId].map((v) => v.trim()));

  // Pre-initialize Firebase Auth so the sign-in popup opens synchronously in the tap handler (required on mobile).
  useEffect(() => {
    if (connection) return;
    const [apiKey, authDomain, projectId, storageBucket, appId] = JSON.parse(configKey) as string[];
    if (!apiKey || !authDomain || !projectId || !storageBucket || !appId) return;
    let prepared: PreparedFirebase | null = null;
    const timer = setTimeout(() => {
      try {
        prepared = prepareFirebase({ apiKey, authDomain, projectId, storageBucket, appId });
        preparedRef.current = prepared;
      } catch (err) {
        console.error("Firebase preparation failed:", err);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      if (prepared && preparedRef.current === prepared) {
        preparedRef.current = null;
        void discardFirebase(prepared).catch((err) => console.error("Firebase cleanup failed:", err));
      }
    };
  }, [configKey, connection, prepareEpoch]);

  useEffect(() => {
    if (!connection) return;
    const activeConnection = connection;
    let active = true;
    setListing(true);
    setFolders([]);
    setNextPage(undefined);
    setError(null);
    async function loadFolders() {
      try {
        const result = await listFirebaseFolders(activeConnection, folder);
        if (!active) return;
        setFolders(result.folders);
        setNextPage(result.nextPageToken);
        if (folder === "" && !rootAutoSelectDone.current) {
          const candidates = [...result.folders];
          let token = result.nextPageToken;
          while (token && candidates.length < 2 && active && !rootAutoSelectDone.current) {
            const page = await listFirebaseFolders(activeConnection, folder, token);
            candidates.push(...page.folders);
            token = page.nextPageToken;
          }
          if (!active || rootAutoSelectDone.current) return;
          rootAutoSelectDone.current = true;
          if (candidates.length === 1) {
            setFolder(candidates[0].path);
            setFolderInput(candidates[0].path);
          }
        }
      } catch (err) {
        if (active) {
          rootAutoSelectDone.current = true;
          setError(folder === "" && err instanceof Error && "code" in err && err.code === "storage/unauthorized"
            ? "Cannot list the Firebase bucket root. Grant this Firebase account list permission in Storage security rules, or enter an accessible folder path. (storage/unauthorized)"
            : err instanceof Error ? err.message : "Could not list Firebase folders.");
        }
      } finally {
        if (active) setListing(false);
      }
    }
    void loadFolders();
    return () => { active = false; };
  }, [connection, folder]);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      const trimmed = {
        apiKey: config.apiKey.trim(), authDomain: config.authDomain.trim(), projectId: config.projectId.trim(),
        storageBucket: config.storageBucket.trim(), appId: config.appId.trim(),
      };
      if (Object.values(trimmed).some((value) => !value)) throw new Error("Complete all Firebase configuration fields.");
      try {
        if (remember) {
          localStorage.setItem(`firebase-web-config-${userId}`, JSON.stringify(trimmed));
          setHasSavedConfig(true);
        }
        else if (hasSavedConfig) {
          localStorage.removeItem(`firebase-web-config-${userId}`);
          setHasSavedConfig(false);
        }
      } catch {
        throw new Error(remember
          ? "Could not save the configuration. Uncheck 'Remember configuration' to sign in without saving it."
          : "Could not remove the saved configuration. Allow browser storage and try again.");
      }
      const prepared = preparedRef.current;
      preparedRef.current = null;
      const result = await connectFirebase(trimmed, prepared ?? undefined);
      if (!mounted.current) {
        await disconnectFirebase(result);
        return;
      }
      connectionRef.current = result;
      setConnection(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Firebase sign-in failed.");
      setPrepareEpoch((n) => n + 1);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function loadMore() {
    if (!connection || !nextPage) return;
    setListing(true);
    setError(null);
    try {
      const result = await listFirebaseFolders(connection, folder, nextPage);
      setFolders((current) => [...current, ...result.folders]);
      setNextPage(result.nextPageToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not list Firebase folders.");
    } finally {
      setListing(false);
    }
  }

  async function exportImage() {
    if (!connection || !category || nameError || attemptedPath) return;
    setBusy(true);
    setError(null);
    let path: string | null = null;
    let uploadStarted = false;
    try {
      const name = productName.trim();
      path = firebaseImagePath(folder, name, isPdf);
      uploadStarted = true;
      const url = await uploadFirebaseImage(connection, path, file);
      setAttemptedPath(path);
      await apiRequest("POST", "/api/products", {
        name, price: "0", stock: "0", category_id: category,
        is_public: "false", storage_url: url,
      });
      await queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({ title: `${isPdf ? "PDF" : "Image"} exported`, description: `The ${mediaLabel} was saved to Firebase and added to your gallery.` });
      onClose();
    } catch (err) {
      if (uploadStarted && path) setAttemptedPath(path);
      const detail = err instanceof Error ? err.message : "Export failed.";
      setError(uploadStarted
        ? `${detail} Check Firebase at "${path}" and your gallery before trying again; the upload or database save may have completed.`
        : detail);
    } finally {
      setBusy(false);
    }
  }

  function navigate(path: string) {
    setFolder(path);
    setFolderInput(path);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" onInteractOutside={(event) => { if (busy) event.preventDefault(); }} onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>Export {mediaLabel} to Firebase</DialogTitle>
          <DialogDescription>Export {file.name} as a private gallery item. Anyone with its Firebase download link can view the {mediaLabel}.</DialogDescription>
        </DialogHeader>
        {!connection ? (
          <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void signIn(); }}>
            <p className="text-sm text-muted-foreground">Enter your Firebase web app configuration from Project settings. Do not enter service-account keys or passwords.</p>
            {configFields.map(({ key, label }) => (
              <div className="space-y-1" key={key}>
                <label htmlFor={`firebase-${key}`} className="text-sm font-medium">{label}</label>
                <Input id={`firebase-${key}`} required value={config[key]} disabled={busy} onChange={(event) => setConfig((current) => ({ ...current, [key]: event.target.value }))} />
              </div>
            ))}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={remember} disabled={busy} onChange={(event) => setRemember(event.target.checked)} />
              Remember configuration on this browser
            </label>
            <Button type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign in with Google for Firebase"}</Button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-sm">Firebase account: {connection.account}</p>
            <div className="space-y-2">
              <label htmlFor="firebase-folder" className="text-sm font-medium">Firebase folder</label>
              <div className="flex gap-2">
                <Input id="firebase-folder" placeholder="Bucket root" value={folderInput} disabled={busy} onChange={(event) => { rootAutoSelectDone.current = true; setFolderInput(event.target.value); }} />
                <Button variant="outline" disabled={busy || listing} onClick={() => navigate(folderInput.replace(/^\/+|\/+$/g, ""))}>Open</Button>
              </div>
              <p className="text-xs text-muted-foreground">Selected: /{folder}</p>
              <p className="text-xs text-muted-foreground">Uploading replaces any existing Firebase file with the same name in this folder.</p>
              {folderInput.replace(/^\/+|\/+$/g, "") !== folder && <p className="text-xs text-muted-foreground">Open the entered folder to select it.</p>}
              <div className="max-h-32 space-y-1 overflow-y-auto rounded border p-2">
                {folder && <button className="block text-sm text-primary hover:underline" disabled={busy || listing} onClick={() => navigate(folder.split("/").slice(0, -1).join("/"))}>.. (parent folder)</button>}
                {folders.map((child) => <button key={child.path} className="block text-left text-sm text-primary hover:underline" disabled={busy || listing} onClick={() => navigate(child.path)}>{child.name}/</button>)}
                {listing && <p className="text-sm">Loading folders...</p>}
                {!listing && !error && !nextPage && folders.length === 0 && <p className="text-sm text-muted-foreground">No subfolders found.</p>}
                {nextPage && <Button variant="outline" className="h-8" disabled={busy || listing} onClick={() => void loadMore()}>More folders</Button>}
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="export-product-name" className="text-sm font-medium">Product name</label>
              <Input id="export-product-name" required value={productName} disabled={busy} onChange={(event) => setProductName(event.target.value)} />
              <p className="text-xs text-muted-foreground">{isPdf ? "This name is used as the Firebase filename, with a .pdf extension." : "This name is also used as the Firebase filename."}</p>
              {nameError && <p className="text-sm text-destructive">{nameError}</p>}
            </div>
            <div className="space-y-2">
              <label htmlFor="export-category" className="text-sm font-medium">Gallery category</label>
              <select id="export-category" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={category} disabled={busy} onChange={(event) => setCategory(event.target.value)}>
                <option value="">Select a category</option>
                {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
              {!categoriesAvailable ? <p role="alert" className="text-sm text-destructive">Gallery categories could not be loaded. Close this dialog and try again.</p>
                : !options.length && <p className="text-sm text-muted-foreground">Create a visible gallery category before exporting.</p>}
            </div>
            <Button disabled={busy || listing || !category || !!nameError || !!attemptedPath || folderInput.replace(/^\/+|\/+$/g, "") !== folder} onClick={() => void exportImage()}>{busy ? "Exporting..." : `Export ${mediaLabel}`}</Button>
          </div>
        )}
        {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
