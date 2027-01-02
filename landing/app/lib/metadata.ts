import type { Metadata } from "next";
import { SITE_NAME } from "./site";

/** Metadata of a landing page: `path` is its canonical address. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  const shared = { title: `${title} - ${SITE_NAME}`, description };
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...shared, url: path, images: ["/opengraph-image"], type: "website" },
    twitter: { ...shared, card: "summary_large_image", images: ["/twitter-image"] },
  };
}
