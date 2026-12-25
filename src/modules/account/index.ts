import { ChildModule } from '~/common/core/decorator';
import { LearnModule } from '../learn';
import { MemoryModule } from '../memory';
import { AccountService } from './service';

@ChildModule({
  imports: [LearnModule, MemoryModule],
  providers: [AccountService],
  exports: [AccountService],
})
export class AccountModule {}
