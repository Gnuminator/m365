# Escape room series: design briefs and answer key

Five original rooms, one per service. The authoritative data is in `content/rooms/*.json`; this file is the overview and the answer key. Company names are fictional. Technical claims come from general knowledge of Microsoft 365 and should be re-checked against Microsoft Learn before launch **(guess)**.

| Room | Service | Level | Min | Puzzles |
|---|---|---|---|---|
| The Locked Directory | Entra ID | Beginner | 20 | 5 |
| The Mail That Never Arrived | Exchange Online | Intermediate | 25 | 4 |
| The Lost Fleet | Intune | Intermediate | 25 | 4 |
| The Overshared Archive | SharePoint | Intermediate | 20 | 4 |
| The Phish Lab | Defender | Advanced | 30 | 4 |

The sample room "The Locked Mailbox" from the engine works as the tutorial.

## 1. The Locked Directory (Entra ID)

Story: 7:58 AM, a Conditional Access policy locked out the whole company before a board call.

1. **Read the log** (choice): error 53003 means Conditional Access blocked it.
2. **Break-glass safe** (multi-select): at least two cloud-only accounts, excluded from policies, with sign-in alerts. Not for daily use, not synced.
3. **Repair the policy** (misconfig): flag `state: enabled` (use report-only), the empty exclusions (exclude emergency accounts), and the `block` grant (use require compliant device).
4. **Right role** (dragdrop): Helpdesk Administrator, Global Reader, Security Reader. Global Administrator is the decoy.
5. **Just in time** (choice): eligible assignment through PIM with MFA and a time limit.

## 2. The Mail That Never Arrived (Exchange Online)

Story: a client says invoices vanish, and sales needs a shared mailbox.

1. **Trace** (choice): message trace in the Exchange admin center.
2. **Decode the bounce** (choice): 5.1.1 means recipient not found, here a stale autocomplete entry.
3. **Prove your mail** (dragdrop): SPF TXT, DKIM two CNAMEs (selector1, selector2), DMARC TXT at `_dmarc`, MX inbound. Decoy: an A record for autodiscover.
4. **Shared mailbox** (misconfig): flag the licence under 50 GB, missing Send As, and direct sign-in with a shared password.

## 3. The Lost Fleet (Intune)

Story: fifty laptops on a pallet, a lost phone, an auditor at noon.

1. **Unbox to desktop** (order): register hardware ID, power on and connect, sign in and enrol, Enrollment Status Page, desktop.
2. **Phone in the taxi** (choice): wipe, because it is company-owned. Retire is for BYOD and leavers.
3. **Two kinds of policy** (dragdrop): configuration profile, compliance policy, Conditional Access policy.
4. **Define compliant** (misconfig): flag BitLocker off, Defender off, a Windows 7 minimum OS, and deleting records on non-compliance.

## 4. The Overshared Archive (SharePoint)

Story: old sprawl, public links, thirty folders with broken inheritance.

1. **Share the contract** (choice): Specific people link.
2. **Untangle** (choice): keep inheritance, use groups, unique permissions rarely.
3. **Site groups** (dragdrop): Visitors read, Members edit, Owners full control.
4. **Site sharing** (misconfig): flag guest-open external sharing, Anyone default link, no expiry, editors can reshare.

## 5. The Phish Lab (Defender)

Story: an invoice-themed phish reached forty inboxes and one laptop is beaconing.

1. **Work the incident** (order): scope, contain, eradicate, recover, close.
2. **Hunt every copy** (command): a KQL query starting with `EmailEvents`.
3. **Contain the laptop** (choice): isolate in Defender for Endpoint, which keeps the connection to the Defender service.
4. **Close the gaps** (dragdrop): Safe Links (click-time URL checks), Safe Attachments (sandbox), ZAP (purge after delivery), attack simulation (training). Decoy: default encryption.

## Notes and gaps

- Interaction depth is limited by the four engine types. Richer ideas (evidence gate, clock, hardcore mode, scenes) are proposals in `room-schema.md`.
- Follow-up rooms to queue: Teams and Purview (retention, DLP), Azure networking (NSG), Entra app secrets, Intune enrolment restrictions, and harder remixes of these five.
- Wrong-answer feedback is stored in `optionFeedback` for choice puzzles, but the engine does not show it yet.
