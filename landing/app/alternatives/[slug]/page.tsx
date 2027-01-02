import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { planById, trialCardLabel, trialLabel } from "@shared/plans";
import Navbar from "../../components/Navbar";
import PageHero from "../../components/PageHero";
import Footer from "../../components/Footer";
import { ALTERNATIVES, CHECKED, alternativePath } from "../../lib/alternatives";
import { pageMetadata } from "../../lib/metadata";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return ALTERNATIVES.map(({ slug }) => ({ slug }));
}

async function find(params: Props["params"]) {
  const { slug } = await params;
  return ALTERNATIVES.find((alternative) => alternative.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, title, description } = await find(params);
  return pageMetadata(alternativePath(slug), title, description);
}

export default async function AlternativePage({ params }: Props) {
  const { name, title, lead, rows, reasons, keep, move, sources } = await find(params);
  const trial = planById("teams")!.trial!;

  return (
    <>
      <Navbar />
      <main>
        <PageHero eyebrow={`voltius and ${name.toLowerCase()}`} title={title} lead={lead} />

        <section className="pb-20 px-6">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-3xl font-bold text-white mb-8">Voltius and {name}, side by side</h2>
            <div className="overflow-hidden rounded-2xl border border-border bg-surface">
              <table className="w-full table-fixed text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border text-white">
                    <td className="p-3 sm:p-4" />
                    <th scope="col" className="p-3 sm:p-4 font-semibold text-cyan-400">Voltius</th>
                    <th scope="col" className="p-3 sm:p-4 font-semibold">{name}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label} className="border-b border-border last:border-0 align-top">
                      <th scope="row" className="p-3 sm:p-4 font-medium text-zinc-300">{row.label}</th>
                      <td className="p-3 sm:p-4 text-zinc-200">{row.voltius}</td>
                      <td className="p-3 sm:p-4 text-zinc-400">{row.other}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-xs text-zinc-500">
              {name} facts checked on {CHECKED}:{" "}
              {sources.map((source, i) => (
                <span key={source}>
                  {i > 0 && ", "}
                  <a href={source} rel="nofollow noreferrer" className="underline hover:text-zinc-300">{source.replace("https://", "")}</a>
                </span>
              ))}
              . {name} is a trademark of its owner and is not affiliated with Voltius.
            </p>
          </div>
        </section>

        <section className="pb-20 px-6">
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-5">
            {reasons.map((reason) => (
              <div key={reason.title} className="p-6 rounded-2xl border border-border bg-surface">
                <h2 className="font-semibold text-white mb-2">{reason.title}</h2>
                <p className="text-sm text-zinc-400 leading-relaxed">{reason.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="pb-28 px-6">
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-14">
            <div>
              <h2 className="text-2xl font-bold text-white mb-3">Bring your hosts from {name}</h2>
              <p className="text-zinc-400 leading-relaxed">{move}</p>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white mb-3">Keep {name} if</h2>
              <ul className="list-disc pl-5 space-y-2 text-zinc-400 leading-relaxed">
                {keep.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
            <div className="md:col-span-2 p-8 rounded-2xl border border-border bg-surface">
              <h2 className="text-2xl font-bold text-white mb-3">Sharing servers with colleagues?</h2>
              <p className="text-zinc-400 leading-relaxed max-w-2xl">
                Voltius Teams has a {trialLabel(trial)}, {trialCardLabel(trial)}.{" "}
                <Link href="/teams" className="text-cyan-400 hover:underline">See what teams get</Link>, or write to{" "}
                <a href="mailto:contact@voltius.app" className="text-cyan-400 hover:underline">contact@voltius.app</a>.
              </p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
