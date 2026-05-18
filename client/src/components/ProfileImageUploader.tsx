import { useState } from "react";
import type { ChangeEvent } from "react";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { renderAvatar } from "@/lib/utils";

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

interface ProfileImageUploaderProps {
  value: string;
  name: string;
  disabled?: boolean;
  onChange: (imageData: string) => void;
  onError?: (message: string) => void;
}

export function ProfileImageUploader({
  value,
  name,
  disabled,
  onChange,
  onError,
}: ProfileImageUploaderProps) {
  const [loading, setLoading] = useState(false);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      onError?.("Upload a JPG, PNG, or WEBP image.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      onError?.("Profile image must be 2MB or smaller.");
      return;
    }

    setLoading(true);
    const reader = new FileReader();
    reader.onload = () => {
      onChange(String(reader.result || ""));
      setLoading(false);
    };
    reader.onerror = () => {
      onError?.("Failed to read image file.");
      setLoading(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col items-start gap-2">
      {renderAvatar(value, name, "h-16 w-16")}
      <div className="relative">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          onChange={handleFileChange}
          disabled={disabled || loading}
        />
        <Button type="button" variant="outline" size="sm" disabled={disabled || loading}>
          {loading ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="mr-1.5 h-3.5 w-3.5" />
          )}
          {loading ? "Uploading..." : "Upload Image"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">JPG, PNG, or WEBP. Max 2MB.</p>
    </div>
  );
}
