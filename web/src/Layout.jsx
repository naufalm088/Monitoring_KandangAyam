import { Navigate, NavLink, Outlet } from "react-router-dom";
import { useCoop } from "./context/useCoop";
import Icon from "./components/Icon";
import RefreshButton from "./components/RefreshButton";

const navItems = [
  { to: "/", label: "Dashboard", icon: "home" },
  { to: "/riwayat", label: "Riwayat", icon: "chart" },
  { to: "/kinerja", label: "Kinerja", icon: "activity" },
  { to: "/alert", label: "Alert", icon: "bell" },
  { to: "/jadwal", label: "Jadwal", icon: "calendar" },
  { to: "/log", label: "Log", icon: "list" },
  { to: "/pengaturan", label: "Pengaturan", icon: "settings" },
];

function lastUpdateText(ts) {
  if (!ts) return "Belum ada data";
  return `Update ${new Date(ts).toLocaleTimeString("id-ID")}`;
}

export default function Layout() {
  const { mqttStatus, device, lastRefreshAt } = useCoop();
  const online = !!device?.online;
  const mqttOk = mqttStatus === "connected";

  return (
    <div className="app-shell">
      <div className="app-backdrop" aria-hidden="true">
        <span className="backdrop-slide bg-1" />
        <span className="backdrop-slide bg-2" />
        <span className="backdrop-slide bg-3" />
        <span className="backdrop-slide bg-4" />
      </div>

      <aside className="sidebar">
        <div className="brand">
          <div className="logo">
            <img className="logo-img" src="/logo-192.png" alt="Logo Kandang Ayam" />
          </div>
          <div>
            <h1>Kandang Ayam</h1>
            <p className="subtitle">Monitoring &amp; Pengendalian</p>
          </div>
        </div>
        <nav className="side-nav">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                isActive ? "side-link active" : "side-link"
              }
            >
              <span className="side-icon">
                <Icon name={item.icon} size={20} />
              </span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-note">MQTT publik - Web online</div>
      </aside>

      <div className="main-wrap">
        <header className="topbar">
          <div className="top-heading">
            <img
              className="mobile-logo"
              src="/logo-192.png"
              alt="Logo Kandang Ayam"
            />
            <div>
              <p className="eyebrow">Sistem Monitoring Kandang Ayam</p>
              <h2 className="top-title">Suhu, Kelembapan &amp; Kontrol Kipas</h2>
            </div>
          </div>
          <div className="top-actions">
            <div className="top-status">
              <span className={online ? "status-pill ok" : "status-pill"}>
                <span className={online ? "dot online" : "dot"} />
                {online ? "ESP32 Online" : "ESP32 Offline"}
              </span>
              <span className={mqttOk ? "status-pill ok" : "status-pill"}>
                <span className={mqttOk ? "dot online" : "dot"} />
                {mqttOk ? "MQTT Terhubung" : "MQTT Terputus"}
              </span>
            </div>
            <div className="top-refresh">
              <RefreshButton />
              <span className="last-update">{lastUpdateText(lastRefreshAt)}</span>
            </div>
          </div>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              isActive ? "nav-link active" : "nav-link"
            }
          >
            <span className="nav-icon">
              <Icon name={item.icon} size={18} />
            </span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function NotFound() {
  return <Navigate to="/" replace />;
}
