import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — Voltius",
};

const EFFECTIVE_DATE = "December 31, 2026";
const CONTACT_EMAIL = "contact@voltius.app";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] text-[#f0f0f5]">
      <header className="border-b border-[#1e1e2e] px-6 py-4">
        <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-200 transition-colors">
          ← Voltius
        </Link>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-16">
        <p className="text-sm text-zinc-500 mb-2">Last updated: {EFFECTIVE_DATE}</p>
        <h1 className="text-3xl font-bold mb-10">Privacy Policy</h1>

        <div className="space-y-10 text-zinc-300 leading-relaxed">
          <Section title="1. Who we are">
            <p>
              Killian Pavy, acting as an individual, is the data controller for information collected
              through voltius.app and the Voltius application.
            </p>
            <p className="mt-2">
              Contact:{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-cyan-400 hover:underline">
                {CONTACT_EMAIL}
              </a>
            </p>
          </Section>

          <Section title="2. Data we collect">
            <p>We collect only what is necessary to provide the Service:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>
                <strong className="text-white">Account data:</strong> your email address.
              </li>
              <li>
                <strong className="text-white">Authentication:</strong> a derived key — your master
                password is never transmitted or stored.
              </li>
              <li>
                <strong className="text-white">Billing:</strong> handled by Stripe through its affiliate Sold through Link,
                LLC, which acts as merchant of record for paid plans. We receive a
                customer ID and subscription status; we do not store payment card details.
              </li>
              <li>
                <strong className="text-white">Vault data:</strong> stored encrypted on our servers.
                We cannot read its contents.
              </li>
              <li>
                <strong className="text-white">Technical logs:</strong> IP address, timestamps, and
                HTTP request metadata for security and abuse prevention. Retained for 30 days.
              </li>
            </ul>
          </Section>

          <Section title="3. What the Voltius application connects to">
            <p>On its own, without an account, the application connects to:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>
                <strong className="text-white">Update checks:</strong> at startup and every 4 hours,
                it asks updater.voltius.app whether a newer version exists, sending its version,
                operating system and processor architecture. Your IP address is visible to the service,
                as with any connection. Automatic downloads can be turned off in the app. An organisation
                can turn the checks off entirely with its machine policy.
              </li>
              <li>
                <strong className="text-white">Release notes:</strong> after an update, it downloads
                the changelog from GitHub to show what is new.
              </li>
              <li>
                <strong className="text-white">Marketplace:</strong> when you open the plugin or
                snippet marketplace, it downloads the catalogue from GitHub.
              </li>
              <li>
                <strong className="text-white">Your other devices:</strong> once you sign in, or pair
                devices with a 6-digit code, it announces itself on the local network over mDNS under a
                random name that changes every 15 minutes, and connects directly to your other Voltius
                devices on the same network, over Tailscale, or at addresses it reached them on before.
                On a computer, it reads the list of online devices from the Tailscale app running on it.
                These connections are encrypted, only devices that prove they hold your vault key take
                part, and no Voltius server is in the path. Another device can open files on a computer
                only after file access is turned on in that computer&apos;s settings.
              </li>
            </ul>
            <p className="mt-2">
              Signing in connects it to our sync server. Optional plugins such as Gist sync connect to
              the services you configure them with. Connections you open to your own hosts (SSH, SFTP,
              serial and so on) go directly from your device to those hosts.
            </p>
          </Section>

          <Section title="4. Legal basis and purpose (GDPR)">
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#1e1e2e] text-white">
                    <th className="text-left py-2 pr-6">Purpose</th>
                    <th className="text-left py-2 pr-6">Data</th>
                    <th className="text-left py-2">Legal basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1e2e]">
                  <Row p="Account management" d="Email, auth key" b="Contract performance" />
                  <Row p="Payment processing" d="Email, Stripe customer ID" b="Contract performance" />
                  <Row p="Security / abuse prevention" d="IP, logs" b="Legitimate interest" />
                  <Row p="Transactional emails" d="Email" b="Contract performance" />
                  <Row p="Update checks" d="IP, app version, OS, architecture" b="Legitimate interest" />
                  <Row p="Website visit count" d="Aggregated page totals only, no identifier" b="Legitimate interest" />
                  <Row p="Occasional one-to-one emails about the Service" d="Email, plan" b="Legitimate interest" />
                </tbody>
              </table>
            </div>
            <p className="mt-3">
              Now and then the founder may write to you personally about how you use Voltius, for
              example to offer a team trial. These emails are written one at a time, never sent in
              bulk, and each one says how to opt out. Reply to say so, or write to{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-cyan-400 hover:underline">
                {CONTACT_EMAIL}
              </a>
              , and we will not write again.
            </p>
          </Section>

          <Section title="5. Data retention">
            <ul className="list-disc pl-6 space-y-1">
              <li>Account data: until account deletion, plus 30 days for billing dispute purposes.</li>
              <li>Encrypted vault: deleted within 30 days of account deletion.</li>
              <li>Technical logs: 30-day rolling window.</li>
              <li>Billing records: 10 years (French legal obligation).</li>
            </ul>
          </Section>

          <Section title="6. Data sharing">
            <p>We do not sell your data. We share it only with:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>
                <strong className="text-white">Stripe</strong> (including Sold through Link, LLC) — payment processing and merchant of record
                (Ireland/USA; adequacy decision / SCCs apply).
              </li>
              <li>
                <strong className="text-white">
                  <span className="text-zinc-400 italic">Oracle France</span>
                </strong>{" "}
                — server infrastructure.
              </li>
              <li>
                <strong className="text-white">Cloudflare</strong> — network routing to our servers,
                the update service, and backup storage (USA; Data Privacy Framework / SCCs apply).
              </li>
              <li>
                <strong className="text-white">Resend</strong> — transactional email delivery (USA;
                Data Privacy Framework / SCCs apply).
              </li>
              <li>
                <strong className="text-white">Google</strong> — Gmail, for the one-to-one emails in
                section 4 (USA; Data Privacy Framework / SCCs apply).
              </li>
              <li>
                <strong className="text-white">GitHub</strong> — hosts application downloads, release
                notes and marketplace catalogues (USA; Data Privacy Framework / SCCs apply).
              </li>
            </ul>
          </Section>

          <Section title="7. Your rights (GDPR)">
            <p>As a data subject you have the right to:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li><strong className="text-white">Access</strong> the data we hold about you.</li>
              <li><strong className="text-white">Rectify</strong> inaccurate data.</li>
              <li><strong className="text-white">Erase</strong> your data (&quot;right to be forgotten&quot;).</li>
              <li><strong className="text-white">Port</strong> your data in a machine-readable format.</li>
              <li><strong className="text-white">Object</strong> to processing based on legitimate interest.</li>
              <li><strong className="text-white">Restrict</strong> processing in certain circumstances.</li>
            </ul>
            <p className="mt-3">
              Exercise your rights by emailing{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-cyan-400 hover:underline">
                {CONTACT_EMAIL}
              </a>
              . You also have the right to lodge a complaint with the{" "}
              <a
                href="https://www.cnil.fr"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-400 hover:underline"
              >
                CNIL
              </a>{" "}
              (French data-protection authority).
            </p>
            <p className="mt-3">
              To delete your account and its data, see{" "}
              <Link href="/delete-account" className="text-cyan-400 hover:underline">
                Delete your account
              </Link>
              .
            </p>
          </Section>

          <Section title="8. Security">
            <p>
              Vault data is end-to-end encrypted with a key derived from your master password, which
              is never transmitted. All data in transit is protected by TLS. Our servers never have
              access to the plaintext contents of your vault.
            </p>
          </Section>

          <Section title="9. Cookies and visit counts">
            <p>
              The voltius.app website does not use tracking or advertising cookies. The account portal
              uses session cookies strictly necessary for authentication. No consent banner is required
              for strictly-necessary cookies under the ePrivacy Directive.
            </p>
            <p className="mt-3">
              Visits are counted on voltius.app with Cloudflare Web Analytics, to learn which pages and
              which links bring people to the site. This count sets no cookie and keeps no local storage
              or other identifier on your device. We receive only totals per page, with the referring
              site, country, browser and device type grouped together. We do not store IP addresses or
              any identifier for this count, and we cannot tell whether two visits come from the same
              person. Cloudflare states that it does not track individual end users across its
              customers&apos; sites. The count covers the website only; the application and the account
              portal do not send it anything.
            </p>
          </Section>

          <Section title="10. Changes">
            <p>
              We will notify you of material changes by email at least 14 days in advance.
            </p>
          </Section>

          <Section title="11. Contact">
            <p>
              Data-protection questions:{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-cyan-400 hover:underline">
                {CONTACT_EMAIL}
              </a>
            </p>
          </Section>
        </div>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-white mb-3">{title}</h2>
      {children}
    </section>
  );
}

function Row({ p, d, b }: { p: string; d: string; b: string }) {
  return (
    <tr>
      <td className="py-2 pr-6">{p}</td>
      <td className="py-2 pr-6">{d}</td>
      <td className="py-2">{b}</td>
    </tr>
  );
}
