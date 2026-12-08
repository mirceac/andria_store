import { FolderOpen, FolderSync, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGallerySource } from "@/contexts/gallery-source-context";
import { cn } from "@/lib/utils";

export function folderStatus(local: ReturnType<typeof useGallerySource>["local"]) {
  if (local.error) return `Could not read folder: ${local.error}`;
  if (!local.supported) return "Folder browsing requires a supported browser (Chrome, Edge) and a secure connection.";
  if (local.loading) return "Reading folder...";
  if (local.folder) return `${local.folder.handle.name} · stays in this browser, refresh to see changes`;
  return "Pick a folder: each sub-folder becomes a category. Nothing is uploaded.";
}

export function GallerySourcePanel() {
  const { source, setSource, local } = useGallerySource();
  const options = [
    { value: "database", label: "Store gallery", icon: Store },
    { value: "folder", label: "Local folder", icon: FolderOpen },
  ] as const;

  return (
    <div className="space-y-2" aria-label="Gallery source">
      <p className="text-sm font-medium">Gallery source</p>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {options.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={source === value}
            onClick={() => setSource(value)}
            className={cn(
              "flex h-9 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              source === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>
      {source === "folder" && (
        <div className="space-y-2">
          {local.supported && (
            <div className="flex gap-2">
              <Button variant="outline" className="h-9 flex-1" disabled={local.loading} onClick={() => void local.chooseFolder()}>
                <FolderOpen className="mr-1.5 h-4 w-4" />
                {local.folder ? "Choose another folder" : "Choose folder"}
              </Button>
              {local.folder && (
                <Button variant="outline" className="h-9 px-3" disabled={local.loading} aria-label="Refresh folder" title="Refresh folder" onClick={() => void local.refresh()}>
                  <FolderSync className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground" role={local.error ? "alert" : undefined}>{folderStatus(local)}</p>
        </div>
      )}
    </div>
  );
}
