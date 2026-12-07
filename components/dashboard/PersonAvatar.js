import { initials } from "../../lib/connect/profile";

// Their photo if they added one, otherwise their initials.
export default function PersonAvatar({ name, url, big }) {
  const cls = big ? "avatar big" : "avatar";
  return url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className={cls} src={url} alt="" loading="lazy" style={{ objectFit: "cover" }} />
    : <span className={cls} aria-hidden="true">{initials(name)}</span>;
}
