# Cut Clock

Use **Tap BPM** on consecutive beats to set the tempo. Leave more than 1.5 seconds between taps to start again. Timing stays in whole seconds when the tempo changes. **Audacity labels** saves a tab-separated text track with one labelled region per shot. It contains directions and times only. Save the board separately to keep the images and click pattern.

Open the example and press Play cut. At 120 BPM the three shots finish after 2, 6 and 12 beats. Turn on Click to hear the marked steps. Each step is a sixteenth note. The audio clock schedules short oscillator clicks. There are no samples or recorded music. The playhead uses the same clock. Leaving the tab stops the preview.

Change a duration, move a shot and undo the move. Add your own stills or import a prints-board/1 JSON file. Each board holds 1–12 shots from 1 to 30 seconds each. The editor flattens new stills onto charcoal and saves JPEG previews up to 1280 px. Keep the original files. Save board includes directions, previews, tempo and step pattern. Export Prints JSON omits tempo and pattern. This follows the board data shape in prints-desktop/src/board_export.rs. It does not prove native Desktop import.

Use npm ci and npm run build on Node 24.21. The read-only timeCuts method takes only seconds and bpm. Try {"seconds":[1,2,3],"bpm":120}. Expect the final cut at 6 seconds and beat 12. Agent requests go to the host. Keep imagery in the browser. No paid generation is required.

Track timing under loftwah/prints-desktop#62 and pattern exchange under loftwah/app-composer#2482. Test suspend, reopening and real device output before sharing.
