import type { ReactNode } from "react";

type Media = { path: string; url: string; isVideo: boolean };
type D = { title: string; body: string | null; audience: string | null; budget_cad: number | null; platform: string | null; kind: string };

// How a draft looks to the client: media first, then the words, then who sees it and the budget.
export function DraftPreview({ d, media, footer }: { d: D; media: Media[]; footer?: ReactNode }) {
  return (
    <div className="card overflow-hidden">
      {media.length ? (
        <div className={`grid gap-1 bg-soft ${media.length > 1 ? "grid-cols-2" : ""}`}>
          {media.map((m) =>
            m.isVideo ? <video key={m.path} src={m.url} controls playsInline className="aspect-square w-full object-cover" /> :
              <img key={m.path} src={m.url} alt="" className="aspect-square w-full object-cover" />,
          )}
        </div>
      ) : null}
      <div className="space-y-3 p-4">
        <div className="text-xs font-medium uppercase tracking-wide text-mute">{d.kind}{d.platform ? ` · ${d.platform}` : ""}</div>
        <h3 className="text-lg font-semibold">{d.title}</h3>
        {d.body ? <p className="whitespace-pre-line text-sm">{d.body}</p> : null}
        {(d.audience || d.budget_cad) ? (
          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-soft p-3 text-sm">
            {d.audience ? <div><dt className="text-xs text-mute">Who sees it</dt><dd>{d.audience}</dd></div> : null}
            {d.budget_cad ? <div><dt className="text-xs text-mute">Budget</dt><dd>${d.budget_cad} CAD</dd></div> : null}
          </dl>
        ) : null}
        {footer}
      </div>
    </div>
  );
}
