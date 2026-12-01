import {useState} from 'react';
import AboutTab from './components/AboutTab';
import DeveloperTab from './components/DeveloperTab';
import ProjectTab from './components/ProjectTab';

type TabKey = 'project' | 'developer' | 'about';

const TABS: {key: TabKey; label: string}[] = [
  {key: 'project', label: 'Project'},
  {key: 'developer', label: 'Developer'},
  {key: 'about', label: 'About us'},
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('project');

  return (
    <div className="relative min-h-screen w-full bg-[#0a0a0b]">
      <nav
        role="tablist"
        aria-label="Primary sections"
        className="fixed top-16 sm:top-4 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-1 p-1 rounded-full border border-[rgba(244,241,234,0.18)] bg-[rgba(10,10,11,0.72)] backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.32)]"
        style={{fontFamily: "'Inter Tight', system-ui, sans-serif"}}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-1.5 rounded-full text-xs font-medium tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#f4f1ea] text-[#0a0a0b]'
                  : 'text-[#f4f1ea]/80 hover:text-[#f4f1ea] hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeTab === 'project' && <ProjectTab onNavigateTab={setActiveTab} />}
      {activeTab === 'developer' && <DeveloperTab />}
      {activeTab === 'about' && <AboutTab onNavigateTab={setActiveTab} />}
    </div>
  );
}
