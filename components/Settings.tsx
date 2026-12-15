import React, { useEffect, useState } from 'react';
import { Task, TaskCategory } from '../types';
import { getUser } from '../services/authClient';
import NotificationSettings from './NotificationSettings';
import { AccountSection, AppearanceSection, AchievementsSection, CategoriesSection, CirclesSection, DataExportSection, DeveloperSection, PrivacySection, WeeklyRecapCard, ZenRankCard } from './settings/index';

interface SettingsProps {
    tasks: Task[];
    userEmail: string;
    userName: string;
    timeZone?: string;
    onNameUpdate: (name: string) => void;
    categories: TaskCategory[];
    onAddCategory: (name: string, color: string, description?: string) => Promise<any>;
    onUpdateCategory: (id: string, updates: Partial<TaskCategory>) => Promise<any>;
    onRemoveCategory: (id: string) => Promise<any>;
    initialSection?: SectionId;
    onOpenCircle?: (circleId: string) => void;
    onCirclesChanged?: () => void;
    initialJoinCode?: string;
    initialInviteToken?: string;
    onDeepLinkHandled?: () => void;
}

type SectionId = 'account' | 'appearance' | 'privacy' | 'circles' | 'notifications' | 'achievements' | 'categories' | 'data' | 'developer';

interface SectionMeta {
    id: SectionId;
    label: string;
    hint: string;
    icon: React.ReactNode;
}

const sectionIcon = (path: React.ReactNode) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        {path}
    </svg>
);

