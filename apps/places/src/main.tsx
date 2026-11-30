import { connect } from '@atlas/geo-os-sdk';
import { AppProvider } from '@atlas/geo-os-sdk/react';
import { applyDocumentStyles } from '@atlas/geo-os-sdk/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@atlas/geo-os-sdk/map.css';
import './base.css';
import { Places, Unavailable } from './app';

// Follows the system's light or dark preference.
applyDocumentStyles(document, null);

const element = document.getElementById('root');
if (!element) throw new Error('Missing application root element.');
const root = createRoot(element);

// On its app origin the SDK reads where it runs from the platform and signs
// the viewer in; anywhere else it refuses, and the page says so.
connect().then(
  (app) =>
    root.render(
      <StrictMode>
        <AppProvider app={app}>
          <Places />
        </AppProvider>
      </StrictMode>,
    ),
  () => root.render(<Unavailable />),
);
