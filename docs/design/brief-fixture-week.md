# Fixture: weekly change brief

Hand built test of `docs/design/brief-format.md` (task #485). Format check only: do not treat any line below as published knowledge.

Week covered: 26 November to 2 December 2026 (UTC). Built 3 December 2026.
Read: Microsoft 365 Roadmap feed (`https://www.microsoft.com/releasecommunications/api/v1/m365/rss`, loaded on 3 December 2026, 2,430 items, newest updated 2 December 2026). Intune What's new and notices, from the fork copy in Gnuminator/m365-docs (`sources/memdocs/intune/whats-new/`).
Not read: the live Intune What's new page (Learn was refused by the sandbox proxy), Defender What's new, Tech Community blogs, community roundups. The fork copy of Intune What's new ends at the week of 25 August 2026, so no Intune release items from this week are included. This is a gap, not an empty week.

## Action list

- Check which iOS and iPadOS devices cannot move to iOS 18 or iPadOS 18. Intune plans to require iOS/iPadOS 18 and later shortly after Apple releases iOS 27. Date: Not yet known (the notice says later in calendar year 2026). Source: `sources/memdocs/intune/whats-new/includes/intune-notices.md` (page dated 14 October 2025, fork copy of 3 December 2026; the live notice may have changed). Reported by Microsoft, read from a copy.

## Confirmed

- Microsoft Purview, Endpoint DLP: file protection can now be based on the website a file came from or the app that created it. Roadmap status Launched, updated 30 November 2026. Source: https://www.microsoft.com/microsoft-365/roadmap?id=547835. Odd: the entry lists GA as February CY2026, so it launched late or the date was never updated. Label: Confirmed (roadmap entry, Launched).
- SharePoint and OneDrive: an Agent Access Insights heatmap shows agent activity so admins can spot unusual access. Roadmap status Launched, updated 30 November 2026. Source: https://www.microsoft.com/microsoft-365/roadmap?id=565027. Adjacent to our scope. Label: Confirmed (roadmap entry, Launched).

## Reported, not yet confirmed

- Microsoft Entra: Windows Hello for Business and macOS Platform SSO to count as a standalone second factor for MFA. Roadmap says In development with GA October CY2026, last updated 11 August 2026. The planned month has passed and the status has not changed, so treat the date as unreliable. Source: https://www.microsoft.com/microsoft-365/roadmap?id=568076. Reported, not yet confirmed.
- Microsoft Purview: auto-labeling for legacy Office files. Roadmap says In development, preview November CY2026, GA December CY2026, updated 25 November 2026. Source: https://www.microsoft.com/microsoft-365/roadmap?id=574363. Reported, not yet confirmed.

## Deprecations

- Intune: minimum supported OS moves to iOS/iPadOS 18 (see the action list). Date: Not yet known. Source: same notice as above.
- Microsoft Defender for Office 365: roadmap item 488097 (full Submissions experience in GCC) was withdrawn, with the note that the item is no longer accurate. Not a product deprecation, a retraction of a plan. Source: https://www.microsoft.com/microsoft-365/roadmap?id=488097 (updated 26 August 2026, outside this week, shown to test the format).

Sources not read this week: live Intune What's new, Defender What's new, Tech Community blog feeds, community roundups.

---

Length check (counted with `wc -w`): the four sections hold 326 words, the whole file 503 words including header, footer and this note. **Assumption**: the brief body fits two minutes at about 200 words a minute. Not yet known whether a real week with Intune release items stays inside it.
