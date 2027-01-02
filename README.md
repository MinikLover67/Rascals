# <img src="docs/branding/logo-mark.svg" width="32" alt=""> Rascals

Chat, call and share files with friends on Windows and Linux. Exchange invite codes instead of signing up.

[Download the beta](https://github.com/MinikLover67/Rascals/releases/latest) · [Help](https://miniklover67.github.io/Rascals/support/) · [Security](SECURITY.md)

Rascals uses WebRTC and keeps your chat history on your device. If a direct connection fails, public relays can carry encrypted messages. Keep the app open to retry queued messages.

<details>
<summary>Run from source</summary>

Use Node.js 22. For Windows desktop development, install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) first.

```sh
npm ci
npm run dev
```

Run `npm test` for unit tests or `npm run tauri dev` for the desktop app. Linux packages use Electron for WebRTC support. The [Blood experiment](.github/workflows/blood.yml) tests message retries and is not enabled in normal builds.

[Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
</details>
