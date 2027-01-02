# Security and privacy

Rascals is in beta. The [September 2026 self-review](https://github.com/MinikLover67/Rascals/blob/598a761/SECURITY.md) covered version 0.1.5. It was not an independent audit and does not establish the security of current builds.

## What to know before you chat

* WebRTC can reveal your IP address to friends. **Hide my IP** requests a relay for WebRTC. It does not make you anonymous to the relay.
* Public relays help devices connect and can store encrypted direct messages and receipts when direct delivery fails. Relay operators may see connection times and network addresses.
* Treat your device and backups as private. A full backup contains your identity key and chat history. The app PIN does not encrypt the exported file.

## Reporting a concern

Check the [Security tab](https://github.com/MinikLover67/Rascals/security) for **Report a vulnerability**. If private reporting is unavailable, open an issue asking for a private contact without posting sensitive details. Include your version and operating system. Never attach a backup, private key or chat history.

## Checks

Run `npm test` for functional checks including app lock, backup handling and message encoding. These tests are not a security audit.
