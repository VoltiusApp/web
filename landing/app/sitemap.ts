import type { MetadataRoute } from "next";
import { ALTERNATIVES, alternativePath } from "./lib/alternatives";
import { getBlogPosts } from "./lib/blog";
import { SITE_URL } from "./lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = ["", "/blog", "/database", "/delete-account", "/legal", "/privacy", "/teams", "/terms", ...ALTERNATIVES.map(({ slug }) => alternativePath(slug))].map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
  }));

  const blogRoutes = getBlogPosts().map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}`,
    lastModified: new Date(`${post.date}T00:00:00Z`),
  }));

  return [...staticRoutes, ...blogRoutes];
}
