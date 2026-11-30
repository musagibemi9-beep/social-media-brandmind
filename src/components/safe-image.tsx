"use client";

import { useState, type ReactNode } from "react";
import AppIcon from "@/components/app-icon";

export default function SafeImage({
  src,
  alt = "",
  className = "",
  style,
  loading,
  draggable,
  referrerPolicy,
  fallback,
  fallbackLabel = "Preview unavailable",
}: {
  src: string;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
  loading?: "eager" | "lazy";
  draggable?: boolean;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  fallback?: ReactNode;
  fallbackLabel?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src || !src;

  if (failed) {
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <span
        className={`inline-flex items-center justify-center gap-1 rounded bg-slate-100/80 px-2 py-1 text-[11px] font-medium text-slate-500 ${className}`}
        style={style}
        aria-label={fallbackLabel}
      >
        <AppIcon name="layout-grid" size={14} />
        <span className="truncate">{fallbackLabel}</span>
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={style}
      loading={loading}
      draggable={draggable}
      referrerPolicy={referrerPolicy}
      onError={() => setFailedSrc(src)}
    />
  );
}
