import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

type PaginationProps = {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    className?: string;
};

export const Pagination = ({ currentPage, totalPages, onPageChange, className }: PaginationProps) => {
    if (totalPages <= 1) return null;

    const pages = React.useMemo(() => {
        const result: (number | "...")[] = [];
        const showPages = 5;
        const half = Math.floor(showPages / 2);

        let start = Math.max(1, currentPage - half);
        let end = Math.min(totalPages, start + showPages - 1);

        if (end - start < showPages - 1) {
            start = Math.max(1, end - showPages + 1);
        }

        if (start > 1) {
            result.push(1);
            if (start > 2) result.push("...");
        }

        for (let i = start; i <= end; i++) {
            result.push(i);
        }

        if (end < totalPages) {
            if (end < totalPages - 1) result.push("...");
            result.push(totalPages);
        }

        return result;
    }, [currentPage, totalPages]);

    return (
        <div className={cn("flex items-center gap-1", className)}>
            <Button
                variant="ghost"
                size="sm"
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="h-8 w-8 p-0"
            >
                ‹
            </Button>

            {pages.map((page, index) =>
                page === "..." ? (
                    <span key={`ellipsis-${index}`} className="px-2 text-xs text-muted">
                        ...
                    </span>
                ) : (
                    <Button
                        key={page}
                        variant={page === currentPage ? "default" : "ghost"}
                        size="sm"
                        onClick={() => onPageChange(page)}
                        className="h-8 w-8 p-0 text-xs"
                    >
                        {page}
                    </Button>
                )
            )}

            <Button
                variant="ghost"
                size="sm"
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="h-8 w-8 p-0"
            >
                ›
            </Button>
        </div>
    );
};
