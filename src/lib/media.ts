import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Private draft files are shown through short-lived signed links (1 hour).
export async function signedMedia(supabase: SupabaseClient, paths: string[] | null) {
  if (!paths?.length) return [];
  const { data } = await supabase.storage.from("drafts").createSignedUrls(paths, 3600);
  return (data ?? []).filter((d) => d.signedUrl).map((d) => ({
    path: d.path ?? "",
    url: d.signedUrl as string,
    isVideo: /\.(mp4|mov|webm)$/i.test(d.path ?? ""),
  }));
}
