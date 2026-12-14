import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PaginationControlsProps {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (nextPage: number) => void;
  isLoading?: boolean;
  compact?: boolean;
}

export function PaginationControls({
  page,
  pageSize,
  totalCount,
  onPageChange,
  isLoading = false,
  compact = false,
}: PaginationControlsProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  if (totalCount <= pageSize && page === 1) {
    return null;
  }

  const start = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalCount, page * pageSize);

  return (
    <div
      className={`flex items-center justify-between gap-2 border-t border-border ${
        compact ? "px-3 py-2 text-xs" : "px-4 py-3 text-sm"
      }`}
    >
      <span className="text-muted-foreground">
        {compact
          ? `${start}–${end} of ${totalCount}`
          : `Showing ${start}–${end} of ${totalCount}`}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
          {!compact && <span className="ml-1">Previous</span>}
        </Button>
        <span className="px-2 text-muted-foreground whitespace-nowrap">
          Page {page} of {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          aria-label="Next page"
        >
          {!compact && <span className="mr-1">Next</span>}
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
