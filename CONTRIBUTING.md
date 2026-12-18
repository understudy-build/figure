# Contributing

Requires Node 24.11 or newer and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm check
```

## Check a change

| Command               | Runs                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `pnpm check`          | Format, lint, typecheck, unit and SSR tests, build, bundle size, and a test that installs the packed tarball |
| `pnpm test-storybook` | Builds Storybook and runs the Playwright tests. Run `pnpm exec playwright install chromium` once first       |
| `pnpm storybook`      | The gallery on `127.0.0.1:6007`, to look at a drawing while changing it                                      |
| `pnpm exec changeset` | Records a changeset. Add one to any pull request that changes what the package publishes                     |
| `pnpm frames <a> <b>` | [Compares drawing time](#compare-drawing-time) between two commits                                           |
| `pnpm film <Key>`     | [Draws a film](#draw-a-film) from the gallery to an MP4, a GIF or stills                                     |

CI runs `pnpm check` and `pnpm test-storybook` on every pull request and on `main`.

## Compare drawing time

```sh
pnpm frames origin/main HEAD
```

The command builds the library from `src` at each commit and times the same scenes on both builds, in Node, SVG serialization included. Any two local commits work. Scenes and dependencies come from your checkout, and uncommitted changes to `src` do not count.

CI runs it on every pull request in four parallel groups, comparing the merge result with the tip of the target branch. Append a number from 1 to 4 to repeat one group locally.

The benchmark draws every study and data film with a camera the viewer can turn. It also draws grids of boxes and turned pins at two sizes, each with edges, shading or dots. Each scene is drawn at 0%, 37% and 71% of its timeline.

| Result                 | Meaning                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| A scene fails          | It takes over 20% longer on the head commit in the median of three trials                                  |
| A group fails          | The geometric mean of its scene ratios exceeds 1.07, with at least three scenes compared                   |
| **New (not compared)** | The head commit drew the scene but the base could not build, load or draw it. The log shows the base error |

A scene the head commit cannot draw fails the job. The other scenes still run.

Milliseconds depend on the machine, so read the percentages. Each trial runs both builds twice in fresh workers, each build starting first once, which cancels a bias of about 1.5% between the two positions.

On pull requests from this repository, CI updates one comment after each push: the mean change of each group, then the frame times of each scene, slower and new scenes first. The overall mean covers all compared scenes and does not affect the verdict. A group with no results is named, and the others are still reported. Fork and Dependabot pull requests get the job summaries and no comment.

## Draw a film

Install Chromium with `pnpm exec playwright install chromium`. MP4 and GIF export also require `ffmpeg` on your path.

```sh
pnpm film TemperatureTurned
pnpm film Pulsar --at 0.34,0.72 --material ink --elevation=-0.2
pnpm film Quartet --scale 1 --fps 15 --out films/quartet.gif
```

Choose a key from the [studies](stories/studies/catalog.ts) or [data drawings](stories/data/README.md). Chromium draws the same SVG and styles as the player, one frame at a time. A slow frame takes longer to export without skipping a moment of the animation. Movies hold the last frame for 1.5 seconds by default. Loops omit the duplicate closing frame.

Outputs go in `films/` by default. Use `--out` for a movie file or a directory of PNG stills. Use `--file`, `--name` and `--size` to try a scene before adding it to a catalog. Run `pnpm film --help` for all options.

`pnpm datasets` downloads the source files and rewrites `stories/data/sets`. Pass a folder as the first argument to cache the downloads and reuse them offline. Check the [source notes](stories/data/README.md), captions and dates when updating a series.
