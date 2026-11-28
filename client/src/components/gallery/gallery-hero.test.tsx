import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GalleryHero } from "./gallery-hero";
import type { GalleryItem } from "@/lib/gallery-media";

const video = {
  product: { id: 1, name: "Video one", description: null },
  kind: "video",
  fullUrl: "/one.mp4",
  thumbUrl: "/one.mp4",
  isPrivate: false,
} as GalleryItem;

const image = {
  product: { id: 2, name: "Image two", description: null },
  kind: "image",
  fullUrl: "/two.jpg",
  thumbUrl: "/two.jpg",
  isPrivate: false,
} as GalleryItem;

function Gallery() {
  const [item, setItem] = useState(video);
  return <GalleryHero item={item} items={[video, image]} onOpen={vi.fn()} onSelect={setItem} />;
}

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("featured gallery", () => {
  it("starts paused, plays on request, and retains position when closed or switched", async () => {
    const user = userEvent.setup();
    render(<Gallery />);
    const player = screen.getByLabelText("Video one") as HTMLVideoElement;
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(player.parentElement?.className).toContain("absolute inset-0");
    expect(screen.getByRole("heading", { name: "Video one" }).parentElement?.className).not.toContain("bg-black");
    const playButton = screen.getByRole("button", { name: "Play Video one" });
    expect(playButton.parentElement).toBe(screen.getByRole("button", { name: "View" }).parentElement);
    expect(playButton.parentElement).toBe(screen.getByRole("link", { name: "Item details" }).parentElement);

    await user.click(playButton);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    expect(player.controls).toBe(true);
    expect(player.className).toContain("object-contain");
    expect(player.parentElement?.className).toContain("min-h-[240px]");
    expect(player.closest("section")?.className).toContain("md:min-h-[560px]");
    expect(screen.getByLabelText("Featured items")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Loading video");
    fireEvent.playing(player);
    expect(screen.queryByRole("status")).toBeNull();

    player.currentTime = 12;
    fireEvent.timeUpdate(player);
    await user.click(screen.getByRole("button", { name: "Close video" }));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    expect(player.currentTime).toBe(12);
    expect(player.controls).toBe(false);
    expect(player.parentElement?.className).toContain("absolute inset-0");
    expect(player.closest("section")?.className).not.toContain("md:min-h-[560px]");

    await user.click(screen.getByRole("button", { name: "Feature Image two" }));
    expect(screen.getByRole("heading", { name: "Image two" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Feature Video one video" }));
    const restoredPlayer = screen.getByLabelText("Video one") as HTMLVideoElement;
    fireEvent.loadedMetadata(restoredPlayer);
    expect(restoredPlayer.currentTime).toBe(12);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  });

  it("selects a featured item using the keyboard", async () => {
    const user = userEvent.setup();
    render(<Gallery />);
    const strip = screen.getByLabelText("Featured items");
    const target = within(strip).getByRole("button", { name: "Feature Image two" });
    target.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { name: "Image two" })).toBeTruthy();
    expect(target.getAttribute("aria-pressed")).toBe("true");
  });

  it("shows a fallback and allows retry when playback fails", async () => {
    const user = userEvent.setup();
    render(<Gallery />);
    fireEvent.error(screen.getByLabelText("Video one"));
    expect(screen.getByRole("alert").textContent).toContain("Video preview unavailable");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalled();
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("Loading video");
  });

  it("reports rejected playback attempts", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new Error("Playback blocked"));
    const user = userEvent.setup();
    render(<Gallery />);
    await user.click(screen.getByRole("button", { name: "Play Video one" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Unable to play this video");
  });
});