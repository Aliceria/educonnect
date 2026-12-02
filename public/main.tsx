import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { aplicarPreferencias, lerPreferencias } from './acessibilidade/preferencias';

// Aplica contraste e tamanho do texto antes da primeira pintura, sem piscar a tela.
aplicarPreferencias(lerPreferencias());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
