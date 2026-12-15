declare module 'troika-three-text' {
  import type { Mesh, Material, Color } from 'three';
  export class Text extends Mesh {
    text: string;
    font: string | null;
    fontSize: number;
    fontWeight: number | 'normal' | 'bold';
    maxWidth: number;
    lineHeight: number | 'normal';
    letterSpacing: number;
    textAlign: 'left' | 'right' | 'center' | 'justify';
    anchorX: number | 'left' | 'center' | 'right' | string;
    anchorY: number | 'top' | 'top-baseline' | 'middle' | 'bottom-baseline' | 'bottom' | string;
    color: number | string | Color;
    fillOpacity: number;
    outlineWidth: number | string;
    outlineColor: number | string | Color;
    outlineOpacity: number;
    clipRect: [number, number, number, number] | null;
    whiteSpace: 'normal' | 'nowrap';
    overflowWrap: 'normal' | 'break-word';
    material: Material;
    textRenderInfo: { blockBounds: [number, number, number, number]; visibleBounds: [number, number, number, number] } | null;
    sync(callback?: () => void): void;
    dispose(): void;
  }
  export function preloadFont(opts: { font: string; characters?: string }, callback: () => void): void;
}
