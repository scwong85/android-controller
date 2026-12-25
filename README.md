# Phone Motion Controller Test

A small test of whether an old Android phone feels good enough as a motion controller for a browser game. See [PLAN.md](PLAN.md) for the plan and pass criteria.

**Status:** milestone 1 (sensor check) is built and waiting for results from a real phone.

Phone page: https://scwong85.github.io/android-controller/controller.html

## Development

```
npm install
npm run dev
npm test
npm run build
```

Chrome shares motion data only with secure pages. For quick changes over USB, run `adb reverse tcp:5173 tcp:5173` and open `http://localhost:5173/controller.html` on the phone. Pushing to `main` tests, builds and deploys to GitHub Pages.
