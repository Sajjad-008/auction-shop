import { NavLink } from "react-router-dom";
import { visibleSections } from "../../config/navigation";
import type { User } from "../../types";

interface Props {
  user: User | null;
  counts: Record<string, number>;
  onNavigate?: () => void;
}

export default function NavMenu({ user, counts, onNavigate }: Props) {
  return (
    <nav aria-label="منوی اصلی" className="space-y-1">
      {visibleSections(user).map((section) => (
        <div key={section.key} className="space-y-1">
          <p className="px-3 pt-4 text-xs font-bold text-muted">
            {section.title}
          </p>
          {section.items.map((item) => {
            const count = item.countKey ? (counts[item.countKey] ?? 0) : 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors hover:bg-hover active:bg-primary-soft ${
                    isActive ? "bg-primary-soft font-bold text-primary" : ""
                  }`
                }
              >
                <item.icon size={20} aria-hidden="true" />
                <span className="flex-1">{item.label}</span>
                {count > 0 && (
                  <span className="rounded-full bg-hover px-2 text-xs text-muted">
                    {count.toLocaleString("fa-IR")}
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
