import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, Req } from '@nestjs/common';
import {
  contactoPersonaSchema,
  normalizarCelular,
  normalizarUsuarioWhatsapp,
  type CoincidenciaPersona,
  type ContactoPersonaDatos,
  type PersonaResumen,
} from '@grupoes/shared';
import { z } from 'zod';
import type { SolicitudAutenticada } from '../auth/tipos.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RequierePermiso } from '../permisos/requiere-permiso.decorator.js';
import { PersonasService } from './personas.service.js';

const busquedaSchema = z.object({
  q: z.string().trim().min(2, 'Escribe al menos 2 caracteres').max(100),
  /** Solo quienes ya son clientes (tienen algún trabajo). */
  clientes: z.enum(['1']).optional(),
});

@Controller('personas')
export class PersonasController {
  constructor(private readonly personas: PersonasService) {}

  /** Coincidencia por celular (null si no existe). Se usa para avisar de duplicados. */
  @RequierePermiso('prospectos.ver')
  @Get('por-celular/:celular')
  async porCelular(@Param('celular') celular: string): Promise<{ coincidencia: CoincidenciaPersona | null }> {
    const normalizado = normalizarCelular(celular);
    if (!normalizado) throw new BadRequestException('Celular no válido');
    return { coincidencia: await this.personas.coincidencia({ celular: normalizado }) };
  }

  /** Igual que por celular, con el usuario de WhatsApp (con o sin @). */
  @RequierePermiso('prospectos.ver')
  @Get('por-usuario/:usuario')
  async porUsuario(@Param('usuario') usuario: string): Promise<{ coincidencia: CoincidenciaPersona | null }> {
    const normalizado = normalizarUsuarioWhatsapp(usuario);
    if (!normalizado) throw new BadRequestException('Usuario de WhatsApp no válido');
    return { coincidencia: await this.personas.coincidencia({ usuarioWhatsapp: normalizado }) };
  }

  @RequierePermiso('prospectos.ver')
  @Get()
  buscar(@Query(new ZodValidationPipe(busquedaSchema)) { q, clientes }: z.output<typeof busquedaSchema>): Promise<PersonaResumen[]> {
    return this.personas.buscar(q, 10, clientes === '1');
  }

  /** Ficha de un cliente (persona con trabajos). */
  @RequierePermiso('trabajos.ver')
  @Get(':id')
  obtener(@Param('id', ParseUUIDPipe) id: string): Promise<PersonaResumen> {
    return this.personas.obtener(id);
  }

  /** Agrega o corrige el celular y el usuario de WhatsApp (basta con `trabajos.editar` o `prospectos.editar`; lo valida el servicio). */
  @Put(':id/contacto')
  cambiarContacto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(contactoPersonaSchema)) datos: ContactoPersonaDatos,
    @Req() req: SolicitudAutenticada,
  ): Promise<PersonaResumen> {
    return this.personas.cambiarContacto(id, datos, { usuarioId: req.usuario!.id, ip: req.ip ?? null });
  }
}
