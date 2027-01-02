# Activity imports

## Connect COROS

In an installed development or release build, open **Import → Connect COROS**. Sign in with COROS and authorise access. Choose outdoor, indoor, trail or track runs across two-week windows, then tap **Import**. For a comparison, choose two attempts on the same route. Opening Import refreshes the list. Selected runs download straight away, and [new runs can import themselves](#automatic-imports). **Disconnect** removes the saved credentials from the phone and requests token revocation. Imported runs stay in the library.

The [COROS MCP integration](https://support.coros.com/hc/en-us/articles/53181619102996-Build-on-COROS-MCP) uses a public OAuth client, PKCE and SecureStore. COROS accepts a loopback redirect and rejected the custom app scheme during registration. The temporary listener binds only to 127.0.0.1 on port 48965. The app scheme carries a completion signal without the authorisation code. The native socket module requires a fresh build. Expo Go and web retain file imports.

The app requests up to 50 summaries per fortnight and allows 10 selections at once. Neither this nor the download limit is shown until it is reached, because few imports get there. [COROS limits FIT exports](https://github.com/coroslab/COROS-MCP/blob/main/docs/en/tools.md) to 50 per platform user per 24 hours. Activity lists depend on the English text format returned by COROS. If only part of the list can be read, the app warns that some runs are missing and keeps the readable ones. Shared files that cannot be resolved appear as individual failures so other files can still import.

Live checks covered discovery, public client registration and redirect to COROS sign-in. A separate authenticated COROS connector confirmed the summary format. Synthetic tests cover MCP messages, selection, FIT decoding, duplicates and matching. Android Expo Go exercised the fallback and a temporary test provider. Installed Android and iOS still need sign-in, cancellation, callback, real FIT import, refresh and revocation checks.

## Automatic imports

Connecting COROS turns on automatic imports. The switch sits with the connection on Import and in Settings → Connections. Someone who connected before this existed turns it on there. Disconnecting turns it off. Signing in again keeps the choice and catches up on runs missed meanwhile.

- A background task asks Android for a check every 15 minutes, the shortest interval it allows. Android decides when it runs. Battery saving can delay it, it needs a network, and a force stop ends it until the app is next opened. Opening or returning to the app also checks, at most once a minute. The watch must have synced to the COROS phone app first.
- Each new run is downloaded, saved and announced with a local notification that opens the same results screen as a manual import. The notification carries the run IDs, so it also works after a cold start and for several runs. It shows distance, time and pace in the runner's units. Names and places stay off the lock screen. If notifications are refused, runs still import. A lost COROS session is reported once.
- There is no push server. COROS MCP has no webhook, and a server would have to hold COROS tokens and recordings. Web push would also need a browser, while COROS sign-in only works in the installed app.
- Checks cover runs from the day automatic imports were turned on, within the last 14 days, so a late watch sync still counts. Older history stays in the list. Downloading it automatically could use up the COROS limit.
- At most five runs download per check. COROS can list a run before its recording can be downloaded, so a failed recording is tried again for the 14 days. The wait is a quarter of the run's age, up to 12 hours, to protect the daily limit. It used to stop after three tries without saying so, which could lose a run in its first hour. Connection and quota errors are retried at the next check.
- Only one check runs at a time, but one older than two minutes no longer blocks the next. Android can freeze the app part way through. Opening the app also checks again if it joined a background check that failed.
- Settings → Troubleshooting lists recent checks, checks again without waiting, sends a test notification and shares a log of the last 40 checks. Import stays free of this detail. Each entry has its trigger, duration, result and what COROS answered, without links. It stays on the phone unless shared. Automatic checks are otherwise invisible, so a missed run could not be explained.

`src/imports/sync/sync.ts` works with any `ActivityProvider`. To automate another service, implement that interface and add it to `providers` in `src/imports/sync/service.ts`. Each provider has its own ledger on the device, outside backups. It links activities to saved runs, which stops a run deleted in the app from coming back. `index.js` defines the task before Router because Android can start the app without a screen and Router only loads routes when it renders.

## Duplicates

- The COROS list shows saved runs as plain ticked rows, so cards are only for runs still to import. It names the activity type only when it is not an outdoor run. A run counts as saved when it was imported from that list, or when its start and end match a saved run within a few seconds. Automatic imports skip these without a download. Choosing a saved run again still refreshes its sensors.
- Different exports of one recording are merged. GPX files can round coordinates or drop fixes compared with the FIT. Import compares fixes from the same second: 90% must have a counterpart, with a median difference of 1 m and a 95th percentile of 2 m at most. Start and finish must be within 30 seconds. Two watches worn on the same run normally differ by more, so a partner's recording stays separate. These limits are heuristics tested on synthetic tracks.
- The saved fixes, name and links are kept. Only sensors and watch totals are added, because bookmarks, segments and shoes refer to the saved fixes.
- Duplicates saved before this change stay as they are. Review them in Settings → Data.

## Phone journey

Use **Import runs** on Home, above the latest run so the action stays visible as the library grows. Open Import or “How do I get runs off my watch?” in Ghost Runner. In COROS on the phone: sync the watch, open Activities, select the run, tap the top-right three dots, Export Data, then .FIT. FIT is the activity recording, rather than a screenshot. Save it using the phone's share/file apps, return to Ghost Runner, Choose files and select it in Files/Downloads. Import another recorded run of the same route, then choose a comparison and replay.

In a newly built development or release app, Share / Open in Ghost Runner is also configured. Availability depends on the exporting app's file MIME type and OS. Expo Go uses the file picker; it cannot register Ghost Runner's native document types, Android intent filters or iOS share extension. An older installed binary needs rebuilding with EAS to include these native changes. A JavaScript update alone is insufficient.

Other watch apps can export FIT or GPX activities. GPX needs GPS positions and timestamps; route-only files cannot be replayed. Automatic imports currently support COROS only.

COROS history export officially requires a desktop computer: Training Hub → Activity List → Export Data → FIT. COROS emails the export; save the attachment on the phone and import the ZIP or individual files. The in-app guide keeps this separate from individual mobile exports.

Verified official sources on 21 December 2026:

- [COROS individual export](https://support.coros.com/hc/en-us/articles/4408620041620-Manually-Import-Export-an-Activity-to-3rd-Party-Sites)
- [COROS history export](https://support.coros.com/hc/en-us/articles/33125636125204-Bulk-Export-Historical-Activity-Data)
- [Expo SDK 58 Sharing](https://docs.expo.dev/versions/v58.0.0/sdk/sharing/)
- [Expo SDK 58 DocumentPicker](https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/)
- [Expo SDK 58 FileSystem](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/)

## Treadmill and indoor runs

Choose a FIT file, share it to Ghost Runner or import a ZIP as usual. The watch must identify the run as treadmill, indoor running or virtual running. The COROS MCP tool description for `querySportRecords` documents **101** as Indoor Run alongside 100 outdoor, 102 trail and 103 track. That selection also identifies an indoor recording when COROS exports a generic FIT. Missing GPS alone can mean a failed outdoor recording, so a generic file still needs timed GPS. Renaming it cannot change its sport.

Indoor imports use the watch's session distance and elapsed time, including pauses. When totals are missing, the last positive cumulative watch distance and recorded time bounds can supply them. Timer time is a fallback if the bounds are missing or too short. A start time, positive duration and positive distance are required. The 50 m GPS threshold applies only to routes.

The summary shows watch distance, time, average pace and available sensor charts. Use the run log, search, calendar and summary sharing as usual. Indoor runs count towards volume and streaks. Watch estimates cannot establish GPS crossings, so they have no course, map, splits, segments, ghost, GPX export, best efforts or speed medals.

## Import behaviour

An optional default pair in Profile → Gear applies to newly added runs from every import path, including historical files and treadmill recordings. Duplicates and sensor refreshes keep the existing choice, including no shoes. Changing the default leaves saved runs alone. Backup restore uses the saved assignments instead of applying today's default.

Picker multi-selection, document-open events and incoming shares feed the same parser and library batch handling. Loading or another import defers pending native arrivals. Shared payloads are cleared after consumption, with a check that a newer share has not replaced them. Ordinary foreground/resume does not reimport consumed content. Incoming documents suppress automatic replay navigation at cold start. Warm share/document entry goes to the library; the existing comparison remains available.

Native arrivals accept local file/content URIs. Shared web links are never fetched. The app stores parsed recordings locally. File imports need no provider account. Native sharing may temporarily cache received files. No source files are uploaded by Ghost Runner.

ZIP processing checks the central directory and inflates incrementally into bounded buffers; paths are display labels and never extracted to disk. Limits: 32 MB per archive, 8 MB per activity, 200 selected/expanded files and 64 MB expanded activity bytes per batch, maximum 2000 central-directory entries. Stored and deflated entries work; checksum/size mismatches, encryption, unsupported compression, ZIP64, nested ZIPs and unsupported activity formats produce errors. Directories and hidden/macOS metadata are ignored. Split larger exports. Successful activities survive individual entry failures; duplicates retain their existing names, and old recordings can refresh watch metadata. Save failure retains the previous in-memory library and reports unsaved imports.

## Verification

- Indoor checks use synthetic FITs for the common picker/share parser, ZIP, COROS selection, duplicates, sensor traces, mixed libraries and backup round trips. A phone-sized web check covered the picker, receipt, summary, reload, duplicate, log, rename, search, calendar, Stats, empty route screens and deletion. Native delivery and real treadmill exports still need device checks.
- Automated tests include mixed batches, duplicates, import-to-course targeting, file limits, truncated/corrupt/empty ZIPs, stored and deflated entries, checksum damage, misleading expansion sizes and cold/warm Router document dispatch. Existing replay, course, persistence and analysis regressions pass.
- `npm test`, `npm run lint`, `npm run check` and Android production JavaScript export passed. Native config introspection generated Android SEND, SEND_MULTIPLE and VIEW declarations plus iOS document/share configuration; this is configuration evidence, not an installed-binary test.
- Pixel 9 Pro / Android 16 / Expo Go: guide from existing library, Expo Go-specific instructions, multi-select two existing FIT recordings → two duplicates with originals preserved; synthetic ZIP → two imports plus two actionable failures; same ZIP again → two duplicates plus the same failures; results → matching synthetic course → replay. Synthetic test runs were removed afterwards.
- Automatic imports, Pixel 9 Pro emulator / Android 16 / release build with a fake provider: connecting asked for notifications and imported today's run but not an older one. With the process killed, Android ran the job after its 15 minute delay, saved the next run and posted the notification without opening a screen. Tapping it opened the summary from a cold start and while running. Android groups several notifications, and tapping the collapsed group only opens Home.
- Automatic imports still need a real COROS account, including token refresh in the background, and a physical phone's battery restrictions.
- Still required: actual COROS phone export/share UI, physical phones, iOS, first launch with an empty device library, new installed Android/iOS builds receiving cold/warm SEND/VIEW events, overlapping native arrivals and real OS resume delivery. Lifecycle unit tests do not replace those device checks. Expo SDK 58 labels incoming sharing experimental; its iOS extension opens the main target, a mechanism Expo warns may change in future iOS releases.

No personal recordings, GPS traces, screenshots or local test archives are committed.
