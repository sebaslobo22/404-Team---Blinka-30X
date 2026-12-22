import { camposLeidos, dinero, motivo } from '../../app/ui/lenguaje';
import type { FilaDemo } from '../demo/estado';
import type { Decision, Razon, ResultadoDecision } from '../engine/types';
import { paisDeIdFiscal, rielSugerido } from '../demo/orden';
import type { ResumenFactura } from './almacen';
import { MAX_BYTES } from './archivo';
import { REGLA_EN_VIVO, TEXTO_EN_VIVO } from './techo';

/** Datos que vienen de una factura son texto ajeno: se acortan y se limpian (el envio es texto plano, sin formato). */
export function limpio(s: unknown, max = 80): string {
  // eslint-disable-next-line no-control-regex
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export const INTRO = [
  'Hola, soy Pulso. Leo tus facturas, decido con las reglas de tu empresa y te pido permiso cuando algo se sale de ellas. Nunca muevo dinero.',
  '',
  'Ahora estás en la empresa de prueba, Aurora Cloud (ficticia). Para que tus facturas no se mezclen con las de nadie:',
  '- Crea tu empresa: /crear Nombre de tu empresa',
  '- O únete a la de tu equipo: /unirme PULSO-XXXXXX',
  '- ¿Dónde estoy? /empresa · Todo lo que sé hacer: /ayuda',
  '',
  'Antes de enviarme algo:',
  '- Todos los datos son de prueba. No envíes facturas reales ni datos personales.',
  '- Para leer tu factura, el archivo va a dos modelos de IA (Gemini y Claude) a través de OpenRouter. No lo guardo.',
  '- Lo que llega por aquí nunca se paga solo: como máximo se lo pregunto al dueño de la empresa. Las órdenes son simuladas.',
  '',
  `Envíame una foto o un PDF de una factura (JPG, PNG o PDF, hasta ${MAX_BYTES / 1024 / 1024} MB).`,
].join('\n');

export const PIDE_START = 'Antes de enviarme facturas escribe /start: ahí te explico qué hago con tu archivo.';
/** Ayuda corta fija: sale cuando llega un texto suelto y la IA esta apagada, en un grupo, sin cupo o fallo. */
export const PIDE_ARCHIVO = [
  'Soy Pulso. Leo la foto o el PDF de una factura, la reviso con las reglas de tu empresa y te cuento qué decidí y por qué. Si algo se sale de las reglas, el dueño lo aprueba con un botón. Yo nunca muevo dinero.',
  '',
  'Envíame una factura para empezar. Comandos: /crear, /unirme, /demo, /empresa, /proveedor, /limite y /ayuda.',
].join('\n');
export const NO_DISPONIBLE = 'Pulso no está disponible ahora mismo. Intenta de nuevo en unos minutos.';
export const NO_PUDE_LEER = 'No pude leer esta factura con seguridad, así que no tomo ninguna decisión. Prueba con otra foto más clara o un PDF con texto.';

export function rechazoArchivo(m: 'GRANDE' | 'TIPO' | 'VACIO'): string {
  if (m === 'GRANDE') return `El archivo pesa más de ${MAX_BYTES / 1024 / 1024} MB. Envía uno más liviano.`;
  if (m === 'VACIO') return 'El archivo llegó vacío. Envíalo de nuevo.';
  return 'Solo acepto fotos JPG, PNG o PDF. Ese archivo no es de ninguno de esos tipos.';
}

export function rechazoCupo(c: 'chat' | 'dia', maxChat: number): string {
  return c === 'chat'
    ? `Llegaste al límite de ${maxChat} facturas por hora en este chat. Vuelve a intentar más tarde.`
    : 'Pulso llegó hoy a su tope de facturas de prueba. Vuelve a intentar mañana.';
}

const ETIQUETA: Record<Decision, string> = {
  PAGAR: 'PAGAR',
  FRENAR: 'FRENAR (frenada)',
  ESCALAR: 'ESCALAR (la revisa una persona)',
};

/** Una razon en una frase llana. Reutiliza `motivo()` de la interfaz para que el chat y la web hablen igual. */
export function fraseRazon(r: ResultadoDecision, razon: Razon): string {
  if (razon.regla === REGLA_EN_VIVO) return `${TEXTO_EN_VIVO}.`;
  const fila = { resultado: { ...r, decision: razon.efecto, razones: [razon] } } as unknown as FilaDemo;
  return motivo(fila);
}

/** Frase extra cuando los dos modelos no coincidieron, con el nombre llano de cada dato. */
function lineaDiferencias(alertas: string[]): string | null {
  const campos = alertas.filter((a) => a.startsWith('lecturas_difieren:')).map((a) => camposLeidos[a.split(':')[1] ?? ''] ?? '');
  const lista = [...new Set(campos.filter(Boolean))];
  return lista.length ? `Los dos modelos no coincidieron en: ${lista.join(', ')}.` : null;
}

export function resumenTexto(res: ResumenFactura, privadoDueno = false): string {
  return [
    `Proveedor: ${limpio(res.beneficiario) || 'sin leer'}`,
    `Factura: ${limpio(res.numero_factura, 40) || 'sin número'}`,
    `Monto: ${dinero(res.monto_centavos, res.moneda)}`,
    ...(privadoDueno && res.id_fiscal ? [`ID fiscal: ${limpio(res.id_fiscal, 40)}`] : []),
    ...(privadoDueno && res.cuenta_final ? [`Cuenta terminada en: ${limpio(res.cuenta_final, 4)}`] : []),
  ].join('\n');
}

/** Ultimos 4 caracteres de la cuenta, o null. */
export function finalDeCuenta(cuenta: unknown): string | null {
  if (typeof cuenta !== 'string') return null;
  const c = cuenta.replace(/[\u0000-\u001f\u007f\s]/g, '');
  return c.length > 4 ? c.slice(-4) : null;
}

/**
 * Lo que ve el dueno despues de aprobar: la orden preparada para Blinka y los pasos que siguen.
 * Pulso no ejecuta nada: el pago lo hace una persona en Blinka.
 */
export function textoOrdenPreparada(id: string, res: ResumenFactura, cuando: Date): string {
  const riel = rielSugerido(res.moneda, paisDeIdFiscal(res.id_fiscal));
  const hora = cuando.toISOString().slice(0, 16).replace('T', ' ');
  return [
    'Orden preparada para Blinka (simulada: Pulso no mueve dinero).',
    '',
    resumenTexto(res, true),
    `Riel sugerido: ${riel.nombre}. ${riel.motivo}`,
    `Referencia: PULSO-${id.slice(0, 8).toUpperCase()}`,
    '',
    'Control previo de Pulso (la aprobación no acredita los datos):',
    '- La lectura automática y las reglas se evaluaron; puede haber datos incompletos o discrepancias.',
    '- Las reglas de tu empresa: proveedor y cuenta en tu lista, límite por pago, órdenes escondidas y duplicados.',
    '- La decisión ESCALAR significa que una persona debe revisar la causa antes de confiar en los datos.',
    '',
    'Siguientes pasos:',
    '1. Revisa que el ID fiscal y el final de la cuenta coincidan con lo que conoces del proveedor.',
    '2. Esta es una simulación, no una orden ejecutable. No transfieras dinero usando este mensaje ni datos ficticios.',
    `3. Quedó registrado que aprobaste tú (${hora} UTC).`,
  ].join('\n');
}

export function textoDecision(r: ResultadoDecision, res: ResumenFactura, alertas: string[], urlPublica: string): string {
  const lineas = [`Decisión de Pulso: ${ETIQUETA[r.decision]}`, '', resumenTexto(res), '', 'Por qué:'];
  for (const razon of r.razones) lineas.push(`- ${fraseRazon(r, razon)}`);
  const dif = lineaDiferencias(alertas);
  if (dif) lineas.push(`- ${dif}`);
  if (r.razones.length === 0) lineas.push('- Cumple todas las reglas.');
  lineas.push('', `Cómo decide Pulso: ${urlPublica}`, 'Datos de prueba. Pulso nunca mueve dinero: la orden es simulada.');
  return lineas.join('\n');
}

export function textoParaDueno(id: string, res: ResumenFactura, razones: string[], empresa?: string): string {
  return [empresa ? `Hay una factura de «${limpio(empresa, 60)}» que necesita tu aprobación (simulada).` : `Hay una factura que necesita tu aprobación (simulada).`, '', resumenTexto(res, true), '', 'Por qué:', ...razones.map((x) => `- ${x}`), '', `Referencia: ${id.slice(0, 8)}`].join('\n');
}
