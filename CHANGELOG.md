# Changelog

All notable changes to Bandplaner are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); dates are ISO 8601.

From 26.1.0 on, version numbers follow the pattern
`YY.x.x`: the year, the feature release within that year (starting at 1) and the
patch number (starting at 0), e.g. `26.2.1`. A new year or a new first number does
not by itself mean breaking changes; those are listed explicitly. Versions up to
1.7.1 use [semantic versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [26.1.0] – 2026-12-31

### Added

- **Server logs** – new tab *Logs* in the server administration with successful and
  failed sign-ins, account lockouts, password changes and resets, registrations
  and account deletions, changes to server admins and server settings, deleted
  and restored bands, and everything around backups and server restores.
  Filter by type and result, search, paged view.
- Every sign-in attempt is logged with the name entered and the IP address, also
  for unknown accounts, so attacks with many names or addresses become visible.
  After 100 new failure entries per hour further attempts are only counted.
- New optional variable `TRUSTED_PROXY_COUNT` (default `1`): number of your own
  reverse proxies in front of the app, used to determine the IP address.
  `0` switches off recording IP addresses.
- Log entries are deleted automatically after 90 days. The personal data export
  contains a person's own entries; when an account is deleted, its entries stay
  without the person's name, sign-in name and IP address.
- **Storage per band** can be set in the server administration (*Settings &
  accounts*, 1 to 1000 GB). The default stays at 2 GB.
- **Packages and licenses** – new page behind the info button listing the packages
  used by the installation, with their licenses and license texts. The list is
  generated during installation; the CI fails on packages without a cleared license.
- **Practice mode for sheet music** – shows and plays Guitar Pro, MusicXML and Capella
  files in the browser: *Open score* next to the files of a song, in setlists and on the
  files page. Track selection, notes and/or tabs, size, page or continuous layout and
  volume/mute/solo per track. Part of the *Media player* module, no separate band
  setting. Based on alphaTab; library, music font and sounds are served by your own
  server.
- Files with an embedded original recording are marked in the file lists; in practice
  mode you switch between *Original*, *Both* and *MIDI* and can show the waveform of the
  recording.
- **Multitrack practice mode** – a song's audio file can have separate stems (vocals,
  drums, bass, …), made with another program and uploaded from its "⋯" menu. The browser
  converts them to MP3 before uploading. Without an audio file, stems can be uploaded to
  the song directly; their mix then becomes the song's audio file. Practice mode then opens in multitrack with
  volume, mute and solo per stem; tempo, pitch, loop, metronome and count-in apply to all
  of them. An icon marks songs and files with stems. Off by default (*Media player →
  Multitrack*).
- Devices with little memory get the stems in mono, or the plain audio file with a note.
- Your own stem starts quieter: administrators assign a stem to each lineup role, and
  everyone chooses *normal*, *quieter* or *muted* in their profile.
- Stems and your own mixes can be downloaded as MP3 or WAV.
- Two new permissions for members and guests, both off by default: *Separate stems*
  (upload, replace, delete) and *Download stems*. Everyone can listen.
- Stems count towards the band's storage and are part of band and server backups.
- Song files can now also be MusicXML (`.musicxml`, `.mxl`, `.xml`) and Capella
  (`.capx`). The server checks that these files contain sheet music.
- **Separate into stems in the browser** – *Separate into stems* next to an audio file
  splits a recording into four or six stems on the graphics card of your own computer
  (WebGPU, HTTPS required); the server does none of the work. Listen first, remove
  empty stems, download stems and mixes, then save them for the band. The AI model
  (Demucs, 126 or 285 MB) is not part of Bandplaner: after a license note, the browser
  loads it directly from Hugging Face, checks it against a fixed checksum and keeps it.
- **AI models with restricted licenses** – the models for splitting recordings are off by
  default. A server admin allows the four-stem and six-stem model separately, then each
  band switches on what it wants to use. Both have to confirm the license note, for
  example that commercial use is probably excluded. Uploading stems works without them.
- **Drums instead of the click** – if a song has a score file with a drum track, the
  metronome on the song page and the stage display can play it: *drums with click where
  the drums pause*, *drums only* or *both*, with its own volume. It follows the song's
  tempo; time signature changes and song sections come from the file, and the metronome
  stops at the end of the song. The click remains the default. Requires the
  *Metronome* and *Media player* modules.
