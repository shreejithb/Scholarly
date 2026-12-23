import { useEffect, useState } from 'react';
import { Check, LogOut, Moon, Shield, Sun, X } from 'lucide-react';
import type { AcademicHierarchy, MePayload } from '../types/api';

interface AcademicProfileSheetProps {
  open: boolean;
  onClose: () => void;
  me: MePayload | null;
  hierarchy: AcademicHierarchy | null;
  darkMode: boolean;
  onToggleDark: (next: boolean) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (payload: Record<string, unknown>) => Promise<void>;
  onOpenAdmin: () => void;
}

export function AcademicProfileSheet({
  open,
  onClose,
  me,
  hierarchy,
  darkMode,
  onToggleDark,
  onSignIn,
  onSignOut,
  onSaveProfile,
  onOpenAdmin,
}: AcademicProfileSheetProps) {
  const [name, setName] = useState('');
  const [educationLevelId, setEducationLevelId] = useState<number | null>(null);
  const [boardUniversityId, setBoardUniversityId] = useState<number | null>(null);
  const [curriculumId, setCurriculumId] = useState<number | null>(null);
  const [programId, setProgramId] = useState<number | null>(null);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [semesterId, setSemesterId] = useState<number | null>(null);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<number[]>([]);
  const [dailyGoalQuestions, setDailyGoalQuestions] = useState(10);
  const [thresholdHigh, setThresholdHigh] = useState(40);
  const [thresholdGuided, setThresholdGuided] = useState(60);
  const [thresholdModerate, setThresholdModerate] = useState(80);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (!open || !me) return;
    setName(me.user.name);
    setEducationLevelId(me.profile.educationLevelId);
    setBoardUniversityId(me.profile.boardUniversityId);
    setCurriculumId(me.profile.curriculumId);
    setProgramId(me.profile.programId);
    setDepartmentId(me.profile.departmentId);
    setSemesterId(me.profile.semesterId);
    setSelectedSubjectIds(me.profile.selectedSubjectIds ?? []);
    setDailyGoalQuestions(me.profile.dailyGoalQuestions ?? 10);
    setThresholdHigh(me.profile.thresholdHighPriority ?? 40);
    setThresholdGuided(me.profile.thresholdGuidedPractice ?? 60);
    setThresholdModerate(me.profile.thresholdModerateRevision ?? 80);
    setStatusMsg('');
    setErrMsg('');
  }, [open, me]);

  if (!open) return null;

  const boards = (hierarchy?.boardsUniversities ?? []).filter(
    (b) => !educationLevelId || b.educationLevelId === educationLevelId,
  );
  const curriculaList = (hierarchy?.curricula ?? []).filter(
    (c) => boardUniversityId && c.boardUniversityId === boardUniversityId,
  );
  const programsList = (hierarchy?.programs ?? []).filter(
    (p) => curriculumId && p.curriculumId === curriculumId,
  );
  const departmentsList = (hierarchy?.departments ?? []).filter(
    (d) => programId && d.programId === programId,
  );
  const semestersList = (hierarchy?.semesters ?? []).filter(
    (s) => departmentId && s.departmentId === departmentId,
  );
  const subjectsList = (hierarchy?.subjects ?? []).filter(
    (sub) => semesterId && sub.semesterId === semesterId,
  );

  const toggleSubject = (id: number) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSave = async () => {
    setErrMsg('');
    setStatusMsg('');
    if (!(thresholdHigh < thresholdGuided && thresholdGuided < thresholdModerate)) {
      setErrMsg('Thresholds must increase strictly: High < Guided < Moderate.');
      return;
    }
    setSaving(true);
    try {
      await onSaveProfile({
        name: name.trim() || me?.user.name,
        educationLevelId,
        boardUniversityId,
        curriculumId,
        programId,
        departmentId,
        semesterId,
        selectedSubjectIds,
        dailyGoalQuestions,
        thresholdHighPriority: thresholdHigh,
        thresholdGuidedPractice: thresholdGuided,
        thresholdModerateRevision: thresholdModerate,
        onboardingCompleted: true,
      });
      setStatusMsg('Academic configuration saved.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 dark:bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Academic profile and settings"
    >
      <div className="liquid-glass-sheet w-full max-w-2xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col">
        <div className="liquid-glass border-b border-black/[0.06] dark:border-white/[0.12] px-5 py-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
            {me ? 'Academic Profile & Settings' : 'Sign In to Scholarly'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="glass-press liquid-glass-control w-9 h-9 rounded-full flex items-center justify-center text-[#0F172A] dark:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Appearance Switch */}
          <div className="ios-card p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">Appearance</p>
              <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">Switch between light and dark interface</p>
            </div>
            <div data-glass-group="theme-switch" className="liquid-glass-segment flex items-center p-1 rounded-full shrink-0">
              <button
                type="button"
                onClick={() => onToggleDark(false)}
                className={`glass-press h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  !darkMode ? 'liquid-glass-active-lens text-[#0066CC]' : 'text-[#475569] dark:text-[#CBD5E1]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => onToggleDark(true)}
                className={`glass-press h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  darkMode ? 'liquid-glass-active-lens text-[#64B5FF]' : 'text-[#475569] dark:text-[#CBD5E1]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Dark
              </button>
            </div>
          </div>

          {!me ? (
            <div className="ios-card p-6 sm:p-8 text-center space-y-4">
              <h3 className="text-xl font-bold text-[#0F172A] dark:text-white">
                Sync Your Progress Across Devices
              </h3>
              <p className="text-sm text-[#475569] dark:text-[#CBD5E1] max-w-md mx-auto leading-relaxed">
                Sign in with your Google account to save practice attempts, unlock your Mistake Notebook, build custom collections, track real analytics, and generate 7-day improvement plans.
              </p>
              <button
                type="button"
                onClick={async () => {
                  setErrMsg('');
                  try {
                    await onSignIn();
                  } catch (err) {
                    setErrMsg(err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.');
                  }
                }}
                className="glass-press liquid-glass-primary h-12 px-6 rounded-full text-white text-sm font-semibold cursor-pointer"
              >
                Continue with Google
              </button>
              {errMsg && <p className="text-xs text-[#FF3B30] dark:text-[#FF453A]">{errMsg}</p>}
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                You can also browse previous-year question papers, search the question bank, and inspect historical trends without signing in.
              </p>
            </div>
          ) : (
            <>
              {/* Account Header */}
              <div className="ios-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#1C1C1E] dark:text-white">{me.user.name}</p>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                    {me.user.email} · {me.user.role === 'admin' ? 'Administrator' : 'Student'} · {me.profile.totalXp} XP
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {me.user.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdmin();
                      }}
                      className="ios-tap h-9 px-3.5 rounded-xl bg-[#5856D6]/12 text-[#5856D6] dark:text-[#BF5AF2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      Admin Console
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="ios-tap h-9 px-3.5 rounded-xl bg-[#FF3B30]/10 text-[#FF3B30] dark:text-[#FF453A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>

              {/* Cascading Academic Configuration */}
              <div className="ios-card p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Academic Configuration</h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                    Only matching boards, curricula, programs, and subjects are shown at each step.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Student Name</span>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Education Level</span>
                    <select
                      value={educationLevelId ?? ''}
                      onChange={(e) => {
                        const v = e.target.value ? Number(e.target.value) : null;
                        setEducationLevelId(v);
                        setBoardUniversityId(null);
                        setCurriculumId(null);
                        setProgramId(null);
                        setDepartmentId(null);
                        setSemesterId(null);
                        setSelectedSubjectIds([]);
                      }}
                      className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white"
                    >
                      <option value="">Select level…</option>
                      {(hierarchy?.educationLevels ?? []).map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>{lvl.name}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Board / University</span>
                    <select
                      value={boardUniversityId ?? ''}
                      disabled={!educationLevelId}
                      onChange={(e) => {
                        const v = e.target.value ? Number(e.target.value) : null;
                        setBoardUniversityId(v);
                        setCurriculumId(null);
                        setProgramId(null);
                        setDepartmentId(null);
                        setSemesterId(null);
                        setSelectedSubjectIds([]);
                      }}
                      className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white disabled:opacity-50"
                    >
                      <option value="">Select board or university…</option>
                      {boards.map((b) => (
                        <option key={b.id} value={b.id}>{b.name} ({b.shortCode})</option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Curriculum / Regulation</span>
                    <select
                      value={curriculumId ?? ''}
                      disabled={!boardUniversityId}
                      onChange={(e) => {
                        const v = e.target.value ? Number(e.target.value) : null;
                        setCurriculumId(v);
                        setProgramId(null);
                        setDepartmentId(null);
                        setSemesterId(null);
                        setSelectedSubjectIds([]);
                      }}
                      className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white disabled:opacity-50"
                    >
                      <option value="">Select curriculum…</option>
                      {curriculaList.map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Class / Program</span>
                    <select
                      value={programId ?? ''}
                      disabled={!curriculumId}
                      onChange={(e) => {
                        const v = e.target.value ? Number(e.target.value) : null;
                        setProgramId(v);
                        setDepartmentId(null);
                        setSemesterId(null);
                        setSelectedSubjectIds([]);
                      }}
                      className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white disabled:opacity-50"
                    >
                      <option value="">Select class or program…</option>
                      {programsList.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.classOrYearLabel})</option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Department / Stream</span>
                    <select
                      value={departmentId ?? ''}
                      disabled={!programId}
                      onChange={(e) => {
                        const v = e.target.value ? Number(e.target.value) : null;
                        setDepartmentId(v);
                        setSemesterId(null);
                        setSelectedSubjectIds([]);
                      }}
                      className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white disabled:opacity-50"
                    >
                      <option value="">Select department or stream…</option>
                      {departmentsList.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Semester / Term</span>
                    <select
                      value={semesterId ?? ''}
                      disabled={!departmentId}
                      onChange={(e) => {
                        const v = e.target.value ? Number(e.target.value) : null;
                        setSemesterId(v);
                        setSelectedSubjectIds([]);
                      }}
                      className="liquid-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0F172A] dark:text-white disabled:opacity-50"
                    >
                      <option value="">Select semester or term…</option>
                      {semestersList.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </label>
                </div>

                {subjectsList.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">Select Academic Subjects</p>
                    <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08] rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] overflow-hidden">
                      {subjectsList.map((sub) => {
                        const selected = selectedSubjectIds.includes(sub.id);
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => toggleSubject(sub.id)}
                            className="w-full px-4 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#1C1C1E] dark:text-white">
                                {sub.code} · {sub.name}
                              </p>
                              <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">{sub.credits} credits</p>
                            </div>
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                                selected
                                  ? 'bg-[#007AFF] text-white'
                                  : 'border border-black/20 dark:border-white/25'
                              }`}
                            >
                              {selected && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Study Goal & Configurable Planner Thresholds */}
              <div className="ios-card p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Goals & Improvement Rules</h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                    Customize the accuracy thresholds used by your rule-based improvement planner.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#6E6E73] dark:text-[#98989D]">Daily goal (Qs)</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={dailyGoalQuestions}
                      onChange={(e) => setDailyGoalQuestions(Number(e.target.value) || 10)}
                      className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm font-mono tabular-nums text-[#0F172A] dark:text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#6E6E73] dark:text-[#98989D]">High priority &lt; %</span>
                    <input
                      type="number"
                      min={5}
                      max={80}
                      value={thresholdHigh}
                      onChange={(e) => setThresholdHigh(Number(e.target.value) || 40)}
                      className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm font-mono tabular-nums text-[#0F172A] dark:text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#6E6E73] dark:text-[#98989D]">Guided &lt; %</span>
                    <input
                      type="number"
                      min={10}
                      max={90}
                      value={thresholdGuided}
                      onChange={(e) => setThresholdGuided(Number(e.target.value) || 60)}
                      className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm font-mono tabular-nums text-[#0F172A] dark:text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#6E6E73] dark:text-[#98989D]">Moderate &lt; %</span>
                    <input
                      type="number"
                      min={15}
                      max={98}
                      value={thresholdModerate}
                      onChange={(e) => setThresholdModerate(Number(e.target.value) || 80)}
                      className="liquid-glass-input w-full h-10 px-3 rounded-xl text-sm font-mono tabular-nums text-[#0F172A] dark:text-white"
                    />
                  </label>
                </div>
                {errMsg && <p className="text-xs text-[#FF3B30] dark:text-[#FF453A]">{errMsg}</p>}
                {statusMsg && <p className="text-xs text-[#34C759] dark:text-[#30D158] font-medium">{statusMsg}</p>}
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="glass-press liquid-glass-primary w-full h-12 rounded-full text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Save Academic Configuration'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
