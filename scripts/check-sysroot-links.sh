#!/usr/bin/env bash
# Reports broken .so symlinks in the sysroot — every dev symlink must point
# at an extracted runtime library, or linking fails with "unable to find
# library -lfoo" even though the -L path is correct.
set -u
SYSROOT="${1:-/home/z/my-project/rascals-sysroot}"
broken=0
for link in "$SYSROOT"/usr/lib/x86_64-linux-gnu/*.so; do
  if [ -L "$link" ] && [ ! -e "$link" ]; then
    echo "BROKEN: $(basename "$link") -> $(readlink "$link")"
    broken=$((broken + 1))
  fi
done
echo "$broken broken symlinks"
exit $((broken > 0))
