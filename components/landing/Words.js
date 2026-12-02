// Headline split into words, each behind a clipping mask so it can slide up into view.
// Rendered on the server, so there is no flash and no hydration mismatch.
// `children` is an array of strings; wrap a phrase as { em: "text" } to colour it.
export default function Words({ as: Tag = "h2", className = "", parts, serifLast = false, ...rest }) {
  let n = 0;
  const label = parts.map((p) => (typeof p === "string" ? p : p.em)).join(" ");
  return (
    <Tag className={className} aria-label={label} data-split {...rest}>
      {parts.map((p, pi) => {
        const text = typeof p === "string" ? p : p.em;
        const em = typeof p !== "string";
        return text.split(" ").map((w, wi) => (
          <span key={`${pi}-${wi}`}>
            <span className="w" aria-hidden="true">
              <span className={"w-i" + (em ? " is-em" : "") + (em && serifLast ? " is-serif" : "")} style={{ "--w": n++ }}>{w}</span>
            </span>{" "}
          </span>
        ));
      })}
    </Tag>
  );
}
