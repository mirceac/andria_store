import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { enableHorizontalScroll } from "@/lib/horizontal-scroll";

type Category = {
  id: number;
  name: string;
  parent_id: number | null;
};

type Node = Category & { children: Node[] };

function buildTree(categories: Category[]): Node[] {
  const map = new Map<number, Node>();
  categories.forEach((c) => map.set(c.id, { ...c, children: [] }));
  const roots: Node[] = [];
  map.forEach((node) => {
    const parent = node.parent_id !== null ? map.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  return roots;
}

const chip = (active: boolean) =>
  cn(
    "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-primary/20 bg-white/70 text-foreground hover:border-primary/50 hover:bg-white dark:bg-card/70 dark:hover:bg-card"
  );

const rowClass = "flex gap-2 overflow-x-auto scrollbar-hide pr-8 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]";

// Wheel and drag scrolling for desktop; the active chip is kept in view
function ScrollRow({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => (ref.current ? enableHorizontalScroll(ref.current) : undefined), []);
  useEffect(() => {
    const row = ref.current;
    const active = row?.querySelector<HTMLElement>("[data-active=true]");
    if (!row || !active) return;
    const left = active.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + active.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: Math.max(0, left - 16) });
    }
  });

  return <div ref={ref} className={className} {...props}>{children}</div>;
}

// Category quick-filter shown under the navbar on the home page.
// The home page owns the selection; it is synced through window events.
export default function CategoryStrip() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [localCategories, setLocalCategories] = useState<Category[] | null>(null);

  const { data: categories } = useQuery<Category[]>({
    queryKey: ["/api/categories/tree"],
  });

  useEffect(() => {
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ categoryId: number | null; categories?: Category[] }>).detail;
      setSelectedId(detail.categoryId);
      setLocalCategories(detail.categories ?? null);
    };
    window.addEventListener("categorySelected", onChanged);
    window.dispatchEvent(new Event("requestCategorySelection"));
    return () => window.removeEventListener("categorySelected", onChanged);
  }, []);

  const roots = useMemo(() => buildTree(localCategories ?? categories ?? []), [localCategories, categories]);

  const path = useMemo(() => {
    const result: Node[] = [];
    const find = (nodes: Node[]): boolean =>
      nodes.some((node) => {
        result.push(node);
        if (node.id === selectedId || find(node.children)) return true;
        result.pop();
        return false;
      });
    if (selectedId !== null) find(roots);
    return result;
  }, [roots, selectedId]);

  if (roots.length === 0) return null;

  const select = (categoryId: number | null) =>
    window.dispatchEvent(new CustomEvent("selectCategory", { detail: { categoryId } }));

  const activeRoot = path[0];

  return (
    <div className="border-b border-border bg-chrome px-3 py-2 md:ml-16 md:px-4">
      <div className="flex items-center gap-4">
        <p className="hidden shrink-0 font-serif text-sm italic text-muted-foreground lg:block">
          A considered collection
        </p>
        <div className="min-w-0 flex-1 space-y-2">
          <ScrollRow className={rowClass} role="tablist" aria-label="Categories">
            <button type="button" data-active={selectedId === null} className={chip(selectedId === null)} onClick={() => select(null)}>
              All
            </button>
            {roots.map((root) => (
              <button
                key={root.id}
                type="button"
                data-active={activeRoot?.id === root.id}
                className={chip(activeRoot?.id === root.id)}
                onClick={() => select(root.id)}
              >
                {root.name}
              </button>
            ))}
          </ScrollRow>
          {activeRoot && activeRoot.children.length > 0 && (
            <ScrollRow className={cn(rowClass, "border-t border-primary/10 pt-2")}>
              <button
                type="button"
                data-active={selectedId === activeRoot.id}
                className={chip(selectedId === activeRoot.id)}
                onClick={() => select(activeRoot.id)}
              >
                All {activeRoot.name}
              </button>
              {activeRoot.children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  data-active={path.some((p) => p.id === child.id)}
                  className={chip(path.some((p) => p.id === child.id))}
                  onClick={() => select(child.id)}
                >
                  {child.name}
                </button>
              ))}
            </ScrollRow>
          )}
        </div>
      </div>
    </div>
  );
}
