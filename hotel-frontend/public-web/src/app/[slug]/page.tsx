import { permanentRedirect } from "next/navigation";

export default async function LegacyContentPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  permanentRedirect(`/dynamic/${encodeURIComponent(slug)}`);
}
