import { hideClientMoney } from '../utils/hidden-finance';
import { ClientRepository, ClientFilters } from '../repositories/client.repository';
import { comparableUzs, computeClientDebt, isOverCredit, loadUsdRateAt, UsdRateAt } from './client-debt';

/** Ro'yxatga ishlar va to'lovlarning o'zi kerak emas: faqat nechta ish borligi */
const slimRow = <T extends { tasks: unknown[]; transactions: unknown[] }>({ tasks, transactions: _transactions, ...client }: T) => ({ ...client, tasksCount: tasks.length });

export const CLIENT_SORT_FIELDS = ['createdAt', 'name', 'price', 'debt'] as const;
export interface ClientSort { field: (typeof CLIENT_SORT_FIELDS)[number]; order: 'asc' | 'desc' }
type ClientRow = Awaited<ReturnType<ClientRepository['findManyWithRelations']>>[number];

export class ClientService {
  constructor(private clientRepo: ClientRepository) {}

  async getClientsWithBalances(
    filters: ClientFilters,
    pagination: { skip: number; take: number },
    hasDebtFilter?: 'yes' | 'no',
    isAdmin = true,
    sort: ClientSort = { field: 'createdAt', order: 'desc' },
  ) {
    // Qarz va narx faqat ADMIN'ga: filtr ham, tartib ham kim qarzdorligini oshkor qiladi
    const byMoney = isAdmin && (sort.field === 'debt' || sort.field === 'price');
    const filterDebt = isAdmin && (hasDebtFilter === 'yes' || hasDebtFilter === 'no');
    const orderBy = sort.field === 'name' ? [{ name: sort.order }, { id: 'desc' as const }] : [{ createdAt: sort.field === 'createdAt' ? sort.order : 'desc' }, { id: 'desc' as const }];
    const { rateAt, latest } = await loadUsdRateAt();

    // Qarz bazada saqlanmaydi: u bo'yicha saralash uchun hammasi hisoblab chiqiladi
    if (byMoney || filterDebt) {
      let rows = (await this.clientRepo.findManyWithRelations(filters, undefined, undefined, orderBy)).map((client) => this.calculateClientBalance(client, rateAt, latest));
      if (filterDebt) rows = rows.filter((client) => (Number(client.balance.toFixed(2)) > 0) === (hasDebtFilter === 'yes'));
      if (byMoney) {
        const value = (client: (typeof rows)[number]) => comparableUzs(sort.field === 'debt' ? client.balance : Number(client.dealAmount ?? 0), client.balanceCurrency, latest);
        rows.sort((a, b) => (value(a) - value(b)) * (sort.order === 'asc' ? 1 : -1));
      }
      return { data: rows.slice(pagination.skip, pagination.skip + pagination.take).map(slimRow), total: rows.length };
    }

    const [clients, total] = await Promise.all([
      this.clientRepo.findManyWithRelations(filters, pagination.skip, pagination.take, orderBy),
      this.clientRepo.count(filters),
    ]);
    const rows = clients.map((client) => slimRow(this.calculateClientBalance(client, rateAt, latest)));
    return {
      data: isAdmin ? rows : rows.map((client) => ({ ...hideClientMoney(client), totalDealAmount: 0, totalIncome: 0, balance: 0, overCredit: false })),
      total,
    };
  }

  /** Mijozlar sahifasi yuqoridagi ko'rsatkichlar: barcha mijozlar bo'yicha, valyuta kesimida */
  async getSummary() {
    const clients = await this.clientRepo.findManyWithRelations({});
    const { rateAt, latest } = await loadUsdRateAt();
    const empty = () => ({ debt: 0, deal: 0 });
    const byCurrency: Record<'USD' | 'UZS', { debt: number; deal: number }> = { USD: empty(), UZS: empty() };
    let debtors = 0;

    for (const client of clients) {
      const c = this.calculateClientBalance(client, rateAt, latest);
      const currency: 'USD' | 'UZS' = c.balanceCurrency === 'UZS' ? 'UZS' : 'USD';
      byCurrency[currency].deal += Number(c.totalDealAmount || 0);
      if (Number(c.balance.toFixed(2)) > 0) {
        byCurrency[currency].debt += c.balance;
        debtors += 1;
      }
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      totalClients: clients.length,
      debtors,
      usd: { debt: round(byCurrency.USD.debt), deal: round(byCurrency.USD.deal) },
      uzs: { debt: round(byCurrency.UZS.debt), deal: round(byCurrency.UZS.deal) },
    };
  }

  /** Qarz — yagona qoida: services/client-debt.ts */
  private calculateClientBalance(client: ClientRow, rateAt: UsdRateAt, currentRate: number | null) {
    const debt = computeClientDebt(client, rateAt, currentRate);
    return {
      ...client,
      balance: debt.debt,
      totalDealAmount: debt.totalDeal,
      initialDebt: debt.initialDebt,
      totalIncome: debt.totalPaid,
      balanceCurrency: debt.currency,
      overCredit: isOverCredit(client, debt, currentRate),
    };
  }

  async getClientById(id: number, isAdmin: boolean) {
    const [client, { rateAt, latest }] = await Promise.all([
      this.clientRepo.findByIdWithRelations(id),
      loadUsdRateAt(),
    ]);
    if (!client) return null;

    const debt = computeClientDebt(client, rateAt, latest);
    const totalIncome = debt.totalPaid;
    const totalTasks = client.tasks.length;
    const dealAmount = Number(client.dealAmount || 0);
    const tasksWithPsr = client.tasks.filter((task) => task.hasPsr).length;
    const totalDealAmount = debt.totalDeal;
    const balance = debt.debt;

    const tasksByBranch: Record<string, number> = {};
    for (const task of client.tasks) {
      const branchName = task.branch?.name || 'Unknown';
      tasksByBranch[branchName] = (tasksByBranch[branchName] || 0) + 1;
    }

    // Kartochkaga faqat ko'rsatiladigan maydonlar — snapshot narxlar faqat qarz hisobi uchun kerak edi
    const { tasks, transactions, ...clientFields } = client;
    const slimTasks = tasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      hasPsr: t.hasPsr,
      branch: t.branch,
      createdAt: t.createdAt,
    }));

    return {
      ...(isAdmin ? clientFields : hideClientMoney(clientFields)),
      tasks: isAdmin ? slimTasks : slimTasks.map(({ title: _title, ...t }) => t),
      transactions: isAdmin
        ? transactions.map((t) => ({ id: t.id, amount: t.amount, currency: t.currency, date: t.date, comment: t.comment, paymentMethod: t.paymentMethod }))
        : [],
      balanceCurrency: debt.currency,
      stats: {
        currency: debt.currency,
        dealAmount: isAdmin ? dealAmount : 0,
        totalDealAmount: isAdmin ? totalDealAmount : 0,
        totalIncome: isAdmin ? totalIncome : 0,
        initialDebt: isAdmin ? debt.initialDebt : 0,
        balance: isAdmin ? balance : 0,
        overCredit: isAdmin && isOverCredit(client, debt, latest),
        tasksByBranch,
        totalTasks,
        tasksWithPsr,
      },
    };
  }
}
