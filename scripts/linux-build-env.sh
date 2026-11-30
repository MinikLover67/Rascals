#!/usr/bin/env bash
# Build-env helper: exposes the user-local WebKitGTK/GTK sysroot
# (rascals-sysroot) to pkg-config, cargo and g-ir-scanner without root.
#
# Usage: source scripts/linux-build-env.sh
set -e

SYSROOT="${RASCALS_SYSROOT:-/home/z/my-project/rascals-sysroot}"

if [ ! -f "$SYSROOT/usr/lib/x86_64-linux-gnu/pkgconfig/webkit2gtk-4.1.pc" ]; then
  echo "rascals-sysroot not found at $SYSROOT — expected the extracted WebKitGTK debs" >&2
  return 1 2>/dev/null || exit 1
fi

# 1. A private .pc search dir with sysroot-prefixed copies of the pc files,
#    so -I/-L flags point into the sysroot instead of /usr (where the dev
#    files are absent — no root, no system install). The system pkg-config
#    universe (glib/pango/cairo/x11… already installed on this host) stays
#    visible underneath via PKG_CONFIG_PATH ordering.
SYS_PC="/usr/lib/x86_64-linux-gnu/pkgconfig:/usr/share/pkgconfig"
PCDIR="$SYSROOT/pkgconfig-rewrite"
mkdir -p "$PCDIR"
for pc in "$SYSROOT"/usr/lib/x86_64-linux-gnu/pkgconfig/*.pc "$SYSROOT"/usr/share/pkgconfig/*.pc; do
  [ -f "$pc" ] || continue
  name="$(basename "$pc")"
  # Rewrite the canonical prefix into the sysroot; relative dirs stay as-is.
  sed -e "s|^prefix=/usr\$|prefix=$SYSROOT/usr|" \
      -e "s|^prefix = /usr\$|prefix = $SYSROOT/usr|" \
      "$pc" > "$PCDIR/$name"
done

export PKG_CONFIG_SYSROOT_DIR=""            # keep absolute rewritten paths working
# sysroot first (webkit, gtk, ayatana…), then the system universe for the rest
export PKG_CONFIG_PATH="$PCDIR:$SYS_PC"
export PKG_CONFIG_ALLOW_SYSTEM_LIBS=1       # system -l flags are fine (libs installed at runtime)

# 2. LD_LIBRARY_PATH for the build-time helpers (g-ir-scanner) and smoke
#    tests: sysroot libs first, then the usual system locations.
export LD_LIBRARY_PATH="$SYSROOT/usr/lib/x86_64-linux-gnu:/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

# 3. g-ir-scanner (run by tauri-build via gobject-introspection) reads
#    INTROSPECTION_* flags that embed pkg-config output.
export INTROSPECTION_MAKEFILE="$SYSROOT/usr/share/gobject-introspection-1.0/Makefile.introspection" 2>/dev/null || true

# 4. Rust finds the linker + cc via PATH; make the sysroot tools visible.
export PATH="$SYSROOT/usr/bin:$PATH"

# 5. The sysroot's .pc files point -lgtk-3 etc. at the sysroot, but the
#    default linker search path doesn't include it. Add it via RUSTFLAGS
#    (session-only: CI installs the webview stack system-wide, so this is
#    not needed — and must not be committed — there).
SYSROOT_LIB="$SYSROOT/usr/lib/x86_64-linux-gnu"
export RUSTFLAGS="${RUSTFLAGS:-} -L $SYSROOT_LIB"
export RUSTDOCFLAGS="${RUSTDOCFLAGS:-} -L $SYSROOT_LIB"

echo "linux build env ready: sysroot=$SYSROOT" >&2
