import * as React from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";

type DatePickerProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> & {
    value?: string;
    onChange?: (value: string) => void;
};

export const DatePicker = React.forwardRef<HTMLInputElement, DatePickerProps>(
    ({ className, value, onChange, ...props }, ref) => {
        return (
            <Input
                ref={ref}
                type="date"
                value={value}
                onChange={(e) => onChange?.(e.target.value)}
                className={cn("w-auto", className)}
                {...props}
            />
        );
    }
);

DatePicker.displayName = "DatePicker";

type DateRangePickerProps = {
    startDate?: string;
    endDate?: string;
    onStartChange?: (value: string) => void;
    onEndChange?: (value: string) => void;
    className?: string;
};

export const DateRangePicker = ({
    startDate,
    endDate,
    onStartChange,
    onEndChange,
    className,
}: DateRangePickerProps) => {
    return (
        <div className={cn("flex items-center gap-2", className)}>
            <DatePicker value={startDate} onChange={onStartChange} />
            <span className="text-xs text-muted">to</span>
            <DatePicker value={endDate} onChange={onEndChange} />
        </div>
    );
};
