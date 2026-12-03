import { useState } from "react";
import { useCoop } from "../context/useCoop";
import { useToast } from "./toastContext";
import Icon from "./Icon";

export default function RefreshButton({ label = false, className = "" }) {
  const { requestRefresh, refreshPending, lastRefreshAt } = useCoop();
  const { toast } = useToast();
  const [localBusy, setLocalBusy] = useState(false);
  const busy = refreshPending || localBusy;

  async function handleClick() {
    if (busy) return;
    setLocalBusy(true);
    try {
      const result = await requestRefresh();
      if (!result?.ok) {
        toast(result?.message || "Gagal memperbarui data.", "error");
        return;
      }
      toast(
        result.simulated
          ? "Data simulasi diperbarui."
          : "Data perangkat diperbarui.",
        "success",
      );
    } catch {
      toast("Gagal memperbarui data.", "error");
    } finally {
      setLocalBusy(false);
    }
  }

  const lastText = lastRefreshAt
    ? `Terakhir: ${new Date(lastRefreshAt).toLocaleTimeString("id-ID")}`
    : "Belum ada refresh";

  return (
    <button
      type="button"
      className={`btn refresh-btn ${label ? "" : "icon-only"} ${busy ? "loading" : ""} ${className}`.trim()}
      onClick={handleClick}
      disabled={busy}
      aria-label="Muat ulang data"
      aria-busy={busy}
      title={lastText}
    >
      <Icon name="refresh" size={18} className={busy ? "spin" : ""} />
      {label ? <span>{busy ? "Memuat..." : "Refresh"}</span> : null}
    </button>
  );
}
