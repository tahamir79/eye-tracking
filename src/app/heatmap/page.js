"use client";

import dynamic from "next/dynamic";
const OriginalHeatmap = dynamic(() => import("./OriginalHeatmap"), { ssr: false });
export default function HeatmapPage() { return <OriginalHeatmap />; }
