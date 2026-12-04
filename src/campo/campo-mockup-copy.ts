/**
 * Texto de la pantalla del mockup de /campo/. Datos sintéticos: ningún estudio, persona ni cliente real.
 * Misma forma en es y en. En inglés el texto está traducido para esta página; la app hoy está en español
 * (el pie del mockup lo dice).
 */
export interface CampoMockupCopy {
  time: string;
  eyebrow: string;
  title: string;
  privacy: string;
  sample: string;
  saved: string;
  studies: readonly { name: string; meta: string; progress: number }[];
  create: string;
  tabs: readonly [string, string, string, string, string];
}

export const CAMPO_MOCKUP_COPY: { es: CampoMockupCopy; en: CampoMockupCopy } = {
  es: {
    time: "9:41",
    eyebrow: "CAMPO",
    title: "Mis estudios",
    privacy: "Tus datos quedan solo en este teléfono, protegidos con tu clave",
    sample: "Datos de ejemplo",
    saved: "Guardado 9:41",
    studies: [
      { name: "Estudio de ejemplo A", meta: "Guion listo · 3 de 8 entrevistas", progress: 38 },
      { name: "Estudio de ejemplo B", meta: "Guion en borrador · 0 de 6 entrevistas", progress: 0 },
      { name: "Estudio de ejemplo C", meta: "Completo · 6 de 6 entrevistas", progress: 100 },
    ],
    create: "Crear estudio",
    tabs: ["Estudios", "Campo", "Registro", "Evidencias", "Guía"],
  },
  en: {
    time: "9:41",
    eyebrow: "CAMPO",
    title: "My studies",
    privacy: "Your data stays only on this phone, protected with your key",
    sample: "Sample data",
    saved: "Saved 9:41",
    studies: [
      { name: "Sample study A", meta: "Script ready · 3 of 8 interviews", progress: 38 },
      { name: "Sample study B", meta: "Script in draft · 0 of 6 interviews", progress: 0 },
      { name: "Sample study C", meta: "Complete · 6 of 6 interviews", progress: 100 },
    ],
    create: "Create study",
    tabs: ["Studies", "Field", "Log", "Evidence", "Guide"],
  },
};
