import { garantiaDe, type GarantiaTrabajo, type TerminosGarantia } from '@grupoes/shared';
import type { Prisma } from '../generated/prisma/client.js';

const TERMINOS = { garantia: true, diasGarantia: true, mesesSinRespuesta: true } as const;

/** Lo que hace falta de un trabajo para saber hasta cuándo corre su garantía. */
export const SELECCION_GARANTIA = {
  aprobadoEn: true,
  contrato: { select: TERMINOS },
  entregables: { select: { esFinal: true, entregas: { orderBy: { fecha: 'asc' }, select: { fecha: true, respuesta: true, respondidoEn: true } } } },
  observacionesCliente: { select: { creadaEn: true } },
} as const satisfies Prisma.TrabajoSelect;

export type ConGarantia = Pick<Prisma.TrabajoGetPayload<{ select: typeof SELECCION_GARANTIA }>, 'aprobadoEn' | 'entregables' | 'observacionesCliente'> & { contrato: TerminosGarantia | null };

export function garantiaDeTrabajo(t: ConGarantia): GarantiaTrabajo | null {
  if (!t.contrato) return null;
  const entregas = t.entregables.flatMap((e) => e.entregas);
  return garantiaDe(t.contrato, {
    primerasEntregasFinales: t.entregables.filter((e) => e.esFinal).map((e) => e.entregas[0]?.fecha ?? null),
    movimientos: [
      ...entregas.map(({ fecha }) => ({ fecha, leToca: 'cliente' as const })),
      ...entregas.flatMap((e) => (e.respuesta === 'conforme' && e.respondidoEn ? [{ fecha: e.respondidoEn, leToca: 'cliente' as const }] : [])),
      ...t.observacionesCliente.map(({ creadaEn }) => ({ fecha: creadaEn, leToca: 'empresa' as const })),
    ],
    aprobado: t.aprobadoEn?.toISOString().slice(0, 10) ?? null,
  });
}

/** Terminado para nosotros, pero el jurado aún no lo aprueba: la garantía sigue abierta. */
export const esperaAprobacion = (t: { estado: string; aprobadoEn: Date | null; contrato: { garantia: string } | null }) =>
  t.estado === 'finalizado' && !t.aprobadoEn && t.contrato?.garantia === 'hasta_aprobacion';

/** Los términos del tipo de trabajo que se copian al contrato. */
export const terminosDe = ({ garantia, diasGarantia, mesesSinRespuesta }: TerminosGarantia): TerminosGarantia => ({ garantia, diasGarantia, mesesSinRespuesta });
