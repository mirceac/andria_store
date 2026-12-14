import { FolderOpen, FolderSync, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGallerySource } from "@/contexts/gallery-source-context";
import { cn } from "@/lib/utils";

export function folderStatus(local: ReturnType<typeof useGallerySource>["local"]) {
  if (local.error) return `Could not read folder: ${local.error}`;
  if (local.loading) {
    return local.progress
      ? `Reading folder... ${Math.round((local.progress.done / Math.max(local.progress.total, 1)) * 100)}% (${local.progress.done} of ${local.progress.total} files)`
      : "Scanning folder...";
  }
  if (local.folder) return local.folder.name;
  if (!local.supported) return "Folder selection isn't available in this browser. Choose photos or files instead; nothing is uploaded.";
  return "Choose a folder or select photos and files. Nothing is uploaded.";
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
          <div className="flex flex-wrap gap-2">
            {local.supported && (
              <Button variant="outline" className="h-9 flex-1" disabled={local.loading} onClick={() => void local.chooseFolder()}>
                <FolderOpen className="mr-1.5 h-4 w-4" />
                {local.folder ? "Choose another folder" : "Choose folder"}
              </Button>
            )}
            <Button variant="outline" className="h-9 flex-1 whitespace-nowrap" disabled={local.loading} onClick={local.chooseFiles}>
              Choose photos or files
            </Button>
            {local.folder?.handle && (
              <Button variant="outline" className="h-9 px-3" disabled={local.loading} aria-label="Refresh folder" title="Refresh folder" onClick={() => void local.refresh()}>
                <FolderSync className="h-4 w-4" />
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground" role={local.error ? "alert" : undefined}>{folderStatus(local)}</p>
        </div>
      )}
    </div>
  );
}
