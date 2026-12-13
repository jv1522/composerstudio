# Composer

Sheet music from Carnatic swaras, movable-do solfege and Western notes, with an optional AWS cloud library and analytics pipeline.

Start with [HANDOFF.md](HANDOFF.md) for the current deployment state, [the journal](docs/DEPLOYMENT_JOURNAL.md) for recorded commands and explanations, and [GitHub deployment](docs/GITHUB_DEPLOYMENT.md) for CloudShell and CI/CD. Claude Code reads the included [CLAUDE.md](CLAUDE.md).

```bash
npm ci
npm test
npm run build:aws
```

The build prepares artifacts; it does not deploy AWS resources. Deployment remains pending account and Google OAuth configuration. GitHub CI runs on pull requests and main; AWS deployment is disabled until explicitly configured.

## AWS deployment and learning

The standalone multi-user AWS version is prepared in `aws/`. Start with [the deployment guide](docs/AWS_DEPLOYMENT.md) and [the data engineering learning plan](docs/AWS_LEARNING_PLAN.md). Run `npm run build:aws` for artifacts and `npm run aws:deploy -- --help` for deployment commands. AWS sign-in and cloud saves require account/OAuth configuration and a verified cloud deployment. The regular `dist/` build retains its existing local mode.

## Browser application

A browser-local Carnatic-to-Western sheet music composer, built with plain JavaScript and vendored VexFlow 4.2.5. Open `dist/index.html` through a static web server. No account, external font request, backend, or build is required for the app itself.

An optional Composer name field adds a credit to the sheet and MusicXML. Empty names leave no composer credit or application branding on the sheet.

The app opens on Projects. Open a saved composition or create a new one to enter the editor. Return to Projects to browse the collection; Resume composition brings back the current draft. Existing browser saves and backup formats remain compatible.

Default mapping: sa = D4, ri = E4, ga = F♯4, ma = G4, pa = A4, dha = B4, ni = C♯5, sa(+1) = D5. Choose a scale beside Sheet Music to transpose the staff, key signature, playback, and exports immediately. This dropdown and the left tonic selector stay in sync. Swara and solfège input and labels keep their degree names; Western input and labels change to the new scale. Rhythm, relative octaves, sections, repeats, and play order are preserved. Base octave defaults to 4.

Choose Input notation in the left composition panel to type Carnatic swaras, movable-do solfège, or Western note names. Switching systems converts the existing text while keeping octave shifts, duration spelling, rests, whitespace, and bar separators. The buttons show the selected system, with the other two equivalents beneath them. Western input transposes by scale degree when the tonic changes. Input notation and sheet Labels are independent, and the input choice is saved with compositions. Existing projects default to swaras.

The left-side buttons and their captions show three aligned rows: sa ri ga ma pa dha ni sa; do re mi fa so la ti do; and the selected key’s Western note names. Swaras and solfège stay fixed across keys. Choose Labels → Solfège to convert the sheet labels, including print/PDF, SVG, MusicXML, and the playback readout. This display choice does not alter the Carnatic input, pitch, rhythm, or MIDI. It is retained in composition saves and backups.

## Input

Separate notes with spaces or newlines. Optional `|` separators must fall at complete bars. Short forms S R G M P D N and mixed case are accepted.

- `sa(+n)`: n octaves up. Negative shifts such as `ni(-1)` are also supported.
- `sa:2`: two quarter-note beats. Fractional lengths such as `ri:0.5`, `ri:1/2`, and `ga:1.5` work.
- `rest` or `-`: a rest, with optional `:length`.
- Unspecified lengths use the selected default. Explicit lengths always count quarter-note beats, including in 6/8.

Note lengths are multiples of a sixteenth note, up to 32 quarter-note beats. Long notes are tied; incomplete final bars are padded with rests. Octave shifts stay within MIDI 0–127. The app uses the specified fixed scale, and does not infer Carnatic variants or gamakas.

Sheet labels show the note name with one dot per octave shift: dots above for higher octaves, dots below for lower octaves, and no dots for the base register. Two-octave shifts have two dots. This applies to Carnatic, solfège, and Western labels; pitches and input syntax remain the same. SVG and print/PDF preserve the engraved dots, and MusicXML uses combining dots in its labels. Western labels use octave shifts relative to the base swara mapping, rather than scientific octave numbers.

Scores support swara labels, movable-do solfège, Western note labels, or no labels; adjustable tempo; synthesized pitch playback; MusicXML, MIDI, SVG, editable JSON project downloads; an animated MP4 video rendered frame by frame with sample-accurate audio (WebCodecs browsers; others fall back to real-time recording); and print / PDF. Choose 1–8 bars per line above the sheet music to change the layout immediately. This choice is saved with the score project and retained in printed/PDF, SVG, and MusicXML output. The last line may contain fewer bars. Dense lines expand the drawing area rather than changing the chosen number of bars. Draft and last rendered score are saved in this browser's local storage. An editable JSON export is the portable backup.

