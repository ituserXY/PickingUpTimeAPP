import { useEffect } from 'react';
import { useAppStore } from './store/useAppStore';
import { getDesktop, isNativeMobile } from './lib/storage';
import { nativeInit, nativeSetStatusBarStyle, syncScheduledReminders } from './lib/native';
import { todayStr } from './lib/date';
import { useReminders } from './hooks/useReminders';
import { useIsMobile } from './hooks/useIsMobile';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { MobileTabBar, MobileTopbar } from './components/MobileChrome';
import { QuickAddModal } from './components/QuickAddModal';
import { SearchPalette } from './components/SearchPalette';
import { TaskModal } from './components/TaskModal';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { EventModal } from './components/EventModal';
import { GoalModal } from './components/GoalModal';
import { GoalDetailDrawer } from './components/GoalDetailDrawer';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Toasts } from './components/Toasts';
import { AuthModal } from './components/AuthModal';
import { ConflictDialog, ImportDataDialog } from './components/SyncDialogs';
import { UpdateBanner } from './components/UpdateBanner';
import { APP_VERSION } from './lib/appVersion';
import { initPwaUpdates } from './lib/pwaUpdate';
import { TodayPage } from './pages/TodayPage';
import { TasksPage } from './pages/TasksPage';
import { CalendarPage } from './pages/CalendarPage';
import { GoalsPage } from './pages/GoalsPage';
import { FocusPage } from './pages/FocusPage';
import { StatsPage } from './pages/StatsPage';
import { SettingsPage } from './pages/SettingsPage';

function SplashScreen() {
  return (
    <div className="splash">
      <div className="splash-inner">
        <img src="./logo.png" alt="拾光" className="splash-logo" />
        <div className="splash-name serif">拾光</div>
        <div className="splash-sub">SHIGUANG</div>
        <div className="splash-bar">
          <i />
        </div>
        <div className="splash-text">正在整理今天的时光…</div>
      </div>
    </div>
  );
}

function PageSwitch() {
  const activeView = useAppStore((s) => s.activeView);
  switch (activeView) {
    case 'today':
      return <TodayPage />;
    case 'tasks':
      return <TasksPage />;
    case 'calendar':
      return <CalendarPage />;
    case 'goals':
      return <GoalsPage />;
    case 'focus':
      return <FocusPage />;
    case 'stats':
      return <StatsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <TodayPage />;
  }
}

