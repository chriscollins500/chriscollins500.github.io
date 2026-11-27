# Chris Collins project portfolio

The portfolio is published at [chriscollins500.github.io](https://chriscollins500.github.io/).
GitHub Actions lists public original repositories owned by Chris Collins. It builds a basic page for a new repository even when the repository has no custom metadata. The pilot is scheduled every five minutes, offset from the top of the hour, and skips publishing when the generated files match the live version. GitHub can delay or drop scheduled runs and disable schedules in public repositories after extended repository inactivity.

## Local development

Use Node.js 24 or later. There are no package installs.

```sh
node --test
node scripts/build.mjs --out=preview
```

The build uses read-only requests to GitHub and Pages. Supply a fresh output directory on each run. Serve that directory with any static HTTP server to preview. The GitHub Pages artifact is assembled from the root page and the `/portfolio/` namespace. Existing project sites continue to publish from their own repositories.

## Publishing

The [Publish portfolio workflow](https://github.com/chriscollins500/chriscollins500.github.io/actions/workflows/portfolio.yml) runs from `main` on a schedule, a push, or a manual dispatch. Deployment uses the `github-pages` environment. Discovery reads the public inventory using the temporary repository-scoped Actions token in CI. Local builds can read anonymously. The deploy job alone receives the GitHub Pages and OIDC permissions. An incomplete inventory causes the build to fail before it reaches deployment.

The `content/projects.json` file adds task phrases, images, copy and links to selected repositories. Entries are keyed by GitHub repository ID, and their portfolio URLs use that ID. Archived public originals retain a labeled page. Forks, nonpublic repositories, disabled repositories and the portfolio repository are excluded. The workflow also refuses to deploy if another project site would conflict with `/portfolio/`.

The [/portfolio/deployment.json](https://chriscollins500.github.io/portfolio/deployment.json) record gives the content digest, individual shipped file hashes, GitHub workflow run, trigger and source revision. Run `node scripts/verify-live.mjs` to compare served files with this record.
