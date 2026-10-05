export { prisma } from '@locfly/database';
export type { Prisma, Provider, Category, Search, AuthTokenType } from '@locfly/database';

// Garante em tempo de compilação que todo provider/categoria compartilhado existe no enum do Prisma.
import type { Provider as SharedProvider, Category as SharedCategory } from '@locfly/shared';
import type { Provider as DbProvider, Category as DbCategory } from '@locfly/database';
type AssertSubset<T extends U, U> = T;
export type _ProviderInSync = AssertSubset<SharedProvider, DbProvider>;
export type _CategoryInSync = AssertSubset<SharedCategory, DbCategory>;