Run `npm test` to check mapping, transposition, octave shifts, rhythm, bars, validation, and export data. Serve `dist/` for browser QA. Vendored libraries and font licenses are in `dist/vendor/`.

The screen preview uses measured staff heights to reduce empty space while retaining room for ledger lines, octave dots, ties, and return directions. Short scores fit the available view; longer scores stay readable in a keyboard-accessible scrolling area that fills the remaining window height. Short scores use the same full-height paper surface. Playback follows the highlighted note inside that area. SVG exports retain the full compact score. Print/PDF is a continuous, full-width flow of staff lines with one title and tempo header. The browser packs complete staves onto the selected paper size, without section-specific page breaks, repeated title blocks, fixed-height page images, or separate parchment rectangles. The full PDF page uses warm paper color and the complete vector Composer Notation Studio logo appears once in the document header. Zero page margins suppress automatic browser title, date/time, and URL headers; cloned inner padding keeps the notation inset on every page.

## Sections, repeats, and returns

Open **Sections, repeats & play order** above the score and enable sections. Each current staff line initially becomes a section named Pallavi, Anupallavi, Charanam 1, and so on. Names and first/last bar ranges can be edited. Leave Last bar blank to include every remaining bar from the first bar to the end of the score. This stays open-ended when more notes are added and survives project saves and exports. Enter a number again to set a fixed ending; sections must still have nonoverlapping ranges. Set **Plays per visit** to 2 to repeat a section once, or choose 1–8 total plays.

Add the same section again at any later point in **Play order** to return to it. **Pallavi return pattern** builds Pallavi, Anupallavi, Pallavi, Charanam 1, Pallavi, etc. Steps can be moved earlier/later, removed, or added. Apply the arrangement, or create the sheet music, to use it. A repeat count applies to each visit; for different counts on different visits, use one play per visit and add adjacent steps where a repeat is needed.

The sheet uses boxed rehearsal letters A, B, C (then AA after Z), assigned by source position. Editor section names and the name-based play-order guide are omitted from the preview, SVG, print/PDF, and MusicXML. Browser autosave and editable projects retain the original names and arrangement. Live playback and MIDI keep the full selected route; MusicXML unfolds every repeat and return and uses rehearsal elements instead of visit/pass captions.

A final return uses D.C. al Fine, or D.S. al Fine with a segno for an interior destination. A common A–B–A–C–A form uses To Coda and Fine at the end of A, D.C. al Coda after B, a real Coda glyph before C, and D.C. al Fine after C. To Coda and Fine act only during the matching jump. Local repeat counts remain explicit, with “with repeats” on return directions when needed. These semantics follow the [MuseScore jump and marker definitions](https://handbook.musescore.org/notation/repeats/jumps-and-markers).

Additional intermediate returns are written out in score order, with a final return compressed where possible. This keeps arbitrary arrangements exact without conditional visit instructions or multiple ambiguous Coda destinations. Bar numbers refer to the resulting written score; source bar ranges in the editor remain unchanged. Playback highlights the matching written occurrence. Held notes remain continuous within a section and retrigger across section boundaries and returns.

The score uses an antique parchment theme with warm brown ink and subtle paper grain. The theme is embedded in SVG. Print/PDF keeps warm notation ink, a continuous paper-colored page background, and the complete studio logo without separate boxes around staff groups. Live playback adds a bright blue note color and a gold halo around the notehead; stopping playback or exporting removes the live marker. Reduced-motion preferences disable the gentle halo animation.

The application frame follows the score’s antique theme: dark walnut surroundings, cream editor panels, brass navigation and buttons, and warm brown controls. The same palette covers the arrangement editor, mapping panel, export menu, and dialogs. Playback retains its distinct blue highlight.

## Project library and self-hosting

Use **Save** in the header to name a composition and choose or create a project. **Projects** opens the saved library with title search, rename, move, duplicate, and reopen actions. Unsaved changes are checked before switching compositions. Named saves are separate from the automatically recovered working draft. Existing drafts and editable score JSON files remain compatible.

Projects are saved locally in this browser. Download a full-library backup from Projects before changing browsers or domains, and restore it in the new location. Backups merge without overwriting an existing different version. Cloud synchronization and authentication are not implemented by the static hosting package.

Run `npm run package:self-host` for a portable static distribution under `/carnatic/etudes`, or `npm run start:self-host` for the same URL on localhost:8080. See [DEPLOYMENT.md](DEPLOYMENT.md) for AWS, Firebase Hosting, Docker/Cloud Run, and custom-domain routing. Actual cloud account configuration and deployment are separate from publication of the current private Sites app.
