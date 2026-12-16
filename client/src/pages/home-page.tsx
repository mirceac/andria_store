import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FolderOpen, Loader2 } from "lucide-react";
import type { SelectProduct, SelectUser } from "@db/schema";
import { CategorySidebar } from "@/components/gallery/category-sidebar";
import { GalleryHero } from "@/components/gallery/gallery-hero";
import { GalleryRow } from "@/components/gallery/gallery-row";
import { GalleryTile } from "@/components/gallery/gallery-tile";
import { GalleryViewer } from "@/components/gallery/gallery-viewer";
import { FirebaseExportDialog } from "@/components/gallery/firebase-export-dialog";
import { useAuth } from "@/hooks/use-auth";
import { GALLERY_SIZE_PX, type useGalleryPrefs } from "@/hooks/use-gallery-prefs";
import { useIsMobile } from "@/hooks/use-mobile";
import { useGallerySource } from "@/contexts/gallery-source-context";
import { folderStatus } from "@/components/gallery/gallery-source-panel";
import { Button } from "@/components/ui/button";
import { useSearch } from "@/contexts/search-context";
import { useSort } from "@/contexts/sort-context";
import { buildCategoryTree, getDescendantCategoryIds, type Category } from "@/lib/category-tree";
import { canViewInGallery, getGalleryItem, type GalleryItem } from "@/lib/gallery-media";
import { hasPhysicalVariant } from "@/lib/product-variants";

type Section = { key: string; title: string; items: GalleryItem[]; categoryId?: number };
const LOCAL_PAGE_SIZE = 60;

const createdAt = (item: GalleryItem) => (item.product.created_at ? new Date(item.product.created_at).getTime() : 0);

const startingPrice = (p: SelectProduct, pick: typeof Math.min | typeof Math.max) => {
  const prices = [Number(p.price || 0), hasPhysicalVariant(p) ? Number(p.physical_price) : 0].filter((price) => price > 0);
  return prices.length ? pick(...prices) : 0;
};

export default function HomePage({ galleryPrefs }: { galleryPrefs: ReturnType<typeof useGalleryPrefs> }) {
  const { user } = useAuth();
  return <HomeGallery key={user?.id ?? "guest"} galleryPrefs={galleryPrefs} user={user} />;
}

