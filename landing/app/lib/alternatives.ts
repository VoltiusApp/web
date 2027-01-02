import { MIN_SEATS, planById, priceLabel } from "@shared/plans";

export interface Alternative {
  slug: string;
  name: string;
  title: string;
  description: string;
  lead: string;
  rows: { label: string; voltius: string; other: string }[];
  reasons: { title: string; desc: string }[];
  keep: string[];
  move: string;
  sources: string[];
}

/** When every competitor fact below was last read on the pages in `sources`. */
export const CHECKED = "January 2, 2027";

const yearly = (id: string) => `${priceLabel(planById(id)!.annualPrice)} per user per month, billed annually`;
const teams = `Teams: ${yearly("teams")}, ${MIN_SEATS} users minimum`;
const SYNC = "Free on your network or your own storage. Cloud sync in Pro";
const NOT_LISTED = "Not listed among its features";
const IMPORT = "Open Import/Export, pick";
const REVIEW = "You review the list before anything is saved.";

export const ALTERNATIVES: Alternative[] = [
  {
    slug: "termius",
    name: "Termius",
    title: "An open source Termius alternative",
    description:
      "Voltius is an open source SSH and SFTP client with free sync between your devices, RDP and VNC, and encrypted team vaults. Compare it with Termius and import your hosts.",
    lead: "An SSH and SFTP client that syncs your devices for free, works without an account, and can import your hosts from Termius.",
    rows: [
      { label: "Source code", voltius: "Open, AGPLv3", other: "Closed" },
      { label: "Sync between devices", voltius: SYNC, other: "From Pro" },
      { label: "Paid plan for one person", voltius: `Pro: ${yearly("pro")}`, other: "Pro: $10 per month, billed annually" },
      { label: "Shared team vault", voltius: teams, other: "Team: $20 per user per month, billed annually, 2 users minimum" },
      { label: "Several team vaults", voltius: "From Teams", other: "From Business ($30 per user per month, billed annually)" },
      { label: "Company sign-in", voltius: "OpenID Connect, in Business", other: "SAML, a paid add-on to Business" },
      { label: "Remote desktop (RDP, VNC)", voltius: "Free", other: "No" },
    ],
    reasons: [
      { title: "Sync that costs nothing", desc: "Devices on the same network sync directly. You can also use a GitHub Gist, Cloudflare or any S3 storage you own. All of it is end-to-end encrypted." },
      { title: "One app for the whole server", desc: "Terminal, file transfers, Docker, databases, RDP and VNC are in the free version." },
      { title: "Made for teams that share servers", desc: "Give each person a role, from full access down to connect-only, and keep an audit log of what changed." },
    ],
    keep: ["you rely on its built-in AI assistant", "your company requires SAML rather than OpenID Connect", "you are a team of two: Voltius Teams starts at three users"],
    move: `${IMPORT} Termius, and press Auto-extract on a computer where Termius is installed and signed in. Hosts, groups, identities, keys, snippets and port forwarding rules come over. ${REVIEW}`,
    sources: ["https://termius.com/pricing", "https://docs.termius.com/administration/billing-and-plans", "https://termius.com/free-ssh-client-for-windows"],
  },
  {
    slug: "mobaxterm",
    name: "MobaXterm",
    title: "A MobaXterm alternative for Windows, Mac and Linux",
    description:
      "Voltius is a free, open source SSH client with SFTP, RDP and VNC, no session limit, and sync between Windows, macOS, Linux and your phone. Compare it with MobaXterm.",
    lead: "SSH, file transfers, RDP and VNC in one app, without a session limit, on your computers and your phone.",
    rows: [
      { label: "Runs on", voltius: "Windows, macOS, Linux, Android, iOS", other: "Windows" },
      { label: "Saved sessions, free version", voltius: "No limit", other: "12" },
      { label: "SSH tunnels, free version", voltius: "No limit", other: "2" },
      { label: "Deploying the free version in a company", voltius: "Allowed", other: "Not allowed: each person installs their own copy, or you buy Professional" },
      { label: "Paid version", voltius: `Optional. Pro: ${yearly("pro")}`, other: "Professional: $69 per user, with 12 months of updates" },
      { label: "Sync between devices", voltius: SYNC, other: NOT_LISTED },
      { label: "Shared team vault", voltius: teams, other: NOT_LISTED },
      { label: "X server", voltius: "No", other: "Yes" },
    ],
    reasons: [
      { title: "The same hosts everywhere", desc: "Add a server on your Windows PC and find it on your Mac or your phone. Devices on the same network sync directly, for free." },
      { title: "No limit to plan around", desc: "Save as many hosts, tunnels and snippets as you need. The free version is the full client." },
      { title: "Sharing without a spreadsheet", desc: "Team vaults hold hosts and passwords for everyone, encrypted on your devices. Each person gets a role, from full access down to connect-only." },
    ],
    keep: ["you open graphical Linux apps through its X server: Voltius has none", "you need its built-in Unix tools on Windows", "you want to pay once and keep that version"],
    move: `${IMPORT} MobaXterm, and press Auto-extract on Windows or drop your MobaXterm.ini file. SSH sessions and saved passwords come over, and folders become tags. ${REVIEW}`,
    sources: ["https://mobaxterm.mobatek.net/download.html", "https://mobaxterm.mobatek.net/license.html", "https://mobaxterm.mobatek.net/features.html"],
  },
];

export const alternativePath = (slug: string) => `/alternatives/${slug}`;
