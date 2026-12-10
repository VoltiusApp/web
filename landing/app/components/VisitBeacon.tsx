import { visitBeacon } from "../lib/visits";

export default function VisitBeacon() {
  const beacon = visitBeacon(process.env.CF_BEACON_TOKEN);
  if (!beacon) return null;
  return <script defer {...beacon} />;
}
