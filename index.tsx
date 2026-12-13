
import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import App from './App';
import { ToastProvider } from './components/Toast';
import { SeasonProvider } from './components/season';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ToastProvider>
      <SeasonProvider>
        <App />
      </SeasonProvider>
    </ToastProvider>
  </React.StrictMode>
);
