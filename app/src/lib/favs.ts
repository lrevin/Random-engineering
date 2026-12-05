/** 찜한 주제 (뽑공 Plus). 기기에 저장하고 회원은 계정에도 보관 (progress-sync.ts) */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { LOCAL_KEYS } from "./local-data";

const KEY = LOCAL_KEYS.favs.key;
export const FAV_MAX = 200;

export async function readFavs(): Promise<string[]> {
  try {
    const v: unknown = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}

/** 찜 목록(최근에 찜한 것이 앞)과 켜고 끄기. toggle은 가득 찼으면 false */
export function useFavs() {
  const [favs, setFavs] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    readFavs().then((v) => { if (alive) setFavs(v); });
    return () => { alive = false; };
  }, []);
  const toggle = (id: string) => {
    const on = favs.includes(id);
    if (!on && favs.length >= FAV_MAX) return false;
    const next = on ? favs.filter((x) => x !== id) : [id, ...favs];
    setFavs(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
    return true;
  };
  return { favs, toggle };
}
