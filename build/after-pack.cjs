// electron-builder afterPack hook (Linux): the overlay positions itself and stays on top, which
// Wayland doesn't allow, so it must run under XWayland. Chromium only reads --ozone-platform from
// the command line, so wrap the binary: every way of starting the app (AppImage, the .deb's
// /usr/bin link, the menu entry) then passes the flag.
const fs = require('fs');
const path = require('path');

exports.default = async ({ appOutDir, electronPlatformName, packager }) => {
  if (electronPlatformName !== 'linux') return;

  // Electron's download unpacks some files world-writable and the packager copies the modes:
  // installed under /opt, any local user could then replace the app. Drop group/other write.
  for (const entry of fs.readdirSync(appOutDir, { recursive: true })) {
    const file = path.join(appOutDir, entry);
    const stat = fs.lstatSync(file);
    if (stat.mode & 0o022 && !stat.isSymbolicLink()) fs.chmodSync(file, stat.mode & ~0o022);
  }

  const name = packager.executableName;
  const bin = path.join(appOutDir, name);
  fs.renameSync(bin, `${bin}.bin`);
  // readlink -f: /usr/bin/<name> is a symlink to the installed copy
  fs.writeFileSync(
    bin,
    `#!/bin/sh\nexec "$(dirname "$(readlink -f "$0")")/${name}.bin" --ozone-platform=x11 "$@"\n`,
    { mode: 0o755 }
  );
};
