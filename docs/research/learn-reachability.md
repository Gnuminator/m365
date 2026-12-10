# Learn page reachability probe

Result note for #465. Measured 2026-12-03 around 20:56 UTC.

## Short answer

Learn served all five test pages to a normal desktop client. Each answered HTTP 200 with a Last-Modified date and an ETag, so a weekly "did it change" check can use those headers or a body hash. Whether Learn also serves a GitHub Actions runner or another host is **Not yet known**: those two places were not tested.

## Results

Method: one plain GET per page from PowerShell (`scripts/feeds/probe-learn.ps1`), no sign-in, no tokens. Only status, headers, size and a SHA-256 of the body are stored, never page text (Learn terms allow personal, non-commercial use).

| Page | Desktop client | GitHub Actions | Other host |
| --- | --- | --- | --- |
| intune/intune-service/fundamentals/what-is-intune | 200, 2026-12-03, modified 2026-11-07, 53,750 bytes | Not yet known | Not yet known |
| entra/identity/conditional-access/overview | 200, 2026-12-03, modified 2026-10-02, 57,208 bytes | Not yet known | Not yet known |
| defender-xdr/microsoft-365-defender | 200, 2026-12-03, modified 2026-12-03, 56,025 bytes | Not yet known | Not yet known |
| powershell/microsoftgraph/overview | 200, 2026-12-03, modified 2026-10-02, 51,005 bytes | Not yet known | Not yet known |
| azure/azure-resource-manager/management/overview | 200, 2026-12-03, modified 2026-11-20, 65,772 bytes | Not yet known | Not yet known |

All pages are under `https://learn.microsoft.com/en-us/`. SHA-256 values are in the script output and were not kept here because a single fetch is a one-time baseline, not a record.

## What this tells us

- Learn does not block a plain script on a home connection. The sandbox block (HTTP 403) is therefore about where the sandbox sits, not about scripts in general. Assumption: datacentre IP ranges are treated differently, which only a test from Actions can confirm.
- Last-Modified and ETag are present, so a change watcher does not need to download and diff full pages every week. Assumption: they change whenever the page content changes. One fetch cannot show that.

## Fallbacks that remain

Blocked in Actions would leave two routes: the public forks of the docs repos, and Learn MCP spot checks (see `learn-retirement-routes.md`).

## Next step

Run the same script from a GitHub Actions job and from a self-hosted machine, then fill the two empty columns.
