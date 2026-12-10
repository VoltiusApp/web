import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@iconify/react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { GITHUB_REPO_URL } from "../lib/github";

const TITLE = "A free database client with ER diagrams";
const DESCRIPTION =
  "Voltius is a free database client for PostgreSQL, MySQL, MariaDB, SQL Server and SQLite, with an ER diagram that draws your schema. Reach servers through your SSH jump hosts.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/database" },
  openGraph: { title: `${TITLE} - Voltius`, description: DESCRIPTION, url: "/database", images: ["/opengraph-image"], type: "website" },
  twitter: { card: "summary_large_image", title: `${TITLE} - Voltius`, description: DESCRIPTION, images: ["/twitter-image"] },
};

const ENGINES = ["PostgreSQL", "MySQL", "MariaDB", "SQL Server", "SQLite"];

// Every line below is something the application does today (see the release
// notes of 0.91 and later); keep it that way when editing.
const FEATURES = [
  {
    icon: "lucide:network",
    title: "ER diagram",
    desc: "Draw a schema, or the tables you pick, as boxes and arrows laid out for you. Find a table, show keys only, zoom, drag, and export the result as SVG. On desktop.",
  },
  {
    icon: "lucide:route",
    title: "Through your jump hosts",
    desc: "Reach a database that sits behind SSH jump hosts without opening a tunnel by hand. Voltius can also find PostgreSQL, MySQL, MariaDB and SQL Server on a host, in containers or installed.",
  },
  {
    icon: "lucide:table-2",
    title: "Browse, query, edit",
    desc: "Open tables of any size, run queries in tabs, and edit cells. Changes are staged so you can review them before anything is written. Manual commit mode keeps statements in one transaction until you press Commit or Rollback.",
  },
  {
    icon: "lucide:git-compare",
    title: "Dump, restore, compare",
    desc: "Dump a database to a SQL file and restore one without pg_dump or mysqldump on the host. Compare the structure or the rows of two databases and get the SQL that makes one match the other.",
  },
  {
    icon: "lucide:smartphone",
    title: "Desktop and phone",
    desc: "Browse, query, dump, restore and compare also work on mobile. The ER diagram is desktop only.",
  },
  {
    icon: "lucide:hard-drive",
    title: "Local-first",
    desc: "No account needed. Your connections live on your machines, and connections you open go from your device to your server, through your jump hosts if you use them.",
  },
];

export default function DatabasePage() {
  return (
    <>
      <Navbar />
      <main>
        <section className="relative pt-40 pb-20 px-6 overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(6,182,212,0.12),transparent_60%)]" />
          <div className="relative max-w-4xl mx-auto text-center">
            <p className="text-cyan-400 text-sm font-mono mb-4">— database client</p>
            <h1 className="text-4xl md:text-6xl font-bold text-white leading-tight text-balance">
              A free database client with ER diagrams
            </h1>
            <p className="mt-6 text-lg text-zinc-400 leading-relaxed max-w-2xl mx-auto">
              The database client and the ER diagram are free. Open your schema as a diagram, query it,
              and reach it through the SSH hosts you already use.
            </p>
            <ul className="mt-8 flex flex-wrap justify-center gap-2" aria-label="Supported databases">
              {ENGINES.map((engine) => (
                <li key={engine} className="text-sm font-mono px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
                  {engine}
                </li>
              ))}
            </ul>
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

        {/* A frame of the real take behind video 55 (promo/public/er/t55-window.mp4, 17.3 s): the sample shop database at 44%. */}
        <section className="pb-16 px-6">
          <figure className="max-w-[960px] mx-auto rounded-xl overflow-hidden border border-white/10 bg-[#0b1220] shadow-[0_30px_80px_rgba(0,0,0,0.55)]">
            <Image
              src="/er/er-diagram-shop-schema.webp"
              alt="The Voltius ER diagram of a sample shop database with 24 tables, zoomed to 44%: shipments, products, reviews, customers and orders as boxes, their keys linked by arrows"
              width={958}
              height={628}
              sizes="(max-width: 1024px) 100vw, 958px"
              className="block w-full h-auto"
              priority
            />
          </figure>
        </section>

        <section className="pb-24 px-6">
          <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="p-6 rounded-2xl border border-border bg-surface hover:border-cyan-500/40 hover:shadow-[0_0_24px_rgba(6,182,212,0.07)] transition-all duration-300 group"
              >
                <Icon icon={feature.icon} className="text-3xl text-cyan-400 mb-4 group-hover:scale-110 transition-transform duration-200" />
                <h2 className="font-semibold text-white mb-2 group-hover:text-cyan-400 transition-colors duration-200">{feature.title}</h2>
                <p className="text-sm text-zinc-400 leading-relaxed">{feature.desc}</p>
              </div>
            ))}
          </div>

          <p className="max-w-3xl mx-auto mt-12 text-sm text-zinc-500 text-center leading-relaxed">
            Syncing your hosts between devices through Voltius Cloud (Pro) is separate: the database client
            and the ER diagram are free, with or without an account. Voltius is open source under AGPLv3.
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
