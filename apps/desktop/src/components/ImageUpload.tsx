import { useRef, useState, useCallback } from "react";
import { Upload, X, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ImageUploadProps = {
    value?: string;
    onChange: (value: string | undefined) => void;
    className?: string;
};

export const ImageUpload = ({ value, onChange, className }: ImageUploadProps) => {
    const inputRef = useRef<HTMLInputElement>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleClick = () => {
        inputRef.current?.click();
    };

    const handleChange = useCallback(
        async (event: React.ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0];
            if (!file) return;

            // Validate file type
            if (!file.type.startsWith("image/")) {
                setError("Please select an image file");
                return;
            }

            // Validate file size (max 2MB)
            if (file.size > 2 * 1024 * 1024) {
                setError("Image must be less than 2MB");
                return;
            }

            setIsLoading(true);
            setError(null);

            try {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const base64 = e.target?.result as string;
                    onChange(base64);
                    setIsLoading(false);
                };
                reader.onerror = () => {
                    setError("Failed to read image");
                    setIsLoading(false);
                };
                reader.readAsDataURL(file);
            } catch {
                setError("Failed to process image");
                setIsLoading(false);
            }

            // Reset input
            event.target.value = "";
        },
        [onChange]
    );

    const handleRemove = () => {
        onChange(undefined);
        setError(null);
    };

    return (
        <div className={cn("space-y-2", className)}>
            <label htmlFor="product-image-upload" className="sr-only">
                Upload product image
            </label>
            <input
                ref={inputRef}
                id="product-image-upload"
                type="file"
                accept="image/*"
                onChange={handleChange}
                className="hidden"
                aria-label="Upload product image"
            />

            {value ? (
                <div className="relative">
                    <img
                        src={value}
                        alt="Product preview"
                        className="h-32 w-32 rounded-xl border border-border object-cover"
                    />
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemove}
                        className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-danger p-0 text-white hover:bg-danger/90"
                        aria-label="Remove image"
                    >
                        <X className="h-3 w-3" />
                    </Button>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={handleClick}
                    disabled={isLoading}
                    aria-label="Click to upload product image"
                    className={cn(
                        "flex h-32 w-32 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-colors",
                        "border-border hover:border-accent hover:bg-accent-light",
                        isLoading && "cursor-not-allowed opacity-50"
                    )}
                >
                    {isLoading ? (
                        <Loader2 className="h-6 w-6 animate-spin text-muted" />
                    ) : (
                        <>
                            <Upload className="h-6 w-6 text-muted" />
                            <span className="text-xs text-muted">Upload</span>
                        </>
                    )}
                </button>
            )}

            {error && (
                <p className="text-xs text-danger" role="alert">{error}</p>
            )}
        </div>
    );
};
