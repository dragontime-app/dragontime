# Security policy

## Supported versions

Only the latest release of DragonTime gets security fixes. With the `.deb`, `sudo apt upgrade` keeps you on it.

## Reporting a vulnerability

Please don't open a public issue. Report it privately on GitHub instead: **Security** tab → **Report a vulnerability**, or [open a private report](https://github.com/dragontime-app/dragontime/security/advisories/new). If you can't use GitHub, email hello@dragontime.app.

Useful things to include: the DragonTime version, your Linux distribution, what an attacker could do, and steps to reproduce.

## What's in scope

- The DragonTime app, including how it stores your Google sign-in (OAuth tokens in the system keyring) and what it reads from your calendar
- The release pipeline and the files on GitHub Releases
- The apt repository at apt.dragontime.app and its signing key

## What to expect

You'll get a reply within a few days. Once the issue is confirmed, the fix ships in a new release, and you'll be credited in the advisory if you want to be.
