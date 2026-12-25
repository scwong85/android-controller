# Phone Gamepad (prototype)

Turns the phone into a virtual Xbox controller for PC games. The first target is Hades II.

```
phone/     web page: thumb stick, buttons, motion and flicks
shared/    profiles, and the mapping from phone input to pad buttons
desktop/   Windows app (Electron): receives the phone, applies a profile, drives the pad
```

It reuses the connection, sensor and flick code in `../src`. The phone sends its complete state in every packet, so a lost packet cannot leave a button stuck. The virtual pad comes from [VIIPER](https://github.com/Alia5/VIIPER), a separate program.

## Set up the PC (Windows 11)

1. Download `viiper-windows-amd64.exe` from the [VIIPER releases](https://github.com/Alia5/VIIPER/releases/latest). Run it and choose **Install/Update VIIPER**. This also installs the usbip-win2 USB driver.
2. Restart the PC, and make sure VIIPER is running.
3. Download **PhoneGamepad** from the latest [Build Windows app](https://github.com/scwong85/android-controller/actions/workflows/desktop.yml) run, unzip it and start `PhoneGamepad.exe`. It is not code signed, so Windows warns about an unknown publisher.
4. Click **Test the virtual pad**. Go on only when it passes.

## Play

1. Scan the QR code with the phone, open it in Chrome and tap **Start**.
2. Hold the phone the way you will play and tap the screen. Tilts count from this position. **Set neutral** changes it later.
3. Start the game. Leave the Phone Gamepad app open.

If the game reacts twice or not at all, open the game's **Properties > Controller** in Steam and switch the Steam Input setting.

Use it for single-player games. Anti-cheat software may object to virtual controllers.

## Profiles

Three layouts for Hades II:

- **Two hands:** thumb stick and buttons, phone sideways.
- **One hand, tilt to move:** tilting moves, and the thumb attacks and dashes. It can slide between the buttons. The first time, the phone asks you to show your tilt for up, right, down and left. **Teach directions** does it again.
- **One hand, thumb moves:** a tap in the stick area dashes, a tilt right switches attacking on or off, a tilt left is Special and a flick is Cast.

Profiles are in `shared/profiles.ts` for now. An editor and automatic switching per game come later, if the prototype passes.

**To pass:** the two-hand layout is comfortable for a full run in Hades II, with no stuck buttons and few accidental gestures.

## Development

```
npm install                       # in the repository root
cd gamepad/desktop && npm install
npm start                         # on Windows, macOS or Linux
```

`npm test` in the root covers the mapping. All gesture settings are under `gamepad` and `flick` in `src/shared/config.ts`.
