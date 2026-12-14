"use client";

import { Book, GraduationCap, Pencil, Globe, Lightbulb, Library, Edit3, Compass, Ruler, Calculator, Bookmark, Notebook, Backpack, Brain, Gift, Star, TreePine, Sun, Sparkles, PartyPopper, Wine, Candy, Music, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useSeason } from "@/components/seasons/useSeason";
import type { Season } from "@/lib/seasons";

/** Los catorce lugares del fondo: dónde va cada ícono, su tamaño, su color y cómo flota. */
const SPOTS = [
  "top-[10%] left-[5%] w-16 h-16 text-primary animate-float-slow",
  "top-[20%] right-[10%] w-32 h-32 text-purple-500 animate-float-x-delayed",
  "top-[55%] left-[15%] w-20 h-20 text-emerald-500 animate-float-slow-reverse",
  "top-[65%] right-[5%] w-40 h-40 text-blue-500 animate-float-x-slow",
  "top-[35%] left-[45%] w-12 h-12 text-yellow-500 animate-float-delayed",
  "top-[80%] left-[35%] w-24 h-24 text-indigo-500 animate-float-x-slow-reverse",
  "top-[5%] right-[35%] w-20 h-20 text-orange-500 animate-float-slow-reverse",
  "top-[45%] right-[25%] w-16 h-16 text-teal-500 animate-float-x",
  "top-[75%] left-[5%] w-32 h-32 text-pink-500 animate-float-delayed",
  "top-[25%] left-[25%] w-24 h-24 text-red-500 animate-float-x-slow",
  "top-[85%] right-[40%] w-12 h-12 text-sky-500 animate-float-slow-reverse",
  "top-[15%] right-[50%] w-20 h-20 text-lime-500 animate-float",
  "top-[50%] left-[5%] w-28 h-28 text-cyan-500 animate-float-x-delayed",
  "top-[90%] right-[20%] w-16 h-16 text-fuchsia-500 animate-float-x-slow-reverse",
];

const STUDY: LucideIcon[] = [Book, GraduationCap, Pencil, Globe, Lightbulb, Library, Edit3, Compass, Ruler, Calculator, Bookmark, Notebook, Backpack, Brain];

/**
 * En temporada cambian los íconos y nada más: los mismos lugares, tamaños,
 * colores y movimiento (el espacio «Fondo» del lienzo de temporadas).
 */
const SEASON_ICONS: Partial<Record<Season, LucideIcon[]>> = {
  CHRISTMAS: [Gift, Star, TreePine, Sun, Sparkles, Gift, PartyPopper, Star, Wine, Candy, Sparkles, TreePine, Gift, Music],
};

export function StudyBackground() {
  const [mounted, setMounted] = useState(false);
  const season = useSeason();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const icons = (season && SEASON_ICONS[season]) || STUDY;

  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none">
      {/* Subtle animated background study icons */}
      <div className="absolute inset-0 opacity-[0.09] dark:opacity-[0.10]">
        {icons.map((Icon, i) => (
          <Icon key={i} className={`absolute ${SPOTS[i]}`} />
        ))}
      </div>
    </div>
  );
}
