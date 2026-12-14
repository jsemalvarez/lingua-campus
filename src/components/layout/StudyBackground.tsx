"use client";

import { Book, GraduationCap, Pencil, Globe, Lightbulb, Library, Edit3, Compass, Ruler, Calculator, Bookmark, Notebook, Backpack, Brain, Gift, Star, TreePine, Sun, Sparkles, PartyPopper, Wine, Candy, Music, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useSeason } from "@/components/seasons/useSeason";
import type { Season } from "@/lib/seasons";

type BackgroundIcon = ComponentType<{ className?: string }>;

/** Un ícono de línea de 24 × 24 con el trazo de los de lucide, para los que lucide no tiene. */
function lineIcon(name: string, paths: ReactNode): BackgroundIcon {
  const Icon = ({ className }: { className?: string }) => (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {paths}
    </svg>
  );
  Icon.displayName = name;
  return Icon;
}

// Los de Reyes que no están en lucide, dibujados para el lienzo de Reyes Magos.
const Corona = lineIcon("Corona", <><path d="M3.5 17.5 2.5 8l5 4 4.5-7 4.5 7 5-4-1 9.5Z" /><path d="M3.5 20.5h17" /></>);
const Camello = lineIcon(
  "Camello",
  <>
    <path d="M4 13c0-2.6 1.4-3.8 3-3.8.9-2.6 3-3 4-1 1-2 3.3-1.7 4 .7.6 1.4 1.6 1.7 2.5.8l1.5-3c.4-.7 1.4-.7 1.9-.1l.6.9-1.2.6-.7 4c-.3 1.6-1.4 2.5-2.8 2.6H7C5.3 14.6 4 14.3 4 13Z" />
    <path d="M6.5 14.6V20M9 14.6V20M14.5 14.6V20M16.8 14.6V20M4.2 12 3 14.5" />
  </>
);
const Zapatito = lineIcon(
  "Zapatito",
  <>
    <path d="M3 17v-6.5C3 9.7 3.7 9 4.5 9H8c.8 2.2 2.4 3.3 4.6 3.7l4.6.9c2.4.5 3.8 1.6 3.8 3.4v0H3Z" />
    <path d="M3 20h18" />
    <path d="M8.6 9 8 5.6M10.4 9.6l.7-3.4M12.2 10.6l1.4-2.8" />
  </>
);
const EstrellaFugaz = lineIcon(
  "EstrellaFugaz",
  <><path d="m15.5 4 1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4Z" /><path d="M10 13 3 20M8 10l-5 3M13 16l-3 5" /></>
);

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
const SEASON_ICONS: Partial<Record<Season, BackgroundIcon[]>> = {
  CHRISTMAS: [Gift, Star, TreePine, Sun, Sparkles, Gift, PartyPopper, Star, Wine, Candy, Sparkles, TreePine, Gift, Music],
  // Corona, estrella fugaz, camello, regalo y el zapatito con pasto; los camellos y
  // los regalos, en los lugares grandes.
  EPIPHANY: [Corona, Camello, Star, Gift, Zapatito, EstrellaFugaz, Corona, Star, Camello, Zapatito, Star, EstrellaFugaz, Gift, Corona],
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
