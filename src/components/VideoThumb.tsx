"use client";
import { Film } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getNativeThumb, isNative } from "@/lib/native";
import { cn } from "@/lib/utils";

export default function VideoThumb({
  thumb,
  mediaId,
  uri,
  type = "video",
  className,
  children,
}: {
  thumb?: string;
  mediaId?: number;
  uri?: string;
  type?: "video" | "image";
  className?: string;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | undefined>(thumb);

  useEffect(() => {
    setSrc(thumb);
    if (thumb || !mediaId || !uri || !isNative()) return;
    const el = ref.current;
    if (!el) return;
    let dead = false;
    const io = new IntersectionObserver(
      (e) => {
        if (e[0].isIntersecting) {
          io.disconnect();
          getNativeThumb(uri, mediaId, type, type === "image" ? 240 : 320, type === "image" ? 240 : 180)
            .then((d) => !dead && setSrc(d))
            .catch(() => {});
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      dead = true;
      io.disconnect();
    };
  }, [thumb, mediaId, uri, type]);

  return (
    <div ref={ref} className={cn("relative overflow-hidden bg-surface2", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" decoding="async" className="h-full w-full object-cover" draggable={false} />
      ) : (
        <div className="grid h-full w-full place-items-center text-muted">
          <Film size={22} />
        </div>
      )}
      {children}
    </div>
  );
}
