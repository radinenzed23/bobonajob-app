"use client";
import { useState, useTransition } from "react";
import { sendCheckoutLink } from "../../actions";
import { PACKAGES } from "@/lib/format";

export function CheckoutLinkForm({ leadId, defaultPackage, hasEmail }: { leadId: string; defaultPackage: string; hasEmail: boolean }) {
  const [pending, start] = useTransition();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-3"
      action={(fd) =>
        start(async () => {
          setError("");
          try {
            const r = await sendCheckoutLink(leadId, fd);
            setUrl(r.url);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Something went wrong");
          }
        })
      }
    >
      <select name="package" defaultValue={defaultPackage} className="input">
        {Object.entries(PACKAGES).map(([k, p]) => <option key={k} value={k}>{p.name} · ${p.fee}/mo</option>)}
      </select>
      <button className="btn-amber w-full" disabled={pending || !hasEmail}>{pending ? "Creating link…" : "Email sign-up link"}</button>
      {!hasEmail ? <p className="text-xs text-err">Add their email first.</p> : null}
      {url ? (
        <p className="break-all text-xs text-ok">Sent. Link: <a className="underline" href={url} target="_blank" rel="noreferrer">{url}</a></p>
      ) : null}
      {error ? <p className="text-xs text-err">{error}</p> : null}
    </form>
  );
}
