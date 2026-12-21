// Cierre de sesión por inactividad (estándar GUATECH).
// Archivo IDÉNTICO en todos los productos; la fuente es C:\GUATECH\GUATECH\compartido\inactividad.js
//
// Si nadie usa el sistema durante `minutos` (30), la sesión se cierra sola, con aviso un minuto antes.
// - El plazo se cuenta con la hora de la última actividad guardada en el navegador, no con un
//   cronómetro: vale también si la computadora se durmió o si el navegador se cerró y se abrió después.
// - Con varias pestañas abiertas, usar una mantiene la sesión en todas.
// - Sin conexión no se cierra (no se podría volver a entrar); se cierra al volver la señal.
// - En la app instalada del teléfono (GuatechApp) el plazo es más largo: es un equipo personal.
// Cierra la sesión en ESTE navegador; no reemplaza el vencimiento de la sesión en el servidor.

const EVENTOS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart'];
const AVISO_MS = 60 * 1000;
const MARCA_AVISO = 'gt_cerrado_por_inactividad';

const TEXTOS = {
  es: {
    titulo: '¿Sigue ahí?',
    cuerpo: (s, m) => `Por seguridad, su sesión se cerrará en ${s} segundos porque no se ha usado el sistema en ${m}.`,
    seguir: 'Seguir trabajando',
    salir: 'Cerrar sesión',
    cerrada: (m) => `Por seguridad, cerramos su sesión porque no se usó el sistema en ${m}. Ingrese de nuevo.`,
    cerrar: 'Entendido',
    minutos: (n) => `${n} minutos`,
    horas: (n) => `${n} horas`,
  },
  en: {
    titulo: 'Are you still there?',
    cuerpo: (s, m) => `For your security, you will be signed out in ${s} seconds because the system has not been used for ${m}.`,
    seguir: 'Keep working',
    salir: 'Sign out',
    cerrada: (m) => `For your security, you were signed out because the system was not used for ${m}. Please sign in again.`,
    cerrar: 'OK',
    minutos: (n) => `${n} minutes`,
    horas: (n) => `${n} hours`,
  },
  zh: {
    titulo: '您还在吗？',
    cuerpo: (s, m) => `为了安全，由于系统已 ${m}无操作，您将在 ${s} 秒后退出登录。`,
    seguir: '继续操作',
    salir: '退出登录',
    cerrada: (m) => `为了安全，由于系统 ${m}无操作，您已退出登录。请重新登录。`,
    cerrar: '知道了',
    minutos: (n) => `${n} 分钟`,
    horas: (n) => `${n} 小时`,
  },
};

const intentar = (fn, porDefecto) => {
  try {
    return fn();
  } catch {
    return porDefecto;
  }
};

/**
 * @param {object} o
 * @param {string} o.app Nombre corto del sistema (separa la cuenta de tiempo entre sistemas).
 * @param {string[]} [o.claves] Claves del navegador que guardan la sesión ("prefijo*" vale para varias).
 * @param {string[]} [o.tambienBorrar] Datos que se borran junto con la sesión (p. ej. el perfil guardado).
 * @param {number} [o.minutos]
 * @param {number} [o.minutosEnApp]
 * @param {() => (boolean|null)} [o.haySesion] Para sesiones por cookie. null = todavía no se sabe.
 * @param {() => (void|Promise<unknown>)} [o.alCerrar] Avisa al servidor. Se llama antes de borrar las claves.
 * @param {() => string} [o.idioma] 'es' | 'en' | 'zh'
 * @param {string} [o.dominioActividad] Cuando varios subdominios comparten la misma sesión (p. ej. ".sinotruk.lat"):
 *   la última actividad se guarda en una cookie de ese dominio, para que trabajar en uno mantenga todos.
 * @returns {() => void} Detiene la vigilancia.
 */
