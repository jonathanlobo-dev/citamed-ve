import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'react-hot-toast'
import './index.css'
import App from './App.jsx'
import { FEATURES, isProductionBuild } from './config/features'
import { isAppHost } from './config/appUrl'
import { installChunkRecovery } from './utils/chunkRecovery'

installChunkRecovery();

// App instalable (interruptor FEATURES.pwa): manifiesto y service worker solo en el sitio publicado.
// Con dominios separados solo se instala el sistema (app.), nunca la página de presentación.
const pwaHost = !import.meta.env.VITE_APP_URL || isAppHost()
if (FEATURES.pwa && pwaHost && 'serviceWorker' in navigator && import.meta.env.PROD) {
  const manifest = document.createElement('link');
  manifest.rel = 'manifest';
  // En Pruebas la app instalada se llama "CitaMed Pruebas" y su ícono lleva franja naranja (no se confunde con la real)
  manifest.href = isProductionBuild ? '/manifest.webmanifest' : '/manifest-dev.webmanifest';
  if (!isProductionBuild) {
    document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/dev-apple-touch-icon.png');
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'CitaMed Pruebas');
  }
  document.head.appendChild(manifest);
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('[CitaMed] No se pudo registrar el service worker:', err);
    });
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <Toaster
      position="top-right"
      // Por encima de los paneles laterales (z 9999), que si no tapan los avisos
      containerStyle={{ zIndex: 10050 }}
      toastOptions={{
        success: {
          duration: 4000,
          style: {
            background: '#10B981',
            color: '#fff',
          },
        },
        error: {
          duration: 5000,
          style: {
            background: '#EF4444',
            color: '#fff',
          },
        },
      }}
    />
  </StrictMode>,
)
