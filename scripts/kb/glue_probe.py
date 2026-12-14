"""One-off probe: classify the join places the space repair could not match, on a sample of Learn pages.
80 plain GETs at one per second. Prints short lines only. Delete after use."""
import re, sys, time, urllib.request
sys.path.insert(0, "scripts/kb")
import baseline_fetch as B

URLS = ['https://learn.microsoft.com/en-us/autopilot/troubleshooting-faq', 'https://learn.microsoft.com/en-us/autopilot/tutorial/pre-provisioning/azure-ad-join-user-flow', 'https://learn.microsoft.com/en-us/autopilot/tutorial/pre-provisioning/hybrid-azure-ad-join-user-flow', 'https://learn.microsoft.com/en-us/autopilot/tutorial/user-driven/azure-ad-join-deploy-device', 'https://learn.microsoft.com/en-us/autopilot/tutorial/user-driven/hybrid-azure-ad-join-deploy-device', 'https://learn.microsoft.com/en-us/azure/sentinel/configure-data-transformation', 'https://learn.microsoft.com/en-us/azure/sentinel/create-custom-connector', 'https://learn.microsoft.com/en-us/azure/sentinel/data-connectors-reference', 'https://learn.microsoft.com/en-us/azure/sentinel/investigate-incidents', 'https://learn.microsoft.com/en-us/azure/sentinel/notebooks', 'https://learn.microsoft.com/en-us/defender-cloud-apps/session-policy-aad', 'https://learn.microsoft.com/en-us/defender-endpoint/onboard-server', 'https://learn.microsoft.com/en-us/defender-for-identity/alerts-mdi-classic', 'https://learn.microsoft.com/en-us/defender-for-identity/deploy/configure-windows-event-collection', 'https://learn.microsoft.com/en-us/defender-office-365/attack-simulation-training-end-user-notifications', 'https://learn.microsoft.com/en-us/defender-office-365/attack-simulation-training-landing-pages', 'https://learn.microsoft.com/en-us/defender-office-365/attack-simulation-training-login-pages', 'https://learn.microsoft.com/en-us/defender-office-365/attack-simulation-training-payloads', 'https://learn.microsoft.com/en-us/defender-office-365/attack-simulation-training-simulation-automations', 'https://learn.microsoft.com/en-us/defender-office-365/attack-simulation-training-simulations', 'https://learn.microsoft.com/en-us/defender-office-365/attack-simulation-training-training-campaigns', 'https://learn.microsoft.com/en-us/defender-office-365/mdo-usage-card-about', 'https://learn.microsoft.com/en-us/defender-office-365/quarantine-end-user', 'https://learn.microsoft.com/en-us/defender-office-365/recommended-settings-for-eop-and-office365', 'https://learn.microsoft.com/en-us/defender-office-365/submissions-user-reported-messages-custom-mailbox', 'https://learn.microsoft.com/en-us/defender-office-365/submissions-users-report-message-add-in-configure', 'https://learn.microsoft.com/en-us/defender-office-365/tenant-allow-block-list-about', 'https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-disruptionandresponseevents-table', 'https://learn.microsoft.com/en-us/defender-xdr/alert-policies', 'https://learn.microsoft.com/en-us/defender-xdr/custom-detection-rules', 'https://learn.microsoft.com/en-us/defender-xdr/defender-experts/defender-experts-hunting-graph-api', 'https://learn.microsoft.com/en-us/entra/fundamentals/custom-security-attributes-manage', 'https://learn.microsoft.com/en-us/entra/id-governance/entitlement-management-ticketed-provisioning', 'https://learn.microsoft.com/en-us/entra/id-protection/howto-identity-protection-configure-risk-policies', 'https://learn.microsoft.com/en-us/entra/identity/authentication/concept-sspr-licensing', 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-enforcement-resource-exclusions', 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-alt-admin-device-compliand-hybrid', 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-risk-based-insider-block', 'https://learn.microsoft.com/en-us/entra/identity/devices/troubleshoot-device-registration-tool-linux', 'https://learn.microsoft.com/en-us/entra/identity/devices/troubleshoot-mac-sso-extension-plugin', 'https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/application-sign-in-problem-first-party-microsoft', 'https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/assign-user-or-group-access-portal', 'https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/datawiza-configure-sha', 'https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/f5-big-ip-header-advanced', 'https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/f5-big-ip-oracle-jde-easy-button', 'https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/f5-big-ip-oracle-peoplesoft-easy-button', 'https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/f5-passwordless-vpn', 'https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-sync-configure-filtering', 'https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/howto-troubleshoot-upn-changes', 'https://learn.microsoft.com/en-us/entra/identity/monitoring-health/scenario-health-sign-ins-saml-auth', 'https://learn.microsoft.com/en-us/entra/identity/multi-tenant-organizations/cross-tenant-synchronization-overview', 'https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/m365-workload-docs', 'https://learn.microsoft.com/en-us/intune/app-management/configuration/manage-system-apps-android', 'https://learn.microsoft.com/en-us/intune/app-management/deployment/manage-ebooks-ios', 'https://learn.microsoft.com/en-us/intune/app-management/ref-protected-apps', 'https://learn.microsoft.com/en-us/intune/configmgr/sum/deploy-use/manage-office-365-proplus-updates', 'https://learn.microsoft.com/en-us/intune/device-configuration/certificates/pkcs-profiles', 'https://learn.microsoft.com/en-us/intune/device-configuration/endpoint-security/ref-disk-encryption-settings', 'https://learn.microsoft.com/en-us/intune/device-configuration/templates/ref-custom-settings-windows-holographic', 'https://learn.microsoft.com/en-us/intune/device-configuration/templates/ref-email-settings-android', 'https://learn.microsoft.com/en-us/intune/device-enrollment/setup-notifications', 'https://learn.microsoft.com/en-us/intune/device-management/actions/restore-managed-home-screen', 'https://learn.microsoft.com/en-us/intune/device-management/actions/suspend-managed-home-screen', 'https://learn.microsoft.com/en-us/intune/device-management/reports/overview', 'https://learn.microsoft.com/en-us/intune/device-management/tools/run-powershell-scripts-windows', 'https://learn.microsoft.com/en-us/intune/device-security/mobile-threat-defense/setup-iverify', 'https://learn.microsoft.com/en-us/intune/device-updates/windows/manage-driver-updates', 'https://learn.microsoft.com/en-us/intune/device-updates/windows/manage-feature-updates', 'https://learn.microsoft.com/en-us/intune/device-updates/windows/manage-quality-updates', 'https://learn.microsoft.com/en-us/intune/fundamentals/government-service', 'https://learn.microsoft.com/en-us/intune/whats-new/archive', 'https://learn.microsoft.com/en-us/purview/audit-log-activities', 'https://learn.microsoft.com/en-us/purview/ediscovery-keyword-queries-and-search-conditions', 'https://learn.microsoft.com/en-us/windows/deployment/windows-subscription-activation']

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
            extra = " URL=%s md-between=%r" % (url.rsplit("/",1)[-1], mid[:100])
        if kind != "between" or not (mid[:1].isspace() or mid[-1:].isspace()):
            print("probe", kind, "tail=%r head=%r closes=%s opens=%s%s" % (tail, head, closes, opens, extra))
print("probe TOTAL", tot)
