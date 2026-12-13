// WebRTC capability of the current runtime.
//
// The desktop app's Linux webview is WebKitGTK — and every distro build of
// it today ships without a working WebRTC backend (the GStreamer one was
// pulled out of WebKit in mid-2026 while its replacement is still landing;
// the Windows WebView2 webview and every real browser have WebRTC). Without
// this check, Trystero dies deep inside its peer machinery with the cryptic
// "Can't find variable: RTCPeerConnection" the moment you try to add a
// friend. Detecting it up front turns that into one clear, actionable
// message pointing at the browser build instead.

export class P2PUnavailableError extends Error {
  constructor() {
    super(
      'This window has no WebRTC support, so P2P chat cannot work here. ' +
        'On Linux desktop, use the browser build instead: open rascals-web.html ' +
        'from the release page in Firefox or Chromium (both have full WebRTC).',
    )
    this.name = 'P2PUnavailableError'
  }
}

/** True when the runtime exposes the WebRTC API Trystero needs. */
export function hasWebRTC(): boolean {
  return typeof RTCPeerConnection !== 'undefined'
}

/** True when microphone/camera capture is available at all.
 *  Missing in insecure contexts (plain `http://`), where `mediaDevices` is
 *  simply undefined — getUserMedia would then throw a raw TypeError instead
 *  of a permission error. */
export function hasUserMedia(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
}

/** Throw a clear, user-presentable error when WebRTC is missing. */
export function requireWebRTC(): void {
  if (!hasWebRTC()) throw new P2PUnavailableError()
}
