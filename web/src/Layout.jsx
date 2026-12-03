import { Navigate, NavLink, Outlet } from "react-router-dom";
import { useCoop } from "./context/useCoop";

const navItems = [
  { to: "/", label: "Dashboard", icon: "🏠" },
  { to: "/riwayat", label: "Riwayat", icon: "📈" },
  { to: "/alert", label: "Alert", icon: "🚨" },
  { to: "/jadwal", label: "Jadwal", icon: "🗓️" },
  { to: "/log", label: "Log", icon: "📋" },
  { to: "/pengaturan", label: "Pengaturan", icon: "⚙️" },
];

export default function Layout() {
  const { mqttStatus, device } = useCoop();
  const online = !!device?.online;
  const mqttOk = mqttStatus === "connected";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">🐔</div>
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
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-note">MQTT publik • Web online</div>
      </aside>

      <div className="main-wrap">
        <header className="topbar">
          <div>
            <p className="eyebrow">Sistem Monitoring Kandang Ayam</p>
            <h2 className="top-title">Suhu, Kelembapan &amp; Kontrol Kipas</h2>
          </div>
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
            <span className="nav-icon">{item.icon}</span>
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
