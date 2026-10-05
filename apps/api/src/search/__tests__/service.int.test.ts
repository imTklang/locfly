import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import 'dotenv/config';
import { prisma } from '../../db';
import { cleanupOldSearches, requestSearch } from '../service';
import { todayInSaoPaulo } from '../schemas';

const day = (offset: number) => new Date(Date.parse(`${todayInSaoPaulo()}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
const LOC = `Cidade Teste ${Date.now()}`;

beforeAll(async () => { await prisma.search.deleteMany({ where: { location: { startsWith: 'Cidade Teste' } } }); });
afterAll(async () => { await prisma.search.deleteMany({ where: { location: { startsWith: 'Cidade Teste' } } }); await prisma.$disconnect(); });

describe('requestSearch (Postgres real)', () => {
  it('single-flight: 15 pedidos simultâneos da mesma busca criam UMA só', async () => {
    const params = { location: LOC, startDate: day(20), endDate: day(25) };
    const results = await Promise.all(Array.from({ length: 15 }, () => requestSearch(params)));
    expect(new Set(results.map(r => r.search.id)).size).toBe(1);
    expect(results.filter(r => !r.reused)).toHaveLength(1);
    expect(await prisma.search.count({ where: { location: LOC } })).toBe(1);
  });

  it('reaproveita busca concluída com cotação real, mas não a que terminou sem nenhuma', async () => {
    const live = { location: `${LOC} live`, startDate: day(21), endDate: day(26) };
    const { search: s1 } = await requestSearch(live);
    await prisma.search.update({ where: { id: s1.id }, data: { status: 'DONE', hasLiveOffers: true, completedAt: new Date() } });
    const again = await requestSearch(live);
    expect(again.reused).toBe(true);
    expect(again.search.id).toBe(s1.id);

    const dead = { location: `${LOC} dead`, startDate: day(21), endDate: day(26) };
    const { search: s2 } = await requestSearch(dead);
    await prisma.search.update({ where: { id: s2.id }, data: { status: 'DONE', hasLiveOffers: false, completedAt: new Date() } });
    const retry = await requestSearch(dead);
    expect(retry.reused).toBe(false); // falha/estimativa não "gruda" no cache
    expect(retry.search.id).not.toBe(s2.id);
  });

  it('busca em andamento mas antiga demais (worker caiu) não é reaproveitada', async () => {
    const params = { location: `${LOC} stale`, startDate: day(22), endDate: day(27) };
    const { search } = await requestSearch(params);
    await prisma.search.update({ where: { id: search.id }, data: { status: 'RUNNING', createdAt: new Date(Date.now() - 10 * 60_000) } });
    expect((await requestSearch(params)).reused).toBe(false);
  });

  it('limpeza remove buscas antigas, preservando as com ofertas favoritadas', async () => {
    const old = new Date(Date.now() - 90 * 86_400_000);
    const mk = (loc: string) => prisma.search.create({ data: { key: `${loc}|x`, location: loc, locationKey: loc.toLowerCase(), startDate: new Date(), endDate: new Date(), status: 'DONE', createdAt: old } });
    const plain = await mk('Cidade Teste antiga');
    const kept = await mk('Cidade Teste favoritada');
    const snap = await prisma.offerSnapshot.create({ data: { searchId: kept.id, provider: 'FOCO', offerKey: 'FOCO:x', locationKey: 'x', model: 'm', category: 'ECONOMICO', price: 10, deepLink: 'x', source: 'LIVE' } });
    const user = await prisma.user.create({ data: { email: `t${Date.now()}@teste.local`, passwordHash: 'x' } });
    await prisma.bookmark.create({ data: { userId: user.id, offerSnapshotId: snap.id } });

    await cleanupOldSearches(60);
    expect(await prisma.search.findUnique({ where: { id: plain.id } })).toBeNull();
    expect(await prisma.search.findUnique({ where: { id: kept.id } })).not.toBeNull();

    await prisma.bookmark.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  });
});
