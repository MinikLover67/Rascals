<p align="center">
  <img src="docs/branding/logo-mark-hero.svg" alt="Rascals logo" width="128" />
</p>

<h1 align="center">Rascals</h1>

<p align="center">
  <strong>Private peer-to-peer chat. No account. No message server.</strong><br/>
  Talk, share files and call your friends directly over encrypted WebRTC.
</p>

<p align="center"><em>Beta software: expect bugs. Read <a href="SECURITY.md">the security notes</a> before relying on it.</em></p>

<p align="center">
  <a href="https://github.com/MinikLover67/Rascals/releases"><img src="https://img.shields.io/github/v/release/MinikLover67/Rascals?include_prereleases" alt="Latest release"/></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"/></a>
  <a href="https://github.com/MinikLover67/Rascals/releases"><img src="https://img.shields.io/github/downloads/MinikLover67/Rascals/total" alt="Downloads"/></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-blue" alt="Windows and Linux"/>
</p>

<p align="center"><img src="docs/brag.gif" alt="Short demonstration of Rascals" width="600" /></p>
<p align="center"><em>See the <a href="docs/brag.mp4">HD demonstration</a>.</em></p>

---

## What Rascals is

Rascals is an open-source desktop messenger for people who want to connect without creating accounts. Friends pair with invite codes; messages, files and calls travel directly between peers over encrypted WebRTC. Public relays help peers discover each other, but they are not a message-history server.

Rascals is available for **Windows** and **Linux**. Windows uses Tauri; Linux uses Electron with bundled Chromium because the Linux WebKitGTK builds used by Tauri do not provide the WebRTC support this app needs. A standalone browser build is also available from the Releases page. macOS is not currently a signed, supported release.

## Features

- One-to-one, group and server chats, plus voice and video features.
- Encrypted peer-to-peer messaging and file transfer.
- Offline queueing while the sender's app remains running; delivery resumes when the peer reconnects.
- Optional relay-only mode to limit direct peer IP exposure, with the trade-offs described below.
- Local backups and optional PIN lock. Backups contain your private identity key; keep them secure.
- Tray/background operation and in-app updates on supported desktop builds.

## Privacy and limitations

Rascals has no account system and no central message-history server. Signaling uses public relays to exchange connection information. Peers still need a working route to each other; TURN can relay encrypted transport traffic. WebRTC can expose your IP address to a peer unless relay-only mode is enabled. Relay-only connections may fail if relays are unavailable.

Offline delivery is not cloud store-and-forward: the sender's app must remain running and retry until the recipient reconnects. There is no cloud sync; use a safely stored backup to move data between computers. Voice uses a full mesh and is intended for small groups. Rascals is beta software and has not had an independent security audit. Review [SECURITY.md](SECURITY.md); do not treat marketing copy as a security guarantee.

## Download and install

Download current artifacts from [GitHub Releases](https://github.com/MinikLover67/Rascals/releases/latest).

- **Windows:** run the `Rascals_<version>_x64-setup.exe` installer. Windows may show a SmartScreen warning because the installer is not code-signed.
- **Debian/Ubuntu:** install the `Rascals_<version>_amd64.deb` package.
- **Fedora/RHEL:** install the `Rascals_<version>_amd64.rpm` package.
- **Other Linux distributions:** try the `Rascals_<version>_amd64.AppImage`; some systems require `libfuse2`.
- **Browser:** download `rascals-web.html` from the latest release and open it in a current Chromium or Firefox browser. Browser storage is separate from the desktop app.

Linux packages use Electron/Chromium for WebRTC. They update through the app when supported; if an update fails, download the latest package from Releases.

## Build and test

Requirements: Node.js 22, npm, Rust, and the platform's Tauri prerequisites for a native Windows build. The Linux application package is built with Electron.

```bash
npm ci
npm run dev          # Browser development preview
npm run build        # TypeScript check and web build
npm run test         # Unit tests
npm run test:e2e     # Playwright end-to-end tests
npm run lint         # oxlint
npm run tauri dev    # Tauri development app
```

For Debian/Ubuntu Tauri development dependencies, see the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/#linux). Package Linux with `npm run build:electron`.

Release instructions are in [RELEASE.md](RELEASE.md). Contributions are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Help and feedback

For connection problems, open **Friends → Connection doctor** in Rascals and use **Copy report**. The report is designed not to include messages or keys. Then visit the [Rascals support guide](https://miniklover67.github.io/Rascals/support/), [file a bug](https://github.com/MinikLover67/Rascals/issues/new?template=bug_report.yml), or [suggest a feature](https://github.com/MinikLover67/Rascals/issues/new?template=feature_request.yml). GitHub issues are public: never include invite codes, private keys, passwords or personal details.

## License

Rascals is released under the [MIT License](LICENSE).