const SECTIONS: SectionMeta[] = [
    {
        id: 'account',
        label: 'Account',
        hint: 'Name, email, timezone and password',
        icon: sectionIcon(<path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />),
    },
    {
        id: 'appearance',
        label: 'Appearance',
        hint: 'Seasonal theme and snow',
        icon: sectionIcon(<path d="M10 2l1.8 5.2L17 9l-5.2 1.8L10 16l-1.8-5.2L3 9l5.2-1.8L10 2z" />),
    },
    {
        id: 'privacy',
        label: 'Privacy & Summit',
        hint: 'Username, leaderboard and sharing',
        icon: sectionIcon(<path fillRule="evenodd" d="M10 2a4 4 0 00-4 4v2H5a1 1 0 00-1 1v8a1 1 0 001 1h10a1 1 0 001-1V9a1 1 0 00-1-1h-1V6a4 4 0 00-4-4zm2 6V6a2 2 0 10-4 0v2h4z" clipRule="evenodd" />),
    },
    {
        id: 'notifications',
        label: 'Notifications',
        hint: 'Reminders, types, and devices',
        icon: sectionIcon(<path d="M10 2a6 6 0 00-6 6v3.586l-1.707 1.707A1 1 0 003 15h14a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM8 18a2 2 0 104 0H8z" />),
    },
    {
        id: 'achievements',
        label: 'Achievements',
        hint: 'Badges and milestones you have earned',
        icon: sectionIcon(<path fillRule="evenodd" d="M10 2a4 4 0 00-4 4v1H4a1 1 0 00-1 1v3a4 4 0 003.5 3.97A5.002 5.002 0 009 17.9V19H7a1 1 0 100 2h6a1 1 0 100-2h-2v-1.1a5.002 5.002 0 002.5-2.93A4 4 0 0017 11V8a1 1 0 00-1-1h-2V6a4 4 0 00-4-4zM8 7V6a2 2 0 114 0v1H8zM5 9h2v2a4 4 0 01-.5 1.94A2 2 0 015 11V9zm10 0v2a2 2 0 01-1.5 1.94A4 4 0 0013 11V9h2z" clipRule="evenodd" />),
    },
    {
        id: 'circles',
        label: 'Circles',
        hint: 'Create, join and manage your circles',
        icon: sectionIcon(<path d="M7 9a3 3 0 100-6 3 3 0 000 6zm7 1a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM2.5 16a4.5 4.5 0 019 0v1h-9v-1zm12.2-4.5a4.5 4.5 0 014.3 4.5v1h-6.1v-1a6.5 6.5 0 00-1-3.4c.8-.7 1.8-1.1 2.8-1.1z" />),
    },
    {
        id: 'categories',
        label: 'Categories',
        hint: 'Group and colour your tasks',
        icon: sectionIcon(<path fillRule="evenodd" d="M17.707 9.293a1 1 0 010 1.414l-7 7a1 1 0 01-1.414 0l-7-7A.997.997 0 012 10V5a3 3 0 013-3h5c.256 0 .512.098.707.293l7 7zM5 6a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />),
    },
    {
        id: 'data',
        label: 'Data & export',
        hint: 'Download a copy of your tasks',
        icon: sectionIcon(<path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />),
    },
    {
        id: 'developer',
        label: 'Developer & MCP',
        hint: 'API keys and AI connectors',
        icon: sectionIcon(<path fillRule="evenodd" d="M12.316 3.051a1 1 0 01.633 1.265l-4 12a1 1 0 11-1.898-.632l4-12a1 1 0 011.265-.633zM5.707 6.293a1 1 0 010 1.414L3.414 10l2.293 2.293a1 1 0 11-1.414 1.414l-3-3a1 1 0 010-1.414l3-3a1 1 0 011.414 0zm8.586 0a1 1 0 011.414 0l3 3a1 1 0 010 1.414l-3 3a1 1 0 11-1.414-1.414L16.586 10l-2.293-2.293a1 1 0 010-1.414z" clipRule="evenodd" />),
    },
];

const Settings: React.FC<SettingsProps> = ({
    tasks, userEmail, userName, timeZone, onNameUpdate,
    categories, onAddCategory, onUpdateCategory, onRemoveCategory, initialSection = 'account',
    onOpenCircle, onCirclesChanged, initialJoinCode, initialInviteToken, onDeepLinkHandled
}) => {
    const [section, setSection] = useState<SectionId>(initialSection);
    const [isDetailOpen, setIsDetailOpen] = useState(initialSection !== 'account');
    const [userId, setUserId] = useState('');

    // Deep links and header shortcuts can ask Settings to jump to a section
    // while it is already mounted.
    useEffect(() => {
        setSection(initialSection);
        if (initialSection !== 'account') setIsDetailOpen(true);
    }, [initialSection]);

    useEffect(() => {
        const user = getUser();
        if (user) setUserId(user.id);
    }, []);

    const scrollToTop = () => {
        document.getElementById('app-scroll')?.scrollTo({ top: 0 });
    };

    const selectSection = (id: SectionId) => {
        setSection(id);
        setIsDetailOpen(true);
        scrollToTop();
    };

    const goBack = () => {
        setIsDetailOpen(false);
        scrollToTop();
    };

    const activeSection = SECTIONS.find(s => s.id === section) ?? SECTIONS[0];

    return (

        <div className="max-w-5xl mx-auto">
            <div className="hidden md:block mb-6">
                <h1 className="text-2xl lg:text-3xl font-black text-slate-800 dark:text-slate-100">Settings</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Manage your account, reminders, and integrations.
                </p>
            </div>

            <div className="md:grid md:grid-cols-[280px_minmax(0,1fr)] md:gap-6 md:items-start">
                {/* Index (mobile) / rail (desktop) */}
                <nav
                    aria-label="Settings sections"
                    className={`${isDetailOpen ? 'hidden md:block' : 'block'} space-y-2 md:sticky md:top-0`}
                >
                    <p className="md:hidden px-1 mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">
                        Settings
                    </p>
                    <p className="hidden md:block px-1 mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">
                        Sections
                    </p>
                    {SECTIONS.map(item => {
                        const isActive = section === item.id;
                        return (
                            <button
                                key={item.id}
                                onClick={() => selectSection(item.id)}
                                aria-current={isActive ? 'page' : undefined}
                                className={`w-full flex items-center gap-3 rounded-2xl border text-left transition-all px-4 py-3.5 md:px-3 md:py-2.5 ${
                                    isActive
                                        ? 'border-primary/30 bg-primary/5 md:border-transparent md:bg-primary md:text-white md:shadow-lg md:shadow-primary/20'
                                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                                }`}
                            >
                                <span
                                    className={`w-10 h-10 md:w-8 md:h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                        isActive
                                            ? 'bg-primary/10 text-primary md:bg-white/20 md:text-white'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                    }`}
                                >
                                    {item.icon}
                                </span>
                                <span className="flex-1 min-w-0">
                                    <span className="block font-semibold leading-tight">{item.label}</span>
                                    <span
                                        className={`block text-xs mt-0.5 truncate ${
                                            isActive
                                                ? 'text-primary/70 md:text-white/70'
                                                : 'text-slate-500 dark:text-slate-400'
                                        }`}
                                    >
                                        {item.hint}
                                    </span>
                                </span>
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className={`h-5 w-5 flex-shrink-0 ${isActive ? 'text-primary md:text-white/70' : 'text-slate-300 dark:text-slate-600'}`}
                                    viewBox="0 0 20 20"
                                    fill="currentColor"
                                >
                                    <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                                </svg>
                            </button>
                        );
                    })}
                </nav>

                {/* Active section */}
                <section className={`${isDetailOpen ? 'block' : 'hidden md:block'} min-w-0`}>
                    <div className="md:hidden mb-3">
                        <button
                            onClick={goBack}
                            className="inline-flex items-center gap-1.5 px-2 py-1.5 -ml-2 rounded-lg text-sm font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                            Settings
                        </button>
                    </div>

                    <h2 className="text-xl md:text-2xl font-black text-slate-800 dark:text-slate-100 mb-4">
                        {activeSection.label}
                    </h2>

                    {section === 'account' && (
                        <div className="space-y-4">
                            <ZenRankCard />

                            <WeeklyRecapCard />

                            <AccountSection userEmail={userEmail} userName={userName} timeZone={timeZone} onNameUpdate={onNameUpdate} />
                        </div>
                    )}

                    {section === 'appearance' && <AppearanceSection />}

                    {section === 'categories' && (
                        <CategoriesSection
                            categories={categories}
                            onAddCategory={onAddCategory}
                            onUpdateCategory={onUpdateCategory}
                            onRemoveCategory={onRemoveCategory}
                        />
                    )}

                    {section === 'privacy' && <PrivacySection />}

                    {section === 'notifications' && (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6">
                            {userId ? (
                                <NotificationSettings userId={userId} />
                            ) : (
                                <p className="text-sm text-slate-500">Loading your notification settings…</p>
                            )}
                        </div>
                    )}

                    {section === 'achievements' && <AchievementsSection />}

                    {section === 'circles' && (
                        <CirclesSection
                            onOpenCircle={onOpenCircle ?? (() => {})}
                            onCirclesChanged={onCirclesChanged ?? (() => {})}
                            initialJoinCode={initialJoinCode}
                            initialInviteToken={initialInviteToken}
                            onDeepLinkHandled={onDeepLinkHandled}
                        />
                    )}

                    {section === 'data' && <DataExportSection tasks={tasks} />}

                    {section === 'developer' && <DeveloperSection userId={userId} />}
                </section>
            </div>

            <div className="text-center text-xs text-slate-400 py-8">
                <p className="font-bold">ZenTask</p>
                <p>Hierarchical Productivity Tracker</p>
            </div>
        </div>
    );
};

export default Settings;
