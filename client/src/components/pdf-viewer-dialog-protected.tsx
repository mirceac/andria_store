import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, ZoomIn, ZoomOut, X, RefreshCw, FileText, RotateCw, Maximize, Minimize } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Document, Page } from 'react-pdf';
import { initPdfWorker } from '@/lib/pdf-worker';
import { useStorageCache } from "@/hooks/use-storage-cache";
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';
import './pdf-viewer.css';

// Initialize PDF worker
initPdfWorker();

interface PDFViewerDialogProtectedProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pdfUrl: string | null;
  title?: string;
  isPrivateProduct?: boolean;
}

export function PDFViewerDialogProtected({
  open,
  onOpenChange,
  pdfUrl,
  title,
  isPrivateProduct = false
}: PDFViewerDialogProtectedProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasErrorOccurred, setHasErrorOccurred] = useState(false);
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [startPosition, setStartPosition] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { markAsLoaded, hasBeenLoaded, clearCache } = useStorageCache(pdfUrl);

  const handleZoomIn = () => setScale(prev => prev + 0.1);
  const handleZoomOut = () => setScale(prev => Math.max(prev - 0.1, 0.5));
  const handleRotate = () => setRotation(prev => (prev + 90) % 360);
  const toggleFullscreen = () => setIsFullscreen(prev => !prev);
  const resetView = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setRotation(0);
  };

  // Debug logging
  useEffect(() => {
    if (open) {
      console.log('PDFViewerDialogProtected opened:', {
        pdfUrl,
        isPrivateProduct,
        willShowWatermark: !isPrivateProduct
      });
    }
  }, [open, pdfUrl, isPrivateProduct]);

  // Security measures and reset state when PDF changes or dialog opens/closes
  useEffect(() => {
    // Disable keyboard shortcuts that could be used to save/copy
    const handleKeyDown = (e: KeyboardEvent) => {
      // Disable common save/copy shortcuts
      if ((e.ctrlKey || e.metaKey) && ['s', 'a', 'c', 'p', 'i'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      // Disable F12 (dev tools)
      if (e.key === 'F12') {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      // Disable print screen
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };

    if (open) {
      document.addEventListener('keydown', handleKeyDown, true);
      // Disable drag and drop
      document.addEventListener('dragstart', (e) => e.preventDefault());
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('dragstart', (e) => e.preventDefault());
    };
  }, [open]);

  // Update URL with retry count
  useEffect(() => {
    if (!pdfUrl) {
      setCurrentUrl(null);
      return;
    }
    
    // If we've already successfully loaded this PDF before and we're not explicitly retrying,
    // just use the original URL
    if (hasBeenLoaded() && retryCount === 0) {
      setCurrentUrl(pdfUrl);
      setIsLoading(false);
      return;
    }
    
    if (retryCount > 0 && !pdfUrl.startsWith("blob:")) {
      const urlWithRetry = pdfUrl.includes('?') 
        ? `${pdfUrl}&retry=${retryCount}` 
        : `${pdfUrl}?retry=${retryCount}`;
      setCurrentUrl(urlWithRetry);
    } else {
      setCurrentUrl(pdfUrl);
    }
  }, [pdfUrl, retryCount, hasBeenLoaded]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (error) return; // Don't allow dragging if there's an error
    setIsDragging(true);
    setStartPosition({
      x: e.clientX - position.x,
      y: e.clientY - position.y
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    
    const newX = e.clientX - startPosition.x;
    const newY = e.clientY - startPosition.y;
    
    setPosition({ x: newX, y: newY });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (error) return;
    if (e.touches.length === 1) {
      setIsDragging(true);
      setStartPosition({
        x: e.touches[0].clientX - position.x,
        y: e.touches[0].clientY - position.y
      });
    } else if (e.touches.length === 2) {
      // Pinch to zoom
      setIsDragging(false);
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const distance = Math.hypot(
        touch1.clientX - touch2.clientX,
        touch1.clientY - touch2.clientY
      );
      setStartPosition({ x: distance, y: scale });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isDragging) {
      const newX = e.touches[0].clientX - startPosition.x;
      const newY = e.touches[0].clientY - startPosition.y;
      setPosition({ x: newX, y: newY });
    } else if (e.touches.length === 2) {
      // Pinch to zoom
      e.preventDefault();
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const distance = Math.hypot(
        touch1.clientX - touch2.clientX,
        touch1.clientY - touch2.clientY
      );
      const newScale = Math.min(Math.max((distance / startPosition.x) * startPosition.y, 0.5), 3);
      setScale(newScale);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  const handleRetry = () => {
    setIsLoading(true);
    setError(null);
    setHasErrorOccurred(false);
    clearCache(); // Clear the cache for this URL to force a reload
    setRetryCount(prev => prev + 1);
  };

  // Set up loading timeout
  useEffect(() => {
    if (open && currentUrl && !hasErrorOccurred) {
      // If we've already successfully loaded this PDF before and we're not explicitly retrying,
      // don't set up the loading process again
      if (hasBeenLoaded() && retryCount === 0) {
        setIsLoading(false);
        return;
      }

      // Check if we've exceeded maximum retry attempts (3 tries total)
      if (retryCount >= 3) {
        console.log('PDF viewer: Maximum retry attempts reached, stopping');
        setIsLoading(false);
        setHasErrorOccurred(true);
        setCurrentUrl(null);
        setError("Cannot load PDF - Maximum retry attempts exceeded. The file may be corrupted or unavailable.");
        return;
      }
      
      setIsLoading(true);
      setError(null);
      
      // Clear any existing timeout
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      
      // Set a new timeout - shorter timeout for quicker failure detection
      timeoutRef.current = setTimeout(() => {
        if (isLoading && retryCount < 3) {
          console.log('PDF viewer loading timed out, attempt:', retryCount + 1);
          // Auto-retry up to 3 times
          setRetryCount(prev => prev + 1);
        } else if (retryCount >= 3) {
          console.log('PDF viewer: Maximum retries reached after timeout');
          setIsLoading(false);
          setHasErrorOccurred(true);
          setCurrentUrl(null);
          setError("Cannot load PDF - The file appears to be unavailable or corrupted after multiple attempts.");
        }
      }, 3000); // Reduced to 3 seconds timeout
    }
    
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [open, currentUrl, retryCount, hasBeenLoaded, isLoading, hasErrorOccurred]);

  useEffect(() => {
    if (open) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
      setRotation(0);
      // Reset retry count when dialog is opened
      setRetryCount(0);
      // Reset error states
      setError(null);
      setHasErrorOccurred(false);
      setIsLoading(true);
    }
  }, [open]);

  // Copyright watermark overlay - static regardless of zoom level
  const getCopyrightOverlay = () => {
    // Fixed protection - same at all zoom levels
    const fixedOpacity = 0.25; // Consistent opacity
    const fixedDensity = 4; // Consistent number of watermarks

    const watermarks = [];
    for (let i = 0; i < fixedDensity; i++) {
      for (let j = 0; j < fixedDensity; j++) {
        watermarks.push(
          <div
            key={`${i}-${j}`}
            className="absolute text-white font-bold select-none pointer-events-none"
            style={{
              left: `${(i / fixedDensity) * 100 + 10}%`,
              top: `${(j / fixedDensity) * 100 + 10}%`,
              opacity: fixedOpacity,
              textShadow: '2px 2px 8px rgba(0,0,0,0.9), -2px -2px 8px rgba(0,0,0,0.9)',
              transform: `rotate(-25deg)`,
              fontSize: '1rem', // Fixed size
              zIndex: 10,
              fontWeight: 900,
              letterSpacing: '0.1em',
            }}
          >
            © ANDRIA STORE
          </div>
        );
      }
    }

    return (
      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 5 }}>
        {watermarks}
        {/* Fixed subtle grid overlay */}
        <div 
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `repeating-linear-gradient(
              45deg,
              transparent,
              transparent 40px,
              rgba(255,255,255,0.02) 41px,
              rgba(255,255,255,0.02) 42px
            ), repeating-linear-gradient(
              -45deg,
              transparent,
              transparent 40px,
              rgba(0,0,0,0.02) 41px,
              rgba(0,0,0,0.02) 42px
            )`,
            zIndex: 3,
          }}
        />
      </div>
    );
  };

  // Responsive dimensions that fit the dialog better
  const containerWidth = 600; // Max width available in dialog
  const containerHeight = 400; // Reasonable height for initial fit
  const baseWidth = scale === 1 ? Math.min(containerWidth, 500) : 500;
  const baseHeight = scale === 1 ? Math.min(containerHeight, 600) : 600;

  // Calculate the dimensions based on rotation
  const isLandscape = rotation === 90 || rotation === 270;
  const displayWidth = isLandscape ? baseHeight : baseWidth;
  const displayHeight = isLandscape ? baseWidth : baseHeight;

  // Convert scale to percentage
  const zoomPercentage = Math.round(scale * 100);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent 
        className={isFullscreen ? "max-w-full w-screen h-screen flex flex-col select-none p-0 m-0" : "max-w-screen-lg h-[80vh] flex flex-col select-none"}
        style={isFullscreen ? {
          width: '100vw',
          height: '100vh',
          maxWidth: '100vw',
          maxHeight: '100vh',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          MozUserSelect: 'none',
          msUserSelect: 'none',
        } : {
          userSelect: 'none',
          WebkitUserSelect: 'none',
          MozUserSelect: 'none',
          msUserSelect: 'none',
        }}
        onContextMenu={(e) => e.preventDefault()} // Disable right-click on entire dialog
      >
        {/* Title and controls row */}
        <div className="flex items-center justify-between py-2 border-b">
          {/* Left: Controls */}
          <div className="flex items-center gap-4">
            <Button
              variant="secondary"
              className="p-2"
              onClick={resetView}
              title="Reset view"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              className="p-2 hidden md:block"
              onClick={handleZoomOut}
              disabled={scale <= 0.5}
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
            <span className="w-16 text-center hidden md:block">
              {zoomPercentage}%
            </span>
            <Button
              variant="secondary"
              className="p-2 hidden md:block"
              onClick={handleZoomIn}
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              className="p-2 hidden md:block"
              onClick={handleRotate}
              title="Rotate 90°"
            >
              <RotateCw className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              className="p-2"
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </Button>
          </div>
          
          {/* Right: Title */}
          <div className="w-24">
            {title && <h2 className="text-lg font-medium text-gray-700 dark:text-foreground truncate max-w-[200px]">{title}</h2>}
          </div>
        </div>        {/* PDF Container - flex-grow to take up available space */}
        <div 
          ref={containerRef}
          className="flex-1 w-full h-full min-h-0 overflow-hidden relative cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none' }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="w-full h-full flex items-center justify-center bg-black/10 relative">
            {isLoading && !error && (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-50 dark:bg-muted">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
            )}
            {error && (
              <div className="absolute inset-0 flex items-center justify-center bg-amber-50 dark:bg-amber-950/60 p-4">
                <div className="text-center max-w-md p-4">
                  <div className="w-16 h-16 mx-auto mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="text-amber-500">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                      <polyline points="14,2 14,8 20,8"></polyline>
                      <line x1="16" y1="13" x2="8" y2="13"></line>
                      <line x1="16" y1="17" x2="8" y2="17"></line>
                      <line x1="10" y1="9" x2="8" y2="9"></line>
                      <line x1="3" y1="21" x2="21" y2="3" className="text-red-500" strokeWidth="1.5"></line>
                    </svg>
                  </div>
                  <p className="font-semibold text-lg text-amber-700 dark:text-amber-300 mb-2">Failed to load PDF</p>
                  <p className="text-sm text-amber-600 dark:text-amber-300 mb-4">{error}</p>
                  <div className="text-xs text-gray-500 dark:text-muted-foreground text-left bg-white dark:bg-card p-3 rounded-md shadow-sm">
                    <p className="mb-2">Possible solutions:</p>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>Check if the PDF file exists and is accessible</li>
                      <li>Verify the file is not corrupted</li>
                      <li>Try refreshing the page</li>
                      <li>Contact support if the problem persists</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
            <div 
              className="relative pointer-events-none"
              style={{
                transform: `translate(${position.x}px, ${position.y}px)`,
              }}
            >
              {currentUrl && !error && !hasErrorOccurred && (
                <Document
                  file={currentUrl}
                  onLoadSuccess={() => {
                    setIsLoading(false);
                    setError(null);
                    markAsLoaded(); // Mark this URL as successfully loaded
                    if (timeoutRef.current) {
                      clearTimeout(timeoutRef.current);
                    }
                  }}
                  onLoadError={(err) => {
                    console.error('Error loading PDF:', err, currentUrl, 'Attempt:', retryCount + 1);
                    
                    // Check if we've reached maximum retry attempts
                    if (retryCount >= 2) { // 0, 1, 2 = 3 attempts total
                      console.log('PDF viewer: Maximum retry attempts reached after error');
                      setIsLoading(false);
                      setHasErrorOccurred(true);
                      setCurrentUrl(null);
                      setError("Cannot load PDF - The file appears to be corrupted or unavailable after multiple attempts.");
                      
                      if (timeoutRef.current) {
                        clearTimeout(timeoutRef.current);
                      }
                      return;
                    }
                    
                    // For the first 2 attempts, try to determine the specific error type
                    setIsLoading(false);
                    
                    // Check if this is an "Invalid PDF structure" error - could be HTML response (file not found)
                    if (err && (err.name === 'InvalidPDFException' || err.message?.includes('Invalid PDF structure'))) {
                      console.log('PDF viewer: Invalid PDF structure detected, checking if file exists, attempt:', retryCount + 1);
                      
                      // Check if the server actually returned HTML (file not found case)
                      fetch(pdfUrl || '', { method: 'HEAD' })
                        .then(response => {
                          const contentType = response.headers.get('content-type') || '';
                          const isHtml = contentType.includes('text/html');
                          
                          if (isHtml || response.status === 404) {
                            console.log('PDF viewer: Server returned HTML/404, file not found');
                            setHasErrorOccurred(true);
                            setCurrentUrl(null);
                            setError("File not found - The PDF file does not exist");
                          } else {
                            console.log('PDF viewer: Server returned PDF content-type, will retry');
                            // Auto-retry for potentially corrupted PDF
                            setTimeout(() => {
                              if (retryCount < 2) {
                                setRetryCount(prev => prev + 1);
                              }
                            }, 1000); // Wait 1 second before retry
                          }
                        })
                        .catch(() => {
                          console.log('PDF viewer: Fetch failed, file not found');
                          setHasErrorOccurred(true);
                          setCurrentUrl(null);
                          setError("File not found - The PDF file does not exist");
                        });
                    } else {
                      // For other types of errors, retry
                      console.log('PDF viewer: Other error, will retry, attempt:', retryCount + 1);
                      setTimeout(() => {
                        if (retryCount < 2) {
                          setRetryCount(prev => prev + 1);
                        }
                      }, 1000); // Wait 1 second before retry
                    }
                    
                    if (timeoutRef.current) {
                      clearTimeout(timeoutRef.current);
                    }
                  }}
                  loading={null}
                  className="pdf-document"
                  onContextMenu={(e) => e.preventDefault()} // Disable right-click
                >
                  <Page
                    pageNumber={1}
                    width={displayWidth * scale}
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                    rotate={rotation}
                    onContextMenu={(e) => e.preventDefault()} // Disable right-click on PDF page
                  />
                </Document>
              )}
            </div>

            {/* Copyright overlay - only for public products */}
            {!isPrivateProduct && getCopyrightOverlay()}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}