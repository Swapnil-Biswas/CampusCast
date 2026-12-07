import Link from "next/link";
import { ImageOff } from "lucide-react";

// One product-style tile: picture on top, then the price or label, the name and a line about it.
export default function ShopCard({ href, image, alt, badge, tone, lead, title, meta, dim }) {
  return (
    <Link className={"shop-card" + (dim ? " dim" : "")} href={href}>
      <span className="shop-pic">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img src={image} alt={alt || ""} loading="lazy" /> : <span className="shop-none"><ImageOff size={28} aria-hidden="true" />No photo</span>}
        {badge && <em className="shop-badge" style={{ "--c": tone }}>{badge}</em>}
      </span>
      <span className="shop-info">
        {lead && <b className="shop-price">{lead}</b>}
        <span className="shop-title">{title}</span>
        <small>{meta}</small>
      </span>
    </Link>
  );
}
