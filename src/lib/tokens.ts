/**
 * Colour tokens read from src/styles/tokens.css at build time, for the places that cannot use a
 * CSS variable: the theme-color meta, the web manifest and the share images.
 */
import css from '../styles/tokens.css?raw';

/** `token('paper')` → '#F5F3EE' */
export const token = (name: string): string => {
  const hex = new RegExp(`--${name}:\\s*(#[0-9a-f]{3,8})\\b`, 'i').exec(css)?.[1];
  if (!hex) throw new Error(`tokens.css has no colour --${name}`);
  return hex.toUpperCase();
};
