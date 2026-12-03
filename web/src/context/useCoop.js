import { useContext } from "react";
import { CoopContext } from "./coopContextStore";

export function useCoop() {
  const ctx = useContext(CoopContext);
  if (!ctx) {
    throw new Error("useCoop harus dipakai di dalam CoopProvider");
  }
  return ctx;
}
