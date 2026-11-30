import * as stylex from '@stylexjs/stylex';
import { useApp, useAppStatus } from '@atlas/geo-os-sdk/react';
import { Map, MapProvider } from '@atlas/geo-os-sdk/react/map';
import { Button, Card, Header, LoadingState, Notice, Stack, Text } from '@atlas/geo-os-sdk/ui';
import { elevation, space } from '@atlas/geo-os-sdk/ui/tokens.stylex';

/** Oslo; change it to where the places are. */
const start = { center: [10.75, 59.91] as [number, number], zoom: 11 };

/** Shown when the page is not running on an app origin the platform serves. */
export function Unavailable() {
  return (
    <main {...stylex.props(styles.centered)}>
      <Notice tone="warning">This app is not available here.</Notice>
    </main>
  );
}

export function Places() {
  const app = useApp();
  const status = useAppStatus();
  switch (status.state) {
    case 'ready':
      return <PlacesMap />;
    case 'signInRequired':
      return (
        <main {...stylex.props(styles.centered)}>
          <Stack gap="sm" align="center">
            <Notice tone="info">Sign in to see the places.</Notice>
            <Button onClick={() => void app.signIn()}>Sign in</Button>
          </Stack>
        </main>
      );
    case 'failed':
      return (
        <main {...stylex.props(styles.centered)}>
          <Notice tone="warning">The app could not be opened.</Notice>
        </main>
      );
    default:
      return (
        <main {...stylex.props(styles.centered)}>
          <LoadingState label="Opening the app" variant="spinner" />
        </main>
      );
  }
}

/** The view the installer gave, on a basemap, with a panel naming the publisher. */
function PlacesMap() {
  return (
    <MapProvider>
      <div {...stylex.props(styles.page)}>
        <Map label="Map of places" layers={['places']} basemaps="basemaps" start={start} sx={styles.map} />
        <section aria-label="Places" {...stylex.props(styles.panel)}>
          <Card sx={styles.card}>
            <Stack gap="sm">
              <Header as="h1">Places</Header>
              <Text>Published by Partner Test from its own GitHub repository.</Text>
            </Stack>
          </Card>
        </section>
      </div>
    </MapProvider>
  );
}

const styles = stylex.create({
  page: { position: 'relative', height: '100%' },
  map: { position: 'absolute', inset: 0, borderRadius: 0 },
  panel: {
    position: 'absolute',
    top: space.sm,
    left: space.sm,
    width: '20rem',
    maxWidth: `calc(100% - 2 * ${space.sm})`,
  },
  card: { boxShadow: elevation.overlay },
  centered: {
    display: 'grid',
    placeItems: 'center',
    height: '100%',
    padding: space.md,
  },
});
