"use client";

import { useEffect, useState } from "react";
import type { VaultItem } from "./types";

const KEY = "atomizer_vault_v1";

function read(): VaultItem[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function write(items: VaultItem[]) {
  window.localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event("vault:change"));
}

export function useVault() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setItems(read());
    sync();
    setReady(true);
    window.addEventListener("vault:change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("vault:change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const add = (item: VaultItem) => write([...read(), item]);
  const remove = (perfumeId: string) =>
    write(read().filter((i) => i.perfumeId !== perfumeId));
  const has = (perfumeId: string) => items.some((i) => i.perfumeId === perfumeId);

  return { items, ready, add, remove, has };
}
