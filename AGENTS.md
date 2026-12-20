# Ghost Runner

- Prioritise mobile UX and performance. Keep importing, comparing and replaying saved runs intuitive and responsive. Live racing is deferred.
- Test as you go. Add regression tests for fixes and check UI changes on a phone or emulator. Run `npm test`, `npm run lint` and `npm run check` before finishing.
- Commit regularly in small, focused, working changes. Keep personal recordings out of Git.

## Expo

- Before changing Expo, EAS or React Native APIs, check the Expo major in `package.json` and read `https://docs.expo.dev/versions/v<major>.0.0/`. For other topics, follow the relevant links from https://docs.expo.dev/llms.txt.
- Use Expo Router. Keep routes in `src/app/` and other code outside it.
- Prefer Expo modules. Install with `npx expo install`. Use a development build for native modules missing from Expo Go.
- Configure generated native projects through app config and plugins. Use EAS for builds, submissions and updates.
