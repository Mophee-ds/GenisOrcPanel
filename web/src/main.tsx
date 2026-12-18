import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initPwa, registerServiceWorker } from './lib/pwa';
import './styles/base.css';
import './styles/desktop.css';
import './styles/window.css';
import './styles/overlay.css';
import './styles/webintosh.css';

initPwa();
registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
