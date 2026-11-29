"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { installTarget } from "@/lib/install-target";
import { isDesktopApp, isNativeApp } from "@/lib/use-platform";

const subscribe = () => () => {};

/** The href of the app for this device, "" on the server, in an app, or when we have none. */
function snapshot() {
  if (isNativeApp() || isDesktopApp()) return "";
  const target = installTarget(navigator.userAgent, navigator.maxTouchPoints);
  return target ? JSON.stringify(target) : "";
}

export function InstallButton() {
  const json = React.useSyncExternalStore(subscribe, snapshot, () => "");
  const target = json ? (JSON.parse(json) as { label: string; href: string }) : null;

  // The height is kept even when empty, so the title does not jump once the device is known.
  return (
    <div className="mb-6 flex min-h-11 justify-center">
      {target && (
        // A plain link: two of the targets redirect to a file on GitHub.
        <a href={target.href} className="cord-button h-11 gap-2 px-5 text-[15px]">
          <Download className="size-4" aria-hidden />
          {target.label}
        </a>
      )}
    </div>
  );
}
