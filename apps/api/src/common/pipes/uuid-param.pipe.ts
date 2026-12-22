import { BadRequestException, Injectable, ParseUUIDPipe } from '@nestjs/common';

/** Code for a path id that is not a UUID. */
export const INVALID_ID_CODE = 'INVALID_ID';

/**
 * `ParseUUIDPipe` with a machine-readable code on its 400: `@Param('id', UuidParamPipe)`. A path id that isn't a
 * UUID answers 400 INVALID_ID before it reaches the database (where Postgres would refuse it with a 500).
 */
@Injectable()
export class UuidParamPipe extends ParseUUIDPipe {
  constructor() {
    super({ exceptionFactory: () => new BadRequestException({ message: 'The id in the address is not valid', code: INVALID_ID_CODE }) });
  }
}
