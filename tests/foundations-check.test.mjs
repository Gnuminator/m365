// Runs the self test of the foundations check. The real tests live in scripts/autopilot/foundations-check/selftest.mjs,
// a guardrail path, so an agent cannot weaken them without a hand merge. This wrapper only makes preflight and CI run them.
// The foundations check itself fails if this file is missing or no longer imports the self test.
import '../scripts/autopilot/foundations-check/selftest.mjs';
