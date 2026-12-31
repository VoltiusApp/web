import type { Metadata } from "next";
import Link from "next/link";
import { planById, trialCardLabel, trialLabel } from "@shared/plans";
import Navbar from "../components/Navbar";
import Teams from "../components/Teams";
import Footer from "../components/Footer";

const TITLE = "Voltius for teams: shared vaults, roles and audit";
const DESCRIPTION =
  "Share hosts, keys and snippets in end-to-end encrypted team vaults, give each member a role down to Connect-Only, and keep an audit log. Voltius Teams and Business.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/teams" },
  openGraph: { title: `${TITLE} - Voltius`, description: DESCRIPTION, url: "/teams", images: ["/opengraph-image"], type: "website" },
  twitter: { card: "summary_large_image", title: `${TITLE} - Voltius`, description: DESCRIPTION, images: ["/twitter-image"] },
};

const OFFERS = (["teams", "business"] as const).map((id) => planById(id)!);

export default function TeamsPage() {
  return (
    <>
      <Navbar />
      <main>
        <section className="pt-36 px-6">
          <div className="max-w-6xl mx-auto">
            <p className="text-cyan-400 text-sm font-mono mb-4">— voltius teams</p>
            <h1 className="text-4xl md:text-6xl font-bold text-white leading-tight text-balance max-w-3xl">
              Shared vaults, roles and audit for your team
            </h1>
          </div>
        </section>

        <Teams pricingHref="/#pricing" />

        <section className="pb-28 px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="text-3xl font-bold text-white mb-3">Two offers for teams</h2>
            <p className="text-zinc-400 mb-10 max-w-2xl">
              Both are per seat with a three-user minimum. See the home page for what each one costs.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {OFFERS.map((plan) => (
                <div key={plan.id} className="p-6 rounded-2xl border border-border bg-surface">
                  <h3 className="text-xl font-semibold text-white">{plan.name}</h3>
                  <p className="mt-2 text-sm text-zinc-400 leading-relaxed">{plan.desc}</p>
                  <ul className="mt-5 space-y-2 text-sm text-zinc-300">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-2">
                        <span aria-hidden className="text-cyan-400">+</span>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 text-xs text-zinc-500">
                    {plan.trial ? `${trialLabel(plan.trial)}, ${trialCardLabel(plan.trial)}.` : "No trial."}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-10">
              <Link
                href="/#pricing"
                className="inline-flex justify-center text-sm font-medium px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black transition-all duration-200 hover:shadow-[0_0_20px_rgba(6,182,212,0.35)]"
              >
                See the offers
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
