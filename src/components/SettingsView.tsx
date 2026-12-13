import type { ReactNode } from "react";
import { useAutostart } from "../useAutostart";
import type { Projects } from "../useProjects";
import type { useUpdater } from "../useUpdater";
import type { ThemePreference } from "../useTheme";
import { Icon } from "./Icon";

interface Props {
  projects: Projects;
  updater: ReturnType<typeof useUpdater>;
  theme: ThemePreference;
  onTheme: (theme: ThemePreference) => void;
  showPreviews: boolean;
  onShowPreviews: (show: boolean) => void;
  onAddFolder: () => void;
  onExcludeFolder: () => void;
  startPinned: boolean;
  onStartPinned: (on: boolean) => void;
}

export function SettingsView({
  projects,
  updater,
  theme,
  onTheme,
  showPreviews,
  onShowPreviews,
  onAddFolder,
  onExcludeFolder,
  startPinned,
  onStartPinned,
}: Props) {
  const autostart = useAutostart(projects.setError);
  return (
    <div className="settings">
      <Group title="Folders">
        <Setting
          title="Project folders"
          hint="Beacon scans these, including nested folders, for projects."
          action={
            <button className="btn" onClick={onAddFolder}>
              <Icon name="plus" size={14} /> Add folder
            </button>
          }
        >
          <PathList items={projects.roots} onRemove={projects.removeRoot} />
        </Setting>
        <Setting
          title="Excluded folders"
          hint="Anything inside these is skipped when scanning."
          action={
            <button className="btn" onClick={onExcludeFolder}>
              <Icon name="plus" size={14} /> Exclude folder
            </button>
          }
        >
          <PathList items={projects.excluded} onRemove={projects.removeExcluded} />
        </Setting>
      </Group>

      <Group title="Appearance">
        <Setting
          title="Theme"
          action={
            <div className="segmented" role="radiogroup" aria-label="Theme">
              {(["system", "light", "dark"] as const).map((id) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={theme === id}
                  className={theme === id ? "active" : ""}
                  onClick={() => onTheme(id)}
                >
                  {id[0].toUpperCase() + id.slice(1)}
                </button>
              ))}
            </div>
          }
        />
        <Setting
          title="Live previews"
          hint="Show a small view of each running project. Turn off to save memory."
          action={
            <input
              type="checkbox"
              className="switch"
              aria-label="Live previews"
              checked={showPreviews}
              onChange={(e) => onShowPreviews(e.target.checked)}
            />
          }
        />
      </Group>

      <Group title="Startup">
        <Setting
          title="Start with Windows"
          hint="Beacon opens quietly in the system tray when you sign in."
          action={
            <input
              type="checkbox"
              className="switch"
              aria-label="Start with Windows"
              checked={autostart.enabled}
              onChange={(e) => autostart.set(e.target.checked)}
            />
          }
        />
        <Setting
          title="Start pinned projects"
          hint="Run your pinned projects as soon as Beacon opens."
          action={
            <input
              type="checkbox"
              className="switch"
              aria-label="Start pinned projects"
              checked={startPinned}
              onChange={(e) => onStartPinned(e.target.checked)}
            />
          }
        />
      </Group>

      <Group title="Background">
        <Setting
          title="Notifications"
          hint="Alerts you when a project crashes or its port is taken."
          action={
            projects.notifications === false ? (
              <button className="btn" onClick={projects.enableNotifications}>
                Turn on
              </button>
            ) : (
              <span className="value">{projects.notifications ? "On" : "Checking..."}</span>
            )
          }
        />
        <Setting
          title="System tray"
          hint="Closing the window keeps servers running. Quit from the tray or the sidebar."
        />
      </Group>

      <Group title="About">
        <Setting
          title={`Beacon ${updater.version ?? ""}`}
          hint={updater.message}
          action={
            updater.state === "available" ? (
              <button className="btn primary" onClick={updater.install}>
                Install update
              </button>
            ) : (
              <button
                className="btn"
                onClick={updater.checkNow}
                disabled={updater.state === "checking" || updater.state === "downloading"}
              >
                Check for updates
              </button>
            )
          }
        />
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

interface SettingProps {
  title: string;
  hint?: string;
  action?: ReactNode;
  children?: ReactNode;
}

function Setting({ title, hint, action, children }: SettingProps) {
  return (
    <div className="setting">
      <div className="setting-head">
        <div>
          <h3>{title}</h3>
          {hint && <p>{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function PathList({ items, onRemove }: { items: string[]; onRemove: (path: string) => void }) {
  if (items.length === 0) return null;
  return (
    <ul className="paths">
      {items.map((path) => (
        <li key={path}>
          <code title={path}>{path}</code>
          <button className="icon-btn" onClick={() => onRemove(path)} aria-label={`Remove ${path}`}>
            <Icon name="close" size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}
