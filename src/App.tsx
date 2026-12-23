import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import { useLiquidGlassInteractions } from './utils/liquidGlass';
import type {
  AcademicHierarchy,
  CatalogOverview,
  MePayload,
  QuestionPaper,
  TestSummary,
} from './types/api';
import { TopNavAndTabBar, type NavTab } from './components/TopNavAndTabBar';
import { HomeView } from './components/HomeView';
import { ExploreView } from './components/ExploreView';
import { PracticeView } from './components/PracticeView';
import { MockExamsView } from './components/MockExamsView';
import { ProgressView } from './components/ProgressView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { PaperModal } from './components/PaperModal';
import { AcademicProfileSheet } from './components/AcademicProfileSheet';
import { TestRunnerModal } from './components/TestRunnerModal';

export default function App() {
  useLiquidGlassInteractions();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [exploreSubTab, setExploreSubTab] = useState<'papers' | 'questions' | 'trends'>('papers');
  const [practiceSubTab, setPracticeSubTab] = useState<'new' | 'mistakes' | 'bookmarks' | 'history'>('new');

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('scholarly-theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [overview, setOverview] = useState<CatalogOverview | null>(null);
  const [hierarchy, setHierarchy] = useState<AcademicHierarchy | null>(null);
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [me, setMe] = useState<MePayload | null>(null);
  const [recentTests, setRecentTests] = useState<TestSummary[]>([]);

  const [selectedPaperId, setSelectedPaperId] = useState<number | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeTestId, setActiveTestId] = useState<number | null>(null);
  const [toast, setToast] = useState('');

  // Apply light/dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('scholarly-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3000);
  }, []);

  const refreshCatalog = useCallback(async () => {
    const [oRes, hRes, pRes] = await Promise.all([
      fetch('/api/catalog/overview'),
      fetch('/api/catalog/hierarchy'),
      fetch('/api/papers'),
    ]);
    if (oRes.ok) setOverview(await oRes.json());
    if (hRes.ok) setHierarchy(await hRes.json());
    if (pRes.ok) {
      const pd = await pRes.json();
      setPapers(pd.papers ?? []);
    }
  }, []);

  const refreshUserState = useCallback(async () => {
    if (!auth.currentUser) {
      setMe(null);
      setRecentTests([]);
      return;
    }
    try {
      const [meRes, tRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/tests'),
      ]);
      if (meRes.ok) setMe(await meRes.json());
      if (tRes.ok) {
        const td = await tRes.json();
        setRecentTests(td.tests ?? []);
      }
    } catch {
      // ignore transient auth sync errors
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) void refreshUserState();
      else {
        setMe(null);
        setRecentTests([]);
      }
    });
    return unsub;
  }, [refreshUserState]);

  const handleNavigate = (tab: NavTab, subTab?: string) => {
    setActiveTab(tab);
    if (tab === 'explore' && (subTab === 'papers' || subTab === 'questions' || subTab === 'trends')) {
      setExploreSubTab(subTab);
    }
    if (
      tab === 'practice' &&
      (subTab === 'new' || subTab === 'mistakes' || subTab === 'bookmarks' || subTab === 'history')
    ) {
      setPracticeSubTab(subTab);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartTest = async (config: Record<string, unknown>) => {
    if (!auth.currentUser) {
      setProfileOpen(true);
      return;
    }
    const res = await authFetch('/api/tests/start', {
      method: 'POST',
      body: JSON.stringify(config),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not start session.');
    setActiveTestId(data.testId);
    if (data.shortfalls && data.shortfalls.length > 0) {
      showToast('Started with all matching questions available in the selected pool.');
    }
  };

  const handleStartPaperSimulation = async (paperId: number, title: string) => {
    if (!auth.currentUser) {
      setProfileOpen(true);
      return;
    }
    try {
      await handleStartTest({
        title: `${title} Simulation`,
        testType: 'pyq_sim',
        questionPaperId: paperId,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start paper simulation.');
    }
  };

  const handleSaveProfile = async (payload: Record<string, unknown>) => {
    const res = await authFetch('/api/me/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Failed to save profile.');
    await refreshUserState();
  };

  return (
    <div className="relative min-h-screen flex flex-col text-[#1C1C1E] dark:text-[#F5F5F7]">
      {/* Multi-tone ambient mesh canvas behind every translucent Liquid Glass surface */}
      <div className="ambient-mesh-bg" aria-hidden="true" />

      <TopNavAndTabBar
        activeTab={activeTab}
        onSelectTab={(t) => handleNavigate(t)}
        me={me}
        onOpenProfile={() => setProfileOpen(true)}
      />

      <main className="glass-scroll-stage flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 md:pb-14">
        {activeTab === 'home' && (
          <HomeView
            overview={overview}
            me={me}
            recentPapers={papers}
            recentTests={recentTests}
            onNavigate={handleNavigate}
            onOpenPaper={(id) => setSelectedPaperId(id)}
            onOpenProfile={() => setProfileOpen(true)}
            onResumeTest={(id) => setActiveTestId(id)}
          />
        )}

        {activeTab === 'explore' && (
          <ExploreView
            hierarchy={hierarchy}
            initialSubTab={exploreSubTab}
            isSignedIn={Boolean(me)}
            onOpenPaper={(id) => setSelectedPaperId(id)}
            onStartPaperSimulation={handleStartPaperSimulation}
            onRequireSignIn={() => setProfileOpen(true)}
          />
        )}

        {activeTab === 'practice' && (
          <PracticeView
            hierarchy={hierarchy}
            initialSubTab={practiceSubTab}
            isSignedIn={Boolean(me)}
            onStartSession={handleStartTest}
            onOpenTest={(id) => setActiveTestId(id)}
            onRequireSignIn={() => setProfileOpen(true)}
          />
        )}

        {activeTab === 'mocks' && (
          <MockExamsView
            hierarchy={hierarchy}
            papers={papers}
            isSignedIn={Boolean(me)}
            onStartMock={handleStartTest}
            onOpenTest={(id) => setActiveTestId(id)}
            onRequireSignIn={() => setProfileOpen(true)}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            hierarchy={hierarchy}
            isSignedIn={Boolean(me)}
            onRequireSignIn={() => setProfileOpen(true)}
            onOpenSettings={() => setProfileOpen(true)}
          />
        )}

        {activeTab === 'admin' && me?.user.role === 'admin' && (
          <AdminConsoleView
            hierarchy={hierarchy}
            papers={papers}
            onRefreshCatalog={refreshCatalog}
            onBack={() => handleNavigate('home')}
          />
        )}
      </main>

      {/* Subtle Liquid Glass Footer */}
      <footer className="hidden md:block px-6 lg:px-8 pb-6">
        <div className="max-w-7xl mx-auto px-5 py-3.5 rounded-full liquid-glass flex items-center justify-between text-xs text-[#475569] dark:text-[#CBD5E1]">
          <span>Scholarly · Structured Academic Preparation</span>
          <span>Learn · Practise · Evaluate · Improve · Repeat</span>
        </div>
      </footer>

      {/* Modals & Sheets */}
      <PaperModal
        paperId={selectedPaperId}
        onClose={() => setSelectedPaperId(null)}
        onStartSimulation={handleStartPaperSimulation}
      />

      <AcademicProfileSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        me={me}
        hierarchy={hierarchy}
        darkMode={darkMode}
        onToggleDark={setDarkMode}
        onSignIn={async () => {
          await signInWithGoogle();
          await refreshUserState();
          showToast('Signed in successfully.');
        }}
        onSignOut={async () => {
          await logOut();
          setMe(null);
          setRecentTests([]);
          setProfileOpen(false);
          showToast('Signed out.');
        }}
        onSaveProfile={handleSaveProfile}
        onOpenAdmin={() => handleNavigate('admin')}
      />

      <TestRunnerModal
        testId={activeTestId}
        onClose={() => {
          setActiveTestId(null);
          void refreshUserState();
        }}
        onCompleted={() => {
          void refreshUserState();
        }}
      />

      {toast && (
        <div className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full liquid-glass text-[#1C1C1E] dark:text-white text-xs font-semibold">
          {toast}
        </div>
      )}
    </div>
  );
}
