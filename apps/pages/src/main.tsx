import {createRoot} from 'react-dom/client';
import TripApp from './app';
import './base.css';
import './pages.css';

createRoot(document.getElementById('root')!).render(<TripApp/>);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {
      // The application still works online if offline caching is unavailable.
    });
  });
}
