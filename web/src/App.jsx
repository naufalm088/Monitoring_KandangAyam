import { BrowserRouter, Route, Routes } from "react-router-dom";
import { CoopProvider } from "./context/CoopContext";
import { ToastProvider } from "./components/Toast";
import Layout, { NotFound } from "./Layout";
import Dashboard from "./pages/Dashboard";
import Riwayat from "./pages/Riwayat";
import Kinerja from "./pages/Kinerja";
import Alert from "./pages/Alert";
import Jadwal from "./pages/Jadwal";
import Log from "./pages/Log";
import Pengaturan from "./pages/Pengaturan";

export default function App() {
  return (
    <CoopProvider>
      <BrowserRouter>
        <ToastProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/riwayat" element={<Riwayat />} />
              <Route path="/kinerja" element={<Kinerja />} />
              <Route path="/alert" element={<Alert />} />
              <Route path="/jadwal" element={<Jadwal />} />
              <Route path="/log" element={<Log />} />
              <Route path="/pengaturan" element={<Pengaturan />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </ToastProvider>
      </BrowserRouter>
    </CoopProvider>
  );
}
