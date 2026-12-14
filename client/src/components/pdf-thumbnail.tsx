import { useState, useEffect, useRef, useMemo } from "react";
import { Document, Page } from 'react-pdf';
import { Loader2, FileText, RefreshCw, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { initPdfWorker } from "@/lib/pdf-worker";
import { useStorageCache } from "@/hooks/use-storage-cache";
import { useNearViewport } from "@/hooks/use-near-viewport";

interface PDFThumbnailProps {
  pdfUrl: string;
  onClick?: () => void;
  width?: number;
  height?: number;
  className?: string;
  showTryDirect?: boolean; // New prop to control Try Direct buttons
}

export function PDFThumbnail({ 
  pdfUrl, 
  onClick, 
  width = 130,   // default width
  height = 182, // default height (maintaining 1.4 aspect ratio)
  className,
  showTryDirect = true, // Default to true for backward compatibility
}: PDFThumbnailProps) {
  const { ref, visible } = useNearViewport();
  // Check if this is an external URL (not from our domain)
  const isExternalUrl = useMemo(() => {
    if (!pdfUrl || pdfUrl.startsWith("blob:")) return false;
    try {
      const url = new URL(pdfUrl);
      return url.hostname !== window.location.hostname;
    } catch {
      // If URL parsing fails, assume it's a relative URL (internal)
      return false;
    }
  }, [pdfUrl]);

  // State management for both internal and external PDFs
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  
    // Generate URL using useMemo to prevent unnecessary re-renders
  const currentUrl = useMemo(() => {
    if (!pdfUrl) return null;
    if (pdfUrl.startsWith("blob:")) return pdfUrl;
    
    // For external URLs, use the PDF proxy (similar to how images work)
    if (isExternalUrl) {
      return retryCount > 0 
        ? `/api/proxy/pdf?url=${encodeURIComponent(pdfUrl)}&retry=${retryCount}&t=${Date.now()}`
        : `/api/proxy/pdf?url=${encodeURIComponent(pdfUrl)}&t=${Date.now()}`;
    }
    
    // For internal URLs, use them directly
    const baseUrl = pdfUrl.split('?')[0];
    return retryCount > 0 
      ? `${baseUrl}?retry=${retryCount}&t=${Date.now()}`
      : `${baseUrl}?t=${Date.now()}`;
  }, [pdfUrl, retryCount, isExternalUrl]);

  // Initialize the PDF worker
  useEffect(() => {
    if (visible) initPdfWorker();
  }, [visible]);

  // Single effect to handle loading state and timeout
  useEffect(() => {
    if (!visible) return;
    if (!currentUrl) {
      setError("No PDF available");
      setIsLoading(false);
      return;
    }

    console.log('PDF thumbnail: Starting load for URL:', currentUrl);
    setError(null);
    setIsLoading(true);

    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // Set timeout for missing files - longer timeout for external URLs since they go through proxy
    const timeoutDuration = isExternalUrl ? 8000 : 3000;
    timeoutRef.current = setTimeout(() => {
      console.log('PDF thumbnail: Timeout reached, setting appropriate error');
      setIsLoading(false);
      setError(isExternalUrl ? "External PDF - Click to view" : "File not found");
    }, timeoutDuration);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [currentUrl, visible]);

  const handleRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    console.log('PDF thumbnail: Retrying load');
    setRetryCount(prev => prev + 1);
  };

  return (
    <div 
      ref={ref}
      className={cn(
        "relative bg-white dark:bg-card border border-gray-200 dark:border-border rounded overflow-hidden cursor-pointer hover:shadow-md transition-shadow flex items-center justify-center group",
        className
      )}
      style={{ width: `${width}px`, height: `${height}px` }}
      onClick={onClick}
    >
      {visible && isLoading && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-50 dark:bg-muted">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      )}
      {error && (
        <div className={cn(
          "absolute inset-0 flex flex-col items-center justify-center p-2 text-center",
          isExternalUrl ? "bg-blue-50 dark:bg-blue-950/60 text-gray-600 dark:text-muted-foreground" : "bg-gray-50 dark:bg-muted text-gray-500 dark:text-muted-foreground"
        )}>
          <FileText className={cn(
            "h-8 w-8 mb-1",
            isExternalUrl ? "text-blue-500" : "text-gray-400 dark:text-muted-foreground"
          )} />
          <span className="text-xs font-medium">
            {error === "External PDF - Click to view" ? "PDF" : 
             isExternalUrl ? "PDF" : 
             error === "File not found" ? "File not found" : 
             error === "Invalid PDF file" ? "Invalid PDF file" : 
             "PDF unavailable"}
          </span>
          {(isExternalUrl || error === "External PDF - Click to view") && (
            <span className="text-xs text-gray-500 dark:text-muted-foreground mt-1">
              {error === "External PDF - Click to view" ? "Click to view" : "External"}
            </span>
          )}
          {showTryDirect && (error === "Invalid PDF file" || isExternalUrl || error === "External PDF - Click to view") && (
            <button
              className="mt-2 flex items-center px-2 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 text-xs"
              onClick={(e) => {
                e.stopPropagation();
                window.open(pdfUrl, '_blank');
              }}
            >
              <ExternalLink className="w-3 h-3 mr-1" />
              Try Direct
            </button>
          )}
          {!isExternalUrl && error !== "File not found" && error !== "Invalid PDF file" && (
            <button
              className="mt-2 flex items-center px-2 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 text-xs"
              onClick={handleRetry}
            >
              <RefreshCw className="w-3 h-3 mr-1" />
              Retry
            </button>
          )}
        </div>
      )}
      {visible && currentUrl && (
        <div key={`pdf-${retryCount}`} className="w-full h-full flex items-center justify-center overflow-hidden">
          <div className="transform scale-100 origin-center max-w-full max-h-full">
            <Document
              file={currentUrl}
            onLoadSuccess={() => {
              console.log('PDF thumbnail: onLoadSuccess called for', currentUrl);
              setIsLoading(false);
              setError(null);
              if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
              }
            }}
            onLoadError={(err) => {
              console.log('PDF thumbnail: onLoadError called for', currentUrl, 'Error:', err);
              setIsLoading(false);
              
              // Check if this is an "Invalid PDF structure" error
              if (err && (err.name === 'InvalidPDFException' || err.message?.includes('Invalid PDF structure'))) {
                console.log('PDF thumbnail: Invalid PDF structure detected for', currentUrl);
                
                // First check if the server actually returned HTML (file not found case)
                if (!currentUrl) {
                  setError("File not found");
                  return;
                }
                
                fetch(currentUrl, { method: 'HEAD' })
                  .then(response => {
                    const contentType = response.headers.get('content-type') || '';
                    const isHtml = contentType.includes('text/html');
                    
                    if (isHtml || response.status === 404) {
                      console.log('PDF thumbnail: Server returned HTML/404, this is a missing file');
                      setIsLoading(false);
                      setError("File not found");
                    } else {
                      console.log('PDF thumbnail: Server returned PDF content-type, this is a corrupted file');
                      setIsLoading(false);
                      setError("Invalid PDF file");
                    }
                  })
                  .catch(() => {
                    // If fetch fails, assume it's a missing file
                    console.log('PDF thumbnail: Fetch failed, assuming missing file');
                    setIsLoading(false);
                    setError("File not found");
                  });
                
                if (timeoutRef.current) {
                  clearTimeout(timeoutRef.current);
                }
                return;
              }
              
              // For other errors, do a quick HEAD request to determine the issue
              console.log('PDF thumbnail: Other error, testing URL:', currentUrl, 'Error type:', err?.name, 'Message:', err?.message);
              
              if (!currentUrl) {
                setError("File not found");
                return;
              }
              
              fetch(currentUrl, { method: 'HEAD' })
                .then(response => {
                  console.log('PDF thumbnail fetch response:', response.status, response.headers.get('content-type'), currentUrl);
                  
                  // Check if it's a 404 OR if we got HTML/JSON instead of a PDF (fallback responses)
                  const contentType = response.headers.get('content-type') || '';
                  const isHtml = contentType.includes('text/html');
                  const isJson = contentType.includes('application/json');
                  
                  if (response.status === 404 || isHtml || isJson) {
                    console.log('PDF thumbnail: Setting "File not found" error for', currentUrl, 'Status:', response.status, 'Content-Type:', contentType);
                    setIsLoading(false);
                    setError("File not found");
                  } else {
                    console.log('PDF thumbnail: Setting generic error for', currentUrl);
                    setIsLoading(false);
                    setError(err?.message || "Failed to load PDF");
                  }
                })
                .catch((fetchErr) => {
                  console.log('PDF thumbnail fetch error:', fetchErr, currentUrl);
                  console.log('PDF thumbnail: Setting "File not found" due to fetch error');
                  setIsLoading(false);
                  setError("File not found"); // Assume network errors mean file not found
                });
              
              if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
              }
            }}
            loading={null}
            className="flex items-center justify-center"
          >
            <Page
              pageNumber={1}
              width={width}
              renderTextLayer={false}
              renderAnnotationLayer={false}
            />
          </Document>
          </div>
        </div>
      )}

      {/* Show "Try Direct" button on hover when PDF is successfully loaded */}
      {showTryDirect && !error && !isLoading && currentUrl && (
        <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <button
            className="p-1.5 bg-black/60 text-white rounded-full hover:bg-black/80 flex items-center justify-center shadow-lg"
            onClick={(e) => {
              e.stopPropagation();
              window.open(pdfUrl, '_blank');
            }}
            title="View original PDF in new tab"
          >
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}