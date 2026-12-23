import type { Metadata, Viewport } from "next";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeStudioApplier } from "@/components/theme-studio-applier";
import { AppearanceApplier } from "@/components/appearance-applier";
import { GlobalAudioPlayer } from "@/components/audio/global-audio-player";
import { AuthSessionProvider } from "@/components/auth/session-provider";
import { E2eeProvider } from "@/components/e2ee/e2ee-provider";
import { DesktopDriveKeysBridge } from "@/components/e2ee/desktop-drive-keys-bridge";
import { LoginApprovalWatcher } from "@/components/auth/login-approval-watcher";
import { BfcacheAuthGuard } from "@/components/auth/bfcache-guard";
import { NativeDeepLink } from "@/components/native-deep-link";
import { NativeClass } from "@/components/native-class";
import { NativeBackdrop } from "@/components/native-backdrop";
import { AppTabBar } from "@/components/app-tab-bar";
import { NativeTabsBridge } from "@/components/native-tabs-bridge";
import { AnnouncementPopup } from "@/components/announcement-popup";
import { NativePushRegister } from "@/components/native-push-register";
import { DesktopTokenBridge } from "@/components/auth/desktop-token-bridge";
import { WindowChrome } from "@/components/window-chrome";
import { CloseConfirm } from "@/components/close-confirm";
import { DesktopLinkGuard } from "@/components/desktop-link-guard";
import { UpdateBanner } from "@/components/update-banner";
import { StatusBanner } from "@/components/status-banner";
import { PeauNeuveGate } from "@/components/peau-neuve-gate";
import { LOOK_SCRIPT } from "@/kitcord/peau-neuve";
import "./globals.css";
import "./cordon.css";

// Polices : celles de KitCord (@fontsource, importées par globals.css). Elles sont
// embarquées dans le build, donc l'export statique du bureau marche hors ligne.

export const metadata: Metadata = {
  metadataBase: new URL("https://drivecord.app"),

  title: {
    default: "Drivecord : stockage cloud sécurisé, chiffré et illimité",
    template: "%s · Drivecord",
  },

  description:
    "Drivecord est un stockage cloud sécurisé et illimité : chiffrement de bout en bout, partage de fichiers par lien, synchronisation multi-appareils et app iPhone.",

  applicationName: "Drivecord",

  authors: [
    {
      name: "Lunatix",
    },
  ],

  creator: "Lunatix",

  publisher: "Drivecord",

  keywords: [
    "Drivecord",
    "Cloud",
    "Cloud Storage",
    "Stockage",
    "Stockage Cloud",
    "Discord",
    "Discord Webhooks",
    "E2EE",
    "End-to-End Encryption",
    "Partage de fichiers",
    "Synchronisation",
    "PWA",
    "Drive",
    "Dropbox",
    "Google Drive",
    "OneDrive",
  ],

  verification: {
    google: "m-FmMXAJv-wni4WFNbVp8wLdSMzpYdsnD92eo0SYs8k",
  },

  openGraph: {
    title: "Drivecord",
    description:
      "Stockage cloud sécurisé avec chiffrement de bout en bout et partage de fichiers.",

    url: "https://drivecord.app",

    siteName: "Drivecord",

    locale: "fr_FR",

    type: "website",

    images: [
      {
        url: "/icon.png",
        width: 1024,
        height: 1024,
        alt: "Drivecord",
      },
    ],
  },

  twitter: {
    card: "summary",
    title: "Drivecord",
    description:
      "Stockage cloud sécurisé avec chiffrement de bout en bout.",

    images: ["/icon.png"],
  },

  // Le logo KitCord, en plusieurs tailles nettes pour l'onglet (un 1024 px réduit par le navigateur
  // est flou à 16 px). Le ?v= force les navigateurs à oublier l'ancienne icône gardée en cache.
  icons: {
    icon: [
      { url: "/favicon.ico?v=3", sizes: "48x48" },
      { url: "/icon-32.png?v=3", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=3",
    apple: "/icon.png?v=3",
  },

  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",

  themeColor: [
    {
      media: "(prefers-color-scheme: light)",
      color: "#ffffff",
    },
    {
      media: "(prefers-color-scheme: dark)",
      color: "#060509",
    },
  ],
};

// Données structurées Schema.org — aident Google à afficher un beau résultat
// (nom, logo, catégorie d'app, gratuité, éditeur).
const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Drivecord",
    url: "https://drivecord.app",
    inLanguage: "fr",
    description:
      "Stockage cloud sécurisé et illimité : chiffrement de bout en bout, partage par lien, synchronisation multi-appareils.",
  },
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Drivecord",
    url: "https://drivecord.app",
    image: "https://drivecord.app/icon.png",
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "iOS, Web",
    description:
      "Stockage cloud sécurisé et illimité propulsé par Discord : chiffrement de bout en bout, partage de fichiers, synchronisation et app iPhone.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    publisher: { "@type": "Organization", name: "Lunatix" },
  },
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {/* Le design choisi par le visiteur (test « Peau neuve »), posé avant le premier affichage. */}
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <WindowChrome />
        <CloseConfirm />
        <DesktopLinkGuard />
        <UpdateBanner />
        <StatusBanner />
        <NativeDeepLink />
        <NativeClass />
        <NativeBackdrop />

        <AuthSessionProvider>
          <ThemeProvider
            attribute="class"
            defaultTheme="dark"
            // Un seul thème : KitCord, sombre. Plus de clair ni de thème Patreon par-dessus
            // (deux palettes en même temps donnaient un rendu mélangé). La personnalisation
            // se fait dans Réglages › Mon drive.
            forcedTheme="dark"
            enableSystem={false}
            disableTransitionOnChange
          >
            <TooltipProvider delayDuration={200}>
              <AppearanceApplier />
              <ThemeStudioApplier />
              <E2eeProvider>{children}</E2eeProvider>

              <AppTabBar />

              <NativeTabsBridge />

              <LoginApprovalWatcher />

              <BfcacheAuthGuard />

              <NativePushRegister />

              <DesktopTokenBridge />


              <DesktopDriveKeysBridge />

              <AnnouncementPopup />

              <PeauNeuveGate />

              <GlobalAudioPlayer />


              <Toaster richColors position="bottom-right" />
            </TooltipProvider>
          </ThemeProvider>
        </AuthSessionProvider>
      </body>
    </html>
  );
}