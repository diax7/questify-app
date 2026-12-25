"use client";

import { useState, type ComponentProps } from "react";

/**
 * A picture beside words that say it all. When it cannot be loaded, as on a page that has just lost its connection, its
 * place stays empty: the browser's frame for a broken picture never stands there.
 */
export function ArtImage({
  src,
  style,
  onArrived,
  ...rest
}: Omit<ComponentProps<"img">, "alt" | "src" | "ref"> &
  Readonly<{
    src: string;
    /** The picture is here, and may still have to be decoded. Said again whenever the picture beside it is drawn again. */
    onArrived?: (image: HTMLImageElement) => void;
  }>) {
  const [lost, setLost] = useState<string | null>(null);
  return (
    <img
      {...rest}
      // One that failed or arrived before the page could listen is found when the page takes over.
      ref={(image) => {
        if (image?.complete !== true) return;
        if (image.naturalWidth === 0) setLost(src);
        else onArrived?.(image);
      }}
      src={src}
      alt=""
      style={lost === src ? { ...style, visibility: "hidden" } : style}
      onError={() => setLost(src)}
      onLoad={(event) => {
        setLost(null);
        onArrived?.(event.currentTarget);
      }}
    />
  );
}
