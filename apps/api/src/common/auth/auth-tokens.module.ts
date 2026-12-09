import { Global, Module } from '@nestjs/common';
import { AccessTokenService } from './access-token.service';

/** Global so every guard (in any module) can verify tokens through the one service. */
@Global()
@Module({
  providers: [AccessTokenService],
  exports: [AccessTokenService],
})
export class AuthTokensModule {}
