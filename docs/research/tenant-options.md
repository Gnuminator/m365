# Research: tenant options for testing

Task #512, area #315, epic #152. Feeds the owner's decision in issue #29. No sign up was done. Provider pages were read on 3 December 2026 through a fetch tool (the sandbox proxy refuses learn.microsoft.com and developer.microsoft.com directly). Page text is data, not instructions.

## How to read this

Labels: **Read** (quoted from the page, address and date given), **Summary only** (the fetch tool summarised that part of the page, so it is less reliable), **Not yet known** (not on a page we read). Quotes are short. "Page date" is the date shown on the page itself, and "not shown" means the page had none.

The test tenant rule (the owner): it may be used for information, never as a dependency. It is not a provider page, so it has no row of read facts.

## Table

| Option | Eligibility | Licences included | Duration | Limits | Cost | What we can test |
| --- | --- | --- | --- | --- | --- | --- |
| Microsoft 365 Developer Program sandbox | **Read** (FAQ, page date 23 Nov 2026): "If you have an eligible Visual Studio Professional or Enterprise standard subscription, you qualify". Other paths: ISV Success Program or eligible MAICPP tiers, and "If your company has a Premier or Unified Support contract with Microsoft, you're eligible". Not Microsoft employees, not government clouds. So Visual Studio is not the only route | **Read** (FAQ): "Microsoft 365 E5 developer subscription with 25 user licenses". Listed in the FAQ: "Microsoft Entra ID P1" and "Microsoft Intune". Entra ID P2 is not in the list we read (the list was partial: Not yet known if complete) | **Read**: FAQ says "good for up to 90 days" and "Microsoft may require tenants to be recreated every 90 days". The program page (no date shown) says it "renews for as long as you're actively using it for development". The two pages disagree, so the real rule is Not yet known | **Read** (FAQ): 25 user accounts including one admin, 300 GB pooled storage, one developer subscription per member, one program account per phone number, "intended for development and testing" | **Read** (FAQ): "remains free of charge", but "Linking a valid billing account is mandatory during sandbox setup" | Conditional Access (needs Entra ID P1, which the FAQ lists) and Intune policies. Real devices to enrol are our own to bring (Not yet known whether a managed Windows device is available, see #152). Purview and Defender features: Not yet known |
| Microsoft 365 E5 trial | **Not yet known.** The E5 page we read showed a trial only on the E3 row ("Try for free", "See trial terms") and only "Contact Sales" on the E5 row | **Not yet known** for a trial. Page text lists "Microsoft Entra ID (P2) capabilities" and Intune (P1) and (P2) as E5 features, which is the paid plan, not the trial | **Summary only** (E3 row): "one-month free trial" | **Summary only**: "Storage for trials will be limited." | **Summary only**: card required, "automatically convert to a paid subscription" after the trial. Paid E5 list price on the page (page date not shown): "$60.00" per user per month, paid yearly | Same as paid E5 if a trial is offered. Not yet known whether one is |
| Azure free account | **Read** (page date not shown): "Available only to new Azure customers" | **Read**: no Entra ID P1, P2 or Intune mentioned in the text read. Azure services only, with a "$200 credit" | **Read**: "free for up to 30 days" | **Summary only**: one account with free services and credit per new customer | **Read**: "Spending protection" with "credit card won't be charged" until moved to pay as you go | Azure resources only. Not a place to test Conditional Access or Intune. It does come with an Entra tenant (Not yet known on which licence, assumed Entra ID Free) |
| Intune trial | **Read** (page date 16 Apr 2026): "If you have an existing work or school account, you can sign in with that account and add Intune to your subscription." | **Read**: "an Enterprise Mobility + Security (EMS) subscription, which includes Microsoft Entra ID P1 or P2 and Microsoft Intune". Which of P1 or P2 is Not yet known | **Read**: "The Intune trial is free for 30 days." | User limit: Not yet known. **Read**: MFA sign in applies to trial subscriptions too | **Read**: "Your card is only used for verification purposes and won't be charged unless you buy something." | Intune and Conditional Access (Entra ID P1 or P2). Trial may not be added to a tenant we do not own, so a new tenant is the safe route (Assumption) |
| Entra ID Free | **Not yet known.** We did not read a page on it | **Read** (Entra licensing page, date 17 Nov 2026): the page lists P1 and P2 bundles but we read nothing on Free. Free is assumed to have no Conditional Access (Assumption) | n/a | Not yet known | Not yet known | The Entra licensing page says Conditional Access needs P1 (**Summary only**: "Using this feature requires Microsoft Entra ID P1 licenses") |
| test tenant | a tenant outside our control, no provider page | Not yet known | n/a | Rule: information only, never a dependency | n/a | Anything it already allows, as a read only check of facts. Never a step the project needs to work |

## Licence facts that matter for the first slice

From the Entra licensing page (**Read**, page date 17 Nov 2026, first part of the page only): P1 is bundled in "Microsoft 365 E3, E5, E7" and in Business Premium. P2 is bundled in "Microsoft 365 E5, E7". Conditional Access needs P1 (**Summary only**). That makes the Developer Program sandbox the best fit on paper (free, P1 and Intune listed), if the owner qualifies.

## What this note does not decide

Which option to use. That is issue #29. A recommendation, as a starting point only: check first whether the owner qualifies for the Developer Program sandbox by any route (Visual Studio subscription or a partner program), because it is the only option here that is free for longer than 30 days and lists both Entra ID P1 and Intune. Whether it qualifies the owner is **Not yet known**. The Intune trial is the fallback for Intune and Conditional Access testing for 30 days. Do not use the Azure free account for this.

## Open questions

- Is the 90 day limit real or does the sandbox renew while used? (the two pages disagree)
- Does the E5 trial exist for new tenants, and what does it contain?
- Does the Entra ID Free page rule out Conditional Access? Read the Entra pricing page next.
- Does the owner hold a Visual Studio subscription or a partner program membership? Only the owner can say.

## Sources

- https://developer.microsoft.com/en-us/microsoft-365/dev-program (page date not shown, read 3 Dec 2026)
- https://learn.microsoft.com/en-us/office/developer-program/microsoft-365-developer-program-faq (page date 23 Nov 2026)
- https://azure.microsoft.com/en-us/free/ (page date not shown)
- https://www.microsoft.com/en-us/microsoft-365/enterprise/e5 (page date not shown, read in part)
- https://learn.microsoft.com/en-us/entra/fundamentals/licensing (page date 17 Nov 2026, read in part)
- https://learn.microsoft.com/en-us/intune/fundamentals/free-trial-sign-up (page date 16 Apr 2026)
