import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { ImageFilePipe, imageMimeFilter, LOGO_FORMATS } from '../../../../common/uploads/image-file';
import { LOGO_MAX_SIZE, STORAGE_PORT } from '../../../../common/adapters/storage/storage.port';
import type { StoragePort } from '../../../../common/adapters/storage/storage.port';
import { CreateGymUseCase } from '../../application/use-cases/create-gym.use-case';
import { GetGymByCodeUseCase } from '../../application/use-cases/get-gym-by-code.use-case';
import { GetGymUseCase } from '../../application/use-cases/get-gym.use-case';
import { UpdateGymProfileUseCase } from '../../application/use-cases/update-gym-profile.use-case';
import { UpdateGymSchedulesUseCase } from '../../application/use-cases/update-gym-schedules.use-case';
import { CreateGymDto } from '../dto/create-gym.dto';
import { UpdateGymProfileDto } from '../dto/update-gym-profile.dto';
import { UpdateGymSchedulesDto } from '../dto/update-gym-schedules.dto';
import type { AuthenticatedUser, OrgAuthUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { singleFileLimits } from '../../../../common/uploads/upload-limits';
import { AuthThrottle } from '../../../identity/presentation/guards/auth-throttle.guard';

/** The login page looks the gym up on every visit, like POST /auth/resolve-code. */
const GYM_LOOKUP_LIMIT = 30;

@Controller('gyms')
export class GymController {
  constructor(
    private readonly createGymUseCase: CreateGymUseCase,
    private readonly getGymByCodeUseCase: GetGymByCodeUseCase,
    private readonly getGymUseCase: GetGymUseCase,
    private readonly updateGymProfileUseCase: UpdateGymProfileUseCase,
    private readonly updateGymSchedulesUseCase: UpdateGymSchedulesUseCase,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  /**
   * POST /gyms
   * Org-level only. Creates a gym under the caller's organization.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: CreateGymDto, @CurrentUser() user: AuthenticatedUser) {
    return this.createGymUseCase.execute(dto, user as OrgAuthUser);
  }

  /**
   * GET /gyms/:code
   * Public, throttled per IP. The gym's name and branding for the branded login page; nothing else.
   */
  @Get(':code')
  @AuthThrottle(GYM_LOOKUP_LIMIT)
  getByCode(@Param('code') code: string) {
    return this.getGymByCodeUseCase.execute(code);
  }

  /**
   * GET /gyms/:gymId/detail
   * Authenticated. Returns full gym details including profile and schedules.
   */
  @Get(':gymId/detail')
  @UseGuards(JwtAuthGuard)
  getDetail(@Param('gymId') gymId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.getGymUseCase.execute(gymId, user);
  }

  /**
   * PATCH /gyms/:gymId/profile
   * Requires JwtAuthGuard. Org-level or gym-level with gym.settings permission.
   */
  @Patch(':gymId/profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(
    @Param('gymId') gymId: string,
    @Body() dto: UpdateGymProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.updateGymProfileUseCase.execute(gymId, dto, user);
  }

  /**
   * POST /gyms/:gymId/profile/logo
   * Accepts a multipart/form-data file field named "file".
   * Uploads to cloud storage and returns { url }.
   */
  @Post(':gymId/profile/logo')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: singleFileLimits(5 * 1024 * 1024), fileFilter: imageMimeFilter(LOGO_FORMATS) }),
  )
  async uploadLogo(
    @Param('gymId') gymId: string,
    @UploadedFile(new ImageFilePipe(LOGO_FORMATS)) file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    assertGymAccess(user, gymId);
    assertPermission(user, Permission.GYM_SETTINGS);
    const result = await this.storage.uploadImage(file.buffer, {
      folder: 'gym-saas/logos',
      publicId: `gym-${gymId}-logo`,
      maxSize: LOGO_MAX_SIZE,
    });
    return { url: result.url };
  }

  /**
   * PATCH /gyms/:gymId/schedules
   * Requires JwtAuthGuard. Org-level or gym-level with gym.settings permission.
   */
  @Patch(':gymId/schedules')
  @UseGuards(JwtAuthGuard)
  updateSchedules(
    @Param('gymId') gymId: string,
    @Body() dto: UpdateGymSchedulesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.updateGymSchedulesUseCase.execute(gymId, dto.schedules, user);
  }
}
