import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { IS_STATIC_SITE, ROUTER_BASENAME } from './site';
import { installMockApi } from './site/mockApi';
// Fonts are bundled locally (the app works offline); all four include Cyrillic for the Ukrainian lessons.
import '@fontsource-variable/manrope';
import '@fontsource-variable/lora';
import '@fontsource-variable/caveat';
import '@fontsource-variable/jetbrains-mono';
import './index.css';

/**
 * True when another site shows the app inside its own frame, to trick a learner into clicking through it (clickjacking).
 * GitHub Pages cannot send the frame-ancestors / X-Frame-Options headers, so the app checks itself. Its own pages may
 * frame it (the Bug Playground's help widget).
 */
function framedByAnotherSite(): boolean {
  if (window.top === window.self) return false;
  try {
    return window.top?.location.origin !== window.location.origin;
  } catch {
    // Reading the location of a parent from another origin throws.
    return true;
  }
}

// The website has no server: answer the Gadgetly API in the browser before any page asks it for data.
if (IS_STATIC_SITE) installMockApi();

// Framed by another site: show nothing that could be clicked.
if (!framedByAnotherSite()) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter basename={ROUTER_BASENAME || '/'}>
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
}
