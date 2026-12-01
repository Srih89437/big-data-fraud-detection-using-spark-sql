import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Map as MapIcon,
  Compass,
  BarChart3,
  Database,
  Box,
  FileText,
  Home,
  Search,
  HelpCircle,
  Menu,
  X,
  Activity,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { FraudLensMark } from './IndiaPrismMark';

export type AppRoute =
  | 'home'
  | 'overview'
  | 'map'
  | 'state'
  | 'analytics'
  | 'analytics3d'
  | 'explorer'
  | 'studio'
  | 'fraud'
  | 'sql'
  | 'methodology';

export interface NavItemDef {
  id: AppRoute;
  path: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  description: string;
}

export const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'home',
    path: '/',
    label: 'HOME',
    shortLabel: 'HOME',
    icon: Home,
    description: 'Platform showcase & live summary',
  },
  {
    id: 'overview',
    path: '/app',
    label: 'OVERVIEW',
    shortLabel: 'OVERVIEW',
    icon: LayoutDashboard,
    description: 'National fraud & cybercrime overview',
  },
  {
    id: 'map',
    path: '/app/map',
    label: '3D MAP',
    shortLabel: 'MAP',
    icon: MapIcon,
    description: 'Interactive 3D India geospatial radar',
  },
  {
    id: 'state',
    path: '/app/state',
    label: 'DOSSIER',
    shortLabel: 'DOSSIER',
    icon: Compass,
    description: 'Jurisdiction intelligence profile',
  },
  {
    id: 'analytics',
    path: '/app/analytics',
    label: 'ANALYTICS',
    shortLabel: 'ANALYTICS',
    icon: BarChart3,
    description: 'National trends & distribution',
  },
  {
    id: 'analytics3d',
    path: '/app/3d-analytics',
    label: '3D ANALYTICS',
    shortLabel: '3D CHARTS',
    icon: Box,
    description: 'Interactive 3D crime, trend & fraud scenes',
  },
  {
    id: 'explorer',
    path: '/app/data',
    label: 'EXPLORER',
    shortLabel: 'EXPLORER',
    icon: Database,
    description: '36-jurisdiction audit matrix & export',
  },
  {
    id: 'studio',
    path: '/app/studio',
    label: 'STUDIO',
    shortLabel: 'STUDIO',
    icon: Box,
    description: 'Custom big data CSV/3D workspace',
  },
  {
    id: 'fraud',
    path: '/app/fraud',
    label: 'FRAUD ENGINE',
    shortLabel: 'FRAUD',
    icon: ShieldAlert,
    description: 'Spark SQL anomaly detection & investigation',
  },
  {
    id: 'sql',
    path: '/app/sql',
    label: 'SPARK SQL',
    shortLabel: 'SQL',
    icon: Terminal,
    description: 'Live read-only Spark SQL query console',
  },
  {
    id: 'methodology',
    path: '/app/method',
    label: 'SPECS',
    shortLabel: 'SPECS',
    icon: FileText,
    description: 'Spark SQL architecture & data specs',
  },
];

interface TopNavProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, path: string) => void;
  selectedState: string | null;
  year: number;
  years: number[];
  onYearChange: (y: number) => void;
  backendOnline: boolean;
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
  isMobileOpen: boolean;
  onOpenMobile: () => void;
  onCloseMobile: () => void;
}

function LiveIstClock() {
  const [time, setTime] = useState(() =>
    new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setTime(
        new Date().toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className="fl-clock-chip" aria-hidden="true" title="Indian Standard Time (IST)">
      {time} IST
    </span>
  );
}

export function Sidebar({
  currentRoute,
  onNavigate,
  selectedState,
  year,
  years,
  onYearChange,
  backendOnline,
  onOpenPalette,
  onOpenShortcuts,
  isMobileOpen,
  onOpenMobile,
  onCloseMobile,
}: TopNavProps) {
  return (
    <>
      <header className="fl-header">
        <nav className="fl-nav" aria-label="Primary Platform Navigation">
          {/* Brand Logo */}
          <button
            type="button"
            className="fl-logo"
            onClick={() => {
              onNavigate('home', '/');
              onCloseMobile();
            }}
            title="FraudLens — Big Data Fraud Detection"
          >
            <span className="logo-icon">
              <FraudLensMark size={22} />
            </span>
            <span className="logo-text-group">
              <span className="logo-text">FraudLens</span>
              <span className="logo-sub">SPARK SQL</span>
            </span>
          </button>

          {/* Desktop Horizontal Navigation (Video 1 style) */}
          <div className="fl-nav-links" role="menubar">
            {NAV_ITEMS.map((item) => {
              const isActive = currentRoute === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`fl-nav-link ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onNavigate(item.id, item.path);
                    onCloseMobile();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  title={
                    item.id === 'state' && selectedState
                      ? `${item.description} (${selectedState})`
                      : item.description
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Right Utility Controls */}
          <div className="fl-nav-utilities">
            {/* Compact Year Switcher */}
            {currentRoute !== 'studio' && currentRoute !== 'methodology' && (
              <div className="fl-year-pills" role="group" aria-label="Reporting year">
                {years.map((y) => (
                  <button
                    type="button"
                    key={y}
                    className={`fl-year-pill ${year === y ? 'active' : ''}`}
                    onClick={() => onYearChange(y)}
                    aria-pressed={year === y}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}

            <LiveIstClock />

            <span
              className={`fl-engine-pill ${backendOnline ? 'online' : 'offline'}`}
              title={
                backendOnline
                  ? 'Apache Spark SQL backend connected'
                  : 'Waiting for Apache Spark SQL backend on :8000'
              }
            >
              <span className="fl-engine-dot" aria-hidden="true" />
              <span>{backendOnline ? 'SPARK LIVE' : 'CONNECTING'}</span>
            </span>

            <button
              type="button"
              className="fl-icon-btn"
              onClick={onOpenPalette}
              title="Command palette (Ctrl+K / ⌘K)"
              aria-label="Open command palette"
            >
              <Search size={14} />
              <span className="fl-kbd-hint">⌘K</span>
            </button>

            <button
              type="button"
              className="fl-icon-btn fl-help-btn"
              onClick={onOpenShortcuts}
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
            >
              <HelpCircle size={15} />
            </button>

            <button
              type="button"
              className="fl-mobile-toggle"
              onClick={isMobileOpen ? onCloseMobile : onOpenMobile}
              aria-label={isMobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileOpen}
            >
              {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Drawer Navigation */}
      {isMobileOpen && (
        <div className="fl-mobile-drawer" role="dialog" aria-label="Mobile navigation">
          <div className="fl-mobile-drawer-inner">
            <div className="fl-mobile-year-row">
              <span className="fl-mobile-label">REPORTING CYCLE</span>
              <div className="fl-mobile-years">
                {years.map((y) => (
                  <button
                    type="button"
                    key={y}
                    className={`fl-year-pill ${year === y ? 'active' : ''}`}
                    onClick={() => onYearChange(y)}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>

            <div className="fl-mobile-nav-list">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = currentRoute === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`fl-mobile-nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      onNavigate(item.id, item.path);
                      onCloseMobile();
                    }}
                  >
                    <Icon size={16} />
                    <div className="fl-mobile-nav-text">
                      <strong>{item.label}</strong>
                      <span>
                        {item.id === 'state' && selectedState ? selectedState : item.description}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="fl-mobile-status">
              <Activity size={14} />
              <span>{backendOnline ? 'Apache Spark SQL Connected' : 'Backend Reconnecting…'}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
