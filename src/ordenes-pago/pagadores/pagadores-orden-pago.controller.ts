import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { RolUsuario } from '../../../generated/prisma/enums';
import { Roles } from '../../comun/decoradores/roles.decorador';
import { JwtGuardia } from '../../comun/guardias/jwt.guardia';
import { RolesGuardia } from '../../comun/guardias/roles.guardia';
import { UsuarioAutenticado } from '../../comun/interfaces/usuario-autenticado.interface';
import { RespuestaExitosa } from '../../comun/tipos/respuesta-api.tipo';
import { PagadoresOrdenPagoService } from './pagadores-orden-pago.service';

type SolicitudAutenticada = Request & { user: UsuarioAutenticado };

@Controller('pagadores')
@UseGuards(JwtGuardia, RolesGuardia)
export class PagadoresOrdenPagoController {
  constructor(
    private readonly pagadoresOrdenPagoService: PagadoresOrdenPagoService,
  ) {}

  @Get('mis-sectores')
  @Roles(RolUsuario.PAGOS)
  async listarMisSectores(
    @Req() solicitud: SolicitudAutenticada,
  ): Promise<RespuestaExitosa<string[]>> {
    const datos = await this.pagadoresOrdenPagoService.listarSectoresQuePaga(
      solicitud.user.id,
    );
    return { datos, mensaje: 'Sectores que paga obtenidos correctamente' };
  }
}
