# Contributing to discover-ai

Read the [project vision](VISION.md) for what the package owns and what callers supply.

Use Node.js 22.12 or later. Install the dependencies and run the test suite from the source checkout.

```sh
npm install
npm test
```

The tests use fixture executables for agent tools and a local HTTP server for gateway catalogs.

To try a local build in another project, run `npm pack` in this checkout and install the resulting tarball from the other project.
