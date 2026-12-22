# AstraLight

**One room. Many lights.** A Christmas light show made from the audience’s phones, built for Codex Community Hackathon SG, December 2026.

[Open the live AstraLights demo](https://astralights-sg-731.ribbedcanopy1.chatgpt.site/)

![Five glowing phones arranged in an arc](public/sky.svg)

## Present chase · three laptops and one phone

Pip the raccoon has stolen the present. Move the iPhone to dodge Santa across the laptops. Santa has to reach the camera-tracked phone to enter it. After the phone entrance, all laptops and phones automatically play the same subtitled Christmas credits.

1. Open the conductor on the left laptop. Start the camera and keep it still. Choose **Present chase** in the game panel and check **Use this conductor as the left laptop**.
2. Open the participant link on the centre and right laptops in that order. Join the iPhone in portrait. All three should show **Display 33** before joining. Confirm the laptops are the two stage tiles and the phone is Pip.
3. Select **Start chase**. Keep the five coloured lights facing the camera. An unscanned multi-laptop stage pauses for alignment automatically. Hold the phone at the top left of the first laptop and press **Set top left**. Then move it to the bottom right of the last laptop and press **Set bottom right**. Then select **Stage view**. If the star moves the wrong way, go back to the desk and toggle **Reverse camera left and right**.
4. Select **Fast** (default), **Turbo** or **Gentle**. Santa accelerates as you move and scales his speed to the stage width. Three visible lights can sustain a recent track. To catch Pip, Santa needs at least three readings with four or more lights over 360 ms, plus confirmation from the laptop drawing his face at the phone. The aqua bar fills when he gets close. Move away to reset it. Losing the phone pauses the pursuit and clears the bar. For a predictable finish, hold the phone in view and still for a moment.
5. Winning starts the 45-second subtitled carol automatically. **End & play credits** starts it early on all screens. The conductor requests sound, and participants can tap their display and choose **Enable sound**. If autoplay is blocked, tap **Tap to play credits**. Use **Stop game** to reset without the credits. For a rehearsal without hardware, select **Try solo** and drag in the sky or let the demo run.

With a separate conductor, leave the left laptop option off, join all three laptops and use **Quick scan** to measure their screen locations. The room camera must be able to see the phone. Browser playback, camera glare and mobile network delays can affect the demo.

## Classic sleigh · the default game

Santa circles the stage until someone raises a phone. The camera reads the coloured windows on that phone’s house, and Santa flies over for a delivery. Tap to drop a gift and add one to the room’s score. Santa can revisit the same house and every delivery counts. Classic only plays credits when the conductor chooses **End & play credits**. There’s no round timer. **Codex Reset** is an in-game collectible only. It has no redemption value and does not change any Codex account or usage limit.

**Try it alone.** Choose **Host a light show → Classic sleigh → Try solo**. Click the house or **Call Santa**. When he arrives, click **Drop gift**. Call him again when he returns. This silent rehearsal works on the conductor without a camera or second device.

### Play with the room

1. Choose **Host a light show** on the conductor. Scan the QR on a phone and tap **Join the lights**. Each participant can use mobile data or Wi-Fi. For a one-phone demo, make it a **House** and the conductor will show the stage.
2. For a wider stage, join extra laptops or phones with the same QR. **Auto select** picks up to six wide screens. Check the stage order, or toggle the numbered buttons to select stage screens from left to right. Leave at least one house for a delivery. People who join during play get houses.
3. For automatic visits, choose **Start camera** on the conductor or pair a spare phone via the private **Phone camera** QR. Keep the camera steady. **Quick scan** before play can measure stage positions and gaps. It’s optional.
4. Choose **Start game**, then **Stage view** to fill the conductor window with the sleigh. **Back to desk** restores the controls without interrupting a delivery. With **Camera visits** enabled, hold one house above, below or beside the stage. **Quick scan** maps each laptop edge. Without a scan, the game estimates the stage at the centre of the camera frame. Face the whole screen toward the camera, keep its windows level and tilt it slightly to avoid glare. If detection misses, move closer or click the numbered **House** button on the conductor to send Santa manually. Manual visits work without a camera.
5. With several phones visible, the house closest to a stage edge gets the visit. The others wait while they stay in view. When Santa lands, choose **Tap to drop the gift** on the chosen phone. The host can also choose **Drop gift**. If the phone disconnects, **Call Santa back** returns him without scoring. Keep the house in view to play again. Waiting houses get priority over repeat visits. Choose **End & play credits** to play the carol on every screen, or **Stop game** to finish without credits.

### Fly up to a phone

Refresh all participating displays to **Display 33**. Assign each laptop to the stage and each phone to **House**, including landscape phones. Set **House position** to **Auto** and scan with the camera stationary. If you hold a house above a laptop, Santa exits through that laptop’s top edge, enters from the bottom of the phone and returns the same way after a tap. A phone below the laptop reverses the path. To rehearse without a camera, choose **Above the stage** or **Below the stage**, then **Try solo** and **Call Santa**. The position override applies to subsequent visits until you change it.

Keep the screen edges close together for the handoff. The camera estimates sleigh size and gap from the mapped stage and house. Both devices animate the crossing on the same clock. Only the chosen house gets the gold arrival glow and, on supported browsers, a short vibration. Participants can turn off **Vibrate when Santa arrives** before joining. The game needs no motion sensor permission. The visual cue works on iPhone Safari, which lacks web vibration.

### Compare both Classic sleigh demos

Use the switch below Room view. The room, camera, numbered devices and chosen stage roles stay available between runs.

- **Game** keeps Santa circling until a house comes into view. Choose **Stop game** before switching.
- **Original flight · 16s** uses every display for one continuous, timed animation with travelling bells. Choose **Preview flight** for a silent rehearsal or **Play flight** to send it to the screens. A complete Quick scan uses the measured layout. Otherwise the shortcut uses join order.
- **Tibo video · 30s** plays the separate MP4. Wait for the video-ready count before choosing **Play video**.

## Director mode

Choose **Director mode** in the conductor header. Choose **Classic sleigh GAME** or **Classic sleigh FLIGHT** directly, or pick another show. Without participants, these controls run silent rehearsals or previews. **Blackout** or Esc stops playback. The receipt counter tracks which devices acknowledged a cue. Check sound and picture separately.

- **Tibo, Please!** is a 30-second Christmas video. Scan first for a shared wall and keep the screens still during playback. **Fit whole video** preserves the outer edges and leaves extra space dark. Uncheck it for a closer crop. Physical gaps can hide content. The 16-second animated ride is available separately as **Classic sleigh · 16s**.
- Only selecting the movie triggers a download of the 5.6 MB, 960 × 540 H.264 video with the original AAC track intact. Wait for the video ready count before starting. The phones use a shared start time and play at normal speed without repeated seeks. One sound-enabled phone plays the song by default to avoid echoes. Choose **Sound on all phones** to opt into multiple speakers. A browser may require a tap for video sound. The conductor stays silent. The local server redirects the clip request to the live site unless you supply your own copy at `public/tibo.mp4`. Video credit from the source metadata is *Tibo, Please!* with vocals by CHiAKi (DiffSinger).
- **Jingle Bells** launches a timed 16-second light and music sequence. Turn on **Phone audio** before starting. Use the piano keys or mapped phone targets for individual notes.
- **Ripple** sends colour outward from the centre. The arrows sweep across the room. Choose a colour and click a group or **Light all**. Groups use the camera order where available and assign unscanned phones by join order. Each phone plays its assigned sequence locally.
- Quick picture cues use a fixed layout above 16 phones or if the scan is incomplete. Incomplete layouts use join order, with a grid for groups above four in Auto. The regular conductor supports manual pinning and scan retries. A simulated 100-client relay test exercises the crowd cues and video start times. Physical event capacity still needs field testing.

## Play the room

After a scan, the conductor tunes phones from left to right. On four phones the keys are C4, D4, E4 and G4. Play this opening phrase of *Jingle Bells* using the number row on your laptop.

**3 3 3 · 3 3 3 · 3 4 1 2 3**

- **Room piano** shows a key for each connected display. You can play these keys before mapping. For manual mapping select the device number under **Phones** and click its position on the map.
- **Edit notes** lets you choose the pitch on each phone and hear it immediately. The pitch stays with that device as it moves. **Tune left to right** resets the assignments in the current camera order. The instrument offers 49 pitches, with repeats for larger crowds.
- Only the selected phone sounds. If it is muted, tap the display, select **Test sound** and check media volume. Refresh and rejoin any phone marked **Refresh**.
- **Explore scene** keeps a picture show running without the automatic soundtrack. Moving a display pans its picture. Only intentional key presses or clicks play notes. Keep at least two stationary displays in view to help distinguish camera shake from a moving display. With one phone, a textured background helps.
- **Tabletop lock** under Room view keeps each phone on its original part of the picture even while you move the camera. The animation and piano stay live. Switch it off to let individual displays pan again.
- For the 16-second show, choose **Classic sleigh · 16s** and **Play on phones**. Both the timed show and **Explore scene** use screen edges by default. Leave **Use corner dots for tracking** off for a clean picture. If glare, fast motion or low contrast makes the edges hard to follow, stop the show, enable that option and play again.

## Sleigh flight · make the bells travel

With **Bells follow Santa** enabled, the screen under Santa’s body plays *Jingle Bells*. The reindeer can reach the next phone first. The track keeps time silently across physical gaps and the next speaker picks up mid-song. The camera and conductor stay silent. On a grid the sleigh changes direction on each row.

1. Scan the displays. Leave **Screen gaps** on **Use camera** for measured edge spacing. Santa’s automatic gaps are capped at twice the average short edge to limit outliers. For Fireworks, Snowfall, Northern lights and Lanterns the camera maps each lit rectangle in two dimensions. This preserves different bezel widths, screen heights and offsets. Hold the camera square to the phones and rescan after changing orientation or browser chrome. Missing measurements default to touching edges.
2. Choose **Silent preview**. The dark spaces represent the gaps. The gold outline shows which screen has the bells. If the spacing looks wrong, choose **Custom** to set a uniform gap as a percentage of the phones’ short edges, or **Touching** to close it.
3. Choose **Play on phones**. For a static tabletop demo, enable **Tabletop lock**. A muted participant’s part stays silent. Timing may vary slightly with mobile latency and device audio output.

[The flight planner](public/flight.js) samples the same path the phones draw, assigning a maximum of one speaker per 10 ms interval. Crop changes update those intervals without restarting the song. [Audio handoffs](public/handoff.js) use the phone’s audio clock and compensate for reported output latency. Each pass fades in and out over up to 32 ms inside its own interval. Screen gaps remain silent. Browsers with hardware-only volume and no Web Audio fall back to muting between passes.

Snowfall, Northern lights, Lanterns and Fireworks each remember their speed and density settings while the desk is open. Use the sliders before a preview or performance. Bell wave follows the original music tempo. Draw a path on the room view or trace a bold line from paper to send a wave through the crowd.

## Run the local demo

Use Node.js 24 or later. The local server uses built-in modules, with no package installation or API keys required.

```sh
npm test
npm start
```

Open [the local demo](http://127.0.0.1:3000) and create a room. Open the participant link in separate browser windows to test the relay. Restarting the server clears all rooms. The server listens on loopback only. Use the hosted demo for physical phones on different networks, since a phone cannot reach a laptop via its own loopback address. Camera access requires a secure context.

## Check alignment

Use **Quick scan** and **Screen gaps → Use camera**. Tap a participant display for the temporary volume and exit controls. The tray closes after 2.6 seconds or as soon as a scene starts.

For two staggered landscape screens, put one above the other. With the camera on and **Screen gaps → Use camera**, Fireworks briefly checks the corners before launch for groups of 2–16 phones. The rocket launches from the lower screen and bursts on the upper one, even if their centres are offset. Keep both screens fully visible. Use **Full screen** where available before scanning to reduce the space occupied by browser toolbars.

**Track illuminated edges** is enabled by default for camera-assisted Fireworks with up to four displays. Each screen draws a narrow coloured outline. The conductor measures it again during the countdown and follows its angle and position through the show. Grey dotted boxes are saved positions, green boxes show a current match, and an amber dashed box marks an uncertain or missing display. Switch off illuminated edges for a borderless show. Corner dots take precedence if enabled.

For a movement test, refresh the conductor and rejoin from the new QR code. Check for **Display 25** on each phone, then pair the camera with its own QR. The conductor names any display that still needs a refresh. With illuminated edges enabled, an unreadable edge holds the last reliable view. The dashed box disappears after another miss, and the status identifies the missing phone. Keep all four sides visible to resume tracking.

The camera phone measures the coloured edges before JPEG compression and includes the rectangles in the encrypted preview. If a measurement is missing, the conductor checks the preview for the same colour. For two screens, the tracker compares background features outside the phones to help distinguish a pan from a slide. A blank table provides fewer reference points. The display limits how fast its crop can move when a lost edge returns.

For a fixed installation, enable **Tabletop lock**. Leave it off to slide one display through the scene. The next rockets use the updated screen positions. Keep both screens in view. A large occlusion or simultaneous movement of the camera and both phones can still make the movement ambiguous. Replay after rotating a device or rearranging the rows.

On iPhone, open the participant link in Safari, choose **Share → Add to Home Screen**, turn on **Open as Web App** if offered, then launch from the icon and enter the room code. This gives a standalone display on supported devices. Regular tabs may retain browser bars. The app measures the visible viewport and hides its volume controls during the show.

Optional **Capture test frames** keeps a contact sheet in the conductor tab, even when the camera stops. Choose **View test frames → Save PNG** before refreshing the tab or making another capture. **Delete frames** clears the in-tab copy. Only include people who agree to be photographed.

## How the picture moves

- **Classic sleigh** · [The stage planner](public/catch-plan.js) fixes the route at the start. [House detection](public/house.js) reads patterns in the windows. [The conductor](public/catch-desk.js) requests a visit, then [each display](public/catch-play.js) renders it on the shared clock. The relay counts a delivery once, even if the host and guest tap together.
- **Conductor** · [host.js](public/host.js) schedules light cues, scans the camera and draws numbered boxes. [conduct.js](public/conduct.js) turns the layout and screen aspect ratios into crops of one canvas.
- **Instrument** · [keyboard.js](public/keyboard.js) assigns keys to device IDs and handles clicks, drags and keyboard shortcuts. [piano.js](public/piano.js) plays short Web Audio chimes and filters duplicate note events. Notes travel through a separate queue per phone so a click leaves the animation clock and position intact.
- **Camera** · [lens.js](public/lens.js) measures coloured corners before compressing each image. [lens-host.js](public/lens-host.js) decrypts fresh snapshots and hands measurements to the conductor. [beacons.js](public/beacons.js) matches the corner patterns. [edges.js](public/edges.js) follows the previously scanned screen boundaries in the room image during playback. [room-motion.js](public/room-motion.js) updates the crop while the scene keeps playing. [stability.js](public/stability.js) fits a shared camera transformation to the detected corner marks, with background matching for a single display. [display-motion.js](public/display-motion.js) eases position updates on the device’s animation clock.
- **Participants** · [join.html](public/join.html) estimates the relay clock offset and renders the assigned part of [the scene](public/scene.js). A tap enables audio. The phone mix brings the upper harmonics forward and [the speaker stage](public/phone-audio.js) boosts synthesized notes while limiting their peaks. If the recorded track cannot play, the browser can synthesize [the bell arrangement](public/bells.js).
- **Relay** · [relay.ts](worker/relay.ts) handles ephemeral rooms, cues and camera pairing. The hosted app uses a cloud database. This portable edition uses the same SQL migrations and relay with [an in-memory SQLite adapter](database.mjs), a small Node server and a static version of the landing page.

## Demo limits and privacy

The relay allows up to 100 active participants per room. Live tracking by screen edges or corner dots supports up to 16 screens. Larger groups use a colour sequence for mapping. We have yet to measure capacity at a live event. Bright reflections, small screens in the distance and slow networks can affect detection. Large changes in viewpoint and phones held at different depths can confuse the automatic correction. Use Tabletop lock for a fixed arrangement, and rescan after a major move.

The camera phone uses a separate one-use link that expires after five minutes if unused. Keep it private. It sends encrypted snapshots and corner coordinates without microphone audio. The conductor holds the decryption key in memory. The relay replaces the previous packet with each new one and rejects stale frames. Stop the camera from either device when done. Closing a room clears its associated camera record. A separate optional **Share test view** feature sends snapshots to a paired viewer for up to three minutes. Only point the camera at people who agree to be in view.

## Credits

The QR encoder is adapted from Kazuhiko Arase’s QRCode library via qrcode-terminal. See [the notice](public/NOTICE.txt) and [the dependency license](public/qrcode-terminal-LICENSE). The musical theme is *Jingle Bells* by James Lord Pierpont.
