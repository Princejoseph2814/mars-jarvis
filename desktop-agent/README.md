# EJ Nexus desktop companion

This is the native desktop companion for Windows, macOS and Linux. It supports two modes.

## Local / offline Pilot mode

Use this mode when EJ Nexus and the laptop must work without internet. It does not need Device Link, Google sign-in, Supabase or a cloud command queue.

1. Download `ej_nexus_agent.py` from this folder onto the laptop.
2. Install Python 3.10 or newer.
3. Open a terminal in the downloaded file's folder and run:

   ```sh
   python ej_nexus_agent.py --local
   ```

   On some systems use `python3`.

4. Keep the terminal open. The companion prints a one-time session token.
5. In EJ Nexus on the same laptop, open **Settings → Offline Pilot**, paste the token and choose **Connect local Pilot**.
6. Use the approved local actions. Choose **Disconnect** in EJ Nexus when finished; stop the companion with Ctrl+C.

The local bridge binds only to `127.0.0.1:8765`, accepts requests only from the official EJ Nexus GitHub Pages origin, and requires the random token printed at startup. The token changes every time the companion restarts. If the browser asks for local-network permission, allow it for EJ Nexus.

The local action allowlist is limited to ping, basic computer information, opening HTTP(S) links, launching Calculator / the default text editor / file manager, and showing a local notification. It does not expose a shell, arbitrary file browsing, keyboard injection, screen capture, system settings changes, purchases or unrestricted remote desktop.

Offline Voice is separate from the companion. Before disconnecting from the internet, use a supported Chrome browser to install/download its English (UK) on-device speech recognition language pack, and install an English local speech output voice in the laptop OS. Then prepare the EJ Nexus Offline AI model while online. Offline Voice refuses to use cloud speech and requires all three local components to be ready.

## Existing cloud Device Link mode

1. Open EJ Nexus on the computer you want to control.
2. Open Device Link, connect the Google account, then choose **Link this device**.
3. Choose **Export desktop companion setup**. The downloaded `ej-nexus-device-link.json` contains a private device credential.
4. Run:

   ```sh
   python ej_nexus_agent.py ej-nexus-device-link.json
   ```

This mode polls the EJ Nexus cloud command queue and therefore needs internet.

## Security and limitations

- Keep the exported cloud setup file private.
- Keep the local one-time token private and only paste it into EJ Nexus on the same laptop.
- Use local mode for offline actions; use cloud Device Link mode for internet-connected remote commands.
- This is not full remote desktop. The local bridge is laptop-only and is not a remote-control channel. Stop the companion to disable local control. It does not stream the screen, control mouse or keyboard, browse arbitrary files, run shell commands or wake a sleeping computer.
- Android Pilot remains a separate native feature and is not changed by this desktop companion update.
