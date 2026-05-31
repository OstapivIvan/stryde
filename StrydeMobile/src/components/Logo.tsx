import React from "react";
import {SvgXml} from "react-native-svg";

export type LogoVariant = "mark" | "wordmark";

const DEFAULT_SIZE: Record<LogoVariant, {width: number; height: number}> = {
  mark: {width: 72, height: 72},
  wordmark: {width: 130, height: 32},
};

const markXml = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56" fill="none" role="img" aria-label="Stryde mark">
  <defs>
    <linearGradient id="fs-m" x1="0" y1="0" x2="56" y2="56" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#48D4FF"></stop>
      <stop offset="1" stop-color="#1A6F8F"></stop>
    </linearGradient>
  </defs>
  <rect width="56" height="56" rx="16" fill="url(#fs-m)"></rect>
  <path d="M12 42 C 21 38, 26 18, 35 16 S 47 25, 44 35" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"></path>
  <circle cx="44" cy="35" r="4" fill="#fff"></circle>
</svg>`;

const wordmarkXml = (
  textColor: string,
) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 56" fill="none">
  <defs>
    <linearGradient id="fs-mark" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#48D4FF"/>
      <stop offset="1" stop-color="#1A6F8F"/>
    </linearGradient>
  </defs>
  <g transform="translate(4 4)">
    <rect width="48" height="48" rx="14" fill="url(#fs-mark)"/>
    <path d="M10 36 C 18 32, 22 16, 30 14 S 40 22, 38 30" stroke="#fff" stroke-width="3.5" stroke-linecap="round" fill="none"/>
    <circle cx="38" cy="30" r="3.5" fill="#fff"/>
  </g>
  <text x="64" y="36" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="22" letter-spacing="-0.5" fill="${textColor}">Stryde</text>
</svg>`;

interface LogoProps {
  variant: LogoVariant;
  width?: number;
  height?: number;
  /** Text color for the wordmark variant. Defaults to dark ink (#0D2B3A). */
  color?: string;
}

export function Logo({variant, width, height, color = "#c8ccce"}: LogoProps) {
  const w = width ?? DEFAULT_SIZE[variant].width;
  const h = height ?? DEFAULT_SIZE[variant].height;

  if (variant === "wordmark") {
    return <SvgXml xml={wordmarkXml(color)} width={w} height={h} />;
  }

  return <SvgXml xml={markXml} width={w} height={h} />;
}
