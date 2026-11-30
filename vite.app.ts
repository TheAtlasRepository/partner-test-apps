import { defineConfig, type Plugin, type PluginOption, type UserConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';

/**
 * Every app's build: a static bundle for the platform's user-content server,
 * with relative URLs so each file is served from the app's own origin, and
 * content-hashed names under `assets/`, which the manifests mark immutable.
 * `public/` (app.json and the icon) lands at the root. An app whose own paths
 * load the same page sets `base: '/'`; `plugins` are its own, after React's.
 */
export function appConfig(
  appUrl: string,
  options: Readonly<{ base?: '/' | './'; plugins?: PluginOption[] }> = {},
): UserConfig {
  const served = servedFrom(process.env.GEO_OS_APP_DEV);
  return defineConfig({
    root: fileURLToPath(new URL('.', appUrl)),
    base: options.base ?? './',
    plugins: [
      stylex.vite({
        runtimeInjection: false,
        useCSSLayers: { before: ['reset'] },
        unstable_moduleResolution: {
          type: 'commonJS',
          rootDir: fileURLToPath(new URL('.', import.meta.url)),
        },
      }),
      react(),
      ...(options.plugins ?? []),
      ...(served ? [servedContext(served)] : []),
    ],
    preview: served
      ? { proxy: { '/v1': { target: served.api, changeOrigin: true, secure: true } } }
      : undefined,
    resolve: { dedupe: ['react', 'react-dom', '@stylexjs/stylex'] },
    build: { outDir: 'dist', emptyOutDir: true, assetsDir: 'assets' },
  });
}

type Served = Readonly<{ api: string; organizationId: string; environmentId: string; appId: string }>;

/**
 * `GEO_OS_APP_DEV=<api origin>,<organization>,<environment>,<public app>`
 * runs `vite preview` against an installation: the API is proxied under the
 * preview's own origin and the app reads a context naming that public app, so
 * it opens signed out as a visitor would. Pair it with `vite build --watch`.
 */
function servedFrom(value: string | undefined): Served | null {
  if (!value) return null;
  const [api, organizationId, environmentId, appId] = value.split(',');
  if (!api || !organizationId || !environmentId || !appId) {
    throw new Error('GEO_OS_APP_DEV is <api origin>,<organization>,<environment>,<app>');
  }
  return { api: new URL(api).origin, organizationId, environmentId, appId };
}

function servedContext(served: Served): Plugin {
  return {
    name: 'geo-os-served-context',
    configurePreviewServer(server) {
      server.middlewares.use('/__geospatial/context.json', (request, response) => {
        const origin = `http://${request.headers.host ?? 'localhost'}`;
        response.setHeader('content-type', 'application/json');
        response.setHeader('cache-control', 'no-store');
        response.end(
          JSON.stringify({
            version: 1,
            apiOrigin: origin,
            webOrigin: served.api,
            clientId: `app:${served.appId}`,
            organizationId: served.organizationId,
            environmentId: served.environmentId,
            appId: served.appId,
            branchId: null,
            revision: 1,
            public: true,
          }),
        );
      });
    },
  };
}
