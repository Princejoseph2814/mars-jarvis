# EJ Nexus Cyber Intelligence

## Current capabilities

The Cyber Intelligence workspace provides a permission-scoped interface for defensive research:

- Exact-target authorisation declaration for each browser session.
- Passive domain registration lookup through RDAP.
- Public DNS record lookup (A, AAAA, MX, NS, TXT and CAA) through DNS-over-HTTPS.
- Public IPv4 network metadata through RDAP and an approximate IP-geolocation provider.
- Public CVE keyword research through the NIST National Vulnerability Database API.
- Copyable findings and an evidence-focused prompt for the EJ Nexus AI to explain results.
- Safe, controlled-lab exercise planning.

## Safety and scope

The current implementation is intentionally passive. It does not scan ports, connect to target services, attempt logins, exploit vulnerabilities, bypass access controls, install software, track a person's device, or collect private data. The authorisation checkbox is an accountability reminder, not proof of permission. It does not grant access to any system.

Lookups are restricted to the exact target entered in the session scope. Public IP lookups reject private and reserved IPv4 ranges. Domain and IP lookups contact public third-party services; those services may log the query. IP geolocation is approximate and cannot establish a person's identity or exact physical location.

A CVE keyword match is not evidence that a target is vulnerable. Verify the affected product/version, configuration, vendor advisory and applicability before taking action.

## Windows desktop toolchain

The Windows desktop app includes a local tool manager for these real third-party tools:

- Nmap — authorised network inventory and service discovery.
- Wireshark — packet capture analysis; packet capture may require Npcap and Windows elevation.
- OWASP ZAP — web application security review, beginning with passive/baseline checks.
- Trivy — local filesystem, dependency, container and configuration scanning.
- Gitleaks — local repository secret detection.
- osquery — read-only endpoint investigation.
- OWASP Amass — public attack-surface inventory for an authorised organisation.

The EJ Nexus setup file carries the tool-manager integration, not every third-party binary. On first use, users can install selected tools from inside EJ Nexus through the Windows Package Manager (WinGet). Downloads require internet, some packages may request Windows elevation, and each tool remains separately licensed by its publisher. No tool is silently installed. EJ Nexus never accepts arbitrary shell commands or arbitrary package IDs from the renderer.

## Planned extensions

Any active assessment functionality must be separately designed around explicit target allowlists, verified ownership/engagement scope, non-destructive defaults, rate limits, audit logs, stop controls and a controlled lab mode. It must not provide arbitrary-device compromise, credential theft, stealth, persistence, exfiltration or covert tracking.

## Network dependencies

Passive public-source lookups require internet access. No API key is required for the current RDAP, DNS-over-HTTPS or NVD lookups. Availability and rate limits are controlled by the public providers.
