import { useState, useEffect, useCallback, useRef } from 'react';
import apiClient from '../lib/api';
import { useSocket } from '../contexts/SocketContext';
import { useAuth } from '../contexts/AuthContext';
import type { DashboardStats, ChartData, CompletedSummary, PremiumStats, DashboardTaskError } from '../types/dashboard';
import type { UserMedal } from '../types/medals';

/** Socket hodisalari ketma-ket kelganda (bitta amal bir nechta event chiqaradi) bitta yangilash */
const SOCKET_REFRESH_DEBOUNCE_MS = 1500;

const isAbort = (error: unknown) => {
  const name = (error as { name?: string } | null)?.name;
  return name === 'CanceledError' || name === 'AbortError';
};

export const useDashboardStats = (period: 'weekly' | 'monthly' | 'yearly') => {
  const { user } = useAuth();
  const socket = useSocket();
  const isAdmin = user?.role === 'ADMIN';

  const [stats, setStats] = useState<DashboardStats | null>(null);
  // Xato belgisi faqat ko'rsatadigan ma'lumot yo'q bo'lsa qo'yiladi: fondagi yangilash o'tmasa,
  // ekranda oldingi raqamlar qoladi
  const [statsError, setStatsError] = useState(false);
  const [chartData, setChartData] = useState<ChartData | null>(null);
  const [chartError, setChartError] = useState(false);

  const [premiumStats, setPremiumStats] = useState<PremiumStats | null>(null);
  const [premiumError, setPremiumError] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<CompletedSummary | null>(null);
  const [summaryError, setSummaryError] = useState(false);

  const [allMedals, setAllMedals] = useState<UserMedal[]>([]);
  const [unratedErrors, setUnratedErrors] = useState<DashboardTaskError[]>([]);
  const [pendingDeleteErrors, setPendingDeleteErrors] = useState<DashboardTaskError[]>([]);

  // Socket orqali yangilanadigan davr — effekt qayta obuna bo'lmasligi uchun ref
  const periodRef = useRef(period);
  useEffect(() => {
    periodRef.current = period;
  }, [period]);

  const loadUnratedErrors = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const response = await apiClient.get('/tasks/errors/unrated');
      setUnratedErrors(response.data);
    } catch (error) {
      console.error('Error loading unrated errors:', error);
    }
  }, [isAdmin]);

  const loadPendingDeleteErrors = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const response = await apiClient.get('/tasks/errors/pending-delete');
      setPendingDeleteErrors(response.data);
    } catch (error) {
      console.error('Error loading pending delete errors:', error);
    }
  }, [isAdmin]);

  const loadMedals = useCallback(async () => {
    try {
      const response = await apiClient.get('/medals/all');
      setAllMedals(response.data);
    } catch (error) {
      console.error('Error loading medals:', error);
    }
  }, []);

  /** silent=true — fondagi yangilash: o'tmasa, ekrandagi ma'lumot turaveradi */
  const loadCompletedSummary = useCallback(async (silent = false) => {
    if (!silent) setSummaryError(false);
    try {
      const response = await apiClient.get('/dashboard/completed-summary');
      setCompletedSummary(response.data);
      setSummaryError(false);
    } catch (error) {
      console.error('Error loading completed summary:', error);
      if (!silent) setSummaryError(true);
    }
  }, []);

  const loadStats = useCallback(async (silent = false, signal?: AbortSignal) => {
    if (!silent) setStatsError(false);
    try {
      const response = await apiClient.get('/dashboard/stats', { signal });
      setStats({
        ...response.data,
        tasksByBranch: Array.isArray(response.data?.tasksByBranch) ? response.data.tasksByBranch : [],
      });
      setStatsError(false);
    } catch (error: unknown) {
      if (isAbort(error)) return;
      console.error('Error loading stats:', error);
      if (!silent) setStatsError(true);
    }
  }, []);

  const loadPremiumStats = useCallback(async (silent = false, signal?: AbortSignal) => {
    if (!silent) setPremiumError(false);
    try {
      const response = await apiClient.get('/dashboard/premium-stats', { signal });
      setPremiumStats(response.data);
      setPremiumError(false);
    } catch (error: unknown) {
      if (isAbort(error)) return;
      console.error('Error loading premium stats:', error);
      if (!silent) setPremiumError(true);
    }
  }, []);

  const loadChartData = useCallback(async (chartPeriod: typeof period, silent = false, signal?: AbortSignal) => {
    if (!silent) setChartError(false);
    try {
      const response = await apiClient.get('/dashboard/charts', { params: { period: chartPeriod }, signal });
      // Fondagi yangilash davr almashgandan keyin javob bersa, yangi davr raqamlarini bosib ketmasin
      if (chartPeriod !== periodRef.current) return;
      setChartData(response.data);
      setChartError(false);
    } catch (error: unknown) {
      if (isAbort(error)) return;
      console.error('Error loading chart data:', error);
      if (!silent) setChartError(true);
    }
  }, []);

  // Davrga bog'liq bo'lmagan ma'lumotlar — bir marta
  useEffect(() => {
    const controller = new AbortController();
    loadStats(false, controller.signal);
    loadPremiumStats(false, controller.signal);
    loadCompletedSummary();
    loadMedals();
    return () => controller.abort();
  }, [loadStats, loadPremiumStats, loadCompletedSummary, loadMedals]);

  // Grafik — davr o'zgarganda faqat u qayta yuklanadi
  useEffect(() => {
    const controller = new AbortController();
    loadChartData(period, false, controller.signal);
    return () => controller.abort();
  }, [period, loadChartData]);

  useEffect(() => {
    loadUnratedErrors();
    loadPendingDeleteErrors();
  }, [loadUnratedErrors, loadPendingDeleteErrors]);

  useEffect(() => {
    if (!socket) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const triggerUpdate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        loadStats(true);
        loadPremiumStats(true);
        loadChartData(periodRef.current, true);
        loadCompletedSummary(true);
      }, SOCKET_REFRESH_DEBOUNCE_MS);
    };

    const events = ['task:created', 'task:updated', 'task:deleted', 'task:stageUpdated', 'invoice:saved', 'invoice:deleted'];
    events.forEach((event) => socket.on(event, triggerUpdate));

    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((event) => socket.off(event, triggerUpdate));
    };
  }, [socket, loadStats, loadPremiumStats, loadChartData, loadCompletedSummary]);

  useEffect(() => {
    if (!socket || !isAdmin) return;

    socket.on('user:bounty_awarded', loadUnratedErrors);
    socket.on('admin_new_error_report', loadUnratedErrors);

    return () => {
      socket.off('user:bounty_awarded', loadUnratedErrors);
      socket.off('admin_new_error_report', loadUnratedErrors);
    };
  }, [socket, isAdmin, loadUnratedErrors]);

  return {
    stats,
    statsError,
    reloadStats: () => { void loadStats(); },
    // Davr almashganda eski davr raqamlari yangi davr nomi bilan chizilmasin
    chartData: chartData?.period === period ? chartData : null,
    chartError,
    reloadChart: () => { void loadChartData(period); },
    premiumStats,
    premiumError,
    reloadPremium: () => { void loadPremiumStats(); },
    completedSummary,
    summaryError,
    reloadSummary: () => { void loadCompletedSummary(); },
    allMedals,
    unratedErrors,
    loadUnratedErrors,
    pendingDeleteErrors,
    loadPendingDeleteErrors,
  };
};
