import { createContext, useContext, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useLocalFolder } from "@/hooks/use-local-folder";

export type GallerySource = "database" | "folder";

type GallerySourceValue = {
  source: GallerySource;
  setSource: (source: GallerySource) => void;
  local: ReturnType<typeof useLocalFolder>;
};

const GallerySourceContext = createContext<GallerySourceValue | undefined>(undefined);

export function GallerySourceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // Keyed by user so one account's folder and source choice never leak into another
  return <SourceState key={user?.id ?? "guest"} userId={user?.id}>{children}</SourceState>;
}

function SourceState({ userId, children }: { userId: number | undefined; children: ReactNode }) {
  const [source, setSource] = useState<GallerySource>("database");
  const local = useLocalFolder(userId);
  return (
    <GallerySourceContext.Provider value={{ source, setSource, local }}>
      {children}
      <input
        ref={(input) => {
          local.directoryInput.current = input;
          input?.setAttribute("webkitdirectory", "");
        }}
        type="file"
        multiple
        hidden
        aria-label="Select folder files"
        onChange={(event) => {
          local.selectFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <input
        ref={local.filesInput}
        type="file"
        accept="image/*,video/*,application/pdf"
        multiple
        hidden
        aria-label="Select photos or files"
        onChange={(event) => {
          local.selectFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
    </GallerySourceContext.Provider>
  );
}

export function useGallerySource() {
  const context = useContext(GallerySourceContext);
  if (!context) throw new Error("useGallerySource must be used within a GallerySourceProvider");
  return context;
}
