# AstraLight

**One room. Many lights.** A Christmas light show made from the audience’s phones, built for Codex Community Hackathon SG, December 2026.

[Open the live AstraLights demo](https://astralights-sg-731.ribbedcanopy1.chatgpt.site/)

![Five glowing phones arranged in an arc](public/sky.svg)

## Try it in 90 seconds

1. On a laptop, choose **Host a light show**. With no phones, choose **Silent preview** to see the animation.
2. Have a few people scan the **Join the lights** QR and tap to join. Each can use mobile data or Wi-Fi. Line up the screens, mixing portrait and landscape.
3. Choose **Start camera** for the laptop webcam. For a wider view, choose **Phone camera** and scan its private QR with a spare phone. Tap **Start rear camera**, allow camera access and keep that phone steady in landscape.
4. Choose **Quick scan** with **Follow phones live** checked. Check the numbered outlines. If a reflection hides one, tilt the screen and use **Retry missed** or place it manually.
5. Play **Santa flight**. One sleigh crosses the displays while the phones play Jingle Bells. Then try **Snowfall** and slide a screen sideways to reveal a different part of the scene.

Other shows include Northern lights, Lanterns, Fireworks and Bell wave. Draw a path on the room view or trace a bold line from paper to send a wave through the crowd.

## Run the local demo

Use Node.js 24 or later. The local server uses built-in modules, with no package installation or API keys required.

```sh
npm test
npm start
```

Open [the local demo](http://127.0.0.1:3000) and create a room. Open the participant link in separate browser windows to test the relay. Restarting the server clears all rooms. The server listens on loopback only. Use the hosted demo for physical phones on different networks, since a phone cannot reach a laptop via its own loopback address. Camera access requires a secure context.

## How the picture moves

- **Conductor** · [host.js](public/host.js) schedules light cues, scans the camera and draws numbered boxes. [conduct.js](public/conduct.js) turns the layout and screen aspect ratios into crops of one canvas.
- **Camera** · [lens.js](public/lens.js) measures coloured corners before compressing each image. [lens-host.js](public/lens-host.js) decrypts fresh snapshots and hands measurements to the conductor. [beacons.js](public/beacons.js) matches the corner patterns. [room-motion.js](public/room-motion.js) updates the crop while the scene keeps playing.
- **Participants** · [join.html](public/join.html) estimates the relay clock offset and renders the assigned part of [the scene](public/scene.js). A tap enables audio. If the recorded track cannot play, the browser can synthesize [the bell arrangement](public/bells.js).
- **Relay** · [relay.ts](worker/relay.ts) handles ephemeral rooms, cues and camera pairing. The hosted app uses a cloud database. This portable edition uses the same SQL migrations and relay with [an in-memory SQLite adapter](database.mjs), a small Node server and a static version of the landing page.

## Demo limits and privacy

The relay allows up to 100 active participants per room. Live corner tracking supports up to 16 screens. Larger groups use a colour sequence for mapping. We have yet to measure capacity at a live event. Bright reflections, small screens in the distance and slow networks can affect detection. Use a stand for the camera and rescan after moving it.

The camera phone uses a separate one-use link that expires after five minutes if unused. Keep it private. It sends encrypted snapshots and corner coordinates without microphone audio. The conductor holds the decryption key in memory. The relay replaces the previous packet with each new one and rejects stale frames. Stop the camera from either device when done. Closing a room clears its associated camera record. A separate optional **Share test view** feature sends snapshots to a paired viewer for up to three minutes. Only point the camera at people who agree to be in view.

## Credits

The QR encoder is adapted from Kazuhiko Arase’s QRCode library via qrcode-terminal. See [the notice](public/NOTICE.txt) and [the dependency license](public/qrcode-terminal-LICENSE). The musical theme is *Jingle Bells* by James Lord Pierpont.