- **Your own part on stage** – the stage display can show your track as moving sheet
  music and/or tabs below the beat, with section, bar number and the next section. Size
  and bar width are remembered per device, the track per song and account; it is
  preselected from your lineup role. The score files of a setlist are loaded in advance,
  so the display keeps working without a connection.
- **"High quality" sound pack** – server admins can download a more realistic sound pack
  (75 MB, Alex's GM 1.3) to the server once under *Server administration → Settings &
  accounts*. It can then be chosen in practice mode for score files.
- **Spoken section announcements** – the stage display can announce the next song section
  in German or English and count down the last three bars ("Chorus in", "3", "2", "1").
  The sections come from the score file; a section repeated by repeat signs is announced
  only once. Off by default. Choose a male or female voice
  for each language. The free Piper voice (63 MB each) is
  downloaded from Hugging Face once per device, only after a tap; the announcements are
  then created on the device and also work without a connection.
- If a song has several score files, *Use for metronome and stage* in the "⋯" menu picks
  the one to use; otherwise it is the newest one visible to the band.
- The song list and the top of the song page show at a glance whether a song has audio
  files, videos, score files and stems.
  Recordings embedded in a score file count as audio.
- **Lyrics on stage** – if a score file contains lyrics, the stage display can show them
  below the beat. The current line is highlighted; optionally the syllables already sung
  are underlined or colored. Number of previous and upcoming lines and text size are
  adjustable per device. Off by default.
- **Sync recordings with the score** – audio and video files of a song can run together
  with its score, with a video shown next to the notes. Set the bars on a timeline with
  waveform, by dragging or by tapping along; several recordings can use the same score.
  Requires the right to edit songs, or your own private recording. Sync points are part
  of band backups and the personal data export. A *Sync.* mark on recordings and score
  files names the files they are synced with.
- **Videos on songs** – MP4 and WebM up to 200 MB, played right on the song page and in
  full screen, also next to the notes.
- Practice mode keeps the screen on while something is playing (over HTTPS).
- The count-in of the metronome and the stage display can be one or two bars.
- **Drag and drop** – files can be dropped onto a marked area wherever something is
  uploaded: band and song files, stems, pictures, covers and backups. Clicking the area
  still opens the file dialog.

### Changed

- **Click and count-in in practice mode follow the sync points** and are therefore only
  available for recordings synced with a score. The *click offset* setting is gone;
  existing values are kept in backups but no longer used. Tempo detection is unchanged.
- **Practice mode now has its own full-screen page**, the same for audio files and sheet
  music: tempo, pitch, metronome, count-in, loop, saved sections and tempo staircase work
  in both. If a song has several audio or score files, you switch between them at the top.
- In dark mode the sheet music is shown light on dark; a setting in practice mode keeps
  it on a light background.
- Files: *Edit*, *Remove link* and *Delete* moved into a "⋯" menu at the end of
  the row, so files are no longer deleted by accident. This applies to all file
  lists (songs, files, events, equipment, locations).
- Uploaded files are served with a type derived from their file extension. PDF,
  images, audio, MP4 video and plain text open in the browser as before,
  everything else is downloaded.

### Fixed

- The band's file area really accepts files up to 200 MB now; uploads above about 30 MB
  used to fail. This also applies to files on events, equipment and locations. The upload
  shows its progress, and WebM videos are accepted.
- Files of the file area are streamed when opened or downloaded, also through public
  links, instead of being loaded into the server's memory. You can jump within videos.
- The month view of the calendar also marks the first day of an absence if the server
  runs in a time zone ahead of UTC, such as Central European Time.
- *Copy link* next to public files is shown in the chosen language instead of always in
  German.
- Bar numbers in practice mode match the printed ones in pieces with a pickup bar.
- With a changed pitch, the metronome and cursor of a score no longer run ahead of the
  recording by the audio delay of the device.
- The click in practice mode no longer falls silent after the first pass of a loop.
- The storage limit per band is now also checked when uploading song files. Until
  now it only applied to files uploaded in the band's file area.
- Deleting a song now also removes its files and cover image from the disk.
- Band backups now contain the key a band actually plays a song in; it used to be lost
  when a band was restored. Backups made with earlier versions do not contain it.

### Security

- Improved access checks for song files, song links and personal song notes.
- `semver` updated to 7.8.6, `minimatch` to 11.0.31 and `js-yaml` to 4.3.3, which
  fixes four moderate advisories and one high one. All are only indirect
  dependencies; `js-yaml` is used by the development tools only.

## [1.7.1] – 2026-12-22

### Security

- `next` updated from 16.4.6 to 16.5.3, which fixes the eight advisories published
  on 2026-12-15 (five high, three moderate; fixed since 16.5.2). The most relevant
  one for self-hosted installations: a crafted TIFF uploaded as an image could
  crash the server through the image optimization endpoint.

## [1.7.0] – 2026-12-22

### Added

- **Metronome** – a standalone metronome on the song page, even without an audio
  file. Tempo (including tap tempo), accents per beat, subdivision and the
  counting unit in 6/8, 9/8 and 12/8 are stored with the song for the whole
  band; sound, volume and count-in are kept per device. New optional module,
  off by default. The click track in practice mode follows the stored accents
  and counting unit; songs without them sound exactly as before. The card shows
  the song's time signature and says so when none is stored and 4/4 is assumed.
- **Stage display** – a full-screen page for a setlist or a single song with a
  large beat number, key, time signature, tempo, your personal note and the next
  entry. Opens from the setlist overview, a setlist, an event or a song (*Stage
  metronome*). Move between songs by tap, keyboard or a foot pedal that acts as a
  keyboard; changing songs always stops the click. Tempo changes are temporary.
  Dark by default, optional light display and beat flash, adjustable display
  offset for Bluetooth headphones. Once loaded, it works without a connection as
  long as it stays open. Part of the *Metronome* module.
- **Reply deadlines and reminders** – an event can have an optional *Reply by*
  date. Everyone who has not answered is reminded two days before and on the last
  day (between 8 am and 8 pm server time); people with a logged absence, cancelled
  and past events are skipped. In weekly series the deadline moves along. Whoever
  may edit the event can also use *Remind now*, at most every 12 hours. New
  per-person switch *Reply reminder*. Needs the *Communication* module and email
  or push.
- **Installable web app** – Bandplaner can be installed on phones, tablets and
  computers from the profile (*Set up the app*, also linked from your own entry in
  the member list), with step-by-step instructions where the browser offers no
  install prompt. On by default, can be switched off in the server
  administration. Needs HTTPS; no offline use.
- **Push notifications** – all band notifications can also arrive on registered
  devices, in addition to email, following the same per-band switches. Off by
  default, switched on in the server administration; keys are generated
  automatically. Devices are listed in the profile and can be removed; signing out
  ends notifications on that device. Needs HTTPS, on iPhone and iPad also the
  installed app (iOS 16.4 or later).
- **Invite via WhatsApp** – open invitations have a button that opens WhatsApp with
  a ready-made message including the link and the invited email address.

### Changed

- **Header on phones** – shows icons only, so that all buttons fit on the screen;
  the member list no longer runs off the right edge.

### Fixed

- **Band overview** – events starting at noon or later were labelled one day too
  late (*Tomorrow* instead of *Today*).
- **Fee notifications** – emails about a new fee or cost share went to all band
  members with that notification switched on instead of only to the people
  concerned.
- **Absences** – the overlap hint on an event was missing on the last day of an
  absence.
- **Weekly series** – an event falling on the *Repeat until* date itself was left
  out; the time shifted by an hour across daylight saving changes; and every gig
  in a series got the arrival and soundcheck date of the first one.

### Security

- `mysql2` updated to 3.27.0 (CVE-2026-139877). It is only an indirect dependency
  of Prisma; Bandplaner uses SQLite and never connects to MySQL servers.

## [1.6.0] – 2026-12-12

### Added

- **Update check** – the server administration has a new *Updates* tab showing
  the installed and the latest version with the release notes of every newer
  version. Before updating it offers a server backup (skipping it requires an
  explicit confirmation), then shows the update commands and how to roll back.
  The app reads only the public GitHub release list, at most every 12 hours,
  sends no data, and the automatic check can be switched off. A dot on the
  admin icon in the header points to an available update.
- **Member permissions** – band admins decide in the band settings what band
  members (role *Member*) may do in each area: events & date polls, lineup,
  songs, setlists, equipment & packing lists, locations and files (*View*,
  *Contribute* = create and edit your own, *Edit* = edit everything), plus
  whether members see only their own pay or a read-only view of the full
  finance overview. Members may also add their own equipment even when band
  equipment is set to *View*; band admins can switch that off. A *Restricted*
  preset applies the proposal from #4 with one click. The default reproduces the previous behaviour, so existing bands
  do not change. Always possible regardless of the setting: responding to
  events, managing your own absences, proposing and voting on songs, personal
  notes and practice loops, private song files and ticking off packing lists.
  Admins and finance admins are not affected. Guests get their own column:
  by default they can only view, as before, but admins can grant them more per
  area (finances stay hidden from guests). The only change for existing bands
  is that a guest who is also a finance admin can no longer edit other
  people's events and polls.
  The setting is included in the band backup.

- **Edit absences** – your own absences can now be edited instead of only
  deleted and re-entered. The delete button only shows where deleting is
  allowed (your own, or any for admins).

- **Server administration** – a new server-wide **server admin** role,
  independent of the per-band roles, and an admin area at `/admin` (shield
  icon in the header). Server admins decide who may create bands or restore
  them from a backup: server admins only, selected people (per-account
  permission) or all users. Existing installations keep the previous behaviour
  (all users); the oldest account automatically becomes server admin during
  the upgrade, on a fresh install the first registered account does. The last
  server admin cannot be removed or delete their account. Reported in #3.

- **Server administration: bands** – the new *Bands* tab lists every band
  with member count, creation date, storage used and its band admins (name and
  e-mail). Band contents stay hidden from server admins unless they are members
  themselves. Server admins can download a band backup, send a message to the
  band admins (by e-mail, reply-to is the sender) and delete a band. Deleting
  asks for the band name, your password and an explicit confirmation, offers a
  backup download first and always stores an automatic backup under *Backups*
  before anything is removed.

- **Server administration: backups** – the new *Backups* tab creates a full
  server backup (database, all band files, images) as a zip, lists all stored
  backups (server backups, automatic backups taken before deleting a band or
  restoring the server) with download and delete, and restores single bands
  from a band backup – as a new band with its original members; the server
  admin does not become a member. A full server restore (from a stored or
  uploaded server backup, confirmed with your password) is scheduled and
  applied at the next container restart, before the database migrations run;
  a safety backup of the current state is taken first, and the result is
  shown in the admin area. Backups are kept in `storage/backups` and use disk
  space there; the `.env` (`AUTH_SECRET`, SMTP credentials) is not included.

- **Date polls** – a new per-band module (off by default; button on the
  Calendar page). Propose several dates, let everyone answer Yes / Maybe / No
  for each proposal, and turn the winning proposal into an event with one click:
  all members become participants and their answers carry over as availability.
  The results matrix highlights the best proposal (a yes counts double, a maybe
  once) and marks members whose recorded absences overlap a proposal. A dot on
  the Calendar tab and a counter on the poll button show polls you have not
  fully answered yet. Optional e-mail notification "New date poll" (switch in
  the profile, like the other notifications). Included in the band
  backup/restore and in the personal data export.

### Security

- Bumped `next` 16.3.5 → 16.4.6, fixing two critical unauthenticated RCEs
  (Image Optimization API with SVG files, GHSA-2464-fhr4-w9xw; `use cache`
  functions returning typed arrays, GHSA-673q-mjm6-r5xr), a DoS in the App
  Router via Server Actions (GHSA-p3m5-59mp-jv5r), an SSRF in Image
  Optimization (GHSA-cjq9-62q9-8jv4) and several medium/low issues.
  Bandplaner uses neither `use cache` nor `next/image`, but the Image
  Optimization endpoint is served by default and Server Actions are used
  throughout.
- Bumped `nodemailer` to 10.6.3 (remote DoS in the address parser,
  GHSA-prgh-xp8r-p3m5, GHSA-v53p-9fqp-m79j), `zod` to 4.6.7 (memory
  exhaustion on oversized collections, GHSA-mrhx-c7xc-m3w5) and
  `music-metadata` to 11.16.1.
- Forced `effect` (transitive, pinned by Prisma's `@prisma/config`) to
  `>=3.22.6` via `overrides`, fixing a ReDoS (GHSA-7589-6fvf-x4pw); other
  transitive packages (`fast-uri`, `source-map-js`, `brace-expansion`)
  updated within their ranges.
- Added `.npmrc` with `legacy-peer-deps=true`: `next-auth`'s optional
  `nodemailer` peer range (^7 || ^8) made a plain `npm ci` fail, which
  broke the CI install step. Docker already installed with this flag.

[26.1.0]: https://github.com/maxxs78/bandplaner/releases/tag/v26.1.0
[1.7.1]: https://github.com/maxxs78/bandplaner/releases/tag/v1.7.1
[1.7.0]: https://github.com/maxxs78/bandplaner/releases/tag/v1.7.0
[1.6.0]: https://github.com/maxxs78/bandplaner/releases/tag/v1.6.0

## [1.5.0] – 2026-09-18

### Added

- **Song field "Lead vocals / cast"** – free text (e.g. `Lead: Anna, BGV: Ben`),
  shown on the song detail page.
- **Rehearsal tracking** – a new per-band module (off by default). On a
  rehearsal event you record which songs were worked on (assigned individually,
  and/or taken automatically from linked setlists); the song detail page shows a
  "Practiced at …" history. Turning the module off hides the sections without
  deleting data.
- **Song library search & sorting** – a search box (title / artist / genre /
  album) and a sort selector (title, tempo, key, recently added); the sort
  choice is remembered per browser.
- **Setlist: copy to clipboard** – the plain-text setlist next to the WhatsApp
  share and print buttons.
- **Setlist: segue / medley marker** – mark an entry as running into the next
  without a pause; segued entries render as a connected block in the builder,
  the frozen view, the print layouts and the text export.
- **Setlist: re-sync personal cues from the song note** – per entry and a
  "update all" button, for songs whose personal note changed after they were
  added to the setlist.
- **Setlist: song documents** – a song's charts / lyrics / audio files are now
  reachable directly from the expanded setlist entry.
- **Setlist: segued entries are grouped visually** – a segue run now renders
  inside one bracketed "Segue / medley" block instead of loosely stacked cards,
  in the builder, the frozen view and both print layouts.
- **Practice mode: saved sections** – name and store loop ranges per song
  ("Solo", "Bridge"), shared band-wide, recall or delete them with one click.
- **Practice mode: click track** – a metronome synced to the song (tempo from
  the detected/stored BPM, downbeat phase auto-detected, fine offset adjustable
  and savable to the song), with a bar-one accent from the time signature.
- **Practice mode: count-in** – N count-in clicks before playback and before
  each loop repeat; the number of beats is stored on the song (default: the
  time-signature numerator).
- **Practice mode: tempo staircase** – automatically raise the tempo step by
  step on each loop pass up to a target.
- **Song fields "count-in beats" and "click offset"** for practice mode, in the
  song form and adjustable from the practice player itself.
- **Overview: personal "action required" panel** – events awaiting your
  availability, song proposals awaiting your vote, songs missing key/tempo.
- **Overview: richer event cards** – relative day ("today" / "in 3 days"),
  linked setlist name and a confirmation-status badge (no responses / partly
  confirmed / all confirmed).
- **Song list: sort direction toggle** – every sort order can be reversed; the
  direction is remembered per browser.
- **Band backup & restore** – a band admin can download a complete backup of
  the band (all data and uploaded files) as a `.zip`, and restore it later –
  as a copy on the same server, or by uploading it to a different Bandplaner
  instance to migrate the band. Restoring always creates a brand-new band
  (the importing account becomes its admin); nothing is ever overwritten.
  Members whose accounts still exist on the target server are re-attached
  with their original role; data tied to accounts that no longer exist is
  skipped, with a summary shown after the import.
- **Band-internal chat** – a new per-band module (off by default). Exactly one
  shared group chat per band, plus private 1:1 messages between individual
  members (never across bands, even for two people who share more than one
  band); guests can take part like regular members. Live updates via polling
  (a few seconds' delay, no new server infrastructure); an unread indicator on
  the Chat tab covers both the group chat and direct messages. Included in the
  band backup/restore.

### Security

- Bumped `next` 16.3.0 → 16.3.5, fixing an unauthenticated RCE on
  Windows-hosted servers (GHSA-p293-qw3h-jr36) and an unauthenticated RCE in
  the Image Optimization API when handling AVIF files (GHSA-2xp9-vwfh-vxw4).
  Both critical; the second does not apply directly here (no user-controlled
  image upload feeds the Optimization API), but the fix is taken either way.
- Forced `sharp` (transitive, via `next`'s Image Optimization) to `>=0.35.4`,
  fixing libheif vulnerabilities (GHSA-g89c-p67h-r497, GHSA-2jg2-4ch7-h545).
- Forced `js-yaml` (transitive, via ESLint's `@eslint/eslintrc`; build-time
  only, not shipped) to `>=4.3.2`, fixing a CPU-exhaustion DoS with empty
  YAML merge sources (GHSA-2883-xcg3-v3hh).

### Changed

- **Setlist: the clipboard "copy" button moved** into the header button row
  next to share / print / tech, leaving only "update all from song notes" above
  the list.

- **New-song assistant: richer, pickable result list.** The online lookup now
  queries MusicBrainz, Discogs and Spotify in parallel and shows all matches
  together – each with a source label, metadata (album · year · genre) and a
  cover thumbnail – instead of silently taking the first hit. A separate cover
  strip lets you pick the artwork independently of the metadata row.
- Picking a result now **replaces** existing title/artist/album/year/genre
  values (it previously only filled blank fields), so the assistant is usable
  for editing an existing song, not just for completing a new one. Fields the
  chosen result does not carry are left untouched. On the edit page an
  explicitly picked cover also replaces an existing one.

[1.5.0]: https://github.com/maxxs78/bandplaner/releases/tag/v1.5.0

## [1.4.2] – 2026-09-05

Supersedes 1.4.1: that tag's image build failed (see below) and was never
published to GHCR.

### Fixed

- Docker build: `npm ci` failed with an ERESOLVE peer-dependency conflict
  after the nodemailer 10 bump below (`next-auth`'s optional peer on
  nodemailer is pinned to `^7 || ^8`, unused here - this app has its own SMTP
  code, not next-auth's Email provider). Now installs with
  `--legacy-peer-deps`.

[1.4.2]: https://github.com/maxxs78/bandplaner/releases/tag/v1.4.2

## [1.4.1] – 2026-09-05

### Security

- Bumped `nodemailer` 8 → 10 (fixes a message-level `raw`-option bypass of
  `disableFileAccess`/`disableUrlAccess` that could allow arbitrary file read
  / SSRF via a crafted outgoing message).
- Forced `fast-uri` (transitive, via `ajv`) to `>=3.1.6`, fixing several host
  confusion / SSRF issues in URI normalization.
- Forced `mysql2` (transitive, via Prisma's optional MySQL driver – unused by
  this app, which only runs SQLite) to `>=3.23.1`, fixing an auth-downgrade
  credential leak and a decompression-bomb DoS.
- Forced `deepmerge-ts` (transitive, via Prisma's CLI config loader) to
  `>=8.0.0`, fixing a stack-exhaustion DoS when merging recursive objects.

[1.4.1]: https://github.com/maxxs78/bandplaner/releases/tag/v1.4.1

## [1.4.0] – 2026-09-05

### Added

- Spotify album cover as an additional automatic cover-art fallback (after
  Cover Art Archive and Discogs) when creating a song or refreshing an
  existing one's metadata. Requires `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET`.
- Docker health check for the app container, so `docker compose ps` reports
  `healthy`/`unhealthy` instead of just `running`.

### Changed

- INSTALLATION: documented the Docker prerequisite and the prebuilt-image note.

[1.4.0]: https://github.com/maxxs78/bandplaner/releases/tag/v1.4.0

## [1.3.0] – 2026-08-30

First release prepared for public self-hosting.

### Added

- **Prebuilt multi-arch Docker images** (`linux/amd64` + `linux/arm64`),
  published to `ghcr.io/maxxs78/bandplaner` on every version tag. Self-hosting
  no longer requires a local build – see the installation guide.
- `docker-compose.build.yml` override for building the image locally
  (development / forks).
- `REGISTRATION_ENABLED` environment variable.
- `LICENSE` (GNU AGPL-3.0), `CONTRIBUTING`, `SECURITY`, `CODE_OF_CONDUCT`,
  issue/PR templates, and a source-code + license link in the in-app info menu.
- Continuous integration (lint, type check, translation check, build) and an
  image-release workflow.
- English documentation: `README.md` and `INSTALLATION.md` are now English, with
  German versions as `README.de.md` / `INSTALLATION.de.md`.
- Restore procedure documented alongside the backup instructions.

### Changed

- **Open self-registration is now disabled by default.** Only the first account
  and people with a pending invitation can register. Set
  `REGISTRATION_ENABLED=true` to restore the previous behaviour.
- `docker-compose.yml` now pulls the prebuilt image instead of building locally;
  updates are `docker compose pull && docker compose up -d`.

### Fixed

- The "known limitations" note about password reset was corrected: a
  self-service email reset does exist when SMTP is configured.

[1.3.0]: https://github.com/maxxs78/bandplaner/releases/tag/v1.3.0
