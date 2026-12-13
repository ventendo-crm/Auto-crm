"use client";

import { Camera } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { cn } from "@/lib/utils";

interface MobileCameraButtonProps {
  disabled?: boolean;
  className?: string;
  onPick: (file: File) => void;
}

export function MobileCameraButton({ disabled, className, onPick }: MobileCameraButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobile();

  if (!isMobile) return null;

  return (
    <span className={cn("inline-flex min-w-0", className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <Camera className="h-4 w-4" />
        Снять
      </Button>
    </span>
  );
}
