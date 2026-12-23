import type { Metadata } from "next";
import { PeauNeuveContent } from "./content";

export const metadata: Metadata = {
  title: "Peau neuve, le nouveau design en test",
  description: "La suite Cord essaie un nouveau design jusqu'au 31 janvier. Choisis ton mode, vote et regarde les résultats.",
};

export default function PeauNeuvePage() {
  return <PeauNeuveContent />;
}
