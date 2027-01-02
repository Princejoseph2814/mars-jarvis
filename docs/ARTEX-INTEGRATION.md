# ARTEX with EJ Nexus

EJ Nexus includes a local ARTEX workspace launcher in **Cyber Intelligence**. It stores only the ARTEX console URL on the current device and opens the ARTEX console in a separate browser tab.

## Important: this is a launcher, not an embedded ARTEX backend

ARTEX is a separate self-hosted application. Its accounts, assets, tasks, findings, evidence and database remain on the ARTEX server. The current EJ Nexus connector does not copy ARTEX source code into the static GitHub Pages app, proxy authenticated ARTEX API requests, or synchronise ARTEX records into EJ Nexus.

ARTEX's own server documentation describes its API as authenticated and its CORS policy as same-origin/loopback. The EJ Nexus GitHub Pages origin therefore cannot safely call its API directly from browser JavaScript. A future in-page data integration needs a deliberately configured same-origin reverse proxy or a secured server-side connector; do not put ARTEX admin passwords, setup tokens or API credentials in the public EJ Nexus frontend.

## Requirements

Use a computer or hosted Linux server that you control. The Android browser cannot host the full ARTEX Docker stack itself.

ARTEX's official installation guide currently recommends Docker Compose and requires Docker Engine with Compose v2 and buildx, PostgreSQL 16 (included in its Compose deployment), and an LLM provider or compatible local Ollama endpoint for agent exploration. The runner and sandbox images must also be installed. Check the ARTEX release notes and installation guide before deployment.

- Project: https://github.com/BaaRai/ARTEX
- Installation guide: https://github.com/BaaRai/ARTEX/blob/main/INSTALL.md
- Deployment guide: https://github.com/BaaRai/ARTEX/blob/main/docs/DEPLOYMENT.md
- Security policy: https://github.com/BaaRai/ARTEX/blob/main/SECURITY.md
- Latest release checked for this integration: https://github.com/BaaRai/ARTEX/releases/tag/v0.7.3.1

## Basic Docker Compose setup

On your own Linux computer/server, follow the official install guide. The documented quick start is:

```bash
git clone https://github.com/BaaRai/ARTEX.git
cd ARTEX
./install.sh
```

Choose the all-Docker deployment. Follow its prompts, set a strong database password and runner token, and retain the persistent data and key volumes. Do not publish the console or runner ports directly to the public internet without a properly configured HTTPS reverse proxy and firewall.

For a server accessed remotely by EJ Nexus, configure ARTEX's bind address and reverse proxy according to the official deployment guide. The console address entered into EJ Nexus must be reachable from the device and use HTTPS. Keep the runner, recording proxy, database and management endpoints private to the host/network.

ARTEX creates a one-time setup token for its first admin claim. Retrieve it from the server's own logs and use it only on the ARTEX setup page. Do not paste it into EJ Nexus or share it in chat.

## Connecting from EJ Nexus

1. Open **Cyber Intelligence → ARTEX · Advanced Security Intelligence**.
2. Enter the HTTPS console URL of your own ARTEX server.
3. Tap **Save ARTEX address**.
4. Tap **Open ARTEX console** and sign in on the ARTEX page.

The connector saves the URL only in this browser's local storage. It does not save ARTEX credentials.

## Safe operation

- Add only domains, IPs, applications and environments that you own or are explicitly authorised to assess.
- Keep ARTEX's sandbox and egress controls enabled. Do not expose runner or recording-proxy ports to the public internet.
- Review scope, task budgets, rate limits, approvals and findings before running an assessment.
- ARTEX is licensed under AGPL-3.0. Review its licence and any additional project usage terms before modifying, redistributing or offering it as a network service.

## Offline AI note

EJ Nexus's browser-based offline model is separate from ARTEX. ARTEX can use a local Ollama endpoint on its server, but that does not automatically make EJ Nexus's phone model available to ARTEX or vice versa. EJ Nexus's offline model cache is local to the browser origin and device.
