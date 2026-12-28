# EJ Nexus desktop companion

This is the first native desktop-agent stage for Windows, macOS and Linux.
It is intentionally allowlisted: it can launch only Calculator, the default
text editor and the file manager; open HTTP(S) links; show notifications;
and return basic OS information. It does not expose a remote shell, arbitrary
file access, keystroke injection or screen capture.

## Setup

1. Open EJ Nexus on the computer you want to control.
2. Open Device Link, connect the Google account, then choose **Link this device**.
3. Choose **Export desktop companion setup**. The downloaded
   `ej-nexus-device-link.json` contains a private device credential.
4. Download `ej_nexus_agent.py` from this folder onto that same computer.
5. Install Python 3.10 or newer if it is not already installed.
6. Run from a terminal:

   ```sh
   python ej_nexus_agent.py ej-nexus-device-link.json
   ```

   On some systems the command is `python3`.

7. Leave the companion running while you want the computer reachable.

## Security

- Keep the JSON setup file private. Anyone with it can issue the limited
  commands assigned to that device.
- Use EJ Nexus **Unlink** to revoke the device credential.
- Do not send the setup file through public chats or commit it to Git.
- Commands are limited by the server allowlist and the local app allowlist.
- The companion polls every few seconds and needs an active internet connection.

## Current limitations

This is not full remote desktop. It does not stream the screen, control mouse or
keyboard, browse arbitrary files, run shell commands, or wake a sleeping/offline
computer. Linux notification and app availability depends on the desktop
environment. iOS and Android need separate native companions and permissions;
iOS does not permit unrestricted control of other apps.
