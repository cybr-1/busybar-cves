# Exploited CVEs for BUSY Bar

Alerts you when CISA confirms that a vulnerability is being exploited, and shows the latest ones. It runs on the BUSY Bar itself over Wi-Fi, with no computer and no API keys.

```
Broadcom VMware vCenter        OS Command Injection
2026-149566      30 Dec        Due 2 Jan
      overview                      details
```

Long titles scroll. The CVE number is shown without `CVE-`.

| Control | Action |
| --- | --- |
| Scroll wheel | Older or newer entries. Returns to the newest after a minute |
| Start / Pause | Switch between overview and details |
| OK | Mark everything as read. With nothing unread, check the feed now |
| Back | Quit |

| Colour | Meaning |
| --- | --- |
| Red `3 NEW` | Number of unread entries, in place of the date |
| Red CVE number, or `RANSOM` in details | CISA lists it as used in ransomware campaigns |

`Due` is the remediation date CISA sets for US federal agencies.

## Alerts

A new entry plays a full-screen alert and blinks the status light red. It stays marked `NEW` until you press OK, including after a restart. The first run treats everything already in the catalogue as read.

The app has to be open to alert: BUSY Bar apps do not run in the background. Entries added while it was closed are alerted when you next open it.

## Settings

Open the BUSY Bar web interface (`http://10.0.4.20` over USB), then **Apps → Exploited CVEs** settings. Changes apply the next time the app starts.

| Setting | Default | Notes |
| --- | --- | --- |
| Only alert for | empty | Vendors or products separated by commas, e.g. `Microsoft, Fortinet, vCenter`. Other entries are still listed, without an alert |
| Check every | 30 min | 10 to 240 |
| Alert animation | On | Also controls the status light |
| Sound on alert | Off | |

## Limits

Only the newest entries are downloaded, about 27 at a time. If more than that were added between two checks, the oldest of them would be missed.

## Build and install

Needs Node.js 24 and a BUSY Bar with firmware that provides HTTP API 27.12.0 or later.

```sh
npm install
npm run typecheck && npm test
npm run build
npm run app:install -- --addr <BUSY Bar IP> --password <HTTP API password>
npm run app:run -- --addr <BUSY Bar IP> --password <HTTP API password>
```

Over USB, leave out `--addr` and `--password`. You can also upload `dist/app.cybr-1.exploited.tgz` on the web interface's **Apps** tab. Quit the app before installing an update.

`python3 scripts/make_animations.py` draws the alert and `python3 scripts/make_icons.py` (needs Pillow) the icons.

## Data source

[CISA Known Exploited Vulnerabilities Catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog), from CISA's [GitHub mirror](https://github.com/cisagov/kev-data). Nothing is sent beyond your internet address.
