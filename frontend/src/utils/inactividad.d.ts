export interface OpcionesInactividad {
  app: string;
  claves?: string[];
  tambienBorrar?: string[];
  minutos?: number;
  minutosEnApp?: number;
  haySesion?: () => boolean | null;
  alCerrar?: () => void | Promise<unknown>;
  idioma?: () => string;
  dominioActividad?: string;
}

export function cierrePorInactividad(opciones: OpcionesInactividad): () => void;
