"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { PeauNeuve } from "@/kitcord";
import { isDesktopApp, isNativeApp } from "@/lib/use-platform";

/** Écrans où l'annonce n'a rien à faire : pages intégrées ailleurs, autorisations, liens reçus, relais de connexion. */
const SILENT = ["/embed", "/oauth", "/approve", "/auth", "/s/", "/native-", "/desktop-", "/logout", "/secure-account", "/peau-neuve"];

/**
 * L'annonce du nouveau design (en test) et le bouton pour en changer. Sur le site seulement : les apps
 * iPhone, Android et Windows gardent leur habillage tant que le test n'est pas concluant.
 */
export function PeauNeuveGate() {
  const path = usePathname();
  const [web, setWeb] = React.useState(false);
  React.useEffect(() => setWeb(!isNativeApp() && !isDesktopApp()), []);
  if (!web || SILENT.some((p) => path.startsWith(p))) return null;
  // Dans le drive, le bas de l'écran est pris (dock, onglets) : on passe par Réglages › Apparence.
  return <PeauNeuve app="drivecord" api="/api/avis" pill={!path.startsWith("/drive")} />;
}
