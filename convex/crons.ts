import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
const crons = cronJobs();
crons.interval(
  "purge expired integration nonces",
  { minutes: 15 },
  internal.automation.cleanNonces,
  {},
);
crons.interval(
  "recover interrupted deliveries",
  { minutes: 2 },
  internal.automation.recoverPending,
  {},
);
export default crons;
