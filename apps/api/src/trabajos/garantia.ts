import { garantiaDe, type GarantiaTrabajo } from '@grupoes/shared';
import type { Prisma } from '../generated/prisma/client.js';

/** Lo que hace falta de un trabajo para saber hasta cuándo corre su garantía. */
export const SELECCION_GARANTIA = {
  contrato: { select: { diasGarantia: true } },
  entregables: { where: { esFinal: true }, select: { entregas: { orderBy: { fecha: 'asc' }, take: 1, select: { fecha: true } } } },
} as const satisfies Prisma.TrabajoSelect;

type ConGarantia = { contrato: { diasGarantia: number } | null; entregables: { entregas: { fecha: Date }[] }[] };

export const garantiaDeTrabajo = (t: ConGarantia): GarantiaTrabajo | null =>
  t.contrato ? garantiaDe(t.contrato.diasGarantia, t.entregables.map((e) => e.entregas[0]?.fecha ?? null)) : null;
