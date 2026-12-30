import { formatearContacto, NOMBRE_TIPO_DOCUMENTO, type MedioContacto, type TipoDocumento } from '@grupoes/shared';

/** Nombre completo; si aún no se registró, el celular o el usuario de WhatsApp. */
export const nombrePersona = (p: { nombres: string | null; apellidos: string | null } & MedioContacto) =>
  [p.nombres, p.apellidos].filter(Boolean).join(' ') || formatearContacto(p);

/** "DNI 45678912" o null si no tiene documento. */
export const documentoPersona = (p: { tipoDocumento: TipoDocumento | null; numeroDocumento: string | null }) =>
  p.tipoDocumento && p.numeroDocumento ? `${NOMBRE_TIPO_DOCUMENTO[p.tipoDocumento]} ${p.numeroDocumento}` : null;