export function cierrePorInactividad({
  app,
  claves = [],
  tambienBorrar = [],
  minutos = 30,
  minutosEnApp = 720,
  haySesion,
  alCerrar,
  idioma = () => 'es',
  dominioActividad,
}) {
  if (typeof window === 'undefined') return () => {};

  const enApp = /GuatechApp\//.test(window.navigator.userAgent || '');
  const limiteMin = enApp ? minutosEnApp : minutos;
  if (!(limiteMin > 0)) return () => {};
  const limiteMs = limiteMin * 60 * 1000;

  const CLAVE = `gt_ultima_actividad:${app}`;
  const CLAVE_CIERRE = `gt_cierre_inactividad:${app}`;

  let cerrando = false;
  let teniaSesion = false;
  let ultimoMarcado = 0;
  let aviso = null;
  let avisoTexto = null;

  const t = () => TEXTOS[intentar(idioma, 'es')] || TEXTOS.es;
  const plazo = (min) => (min >= 120 ? t().horas(Math.round(min / 60)) : t().minutos(min));

  const nombres = (almacen, patrones) =>
    intentar(() => {
      const hallados = [];
      for (const patron of patrones) {
        if (patron.endsWith('*')) {
          const prefijo = patron.slice(0, -1);
          for (let i = 0; i < almacen.length; i += 1) {
            const k = almacen.key(i);
            if (k && k.startsWith(prefijo)) hallados.push(k);
          }
        } else if (almacen.getItem(patron) !== null) hallados.push(patron);
      }
      return hallados;
    }, []);

  const almacenes = () => [intentar(() => window.localStorage, null), intentar(() => window.sessionStorage, null)].filter(Boolean);

  const estado = () => {
    if (haySesion) return intentar(haySesion, null);
    return almacenes().some((a) => nombres(a, claves).length > 0);
  };

  const COOKIE = `gt_actividad_${app}`;
  const galleta = (valor, segundos) => {
    document.cookie = `${COOKIE}=${valor}; Path=/; Domain=${dominioActividad}; Max-Age=${segundos}; SameSite=Lax; Secure`;
  };
  const leerUltima = () =>
    intentar(() => {
      if (!dominioActividad) return Number(window.localStorage.getItem(CLAVE)) || 0;
      const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=(\\d+)`));
      return m ? Number(m[1]) : 0;
    }, 0);
  const marcar = (ahora) =>
    intentar(() => (dominioActividad ? galleta(ahora, 7 * 24 * 3600) : window.localStorage.setItem(CLAVE, String(ahora))));
  const olvidar = () => intentar(() => (dominioActividad ? galleta('', 0) : window.localStorage.removeItem(CLAVE)));
  // Las páginas que abren sesión desde un enlace (acceso de soporte, panel central, pago confirmado)
  // empiezan a contar de cero: la hora de una sesión anterior no puede cerrar la nueva.
  const enIngreso = () => /\/(entrar|entrar-soporte|sso|payment\/success)\/?$/.test(window.location.pathname);

  function crear(etiqueta, estilos, texto) {
    const el = document.createElement(etiqueta);
    Object.assign(el.style, estilos);
    if (texto) el.textContent = texto;
    return el;
  }

  const boton = (texto, principal, alPulsar) => {
    const b = crear(
      'button',
      {
        font: 'inherit',
        fontSize: '14px',
        fontWeight: '600',
        padding: '10px 16px',
        borderRadius: '6px',
        cursor: 'pointer',
        border: principal ? '1px solid #0f172a' : '1px solid #cbd5e1',
        background: principal ? '#0f172a' : '#ffffff',
        color: principal ? '#ffffff' : '#334155',
      },
      texto
    );
    b.type = 'button';
    b.addEventListener('click', alPulsar);
    return b;
  };

  function ocultarAviso() {
    if (aviso) aviso.remove();
    aviso = null;
    avisoTexto = null;
  }

  function mostrarAviso(segundos) {
    if (!document.body) return;
    if (!aviso) {
      aviso = crear('div', {
        position: 'fixed',
        top: '0',
        right: '0',
        bottom: '0',
        left: '0',
        zIndex: '2147483647',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'rgba(15, 23, 42, 0.55)',
      });
      aviso.setAttribute('role', 'alertdialog');
      aviso.setAttribute('aria-modal', 'true');
      aviso.setAttribute('aria-label', t().titulo);
      const caja = crear('div', {
        background: '#ffffff',
        color: '#1e293b',
        borderRadius: '10px',
        padding: '20px',
        maxWidth: '380px',
        width: '100%',
        boxShadow: '0 20px 45px rgba(0,0,0,0.3)',
        textAlign: 'left',
      });
      const titulo = crear('p', { margin: '0 0 8px', fontSize: '17px', fontWeight: '700' }, t().titulo);
      avisoTexto = crear('p', { margin: '0 0 16px', fontSize: '14px', lineHeight: '1.5' });
      const pie = crear('div', { display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' });
      pie.append(
        boton(t().salir, false, () => cerrar()),
        boton(t().seguir, true, () => {
          marcar(Date.now());
          ocultarAviso();
        })
      );
      caja.append(titulo, avisoTexto, pie);
      aviso.append(caja);
      document.body.append(aviso);
    }
    avisoTexto.textContent = t().cuerpo(segundos, plazo(limiteMin));
  }

  function mostrarCerrada(min) {
    if (!document.body) return;
    const barra = crear('div', {
      position: 'fixed',
      top: '12px',
      left: '12px',
      right: '12px',
      margin: '0 auto',
      maxWidth: '520px',
      zIndex: '2147483646',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      padding: '12px 16px',
      borderRadius: '8px',
      background: '#fffbeb',
      border: '1px solid #f59e0b',
      color: '#78350f',
      fontSize: '14px',
      lineHeight: '1.45',
      boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
    });
    barra.setAttribute('role', 'status');
    barra.append(crear('span', { flex: '1' }, t().cerrada(plazo(min))), boton(t().cerrar, false, () => barra.remove()));
    document.body.append(barra);
    window.setTimeout(() => barra.remove(), 20000);
  }

  const recargarConAviso = () => {
    intentar(() => window.sessionStorage.setItem(MARCA_AVISO, String(limiteMin)));
    window.location.reload();
  };

  function cerrar() {
    if (cerrando) return;
    cerrando = true;
    ocultarAviso();
    const aviso_servidor = intentar(() => (alCerrar ? alCerrar() : null), null);
    for (const a of almacenes()) {
      for (const k of nombres(a, [...claves, ...tambienBorrar])) intentar(() => a.removeItem(k));
    }
    // Con sesión compartida entre subdominios la hora vieja se deja: así las pestañas de los otros también salen.
    if (!dominioActividad) olvidar();
    intentar(() => window.localStorage.setItem(CLAVE_CIERRE, String(Date.now())));
    if (!aviso_servidor) {
      recargarConAviso();
      return;
    }
    const tope = new Promise((listo) => window.setTimeout(listo, 3000));
    Promise.race([Promise.resolve(aviso_servidor), tope]).then(recargarConAviso, recargarConAviso);
  }

  function revisar() {
    if (cerrando) return;
    const sesion = estado();
    if (sesion === null) return;
    if (!sesion || enIngreso()) {
      teniaSesion = false;
      olvidar();
      ocultarAviso();
      return;
    }
    teniaSesion = true;
    const ahora = Date.now();
    const ultima = leerUltima();
    if (!ultima) {
      marcar(ahora);
      return;
    }
    const resta = ultima + limiteMs - ahora;
    if (resta <= 0) {
      if (window.navigator.onLine !== false) cerrar();
    } else if (resta <= AVISO_MS) mostrarAviso(Math.ceil(resta / 1000));
    else ocultarAviso();
  }

  function alUsar(e) {
    if (cerrando || estado() !== true) return;
    // Sobre el aviso solo cuentan sus botones.
    if (aviso && e && e.target instanceof Node && aviso.contains(e.target)) return;
    const ahora = Date.now();
    const ultima = leerUltima();
    // Volvió después del plazo (computadora dormida): el primer movimiento no renueva la sesión.
    if (ultima && ahora - ultima >= limiteMs) {
      revisar();
      return;
    }
    if (aviso || ahora - ultimoMarcado > 5000) {
      ultimoMarcado = ahora;
      marcar(ahora);
      ocultarAviso();
    }
  }

  // Otra pestaña cerró la sesión por inactividad: esta también sale de la pantalla.
  function alCambiarAlmacen(e) {
    if (e.key === CLAVE_CIERRE && e.newValue && teniaSesion && !cerrando) {
      cerrando = true;
      recargarConAviso();
    }
  }

  const cerradaAntes = intentar(() => window.sessionStorage.getItem(MARCA_AVISO), null);
  if (cerradaAntes) {
    intentar(() => window.sessionStorage.removeItem(MARCA_AVISO));
    mostrarCerrada(Number(cerradaAntes) || limiteMin);
  }

  revisar(); // antes de escuchar actividad: abrir la página no renueva una sesión vencida
  const opciones = { capture: true, passive: true };
  EVENTOS.forEach((e) => window.addEventListener(e, alUsar, opciones));
  document.addEventListener('visibilitychange', revisar);
  window.addEventListener('focus', revisar);
  window.addEventListener('storage', alCambiarAlmacen);
  const reloj = window.setInterval(revisar, 1000);

  return () => {
    window.clearInterval(reloj);
    EVENTOS.forEach((e) => window.removeEventListener(e, alUsar, opciones));
    document.removeEventListener('visibilitychange', revisar);
    window.removeEventListener('focus', revisar);
    window.removeEventListener('storage', alCambiarAlmacen);
    ocultarAviso();
  };
}
