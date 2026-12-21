import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useParams } from 'react-router-dom';
import App from './App';
import Panel from './admin/Panel';
import { useFormatoTextoGlobal } from './hooks/useFormatoTextoGlobal';
import Entrar from './publico/Entrar';
import Registro from './publico/Registro';
import { ubicacionDeTaller } from './taller/contexto';
import TallerApp from './taller/TallerApp';
import './index.css';
import { cierrePorInactividad } from './utils/inactividad';

/** Taller por ruta (/t/<taller>/...), usado por el sitio de pruebas. */
function TallerPorRuta() {
  const { slug } = useParams();
  return <TallerApp ubicacion={{ slug: slug ?? '', base: `/t/${slug ?? ''}` }} />;
}

// Si la dirección es <taller>.<dominio>, la raíz es la aplicación de ese taller.
const porDireccion = ubicacionDeTaller('/', window.location.hostname);

function Raiz() {
  useFormatoTextoGlobal(); // estándar §5: mayúsculas y sin tildes en todo texto libre
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/admin/*" element={<Panel />} />
        <Route path="/registro" element={<Registro />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/t/:slug/*" element={<TallerPorRuta />} />
        <Route path="*" element={porDireccion ? <TallerApp ubicacion={porDireccion} /> : <App />} />
      </Routes>
    </BrowserRouter>
  );
}

// Cierre de sesión tras 30 minutos sin uso (estándar GUATECH).
cierrePorInactividad({
  app: 'veritech',
  claves: ['vt_admin_token', 'vt_taller_token_*'],
  alCerrar: () =>
    Promise.allSettled(
      Object.keys(localStorage)
        .filter((k) => k.startsWith('vt_taller_token_'))
        .map((k) =>
          fetch('/api/taller/auth/cerrar', {
            method: 'POST',
            keepalive: true,
            headers: { 'X-Taller': k.slice('vt_taller_token_'.length), Authorization: `Bearer ${localStorage.getItem(k)}` },
          })
        )
    ),
});
// Portal del cliente del taller.
cierrePorInactividad({ app: 'veritech-portal', claves: ['vt-portal-*'] });

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('No se encontró el elemento raíz');
createRoot(raiz).render(
  <StrictMode>
    <Raiz />
  </StrictMode>
);
