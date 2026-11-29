"use client";

import dynamic from "next/dynamic";

// MediaPipe reads browser globals at import time; never load it during SSR.
const KeyboardApp = dynamic(() => import("./KeyboardApp"), { ssr: false });

export default function Home() {
  return <KeyboardApp />;
}
