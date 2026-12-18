import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Link } from "wouter";
import { Eye, FileImage, FileText, Info, Loader2, Play, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PDFThumbnail } from "@/components/pdf-thumbnail";
import { VideoThumbnail } from "@/components/gallery/video-thumbnail";
import { useGalleryThumbnail } from "@/hooks/use-gallery-thumbnail";
import { cn } from "@/lib/utils";
import type { GalleryItem } from "@/lib/gallery-media";
import { enableHorizontalScroll } from "@/lib/horizontal-scroll";

interface GalleryHeroProps {
  item: GalleryItem;
  items: GalleryItem[];
  onOpen: (item: GalleryItem) => void;
  onSelect: (item: GalleryItem) => void;
  showDetailsLink?: boolean;
  onExportImage?: (file: File) => void;
}

export function GalleryHero({ item, items, onOpen, onSelect, showDetailsLink = true, onExportImage }: GalleryHeroProps) {
  const filmstrip = useRef<HTMLDivElement>(null);
  const featuredVideo = useRef<{ play: () => void }>(null);
  const videoPositions = useRef(new Map<string, number>());
  const [videoOpen, setVideoOpen] = useState(false);

  useEffect(() => {
    setVideoOpen(false);
  }, [item.product.id, item.fullUrl]);

  useEffect(() => {
    const strip = filmstrip.current;
    const active = strip?.querySelector<HTMLElement>("[data-active='true']");
    if (!strip || !active) return;
    strip.scrollTo({ left: active.offsetLeft - (strip.clientWidth - active.clientWidth) / 2, behavior: "smooth" });
  }, [item.product.id]);

  useEffect(() => {
    const strip = filmstrip.current;
    return strip ? enableHorizontalScroll(strip) : undefined;
  }, [items.length]);

  return (
    <section className={cn(
      "relative order-first -mx-3 -mt-3 flex h-[calc(100svh-var(--header-h,6.5rem))] min-h-[360px] flex-col overflow-hidden bg-muted md:order-none md:mx-0 md:mt-0 md:h-[46vh] md:max-h-[520px] md:min-h-[320px] md:rounded-xl md:shadow-sm",
      videoOpen && "min-h-[480px] md:h-[75vh] md:max-h-[800px] md:min-h-[560px]"
    )}>
      {item.kind === "image" && (
        <img
          key={item.product.id}
          src={item.fullUrl}
          alt=""
          decoding="async"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          className="absolute inset-0 h-full w-full select-none object-cover"
        />
      )}
      {item.kind === "pdf" && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#d6e0dc] via-[#80968e] to-[#354c46] text-white">
          <FileText className="h-24 w-24 opacity-30" />
          <div key={item.product.id} className="pointer-events-none absolute inset-0 flex items-start justify-center overflow-hidden pt-4 sm:justify-end sm:pr-[10%]">
            <PDFThumbnail pdfUrl={item.thumbUrl} width={340} height={440} showTryDirect={false} className="shadow-2xl" />
          </div>
        </div>
      )}
      {item.kind !== "video" && <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />}
      {item.kind !== "video" && <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/50 to-transparent" />}

      {item.kind === "video" ? (
        <>
          <FeaturedVideo
            key={`${item.product.id}:${item.fullUrl}`}
            ref={featuredVideo}
            src={item.fullUrl}
            name={item.product.name}
            open={videoOpen}
            onOpenChange={setVideoOpen}
            position={videoPositions.current.get(item.fullUrl) ?? 0}
            onPositionChange={(position) => videoPositions.current.set(item.fullUrl, position)}
          />
          {!videoOpen && (
            <>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="min-h-0 flex-1" />
            </>
          )}
        </>
      ) : <div className="min-h-0 flex-1" />}

      <div className={cn("relative flex shrink-0 flex-col gap-2 p-4 sm:gap-3 sm:p-8", videoOpen && "bg-black sm:gap-2 sm:p-4")}>
        {!videoOpen && <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/70">Featured</p>}
        <h1 className={cn("line-clamp-2 max-w-2xl break-words font-serif text-2xl leading-tight text-white sm:text-4xl", videoOpen && "line-clamp-1 text-lg sm:text-xl")}>{item.product.name}</h1>
        {!videoOpen && item.product.description && (
          <p className="line-clamp-1 max-w-xl text-sm text-white/80 sm:line-clamp-2">{item.product.description}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {item.kind === "video" && !videoOpen && (
            <Button
              onClick={() => featuredVideo.current?.play()}
              aria-label={`Play ${item.product.name}`}
              title="Play video"
              className="h-10 w-10 rounded-full bg-white p-0 text-black hover:bg-white/90"
            >
              <Play className="ml-0.5 h-5 w-5 fill-current" />
            </Button>
          )}
          <Button
            onClick={() => onOpen(item)}
            aria-label="View"
            title="View"
            className="h-10 w-10 rounded-full bg-white p-0 text-black hover:bg-white/90"
          >
            <Eye className="h-5 w-5" />
          </Button>
          {item.kind !== "video" && item.localFile && onExportImage && (
            <Button
              onClick={() => { if (item.localFile) onExportImage(item.localFile); }}
              aria-label={`Export ${item.kind === "pdf" ? "PDF" : "image"} to Firebase`}
              title={`Export ${item.kind === "pdf" ? "PDF" : "image"} to Firebase`}
              className="h-10 w-10 rounded-full bg-white p-0 text-black hover:bg-white/90"
            >
              <Upload className="h-5 w-5" />
            </Button>
          )}
          {showDetailsLink && <Link
            href={`/product/${item.product.id}`}
            aria-label="Item details"
            title="Details"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Info className="h-5 w-5" />
          </Link>}
        </div>
        {items.length > 1 && (
          <div ref={filmstrip} aria-label="Featured items" className="scrollbar-hide relative flex touch-pan-x gap-2 overflow-x-auto px-1 py-1">
            {items.map((candidate) => {
              const active = candidate.product.id === item.product.id;
              return (
                <button
                  key={candidate.product.id}
                  type="button"
                  data-active={active}
                  aria-pressed={active}
                  aria-label={`Feature ${candidate.product.name}${candidate.kind === "video" ? " video" : ""}`}
                  onClick={() => onSelect(candidate)}
                  className={cn(
                    "relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black/40 ring-2 transition",
                    active ? "opacity-100 ring-white" : "opacity-60 ring-transparent hover:opacity-100"
                  )}
                >
                  {candidate.kind === "image" ? (
                    <FeaturedThumbnail item={candidate} />
                  ) : candidate.kind === "video" ? (
                    <VideoThumbnail key={candidate.fullUrl} src={candidate.fullUrl} />
                  ) : (
                    <span className="pointer-events-none absolute inset-0 flex items-start justify-center overflow-hidden bg-white">
                      <PDFThumbnail pdfUrl={candidate.thumbUrl} width={56} height={78} showTryDirect={false} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

const FeaturedVideo = forwardRef<{ play: () => void }, { src: string; name: string; open: boolean; onOpenChange: (open: boolean) => void; position: number; onPositionChange: (position: number) => void }>(function FeaturedVideo({ src, name, open, onOpenChange, position, onPositionChange }, ref) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const savedPosition = useRef(position);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previewSrc = src.includes("#") ? src : `${src}#t=0.1`;

  const play = () => {
    const video = videoRef.current;
    if (!video) return;
    if (error) video.load();
    setError(null);
    onOpenChange(true);
    setLoading(true);
    video.play().catch(() => {
      setLoading(false);
      setError("Unable to play this video. Please try again.");
    });
  };

  useImperativeHandle(ref, () => ({ play }));

  const close = () => {
    videoRef.current?.pause();
    onOpenChange(false);
    setLoading(false);
  };

  return (
    <div className={cn("bg-[#273d39]", open ? "relative min-h-[240px] flex-1 bg-black" : "absolute inset-0")}>
      <video
        ref={videoRef}
        src={previewSrc}
        playsInline
        controls={open}
        preload="metadata"
        aria-label={name}
        onLoadedMetadata={(event) => {
          if (savedPosition.current > 0) event.currentTarget.currentTime = savedPosition.current;
        }}
        onLoadedData={() => setLoading(false)}
        onPlaying={() => setLoading(false)}
        onWaiting={() => { if (open) setLoading(true); }}
        onTimeUpdate={(event) => {
          savedPosition.current = event.currentTarget.currentTime;
          onPositionChange(savedPosition.current);
        }}
        onError={() => {
          setLoading(false);
          setError("Video preview unavailable. Please try again.");
        }}
        className={cn("absolute inset-0 h-full w-full", open ? "object-contain" : "object-cover")}
      />
      {loading && !error && (
        <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 text-white">
          <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
          <span className="sr-only">Loading video</span>
        </div>
      )}
      {error && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 p-4 text-center text-sm text-white">
          <span>{error}</span>
          <button type="button" onClick={play} className="rounded-md bg-white px-3 py-2 font-semibold text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">Try again</button>
        </div>
      )}
      {open && (
        <button
          type="button"
          aria-label="Close video"
          title="Close video"
          onClick={close}
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X className="h-5 w-5" />
        </button>
      )}
    </div>
  );
});

function FeaturedThumbnail({ item }: { item: GalleryItem }) {
  const thumbnail = useGalleryThumbnail(item.thumbUrl, item.fullUrl);

  return (
    <span
      onMouseEnter={thumbnail.retry}
      className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-[#d6e0dc] to-[#354c46]"
    >
      {!thumbnail.failed && (
        <img
          src={thumbnail.src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={thumbnail.onLoad}
          onError={thumbnail.onError}
          className={cn("h-full w-full object-cover transition-opacity duration-300", thumbnail.loaded ? "opacity-100" : "opacity-0")}
        />
      )}
      {!thumbnail.loaded && (
        <span className={cn("absolute inset-0 flex items-center justify-center text-white/70", !thumbnail.failed && "animate-pulse")}>
          <FileImage className="h-5 w-5" />
        </span>
      )}
    </span>
  );
}
