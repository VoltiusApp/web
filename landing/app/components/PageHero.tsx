import Link from "next/link";
import { GITHUB_REPO_URL } from "../lib/github";

export default function PageHero({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative pt-40 pb-20 px-6 overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(6,182,212,0.12),transparent_60%)]" />
      <div className="relative max-w-4xl mx-auto text-center">
        <p className="text-cyan-400 text-sm font-mono mb-4">— {eyebrow}</p>
        <h1 className="text-4xl md:text-6xl font-bold text-white leading-tight text-balance">{title}</h1>
        <p className="mt-6 text-lg text-zinc-400 leading-relaxed max-w-2xl mx-auto">{lead}</p>
        {children}
        <div className="mt-10 flex flex-col sm:flex-row justify-center gap-4">
          <Link
            href="/#download"
            className="inline-flex justify-center text-sm font-medium px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black transition-all duration-200 hover:shadow-[0_0_20px_rgba(6,182,212,0.35)]"
          >
            Download Voltius
          </Link>
          <a
            href={GITHUB_REPO_URL}
            className="inline-flex justify-center text-sm font-medium px-6 py-3 rounded-xl border border-border hover:border-zinc-600 text-zinc-300 hover:text-white transition-colors"
          >
            View the source
          </a>
        </div>
      </div>
    </section>
  );
}
