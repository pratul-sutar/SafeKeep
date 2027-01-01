import React from 'react';
import { Images, LayoutGrid, Users, Shield, User } from 'lucide-react';
import type { AppTab } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  title: string;
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  isAdmin: boolean;
  userPhotoUrl?: string | null;
  userName?: string | null;
  onOpenAccount: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  title,
  activeTab,
  onTabChange,
  isAdmin,
  userPhotoUrl,
  userName,
  onOpenAccount,
  children,
}) => {
  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'my-photos', label: 'My Photos', icon: <Images className="w-5 h-5" /> },
    { id: 'events', label: 'Events', icon: <LayoutGrid className="w-5 h-5" /> },
    { id: 'selfie', label: 'People', icon: <Users className="w-5 h-5" /> },
    ...(isAdmin ? [{ id: 'admin' as AppTab, label: 'Admin', icon: <Shield className="w-5 h-5" /> }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#FCFCFC] text-zinc-900 flex flex-col">
      {/* Desktop & Mobile Top Bar (<= 56px mobile height) */}
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/90 backdrop-blur-md border-b border-zinc-200/80 pt-safe">
        <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => onTabChange('my-photos')}
            className="font-display text-2xl font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {title || 'Keepsake'}
          </button>

          {/* Zone 2: Concise single-line desktop nav links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-rose-900' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-rose-900 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single compact action area */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onOpenAccount}
              aria-label="Account and cache settings"
              className="min-w-[40px] min-h-[40px] rounded-full border border-zinc-200 bg-zinc-50 hover:border-zinc-400 flex items-center justify-center overflow-hidden transition-colors cursor-pointer shrink-0"
            >
              {userPhotoUrl ? (
                <img
                  src={userPhotoUrl}
                  alt={userName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-zinc-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 md:pb-14">
        {children}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (<= 64px; combined sticky height 120px < 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-zinc-200 pb-safe"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'} h-16`}>
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-rose-900' : 'text-zinc-500 active:text-zinc-900'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