function HomeGallery({ galleryPrefs, user }: { galleryPrefs: ReturnType<typeof useGalleryPrefs>; user: SelectUser | null }) {
  const { search } = useSearch();
  const { sort } = useSort();
  const isMobile = useIsMobile();
  const { layout, size } = galleryPrefs;
  const { source, local } = useGallerySource();

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewer, setViewer] = useState<{ items: GalleryItem[]; index: number } | null>(null);
  const [featuredItemId, setFeaturedItemId] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState(LOCAL_PAGE_SIZE);
  const [exportFile, setExportFile] = useState<File | null>(null);

  useEffect(() => {
    const categoryId = parseInt(new URLSearchParams(window.location.search).get("category") ?? "", 10);
    if (!isNaN(categoryId)) setSelectedCategoryId(categoryId);
  }, []);

  // The navbar and vertical menu talk to this page through window events
  useEffect(() => {
    const toggle = () => setSidebarOpen((open) => !open);
    const select = (e: Event) => setSelectedCategoryId((e as CustomEvent).detail.categoryId);
    window.addEventListener("toggleSidebar", toggle);
    window.addEventListener("selectCategory", select);
    return () => {
      window.removeEventListener("toggleSidebar", toggle);
      window.removeEventListener("selectCategory", select);
    };
  }, []);

  useEffect(() => {
    if (isMobile) setSidebarOpen(false);
  }, [isMobile]);

  const { data: products, isLoading } = useQuery<SelectProduct[]>({
    queryKey: ["/api/products"],
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  // The tree endpoint hides hidden categories from everyone
  const { data: categoryData } = useQuery<Category[]>({
    queryKey: ["/api/categories/tree"],
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  const categories = source === "folder" ? local.folder?.categories ?? [] : categoryData ?? [];

  // Keep the navbar category strip in sync with the current selection and source.
  useEffect(() => {
    const broadcast = () => window.dispatchEvent(new CustomEvent("categorySelected", {
      detail: { categoryId: selectedCategoryId, categories: source === "folder" ? categories : undefined },
    }));
    broadcast();
    window.addEventListener("requestCategorySelection", broadcast);
    return () => window.removeEventListener("requestCategorySelection", broadcast);
  }, [selectedCategoryId, source, categories]);

  useEffect(() => () => {
    window.dispatchEvent(new CustomEvent("categorySelected", { detail: { categoryId: null } }));
  }, []);

  const handleCategorySelect = (categoryId: number | null) => {
    setSelectedCategoryId(categoryId);
    setSidebarOpen(false);
  };

  useEffect(() => {
    setFeaturedItemId(null);
    setVisibleCount(LOCAL_PAGE_SIZE);
  }, [selectedCategoryId, search, sort, source, local.folder?.id]);

  // A different source or folder means the old category and open viewer no longer apply
  const sourceMounted = useRef(false);
  useEffect(() => {
    if (!sourceMounted.current) { sourceMounted.current = true; return; }
    setSelectedCategoryId(null);
    setViewer(null);
  }, [source, local.folder?.id]);

  const items = useMemo(() => {
    const query = search.trim().toLowerCase();
    const allowed = new Set(selectedCategoryId ? getDescendantCategoryIds(selectedCategoryId, categories) : []);

    const sourceItems = source === "folder"
      ? local.folder?.items ?? []
      : (products ?? []).filter((p) => canViewInGallery(p, user)).map(getGalleryItem)
        .filter((item): item is GalleryItem => item !== null);
    return sourceItems
      .filter(({ product: p }) => !query || p.name.toLowerCase().includes(query) || p.description?.toLowerCase().includes(query))
      .filter(({ product: p }) => !selectedCategoryId || (p.category_id !== null && allowed.has(p.category_id)))
      .sort((a, b) => {
        switch (sort) {
          case "price_asc":
            return startingPrice(a.product, Math.min) - startingPrice(b.product, Math.min);
          case "price_desc":
            return startingPrice(b.product, Math.max) - startingPrice(a.product, Math.max);
          case "newest":
            return new Date(b.product.created_at ?? 0).getTime() - new Date(a.product.created_at ?? 0).getTime();
          default:
            return a.product.name.localeCompare(b.product.name);
        }
      });
  }, [products, categories, selectedCategoryId, search, sort, user, source, local.folder]);

  const sections = useMemo<Section[]>(() => {
    const within = (categoryId: number) => {
      const ids = new Set(getDescendantCategoryIds(categoryId, categories));
      return items.filter((i) => i.product.category_id !== null && ids.has(i.product.category_id));
    };
    const result: Section[] = [];

    if (selectedCategoryId === null) {
      const recent = [...items].sort((a, b) => createdAt(b) - createdAt(a)).slice(0, 15);
      if (recent.length) result.push({ key: "recent", title: "Recently added", items: recent });

      const roots = buildCategoryTree(categories);
      roots.forEach((root) => {
        const list = within(root.id);
        if (list.length) result.push({ key: `c${root.id}`, title: root.name, items: list, categoryId: root.id });
      });

      const categorised = new Set(roots.flatMap((root) => within(root.id).map((i) => i.product.id)));
      const rest = items.filter((i) => !categorised.has(i.product.id));
      if (rest.length) result.push({ key: "rest", title: "More", items: rest });
      return result;
    }

    const direct = items.filter((i) => i.product.category_id === selectedCategoryId);
    const current = categories.find((c) => c.id === selectedCategoryId);
    if (direct.length && current) result.push({ key: `c${current.id}`, title: current.name, items: direct });
    categories
      .filter((c) => c.parent_id === selectedCategoryId)
      .forEach((child) => {
        const list = within(child.id);
        if (list.length) result.push({ key: `c${child.id}`, title: child.name, items: list, categoryId: child.id });
      });
    return result;
  }, [items, categories, selectedCategoryId]);

  const bannerItems = useMemo(() => {
    const seen = new Set<number>();
    return sections.flatMap((section) => section.items).filter((item) => {
      if (seen.has(item.product.id)) return false;
      seen.add(item.product.id);
      return true;
    });
  }, [sections]);
  const featuredItem = bannerItems.find((item) => item.product.id === featuredItemId) ?? bannerItems[0] ?? items[0] ?? null;

  const breadcrumbs = useMemo(() => {
    const trail: Category[] = [];
    let current: Category | undefined = categories.find((c) => c.id === selectedCategoryId);
    while (current) {
      trail.unshift(current);
      const parentId: number | null = current.parent_id;
      current = categories.find((c) => c.id === parentId);
    }
    return trail;
  }, [categories, selectedCategoryId]);

  const openItem = (item: GalleryItem, list: GalleryItem[]) => {
    setViewer({ items: list, index: list.findIndex((i) => i.product.id === item.product.id) });
  };

  const tileWidth = GALLERY_SIZE_PX[size];
  const showRows = layout === "rows" && !search.trim() && sections.length > 1;
  const columnWidth = `min(${tileWidth}px, 44vw)`;
  const visibleItems = source === "folder" ? items.slice(0, visibleCount) : items;
  const hasMoreLocalItems = source === "folder" && (showRows
    ? sections.some((section) => section.items.length > visibleCount)
    : items.length > visibleCount);

  // Memoized so opening or navigating the viewer doesn't re-render every tile
  const tiles = useMemo(() => (
    <>
      {items.length > 0 && showRows && (
        <div className="space-y-7">
          {sections.map((section) => (
            <GalleryRow
              key={section.key}
              title={section.title}
              items={source === "folder" ? section.items.slice(0, visibleCount) : section.items}
              tileWidth={tileWidth}
              onOpen={(item) => openItem(item, section.items)}
              onSeeAll={section.categoryId ? () => handleCategorySelect(section.categoryId!) : undefined}
              showDetailsLink={source === "database"}
              onExportImage={source === "folder" && user ? setExportFile : undefined}
              wrap={source === "folder"}
            />
          ))}
        </div>
      )}

      {items.length > 0 && !showRows && layout === "masonry" && (
        <div style={{ columnWidth, columnGap: "0.75rem" }}>
          {visibleItems.map((item) => (
            <div key={item.product.id} className="mb-3 break-inside-avoid">
              <GalleryTile item={item} natural onOpen={() => openItem(item, items)} showDetailsLink={source === "database"} onExportImage={source === "folder" && user ? setExportFile : undefined} />
            </div>
          ))}
        </div>
      )}

      {items.length > 0 && !showRows && layout !== "masonry" && (
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${columnWidth}, 1fr))` }}>
          {visibleItems.map((item) => (
            <GalleryTile
              key={item.product.id}
              item={item}
              onOpen={() => openItem(item, items)}
              showDetailsLink={source === "database"}
              onExportImage={source === "folder" && user ? setExportFile : undefined}
            />
          ))}
        </div>
      )}
    </>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [items, sections, showRows, layout, source, visibleCount, tileWidth, columnWidth, user]);

  if (isLoading && source === "database") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="relative overflow-x-clip">
      <CategorySidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        onSelect={handleCategorySelect}
      />

      <div className="flex flex-col gap-5 px-3 py-3 md:p-4" onContextMenu={(e) => e.preventDefault()}>
        {source === "folder" && (local.error || !local.folder) && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground" role={local.error ? "alert" : undefined}>
            <FolderOpen className="h-4 w-4 flex-shrink-0 text-primary" />
            <span className="min-w-0 flex-1">{folderStatus(local)}</span>
            {local.supported && !local.folder && (
              <Button className="h-8" disabled={local.loading} onClick={() => void local.chooseFolder()}>Choose folder</Button>
            )}
            {!local.folder && (
              <Button className="h-8" disabled={local.loading} onClick={local.chooseFiles}>Choose photos or files</Button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
            <button type="button" className="text-primary hover:underline" onClick={() => handleCategorySelect(null)}>
              All Items
            </button>
            {breadcrumbs.map((category, index) => (
              <span key={category.id} className="flex items-center gap-2">
                <span className="text-muted-foreground">/</span>
                {index === breadcrumbs.length - 1 ? (
                  <span className="font-medium text-foreground">{category.name}</span>
                ) : (
                  <button type="button" className="text-primary hover:underline" onClick={() => handleCategorySelect(category.id)}>
                    {category.name}
                  </button>
                )}
              </span>
            ))}
            <span className="text-xs text-muted-foreground">
              · {items.length} {items.length === 1 ? "item" : "items"}
            </span>
          </nav>
        </div>

        {featuredItem && (
          <GalleryHero
            item={featuredItem}
            items={bannerItems}
            onOpen={(item) => openItem(item, items)}
            onSelect={(item) => setFeaturedItemId(item.product.id)}
            showDetailsLink={source === "database"}
            onExportImage={source === "folder" && user ? setExportFile : undefined}
          />
        )}

        {items.length === 0 && (source === "database" || local.folder) && !local.loading && (
          <p className="py-16 text-center text-muted-foreground">Nothing to show here yet.</p>
        )}

        {tiles}
        {hasMoreLocalItems && (
          <div className="flex justify-center">
            <Button variant="outline" onClick={() => setVisibleCount((count) => count + LOCAL_PAGE_SIZE)}>Load more</Button>
          </div>
        )}
      </div>

      <GalleryViewer
        items={viewer?.items ?? []}
        index={viewer?.index ?? null}
        onIndexChange={(index) => setViewer((current) => current && { ...current, index })}
        onClose={() => setViewer(null)}
        showDetailsLink={source === "database"}
      />
      {exportFile && user && <FirebaseExportDialog file={exportFile} categories={categoryData ?? []} categoriesAvailable={categoryData !== undefined} userId={user.id} onClose={() => setExportFile(null)} />}

    </div>
  );
}
