"use client";

import { createContext, useContext, ReactNode } from "react";
import type { Season } from "@/lib/seasons";

type MinimalTenant = {
  name: string;
  logoUrl: string | null;
  plan: string | null;
  /** La temporada prendida en el campus de este instituto, o `null` (ver `src/lib/seasons.ts`). */
  season: Season | null;
} | null;

const TenantContext = createContext<MinimalTenant>(null);

export function TenantProvider({ children, tenant }: { children: ReactNode; tenant: MinimalTenant }) {
  return (
    <TenantContext.Provider value={tenant}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  return useContext(TenantContext);
}

