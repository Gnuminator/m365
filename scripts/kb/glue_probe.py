"""One-off probe: classify the join places the space repair could not match, on a sample of Learn pages.
80 plain GETs at one per second. Prints short lines only. Delete after use."""
import re, sys, time, urllib.request
sys.path.insert(0, "scripts/kb")
import baseline_fetch as B

URLS = ['https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/assign-app-owners', 'https://learn.microsoft.com/en-us/defender-vulnerability-management/tvm-exception', 'https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations', 'https://learn.microsoft.com/en-us/azure/sentinel/configure-data-connector', 'https://learn.microsoft.com/en-us/azure/sentinel/investigate-large-datasets', 'https://learn.microsoft.com/en-us/intune/device-security/certificates/derived-credentials', 'https://learn.microsoft.com/en-us/defender-endpoint/automation-folder-exclusions-configure', 'https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-health-data-freshness', 'https://learn.microsoft.com/en-us/intune/fundamentals/get-started', 'https://learn.microsoft.com/en-us/azure/sentinel/datalake/kql-jobs-summary-rules-search-jobs', 'https://learn.microsoft.com/en-us/intune/device-enrollment/android/redo-workplace-join-android', 'https://learn.microsoft.com/en-us/entra/id-governance/access-reviews-external-users', 'https://learn.microsoft.com/en-us/azure/defender-for-cloud/plan-multicloud-security-get-started', 'https://learn.microsoft.com/en-us/defender-cloud-apps/cloud-discovery-policies', 'https://learn.microsoft.com/en-us/entra/identity/users/groups-settings-v2-cmdlets', 'https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/admin-units-members-list', 'https://learn.microsoft.com/en-us/azure/sentinel/hunting-with-rest-api', 'https://learn.microsoft.com/en-us/entra/id-protection/howto-identity-protection-configure-notifications', 'https://learn.microsoft.com/en-us/defender-endpoint/attack-surface-reduction-rules-configure', 'https://learn.microsoft.com/en-us/intune/device-security/mobile-threat-defense/create-app-protection-policy', 'https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access', 'https://learn.microsoft.com/en-us/azure/sentinel/datalake/kql-queries', 'https://learn.microsoft.com/en-us/intune/device-updates/apple/monitor-reports', 'https://learn.microsoft.com/en-us/defender-for-identity/deploy/install-sensor', 'https://learn.microsoft.com/en-us/entra/id-governance/entitlement-management-overview', 'https://learn.microsoft.com/en-us/azure/sentinel/datalake/sentinel-lake-log-ingestion-guidance', 'https://learn.microsoft.com/en-us/intune/fundamentals/certificates/connector/prerequisites', 'https://learn.microsoft.com/en-us/intune/fundamentals/platform-guide-windows', 'https://learn.microsoft.com/en-us/entra/identity/monitoring-health/concept-interactive-sign-ins', 'https://learn.microsoft.com/en-us/azure/sentinel/connect-cef-syslog-ama', 'https://learn.microsoft.com/en-us/entra/id-governance/entitlement-management-configure-insider-risk-management-approvals', 'https://learn.microsoft.com/en-us/azure/sentinel/bookmarks', 'https://learn.microsoft.com/en-us/intune/device-security/mobile-threat-defense/setup-trend-micro', 'https://learn.microsoft.com/en-us/defender-office-365/attack-simulation-training-faq', 'https://learn.microsoft.com/en-us/entra/identity/authentication/tutorial-enable-sspr-writeback', 'https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/concept-understand-roles', 'https://learn.microsoft.com/en-us/defender-office-365/safe-links-policies-configure', 'https://learn.microsoft.com/en-us/intune/device-security/compliance/ref-windows-settings', 'https://learn.microsoft.com/en-us/defender-endpoint/tamper-protection-troubleshoot', 'https://learn.microsoft.com/en-us/intune/device-updates/windows/ref-update-ring-settings']

def get(url, accept):
    req = urllib.request.Request(url, headers={"Accept": accept, "User-Agent": "m365-baselines-glue-probe"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", "replace")

tot = {}
for url in URLS:
    try:
        md = get(url, "text/markdown"); time.sleep(1)
        html = get(url, "text/html"); time.sleep(1)
    except Exception as e:
        print("probe ERR", url, e); continue
    fm, body = B.split_front_matter(B.normalise_body(md))
    body = B.normalise_body(body)
    fixed, st = B.restore_spaces(body, html)
    p = B._Joins(); p.feed(html)
    # classify unmatched sites against the repaired text
    for tail, head, closes, opens in p.joins:
        ws = r"[ \t]*"
        rx = (B._rx(tail) + "(?P<s>)" + "".join(ws + B._CLOSE_RX.get(t, "") for t in closes) + "(?P<at>)"
              + "".join(ws + B._OPEN_RX.get(t, "") for t in opens) + ws + "(?P<e>)" + B._rx(head))
        if re.search(rx, fixed):
            continue
        # why not: is tail present? head present? what lies between nearest tail and head?
        kind = "?"
        it = [m.end() for m in re.finditer(re.escape(tail), fixed)]
        if not it:
            kind = "tail-not-in-md"
        else:
            hm = [m.start() for m in re.finditer(re.escape(head), fixed)]
            if not hm:
                kind = "head-not-in-md"
            else:
                best = None
                for e in it:
                    for h in hm:
                        if h >= e and (best is None or h - e < best[1] - best[0]):
                            best = (e, h)
                if best and best[1] - best[0] < 120:
                    kind = "between"
                    mid = fixed[best[0]:best[1]]
                else:
                    kind = "far-apart"
        key = kind
        tot[key] = tot.get(key, 0) + 1
        extra = ""
        if kind == "between":
            extra = " md-between=%r" % mid[:100]
        if tot[key] <= 25 or kind == "between" and tot[key] <= 60:
            print("probe", kind, "tail=%r head=%r closes=%s opens=%s%s" % (tail, head, closes, opens, extra))
print("probe TOTAL", tot)
