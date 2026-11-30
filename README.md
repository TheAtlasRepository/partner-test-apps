# Partner test apps

A test publisher for Geospatial OS. It plays a partner that builds apps in a GitHub
organization of its own and releases them, as the content product `partner-test-apps`,
through Atlas's delivery hub to the installations whose records pin it. Its listings are
under the label `partnertest`. The content is synthetic.

| App | Listing | What it is |
| --- | --- | --- |
| [Places](apps/places) | `partnertest.places` | A map of the view the installer gives, on the basemaps they give |

## Working on it

The `@atlas` packages are in Atlas's GitHub npm registry, which needs a token that can
read them, also for installing:

```bash
export NODE_AUTH_TOKEN=<a token that can read the @atlas packages>
bun install
bun run check      # TypeScript
bun run test       # the listings, held to the catalog's rules
bun run build      # writes each public/app.json, then each app's dist/
bun run pack       # out/: bundles, listing archives and release.json
```

| Path | What it is |
| --- | --- |
| `apps/<app>/manifest.ts` | Its `app.json`, which `bun run manifests` writes |
| `apps/<app>/listing.ts` | Its catalog listing: the inputs an installer gives and what each access entry reads |
| `release.json` | The release to publish: its ID, the release it upgrades from and the platform it needs |
| `scripts/` | Manifests, the deterministic tar, packing and pushing |

## Releasing

1. Raise `release.json`'s `id` (`YYYY.MM.N`) in a pull request to `main`.
2. Merge `main` into the protected `release` branch. The release workflow checks,
   builds and packs, pushes each listing archive to Atlas's catalog registry and
   publishes `out/release.json` to the delivery hub.
3. The hub proposes the new release to every fleet record that follows
   `partner-test-apps`.

The release workflow runs in the `release` environment, which only the `release` branch
may use. It reads the repository variables `CATALOG_REGISTRY`, `CATALOG_REGION`,
`CATALOG_ROLE`, `DELIVERY_HUB_URL` and `DELIVERY_HUB_AUDIENCE`, and the secret
`ATLAS_PACKAGES_TOKEN`. CI reads the same secret. The registry role and the hub accept
this repository's `release` environment and workflow only.
