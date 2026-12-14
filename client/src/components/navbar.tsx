import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import CategoryStrip from "@/components/category-strip";
import { useAuth } from "@/hooks/use-auth";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import {
  ShoppingCart,
  User,
  Package,
  ClipboardList,
  Box,
  Pyramid,
  Pencil,
  Settings,
  LogOut,
  Menu,
  LayoutGrid,
  Users,
  SlidersHorizontal,
  Search,
  X,
  FolderOpen,
  Moon,
  Sun,
} from "lucide-react";
import { GalleryToolbar } from "@/components/gallery/gallery-toolbar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { useGalleryPrefs } from "@/hooks/use-gallery-prefs";
import type { Theme } from "@/lib/theme";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { GallerySearchField, GallerySortSelect } from "@/components/gallery/gallery-search-sort";
import { GallerySourcePanel } from "@/components/gallery/gallery-source-panel";
import { useGallerySource } from "@/contexts/gallery-source-context";
import { useCart } from "@/hooks/use-cart";
import { useQuery } from "@tanstack/react-query";

export default function Navbar({ galleryPrefs, theme, onThemeChange }: {
  galleryPrefs: ReturnType<typeof useGalleryPrefs>;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}) {
  const isMobile = useIsMobile();
  const [location] = useLocation();
  const { user, logoutMutation } = useAuth();
  const { items } = useCart();
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const { source, local } = useGallerySource();
  const headerRef = useRef<HTMLElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const showSearchToggle = location === "/" && isMobile;
  const showProgress = location === "/" && source === "folder" && local.loading;
  const percent = local.progress ? Math.round((local.progress.done / Math.max(local.progress.total, 1)) * 100) : null;

  // Lets sticky page content sit directly below the header, whatever its height
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const publish = () => document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  // Fetch user profile for picture
  const { data: profile } = useQuery<{
    id: number;
    username: string;
    first_name: string | null;
    last_name: string | null;
    picture: string | null;
  }>({
    queryKey: ["/api/user/profile", user?.id],
    enabled: !!user,
  });

  const buttonClasses = "bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-0 focus-visible:ring-offset-0 transition-colors duration-200";

  // Get user initials for avatar fallback
  const userInitials = user
    ? `${profile?.first_name?.[0] || user.username[0]}${profile?.last_name?.[0] || ""}`.toUpperCase()
    : "U";

  return (
    <header ref={headerRef} className="sticky top-0 z-50 w-full">
    <nav className="bg-chrome border-b border-border w-full overflow-x-clip">
      <div className="w-full h-16 flex items-center overflow-x-hidden relative">
        {/* Left Side: Categories Filter Button (Mobile) + Architectural Logo */}
        <div className="flex items-center flex-shrink-0 flex-1 md:flex-none">
          <Link href="/" className="flex items-center group flex-shrink-0">
              <div className="relative h-16 w-full sm:w-56 md:w-64 bg-chrome border-r border-border flex items-center justify-center group-hover:bg-black/[0.03] transition-colors duration-200 pl-4 pr-4">
              {/* SVG Icon */}
              <div className="absolute inset-0 flex items-center justify-center opacity-30">
                <svg className="w-full h-full text-foreground/70 group-hover:text-primary transition-colors duration-200" viewBox="0 0 24 24" fill="none">
                  <g transform="translate(12, 12) rotate(-15) scale(1.25)">
                    {/* Back ellipse of cylinder (left side) */}
                    <ellipse cx="-3" cy="0" rx="2" ry="5" fill="currentColor" opacity="0.2"/>
                    
                    {/* Cylinder body - opaque */}
                    <rect x="-3" y="-5" width="11" height="10" fill="currentColor" opacity="0.12"/>
                    
                    {/* Cylinder walls (top and bottom) */}
                    <line x1="-3" y1="-5" x2="8" y2="-5" stroke="currentColor" strokeWidth="1.5"/>
                    <line x1="-3" y1="5" x2="8" y2="5" stroke="currentColor" strokeWidth="1.5"/>
                    
                    {/* Front ellipse of cylinder (right side opening) */}
                    <ellipse cx="8" cy="0" rx="2" ry="5" fill="currentColor" opacity="0.08" stroke="currentColor" strokeWidth="1.5"/>
                    
                    {/* T-Square horizontal: I-|  (horizontal extending left, vertical bar on right) */}
                    <g transform="translate(10, 0) rotate(180)">
                      {/* Vertical bar of T (perpendicular) - visible outside */}
                      <rect x="-1" y="-4" width="2" height="8" fill="currentColor" rx="0.3"/>
                      
                      {/* Horizontal ruler extending right - 25% visible */}
                      <rect x="0" y="-0.7" width="3.5" height="1.4" fill="currentColor" rx="0.2"/>
                      
                      {/* Graduation marks on visible horizontal part */}
                      <line x1="0.8" y1="-1.2" x2="0.8" y2="1.2" stroke="white" strokeWidth="0.2" opacity="0.8"/>
                      <line x1="2" y1="-1.2" x2="2" y2="1.2" stroke="white" strokeWidth="0.2" opacity="0.8"/>
                      <line x1="3.2" y1="-1.2" x2="3.2" y2="1.2" stroke="white" strokeWidth="0.2" opacity="0.8"/>
                    </g>
                  </g>
                </svg>
              </div>
              {/* Text overlaid on icon */}
              <div className="relative z-10 flex flex-col items-center justify-center leading-tight">
                <h1 className="text-xs sm:text-xl md:text-2xl font-light tracking-tight sm:tracking-wider text-foreground group-hover:text-primary transition-colors uppercase" style={{ fontFamily: 'Georgia, serif' }}>Architecture</h1>
                <p className="text-[9px] sm:text-xs md:text-sm tracking-tight sm:tracking-widest text-muted-foreground italic" style={{ fontFamily: 'Georgia, serif' }}>gallery & design</p>
              </div>
              {showProgress && (
                <span role="status" className="absolute bottom-2 right-2 z-10 text-[10px] font-medium tabular-nums text-primary md:hidden">
                  {percent === null ? "Scanning…" : `${percent}%`}
                </span>
              )}
            </div>
          </Link>
        </div>

        {showProgress && (
          <div role="status" className="hidden min-w-0 flex-1 items-center gap-2 pl-5 pr-4 md:flex">
            <span className="text-2xl font-semibold tabular-nums text-primary lg:text-3xl">
              {percent === null ? "Scanning…" : `${percent}%`}
            </span>
            {local.progress && (
              <span className="hidden truncate text-xs text-muted-foreground xl:inline">
                {local.progress.done} / {local.progress.total} files
              </span>
            )}
          </div>
        )}

        {/* Right Side: Search + Sort + Profile - Absolutely positioned to always stay in same place */}
        <div className="absolute right-2 sm:right-2 flex items-center justify-end gap-0.5 sm:gap-2 flex-shrink-0">
          <GallerySearchField className="hidden w-40 flex-shrink-0 md:block lg:w-80 xl:w-96" />
          <GallerySortSelect className="hidden w-[7.5rem] md:flex" />

          {showSearchToggle && (
            <Button variant="ghost" aria-label="Search the gallery" onClick={() => setSearchOpen(true)} className={`${buttonClasses} h-10 w-10 p-0`}>
              <Search className="h-5 w-5" />
            </Button>
          )}
          <div className="h-6 w-px bg-border hidden md:block" />
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" aria-label="Display settings" className={`${buttonClasses} h-10 w-10 p-0`}>
                {user && source === "folder" ? <FolderOpen className="h-5 w-5 text-primary" /> : <SlidersHorizontal className="h-5 w-5" />}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 max-w-[calc(100vw-1.5rem)] p-3">
              <p className="mb-2 text-sm font-medium">Display settings</p>
              <button
                type="button"
                role="switch"
                aria-checked={theme === "dark"}
                onClick={() => onThemeChange(theme === "dark" ? "light" : "dark")}
                className="flex h-10 w-full items-center gap-2 rounded-md px-2 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                Dark theme
                <span aria-hidden="true" className="ml-auto text-xs text-muted-foreground">{theme === "dark" ? "On" : "Off"}</span>
              </button>
              {showSearchToggle && (
                <div className="mb-2 space-y-2 border-b pb-3">
                  <p className="text-sm font-medium">Sort by</p>
                  <GallerySortSelect className="w-full" />
                </div>
              )}
              {location === "/" && user && (
                <div className="mt-2 border-t pt-3">
                  <GallerySourcePanel />
                </div>
              )}
              {location === "/" && (
                <div className="mt-2 border-t pt-3">
                  <p className="mb-2 text-sm font-medium">Gallery layout and size</p>
                  <GalleryToolbar layout={galleryPrefs.layout} onLayoutChange={galleryPrefs.setLayout} size={galleryPrefs.size} onSizeChange={galleryPrefs.setSize} />
                </div>
              )}
            </PopoverContent>
          </Popover>
          {user?.is_admin && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button 
                  variant="ghost" 
                  className={`${buttonClasses} h-10 w-10 p-0`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Box className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[calc(100vw-2rem)] sm:w-56 max-w-sm">
                <DropdownMenuItem asChild>
                  <Link href="/admin/products" className="flex items-center text-foreground hover:text-primary">
                    <Box className="mr-2 h-4 w-4" />
                    <span>Products</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/admin/categories" className="flex items-center text-foreground hover:text-primary">
                    <LayoutGrid className="mr-2 h-4 w-4" />
                    <span>Categories</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/admin/users" className="flex items-center text-foreground hover:text-primary">
                    <Users className="mr-2 h-4 w-4" />
                    <span>Users</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/admin/orders" className="flex items-center text-foreground hover:text-primary">
                    <ClipboardList className="mr-2 h-4 w-4" />
                    <span>Orders</span>
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {user ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button 
                  variant="ghost" 
                  className={`${buttonClasses} flex-shrink-0 h-10 w-10 p-0`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={profile?.picture || undefined} />
                    <AvatarFallback className="text-xs bg-primary text-primary-foreground font-semibold">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[calc(100vw-2rem)] sm:w-56 max-w-sm">
                <div className="flex items-center gap-2 p-2">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={profile?.picture || undefined} />
                    <AvatarFallback className="bg-primary text-primary-foreground">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col">
                    <p className="text-sm font-medium">
                      {profile?.first_name && profile?.last_name
                        ? `${profile.first_name} ${profile.last_name}`
                        : user.username}
                    </p>
                    <p className="text-xs text-muted-foreground">@{user.username}</p>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/profile/settings" className="flex items-center cursor-pointer">
                    <Settings className="mr-2 h-4 w-4" />
                    <span>Profile Settings</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/profile" className="flex items-center cursor-pointer">
                    <User className="mr-2 h-4 w-4" />
                    <span>My Products</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link href="/orders" className="flex items-center cursor-pointer">
                    <Package className="mr-2 h-4 w-4" />
                    <span>My Orders</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="md:hidden">
                  <Link href="/cart" className="flex items-center cursor-pointer">
                    <ShoppingCart className="mr-2 h-4 w-4" />
                    <span>Cart {itemCount > 0 && `(${itemCount})`}</span>
                  </Link>
                </DropdownMenuItem>
                {!user.is_admin && (
                  <DropdownMenuItem asChild className="hidden md:flex">
                    <Link href="/orders" className="flex items-center cursor-pointer">
                      <Package className="mr-2 h-4 w-4" />
                      <span>My Orders</span>
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-red-600 cursor-pointer"
                  onClick={() => logoutMutation.mutate()}
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link href="/auth">
              <Button variant="ghost" className={`${buttonClasses} flex-shrink-0 h-10 w-10 p-0`}>
                <User className="h-5 w-5" />
              </Button>
            </Link>
          )}
        </div>
        {showSearchToggle && searchOpen && (
          <div className="absolute inset-0 z-20 flex items-center gap-2 bg-chrome px-3">
            <GallerySearchField className="flex-1" autoFocus onEscape={() => setSearchOpen(false)} />
            <Button variant="ghost" aria-label="Close search" onClick={() => setSearchOpen(false)} className={`${buttonClasses} h-10 w-10 flex-shrink-0 p-0`}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        )}
        {showProgress && (
          <div
            className="absolute inset-x-0 bottom-0 z-30 h-1 bg-muted"
            role="progressbar"
            aria-label="Reading folder"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent ?? undefined}
          >
            <div
              className={percent === null ? "h-full w-1/3 animate-pulse bg-primary" : "h-full bg-primary transition-[width]"}
              style={percent === null ? undefined : { width: `${percent}%` }}
            />
          </div>
        )}
      </div>
    </nav>
    {location === "/" && !isMobile && <CategoryStrip />}
    </header>
  );
}