export default function App() {
  const hydrated = useAppStore((s) => s.hydrated);
  const activeView = useAppStore((s) => s.activeView);
  const data = useAppStore((s) => s.data);
  const isMobile = useIsMobile();

  useReminders(hydrated);

  // Initial hydrate（支持 PWA 快捷方式 ?view=calendar、官网/分享链接 ?auth=login 直接进入对应状态）
  useEffect(() => {
    void useAppStore
      .getState()
      .hydrate()
      .then(() => {
        const params = new URLSearchParams(window.location.search);
        const view = params.get('view');
        if (view && ['today', 'tasks', 'calendar', 'goals', 'focus', 'stats', 'settings'].includes(view)) {
          useAppStore.getState().setActiveView(view as typeof activeView);
        }
        const auth = params.get('auth');
        if (auth === 'login' || auth === 'register') {
          useAppStore.getState().openAuth(auth);
        }
        if (params.has('view') || params.has('auth')) {
          params.delete('view');
          params.delete('auth');
          const qs = params.toString();
          try {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`,
            );
          } catch {
            /* 某些 WebView 不允许 replaceState，忽略即可 */
          }
        }
      });
  }, []);

  // Theme & accent
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const s = useAppStore.getState().data.settings;
      const resolved = s.theme === 'system' ? (mq.matches ? 'dark' : 'light') : s.theme;
      document.documentElement.setAttribute('data-theme', resolved);
      document.documentElement.setAttribute('data-accent', s.accent);
      if (isNativeMobile()) void nativeSetStatusBarStyle(resolved);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [data.settings.theme, data.settings.accent]);

  // Android 原生端初始化（状态栏、启动屏）
  useEffect(() => {
    if (!isNativeMobile()) return;
    const s = useAppStore.getState().data.settings;
    const resolved =
      s.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : s.theme === 'dark' ? 'dark' : 'light';
    void nativeInit(resolved);
  }, []);

  // Android 原生端：把待办 / 日程提醒预调度为系统本地通知
  useEffect(() => {
    if (!hydrated || !isNativeMobile()) return;
    const timer = window.setTimeout(() => {
      void syncScheduledReminders(useAppStore.getState().data);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [data, hydrated]);

  // Persist (debounced) + flush on hide/unload（按当前账号 / 游客命名空间分别落盘）
  // 等待确认「是否导入本机数据」期间，界面仍显示游客数据，因此继续写入游客空间，避免污染账号缓存
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      const st = useAppStore.getState();
      void getDesktop().saveData(st.data, st.pendingImport ? null : (st.user?.id ?? null));
    }, 280);
    return () => window.clearTimeout(timer);
  }, [data, hydrated]);

  useEffect(() => {
    const flush = () => {
      const state = useAppStore.getState();
      if (state.hydrated) void getDesktop().saveData(state.data, state.pendingImport ? null : (state.user?.id ?? null));
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // 云端同步：回到前台 / 网络恢复 / 每 60 秒检查一次云端是否有其他设备的新改动
  useEffect(() => {
    if (!hydrated) return;
    const maybePull = () => {
      const st = useAppStore.getState();
      if (!st.token || !st.user || st.conflict || st.pendingImport) return;
      if (document.visibilityState === 'hidden') return;
      void st.pullSync();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') maybePull();
    };
    const onOnline = () => maybePull();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', maybePull);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') maybePull();
    }, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', maybePull);
      window.clearInterval(timer);
    };
  }, [hydrated]);

  // Sync close-to-tray preference
  useEffect(() => {
    if (!hydrated) return;
    getDesktop().setCloseToTray(data.settings.minimizeToTray);
  }, [data.settings.minimizeToTray, hydrated]);

  // Focus timer ticker
  useEffect(() => {
    const tick = () => useAppStore.getState().tickFocus();
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target?.isContentEditable;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && !e.shiftKey && !e.altKey && key === 'k') {
        e.preventDefault();
        useAppStore.getState().setSearchOpen(true);
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === 'n') {
        e.preventDefault();
        const st = useAppStore.getState();
        if (st.searchOpen || st.quickAddOpen || st.taskModal.open) return;
        st.openTaskModal(null, { dueDate: st.activeView === 'today' || st.activeView === 'calendar' ? (st.activeView === 'calendar' ? st.calendarDate : todayStr()) : undefined });
        return;
      }
      if (mod && e.shiftKey && !e.altKey && key === 'a') {
        e.preventDefault();
        useAppStore.getState().setQuickAddOpen(true);
        return;
      }
      if (e.code === 'Space' && !editable && !mod && !e.altKey) {
        if (tag === 'BUTTON' || tag === 'A' || target?.getAttribute('role') === 'button') return;
        const st = useAppStore.getState();
        const overlayOpen =
          st.searchOpen ||
          st.quickAddOpen ||
          st.taskModal.open ||
          st.eventModal.open ||
          st.goalModal.open ||
          !!st.taskDetailId ||
          !!st.goalDetailId ||
          st.confirm.open ||
          st.authOpen ||
          !!st.conflict ||
          st.pendingImport;
        if (st.activeView === 'focus' && !overlayOpen) {
          e.preventDefault();
          if (st.focus.running) st.pauseFocus();
          else st.startFocus();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Desktop integration listeners
  useEffect(() => {
    const desktop = getDesktop();
    if (!desktop.isDesktop) return;
    const offQuickAdd = desktop.onQuickAdd(() => useAppStore.getState().setQuickAddOpen(true));
    const offNotify = desktop.onNotificationClick((id) => {
      const st = useAppStore.getState();
      if (!id) return;
      if (id === 'focus') {
        st.setActiveView('focus');
      } else if (st.data.tasks.some((t) => t.id === id)) {
        st.openTaskDetail(id);
      } else if (st.data.events.some((e) => e.id === id)) {
        st.openEventModal(id);
      }
    });
    return () => {
      offQuickAdd();
      offNotify();
    };
  }, []);

  // 应用内更新：桌面端订阅主进程状态；安卓端启动后静默检查；网页版监听新的 Service Worker
  useEffect(() => {
    const desktop = getDesktop();
    if (desktop.isDesktop) {
      const off = desktop.onUpdateState?.((st) => {
        const prev = useAppStore.getState().update;
        useAppStore.getState().setUpdateState(st);
        if (st.phase === 'downloaded' && prev.phase !== 'downloaded') {
          useAppStore.getState().addToast({
            type: 'info',
            title: `新版本${st.latestVersion ? ` v${st.latestVersion}` : ''} 已下载完成`,
            message: '重启拾光即可完成更新，数据与登录状态都会保留。',
            actionLabel: '重启并更新',
            action: () => void useAppStore.getState().installUpdate(),
          });
        }
      });
      void desktop
        .getUpdateState?.()
        .then((st) => useAppStore.getState().setUpdateState(st))
        .catch(() => undefined);
      return () => off?.();
    }
    if (isNativeMobile()) {
      const timer = window.setTimeout(() => {
        void useAppStore.getState().checkUpdate();
      }, 4000);
      return () => window.clearTimeout(timer);
    }
    void initPwaUpdates(() => {
      useAppStore.getState().setUpdateState({
        platform: 'web',
        phase: 'web-ready',
        supported: true,
        currentVersion: APP_VERSION,
        latestVersion: null,
        notes: null,
        error: null,
        checkedAt: new Date().toISOString(),
      });
    });
    return undefined;
  }, []);

  // Android 返回键：依次关闭浮层 → 回到今日 → 最小化
  useEffect(() => {
    const desktop = getDesktop();
    if (!desktop.onBackButton) return;
    return desktop.onBackButton(() => {
      const st = useAppStore.getState();
      if (st.confirm.open) return st.closeConfirm();
      if (st.searchOpen) return st.setSearchOpen(false);
      if (st.quickAddOpen) return st.setQuickAddOpen(false);
      if (st.taskModal.open) return st.closeTaskModal();
      if (st.eventModal.open) return st.closeEventModal();
      if (st.goalModal.open) return st.closeGoalModal();
      if (st.taskDetailId) return st.openTaskDetail(null);
      if (st.goalDetailId) return st.openGoalDetail(null);
      if (st.authOpen) return st.closeAuth();
      if (st.activeView !== 'today') return st.setActiveView('today');
      void desktop.minimize();
    });
  }, []);

  if (!hydrated) return <SplashScreen />;

  return (
    <div className={`app-root ${isMobile ? 'is-mobile' : ''}`}>
      {!isMobile && <Sidebar />}
      <div className="main-shell">
        {isMobile ? <MobileTopbar /> : <Topbar />}
        <main className="page-scroll" key={activeView}>
          <PageSwitch />
        </main>
        {isMobile && <MobileTabBar />}
      </div>

      <TaskDetailDrawer />
      <GoalDetailDrawer />
      <TaskModal />
      <EventModal />
      <GoalModal />
      <QuickAddModal />
      <SearchPalette />
      <ConflictDialog />
      <ImportDataDialog />
      <AuthModal />
      <UpdateBanner />
      <ConfirmDialog />
      <Toasts />
    </div>
  );
}
