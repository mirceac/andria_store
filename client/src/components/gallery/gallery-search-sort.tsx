import { Search, X, ArrowUpDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSearch } from "@/contexts/search-context";
import { useSort } from "@/contexts/sort-context";
import { cn } from "@/lib/utils";

export function GallerySearchField({ className, autoFocus, onEscape }: { className?: string; autoFocus?: boolean; onEscape?: () => void }) {
  const { search, setSearch } = useSearch();
  return (
    <div className={cn("group relative min-w-0", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
      <Input
        type="search"
        placeholder="Search the gallery"
        aria-label="Search the gallery"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        autoFocus={autoFocus}
        onKeyDown={(e) => { if (e.key === "Escape") onEscape?.(); }}
        className="h-10 w-full rounded-full border-transparent bg-muted/70 pl-10 pr-9 shadow-none transition-colors placeholder:text-muted-foreground/80 hover:bg-muted focus-visible:border-primary/40 focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-0 [&::-webkit-search-cancel-button]:hidden"
      />
      {search && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setSearch("")}
          className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function GallerySortSelect({ className }: { className?: string }) {
  const { sort, setSort } = useSort();
  return (
    <Select value={sort} onValueChange={(value: typeof sort) => setSort(value)}>
      <SelectTrigger
        aria-label="Sort by"
        className={cn(
          "h-10 flex-shrink-0 gap-2 rounded-full border-transparent bg-muted/70 px-3 text-sm font-medium [&>span:last-of-type]:truncate shadow-none transition-colors hover:bg-muted focus:ring-2 focus:ring-primary/30 focus:ring-offset-0 data-[state=open]:bg-background data-[state=open]:ring-2 data-[state=open]:ring-primary/30 [&>svg:last-child]:hidden",
          className
        )}
      >
        <ArrowUpDown className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
        <SelectValue placeholder="Sort by" />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value="name">Name (A-Z)</SelectItem>
        <SelectItem value="newest">Newest first</SelectItem>
        <SelectItem value="price_asc">Price (Low-High)</SelectItem>
        <SelectItem value="price_desc">Price (High-Low)</SelectItem>
      </SelectContent>
    </Select>
  );
}
