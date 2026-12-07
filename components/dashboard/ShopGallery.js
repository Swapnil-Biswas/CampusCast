"use client";
import { useState } from "react";
import { ImageOff } from "lucide-react";

// The big photo on an item page, with thumbnails when there is more than one.
export default function ShopGallery({ images, alt }) {
  const [at, setAt] = useState(0);
  return (
    <div className="shop-gallery">
      <div className="shop-main">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {images[at] ? <img src={images[at]} alt={alt} /> : <span className="shop-none"><ImageOff size={40} aria-hidden="true" />No photo added</span>}
      </div>
      {images.length > 1 && (
        <div className="shop-thumbs">
          {images.map((src, i) => (
            <button key={src} type="button" className={i === at ? "on" : ""} onClick={() => setAt(i)} aria-label={`Photo ${i + 1}`} aria-pressed={i === at}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
