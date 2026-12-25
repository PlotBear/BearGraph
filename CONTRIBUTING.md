# Contributing

Use Node 22.22+ and npm ci. Run npm run build, npm run check, npm test, npm run site and npm run e2e. Local browser checks use Chrome. CI installs Chromium. Include a minimal original fixture, expected results and license information for new dependencies. Run node scripts/licenses.mjs after changing dependencies.

Keep the v1 schema stable. Propose protocol changes in an issue before implementation. Supply geometry explicitly and preserve clear errors. Keep application-specific services, editors, layout engines and source importers outside this package.

## Playground releases

Push to main to publish the Playground automatically. GitHub Actions runs the checks and browser tests before deploying the verified site/ artifact to GitHub Pages. Pull requests only run verification. To redeploy, run the workflow manually on main.


## Publish to npm

After reviewing a version change on main, push a Git tag matching `v<package.json version>`. GitHub Actions checks the package name and tag, runs the test suite and publishes the public tarball with the `latest` dist-tag. The first alpha uses `latest` to support the documented install command. Only the publish step reads the repository secret `NPM_TOKEN`. Branch pushes and manual Pages deployments skip npm publication.
