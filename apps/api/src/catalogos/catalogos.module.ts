import { Module } from '@nestjs/common';
import { ActividadesService } from './actividades.service.js';
import { CatalogosController } from './catalogos.controller.js';
import { CatalogosService } from './catalogos.service.js';
import { TiposTrabajoService } from './tipos-trabajo.service.js';

@Module({
  controllers: [CatalogosController],
  providers: [CatalogosService, ActividadesService, TiposTrabajoService],
})
export class CatalogosModule {}
