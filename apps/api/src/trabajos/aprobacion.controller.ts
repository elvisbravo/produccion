import { Body, Controller, Delete, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { aprobacionSchema, type AprobacionDatos, type TrabajoDetalle } from '@grupoes/shared';
import type { SolicitudAutenticada } from '../auth/tipos.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RequierePermiso } from '../permisos/requiere-permiso.decorator.js';
import { AprobacionService } from './aprobacion.service.js';
import type { ActorTrabajo } from './trabajos.service.js';

const actor = (req: SolicitudAutenticada): ActorTrabajo => ({ usuarioId: req.usuario!.id, ip: req.ip ?? null });

/** Aprobación del trabajo por el jurado (la registra quien registra las entregas y respuestas del cliente). */
@Controller('trabajos/:id/aprobacion')
export class AprobacionController {
  constructor(private readonly aprobacion: AprobacionService) {}

  @RequierePermiso('entregables.registrar_entrega')
  @Post()
  @HttpCode(200)
  registrar(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(aprobacionSchema)) datos: AprobacionDatos, @Req() req: SolicitudAutenticada): Promise<TrabajoDetalle> {
    return this.aprobacion.registrar(id, datos, actor(req));
  }

  @RequierePermiso('entregables.registrar_entrega')
  @Delete()
  anular(@Param('id', ParseUUIDPipe) id: string, @Req() req: SolicitudAutenticada): Promise<TrabajoDetalle> {
    return this.aprobacion.anular(id, actor(req));
  }
}
